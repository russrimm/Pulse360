/**
 * Which Azure subscriptions a request may read.
 *
 * A client-supplied subscription ID is never trusted on its own: it must be a
 * GUID, on the optional AZURE_HEALTH_SUBSCRIPTION_IDS allowlist, and present in
 * the list of subscriptions the app identity can actually read. The decision is
 * pure so it can be unit tested without Azure.
 */
import type { AzureSubscription } from './azure-types';

const SUBSCRIPTION_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidSubscriptionId(value: unknown): value is string {
  return typeof value === 'string' && SUBSCRIPTION_ID_PATTERN.test(value);
}

/** Parse a comma- or whitespace-separated GUID list. Invalid entries are dropped. */
export function parseSubscriptionIdList(value: string | undefined): string[] {
  const ids = (value ?? '')
    .split(/[\s,]+/)
    .filter(isValidSubscriptionId)
    .map(id => id.toLowerCase());
  return [...new Set(ids)];
}

export interface SubscriptionSnapshot {
  subscriptions: AzureSubscription[];
  /** False when discovery stopped early, so absence from the list proves nothing. */
  isComplete: boolean;
}

export type SubscriptionDenialCode =
  | 'INVALID_SUBSCRIPTION'
  | 'SUBSCRIPTION_CHECK_FAILED'
  | 'SUBSCRIPTION_LIST_INCOMPLETE'
  | 'SUBSCRIPTION_FORBIDDEN';

export type SubscriptionDecision =
  | { allowed: true; id: string }
  | { allowed: false; status: 400 | 403 | 502 | 503; code: SubscriptionDenialCode; message: string };

export function subscriptionAccessDecision(
  snapshot: SubscriptionSnapshot | null | undefined,
  subscriptionId: unknown,
  allowlist: readonly string[] = []
): SubscriptionDecision {
  if (!isValidSubscriptionId(subscriptionId)) {
    return {
      allowed: false,
      status: 400,
      code: 'INVALID_SUBSCRIPTION',
      message: 'The subscription ID must be a GUID.',
    };
  }
  const id = subscriptionId.toLowerCase();

  const forbidden: SubscriptionDecision = {
    allowed: false,
    status: 403,
    code: 'SUBSCRIPTION_FORBIDDEN',
    message: 'That subscription is not accessible to this service.',
  };
  if (allowlist.length > 0 && !allowlist.includes(id)) return forbidden;

  if (!snapshot) {
    return {
      allowed: false,
      status: 502,
      code: 'SUBSCRIPTION_CHECK_FAILED',
      message: 'Unable to verify subscription access.',
    };
  }

  if (snapshot.subscriptions.some(subscription => subscription.id === id)) return { allowed: true, id };

  // A partial list can confirm access but never deny it.
  if (!snapshot.isComplete) {
    return {
      allowed: false,
      status: 503,
      code: 'SUBSCRIPTION_LIST_INCOMPLETE',
      message: 'Subscription discovery is incomplete. Try again shortly.',
    };
  }
  return forbidden;
}

/** Normalize ARM `/subscriptions` entries. Deleted subscriptions are dropped. */
export function normalizeSubscriptions(rawItems: unknown[]): AzureSubscription[] {
  const subscriptions = new Map<string, AzureSubscription>();
  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const id = typeof item.subscriptionId === 'string' ? item.subscriptionId.toLowerCase() : '';
    if (!isValidSubscriptionId(id)) continue;
    const state = typeof item.state === 'string' ? item.state : '';
    if (state.toLowerCase() === 'deleted') continue;
    subscriptions.set(id, {
      id,
      displayName: typeof item.displayName === 'string' && item.displayName ? item.displayName : id,
      state,
    });
  }
  return [...subscriptions.values()].sort((a, b) => a.displayName.localeCompare(b.displayName));
}

/** Subscriptions the user may pick: readable by the identity, and on the allowlist when one is set. */
export function selectableSubscriptions(
  snapshot: SubscriptionSnapshot,
  allowlist: readonly string[]
): AzureSubscription[] {
  return allowlist.length === 0
    ? snapshot.subscriptions
    : snapshot.subscriptions.filter(subscription => allowlist.includes(subscription.id));
}

export type SubscriptionSelection =
  | { kind: 'selected'; subscription: AzureSubscription }
  | { kind: 'choose' }
  | { kind: 'none' };

/**
 * Pick the subscription to show. A requested ID (cookie) is used only when it
 * is selectable; a stale or forged one falls back to the environment default,
 * then to the only subscription, and otherwise asks the user to choose.
 */
export function resolveSubscriptionSelection(
  selectable: readonly AzureSubscription[],
  requestedId: string | undefined,
  defaultIds: readonly string[]
): SubscriptionSelection {
  if (selectable.length === 0) return { kind: 'none' };

  const requested = isValidSubscriptionId(requestedId)
    ? selectable.find(subscription => subscription.id === requestedId.toLowerCase())
    : undefined;
  if (requested) return { kind: 'selected', subscription: requested };

  for (const id of defaultIds) {
    const fallback = selectable.find(subscription => subscription.id === id);
    if (fallback) return { kind: 'selected', subscription: fallback };
  }

  return selectable.length === 1
    ? { kind: 'selected', subscription: selectable[0] }
    : { kind: 'choose' };
}
