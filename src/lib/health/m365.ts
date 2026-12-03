import 'server-only';

import { buildCacheKey } from '@/lib/api-cache';
import { getGraphConfig } from '@/lib/graph-token';
import { createCachedLoader, memoize } from './cache';
import { HealthError } from './errors';
import { fetchM365Health, fetchM365Issue } from './graph-health';
import { isValidHealthIssueId } from './status';
import type { HealthEvent, HealthSnapshot } from './types';

const CACHE_TTL_SECONDS = 60;
const DAILY_GRAPH_LOAD_LIMIT = 2_000;

const cached = createCachedLoader({
  route: 'm365-health-graph',
  dailyLimit: DAILY_GRAPH_LOAD_LIMIT,
  ttlSeconds: CACHE_TTL_SECONDS,
  quotaMessage: 'Daily Service Health refresh limit reached',
});

export function isM365HealthConfigured(): boolean {
  return getGraphConfig().hasRequiredEnvVars;
}

/** Tenant service status and recent issues. Throws HealthError. */
export function getM365Health(): Promise<HealthSnapshot> {
  return memoize('snapshot', () =>
    cached(buildCacheKey('m365-health', 'snapshot'), () => fetchM365Health())
  );
}

/** One issue by ID, or null when it does not exist. Throws HealthError for other failures. */
export async function getM365HealthIssue(id: string): Promise<HealthEvent | null> {
  if (!isValidHealthIssueId(id)) return null;

  let snapshot: HealthSnapshot | null = null;
  try {
    snapshot = await getM365Health();
  } catch {
    // Fall through to a direct lookup, which reports its own error.
  }
  const listed = snapshot?.events.find(event => event.id === id);
  if (listed) return listed;

  try {
    return await memoize(`issue:${id}`, () =>
      cached(buildCacheKey('m365-health-issue', id), async () => {
        const issue = await fetchM365Issue(id);
        // Not cached: a null payload cannot be stored as JSON.
        if (!issue) throw new HealthError('not-found', 'Issue not found', 404);
        return issue;
      })
    );
  } catch (error) {
    if (error instanceof HealthError && error.kind === 'not-found') return null;
    throw error;
  }
}
