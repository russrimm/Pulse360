/**
 * AI Insights orchestration: cache first, then quota, then one provider call.
 * Cache hits never spend quota or model calls, so identical items are not
 * re-summarized. Every dependency is injectable so tests run with no network,
 * database, or key.
 */
import { getCached, setCached, type CacheStore } from '../api-cache';
import { consumeDailyQuota, type UsageStore } from '../rate-limit';
import { AiProviderError, callChatCompletion, type AiProvider } from './provider';
import {
  buildDigestPrompt,
  buildSummarizePrompt,
  digestCacheKey,
  summaryCacheKey,
} from './prompts';
import { parseDigest, parseSummaries } from './schema';
import {
  AI_LIMITS,
  type AiDigest,
  type AiDigestSource,
  type AiItem,
  type AiStatus,
  type AiSummary,
} from './types';

export const SUMMARY_TTL_SECONDS = 7 * 24 * 60 * 60;
export const DIGEST_TTL_SECONDS = 6 * 60 * 60;
export const AI_QUOTA_ROUTE = 'ai-llm';

export class AiDisabledError extends Error {
  constructor() {
    super('AI Insights is not configured');
    this.name = 'AiDisabledError';
  }
}

export class AiQuotaError extends Error {
  readonly resetAt: Date;
  readonly limit: number;

  constructor(limit: number, resetAt: Date) {
    super('Daily AI call budget exhausted');
    this.name = 'AiQuotaError';
    this.limit = limit;
    this.resetAt = resetAt;
  }
}

export interface AiDeps {
  provider: AiProvider | null;
  dailyLimit: number;
  fetchImpl?: typeof fetch;
  cacheStore?: CacheStore;
  usageStore?: UsageStore;
  now?: () => Date;
}

export function getStatus(provider: AiProvider | null): AiStatus {
  return provider ? { enabled: true, provider: provider.name } : { enabled: false, provider: null };
}

async function callModel(
  deps: AiDeps,
  provider: AiProvider,
  prompt: { system: string; user: string },
  maxTokens: number
): Promise<string> {
  const quota = await consumeDailyQuota({
    route: AI_QUOTA_ROUTE,
    limit: deps.dailyLimit,
    store: deps.usageStore,
    now: deps.now,
  });
  if (!quota.allowed) throw new AiQuotaError(quota.limit, quota.resetAt);

  return callChatCompletion(provider, { ...prompt, maxTokens }, { fetchImpl: deps.fetchImpl });
}

/**
 * Summaries by item ID. Items the model did not usefully answer are absent
 * from the result rather than filled with placeholder text.
 */
export async function summarizeItems(items: AiItem[], deps: AiDeps): Promise<Map<string, AiSummary>> {
  const { provider } = deps;
  if (!provider) throw new AiDisabledError();

  const cacheOptions = { store: deps.cacheStore, now: deps.now };
  const result = new Map<string, AiSummary>();
  const misses: AiItem[] = [];

  for (const item of items) {
    const hit = await getCached<AiSummary>(summaryCacheKey(provider, item), cacheOptions);
    if (hit) result.set(item.id, hit);
    else misses.push(item);
  }
  if (misses.length === 0) return result;

  const prompt = buildSummarizePrompt(misses);
  const content = await callModel(deps, provider, prompt, 1800);
  const parsed = parseSummaries(
    content,
    prompt.items.map(item => item.id)
  );

  for (const item of prompt.items) {
    const summary = parsed.get(item.id);
    if (!summary) continue;
    result.set(item.id, summary);
    await setCached(summaryCacheKey(provider, item), summary, SUMMARY_TTL_SECONDS, cacheOptions);
  }
  return result;
}

function newestFirst(a: AiItem, b: AiItem): number {
  return (Date.parse(b.published) || 0) - (Date.parse(a.published) || 0);
}

/** "Top N most impactful this week" for one digest source. */
export async function buildImpactDigest(
  source: AiDigestSource,
  items: AiItem[],
  limit: number,
  windowDays: number,
  deps: AiDeps
): Promise<AiDigest> {
  const { provider } = deps;
  if (!provider) throw new AiDisabledError();

  const now = deps.now ?? (() => new Date());
  const empty: AiDigest = {
    source,
    headline: '',
    themes: [],
    topItems: [],
    windowDays,
    generatedAt: now().toISOString(),
  };

  const candidates = [...items].sort(newestFirst).slice(0, AI_LIMITS.maxDigestCandidates);
  if (candidates.length === 0) return empty;

  const prompt = buildDigestPrompt(candidates, limit, windowDays);
  const key = digestCacheKey(provider, source, prompt.items, limit, windowDays);
  const cacheOptions = { store: deps.cacheStore, now: deps.now };

  const hit = await getCached<AiDigest>(key, cacheOptions);
  if (hit) return hit;

  const content = await callModel(deps, provider, prompt, 1500);
  const parsed = parseDigest(content, prompt.items, limit);
  if (!parsed) throw new AiProviderError('invalid-response', `${provider.name} digest was not a JSON object`);

  const digest: AiDigest = { ...empty, ...parsed };
  if (digest.topItems.length > 0) {
    await setCached(key, digest, DIGEST_TTL_SECONDS, cacheOptions);
  }
  return digest;
}
