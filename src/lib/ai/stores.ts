/**
 * In-process stores used when no database is configured. They are per
 * instance and reset on restart, so on serverless they only dedupe within a warm
 * instance and bound spend loosely. Configure DATABASE_URL for shared state.
 */
import type { CacheStore } from '../api-cache';
import type { UsageStore } from '../rate-limit';

const MAX_MEMORY_ROWS = 500;

export function createMemoryCacheStore(): CacheStore {
  const rows = new Map<string, { payload: unknown; expiresAt: Date }>();
  return {
    async get(key) {
      return rows.get(key) ?? null;
    },
    async set(key, payload, expiresAt) {
      if (rows.size >= MAX_MEMORY_ROWS) {
        const oldest = rows.keys().next().value;
        if (oldest !== undefined) rows.delete(oldest);
      }
      rows.set(key, { payload, expiresAt });
    },
    async deleteExpired(now) {
      let removed = 0;
      for (const [key, row] of rows) {
        if (row.expiresAt <= now) {
          rows.delete(key);
          removed += 1;
        }
      }
      return removed;
    },
  };
}

export function createMemoryUsageStore(): UsageStore {
  const counts = new Map<string, number>();
  return {
    async increment(day, route) {
      const key = `${day}|${route}`;
      const next = (counts.get(key) ?? 0) + 1;
      counts.set(key, next);
      return next;
    },
  };
}

let sharedCache: CacheStore | undefined;
let sharedUsage: UsageStore | undefined;

/** Stores for the current process: Postgres when DATABASE_URL is set (undefined selects the Prisma default), memory otherwise. */
export function getDefaultAiStores(): { cacheStore?: CacheStore; usageStore?: UsageStore } {
  if (process.env.DATABASE_URL) return {};
  sharedCache ??= createMemoryCacheStore();
  sharedUsage ??= createMemoryUsageStore();
  return { cacheStore: sharedCache, usageStore: sharedUsage };
}
