import 'server-only';

import { withCache } from '@/lib/api-cache';
import { consumeDailyQuota } from '@/lib/rate-limit';
import { HealthError } from './errors';

const MEMO_OK_MS = 30_000;
// Failures are remembered briefly so a 403 or throttle is not retried by every page view.
const MEMO_FAILURE_MS = 15_000;
const MEMO_MAX_ENTRIES = 200;

interface MemoEntry {
  expiresAt: number;
  promise: Promise<unknown>;
}

const memo = new Map<string, MemoEntry>();

/** Per-instance dedupe in front of the shared Postgres cache (and the only cache without a database). */
export function memoize<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = memo.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.promise as Promise<T>;

  if (memo.size >= MEMO_MAX_ENTRIES) {
    const oldest = memo.keys().next().value;
    if (oldest !== undefined) memo.delete(oldest);
  }
  const entry: MemoEntry = { expiresAt: Date.now() + MEMO_OK_MS, promise: load() };
  memo.set(key, entry);
  entry.promise.catch(() => {
    entry.expiresAt = Date.now() + MEMO_FAILURE_MS;
  });
  return entry.promise as Promise<T>;
}

interface CachedLoaderOptions {
  /** Stable route name for the daily quota counter. */
  route: string;
  dailyLimit: number;
  ttlSeconds: number;
  quotaMessage: string;
}

/**
 * Read-through Postgres cache with a daily upstream-load quota. Without a
 * database it simply runs the loader (the per-instance memo still dedupes).
 */
export function createCachedLoader({ route, dailyLimit, ttlSeconds, quotaMessage }: CachedLoaderOptions) {
  async function loadWithQuota<T>(run: () => Promise<T>): Promise<T> {
    if (process.env.DATABASE_URL) {
      const quota = await consumeDailyQuota({
        route,
        limit: dailyLimit,
        // A database outage must not take service health offline.
        onStoreError: 'allow',
      });
      if (!quota.allowed) throw new HealthError('quota', quotaMessage);
    }
    return run();
  }

  return function cached<T>(key: string, run: () => Promise<T>): Promise<T> {
    const load = () => loadWithQuota(run);
    return process.env.DATABASE_URL ? withCache(key, ttlSeconds, load) : load();
  };
}
