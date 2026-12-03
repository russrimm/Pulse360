import { getEnv } from '../env';
import { resolveAiProvider, type AiProvider } from './provider';

export const DEFAULT_AI_DAILY_LIMIT = 200;
const MAX_AI_DAILY_LIMIT = 100_000;

/** Lenient integer parse: anything unusable falls back to the default. */
export function parseDailyLimit(value: string | undefined): number {
  const parsed = Number.parseInt(value ?? '', 10);
  if (!Number.isFinite(parsed) || parsed < 1) return DEFAULT_AI_DAILY_LIMIT;
  return Math.min(parsed, MAX_AI_DAILY_LIMIT);
}

export interface AiConfig {
  provider: AiProvider | null;
  /** Maximum model calls per UTC day, across all AI routes. */
  dailyLimit: number;
}

/** AI configuration from the validated environment. A malformed environment disables the feature rather than failing requests. */
export function getAiConfig(): AiConfig {
  try {
    const env = getEnv();
    return { provider: resolveAiProvider(env), dailyLimit: parseDailyLimit(env.AI_DAILY_LIMIT) };
  } catch (error) {
    console.error('AI Insights disabled: invalid environment configuration.', error instanceof Error ? error.name : '');
    return { provider: null, dailyLimit: DEFAULT_AI_DAILY_LIMIT };
  }
}
