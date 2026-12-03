/**
 * Small per-instance fixed-window limiter. It is a burst guard that works
 * without a database; the Postgres-backed daily quota in `rate-limit.ts` is the
 * cross-instance cap and is layered on top when DATABASE_URL is set.
 */

export interface WindowLimiter {
  /** Count one request. Returns the seconds to wait when the window is full, otherwise null. */
  hit(now?: number): number | null;
}

export function createWindowLimiter(limit: number, windowMs: number): WindowLimiter {
  let windowStart: number | null = null;
  let count = 0;

  return {
    hit(now = Date.now()) {
      if (windowStart === null || now - windowStart >= windowMs) {
        windowStart = now;
        count = 0;
      }
      count++;
      if (count <= limit) return null;
      return Math.max(1, Math.ceil((windowStart + windowMs - now) / 1000));
    },
  };
}
