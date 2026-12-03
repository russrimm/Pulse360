/**
 * Parsing and sanitizing model output. Output is untrusted text: it is parsed
 * defensively, stripped of markup and control characters, length capped, and
 * matched back to the IDs the server sent. UI code renders the result as plain
 * text only (never as HTML).
 */
import { z } from 'zod';

import { toPlainText, truncateText } from './prompts';
import type { AiDigestEntry, AiImpact, AiItem, AiSummary } from './types';
import { AI_LIMITS } from './types';

const SUMMARY_MAX = 500;
const REASON_MAX = 240;
const HEADLINE_MAX = 240;
const THEME_MAX = 80;
const AUDIENCE_MAX = 40;

/** Markdown links and bare URLs are removed: model output must never introduce navigation targets. */
const MARKDOWN_LINK = /!?\[([^\]]*)\]\([^)]*\)/g;
const BARE_URL = /\b(?:https?:\/\/|www\.)\S+/gi;

/** Plain, link-free, length-capped text from model output. */
export function sanitizeAiText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  const withoutLinks = value.replace(MARKDOWN_LINK, '$1').replace(BARE_URL, '');
  // Strip tags after link removal, then escape stray angle brackets so nothing HTML-like survives.
  const text = toPlainText(withoutLinks).replace(/[<>]/g, '');
  return truncateText(text, maxLength);
}

export function normalizeImpact(value: unknown): AiImpact {
  const normalized = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return normalized === 'high' || normalized === 'medium' || normalized === 'low' ? normalized : 'low';
}

function toBoolean(value: unknown): boolean {
  return value === true || (typeof value === 'string' && value.trim().toLowerCase() === 'true');
}

/** Parse JSON from a model reply, tolerating a code fence around it. Returns null when it is not a JSON object. */
export function parseModelJson(content: string): Record<string, unknown> | null {
  const trimmed = content.trim();
  const unfenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed)?.[1] ?? trimmed;
  try {
    const value: unknown = JSON.parse(unfenced);
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

const entryShape = z.object({ id: z.union([z.string(), z.number()]).transform(String) }).passthrough();

function objectEntries(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap(entry => {
    const parsed = entryShape.safeParse(entry);
    return parsed.success ? [parsed.data as Record<string, unknown>] : [];
  });
}

/**
 * Summaries keyed by item ID. Only IDs the server asked about are accepted, so
 * a model that invents or reorders IDs cannot attach text to something else.
 */
export function parseSummaries(content: string, requestedIds: readonly string[]): Map<string, AiSummary> {
  const allowed = new Set(requestedIds);
  const result = new Map<string, AiSummary>();
  const json = parseModelJson(content);

  for (const entry of objectEntries(json?.summaries)) {
    const id = String(entry.id);
    if (!allowed.has(id) || result.has(id)) continue;

    const summary = sanitizeAiText(entry.summary, SUMMARY_MAX);
    if (!summary) continue;

    result.set(id, {
      id,
      summary,
      impact: normalizeImpact(entry.impact),
      impactReason: sanitizeAiText(entry.impactReason, REASON_MAX),
      audience: (Array.isArray(entry.audience) ? entry.audience : [])
        .map(label => sanitizeAiText(label, AUDIENCE_MAX))
        .filter(Boolean)
        .slice(0, 4),
      actionRequired: toBoolean(entry.actionRequired),
    });
  }
  return result;
}

export interface ParsedDigest {
  headline: string;
  themes: string[];
  topItems: AiDigestEntry[];
}

/**
 * Digest entries. Titles, sources, and links come from the server's own
 * candidates; the model only contributes ids, ratings, and short prose.
 */
export function parseDigest(content: string, candidates: readonly AiItem[], limit: number): ParsedDigest | null {
  const json = parseModelJson(content);
  if (!json) return null;

  const byId = new Map(candidates.map(item => [item.id, item]));
  const seen = new Set<string>();
  const topItems: AiDigestEntry[] = [];

  for (const entry of objectEntries(json.topItems)) {
    const id = String(entry.id);
    const candidate = byId.get(id);
    if (!candidate || seen.has(id)) continue;
    seen.add(id);

    topItems.push({
      id,
      title: candidate.title,
      href: candidate.href,
      source: candidate.source,
      summary: sanitizeAiText(entry.summary, SUMMARY_MAX),
      impact: normalizeImpact(entry.impact),
      impactReason: sanitizeAiText(entry.impactReason, REASON_MAX),
      actionRequired: toBoolean(entry.actionRequired),
    });
    if (topItems.length >= Math.min(limit, AI_LIMITS.maxDigestItems)) break;
  }

  return {
    headline: sanitizeAiText(json.headline, HEADLINE_MAX),
    themes: (Array.isArray(json.themes) ? json.themes : [])
      .map(theme => sanitizeAiText(theme, THEME_MAX))
      .filter(Boolean)
      .slice(0, 4),
    topItems,
  };
}
