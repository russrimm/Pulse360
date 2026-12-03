import 'server-only';

import { buildCacheKey } from '@/lib/api-cache';
import { isArmConfigured } from '@/lib/azure-token';
import {
  createArmClient,
  fetchAzureHealth,
  fetchAzureSubscriptions,
  fetchImpactedResources,
} from './arm';
import type {
  AzureHealthSnapshot,
  AzureImpactedResource,
  AzureSubscription,
} from './azure-types';
import { createCachedLoader, memoize } from './cache';
import { HealthError } from './errors';
import { isValidHealthIssueId } from './status';
import {
  parseSubscriptionIdList,
  selectableSubscriptions,
  subscriptionAccessDecision,
  type SubscriptionDecision,
  type SubscriptionSnapshot,
} from './subscriptions';
import type { HealthSectionState } from './types';

const HEALTH_TTL_SECONDS = 120;
const SUBSCRIPTIONS_TTL_SECONDS = 300;
const DAILY_ARM_LOAD_LIMIT = 3_000;

const cached = createCachedLoader({
  route: 'azure-health-arm',
  dailyLimit: DAILY_ARM_LOAD_LIMIT,
  ttlSeconds: HEALTH_TTL_SECONDS,
  quotaMessage: 'Daily Azure Service Health refresh limit reached',
});

const cachedSubscriptions = createCachedLoader({
  route: 'azure-health-arm',
  dailyLimit: DAILY_ARM_LOAD_LIMIT,
  ttlSeconds: SUBSCRIPTIONS_TTL_SECONDS,
  quotaMessage: 'Daily Azure Service Health refresh limit reached',
});

export function isAzureHealthConfigured(): boolean {
  return isArmConfigured();
}

/** Optional AZURE_HEALTH_SUBSCRIPTION_IDS: an allowlist that also supplies the default selection. */
export function getAzureSubscriptionAllowlist(): string[] {
  return parseSubscriptionIdList(process.env.AZURE_HEALTH_SUBSCRIPTION_IDS);
}

/** Subscriptions the app identity can read. Throws HealthError. */
export function getAzureSubscriptionSnapshot(): Promise<SubscriptionSnapshot> {
  return memoize('azure:subscriptions', () =>
    cachedSubscriptions(buildCacheKey('azure-health', 'subscriptions'), async () => {
      const result = await fetchAzureSubscriptions(createArmClient());
      return { subscriptions: result.subscriptions, isComplete: result.isComplete };
    })
  );
}

/** Subscriptions a user may pick: readable by the identity and on the allowlist, when set. */
export async function getSelectableAzureSubscriptions(): Promise<AzureSubscription[]> {
  return selectableSubscriptions(await getAzureSubscriptionSnapshot(), getAzureSubscriptionAllowlist());
}

/**
 * Check a client-supplied subscription ID against the allowlist and the
 * subscriptions the identity can really read. Never trust the ID without this.
 */
export async function checkAzureSubscription(subscriptionId: unknown): Promise<SubscriptionDecision> {
  let snapshot: SubscriptionSnapshot | null = null;
  try {
    snapshot = await getAzureSubscriptionSnapshot();
  } catch (error) {
    // A 403 here means the identity has no Reader role anywhere; report that as a check failure.
    console.error('Azure subscription discovery failed:', error instanceof HealthError ? error.kind : '');
  }
  return subscriptionAccessDecision(snapshot, subscriptionId, getAzureSubscriptionAllowlist());
}

/**
 * Events, emerging issues and resource availability for a subscription that
 * has already passed `checkAzureSubscription`. Throws HealthError when nothing
 * could be loaded; partial failures degrade to per-section states.
 */
export function getAzureHealth(subscription: AzureSubscription): Promise<AzureHealthSnapshot> {
  return memoize(`azure:snapshot:${subscription.id}`, () =>
    cached(buildCacheKey('azure-health-snapshot', subscription.id), () =>
      fetchAzureHealth(createArmClient(), subscription)
    )
  );
}

export interface AzureImpactedResourcesResult {
  resources: AzureImpactedResource[];
  state: HealthSectionState;
  warning?: string;
}

/** Impacted resources for an event in an already-checked subscription. Throws HealthError. */
export function getAzureImpactedResources(
  subscriptionId: string,
  eventId: string
): Promise<AzureImpactedResourcesResult> {
  if (!isValidHealthIssueId(eventId)) {
    return Promise.reject(new HealthError('not-found', 'Event not found', 404));
  }
  return memoize(`azure:impacted:${subscriptionId}:${eventId}`, () =>
    cached(buildCacheKey('azure-health-impacted', `${subscriptionId}:${eventId}`), () =>
      fetchImpactedResources(createArmClient(), subscriptionId, eventId)
    )
  );
}
