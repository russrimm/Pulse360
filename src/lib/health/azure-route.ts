import 'server-only';

import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getServiceHealthAccess } from './access';
import {
  checkAzureSubscription,
  getSelectableAzureSubscriptions,
  isAzureHealthConfigured,
  getAzureSubscriptionAllowlist,
} from './azure';
import type { AzureSubscription } from './azure-types';
import {
  describeAzureHealthError,
  toHealthError,
  type HealthErrorKind,
} from './errors';
import {
  resolveSubscriptionSelection,
  type SubscriptionDecision,
  type SubscriptionSelection,
} from './subscriptions';
import { createWindowLimiter } from './window-limit';

export const AZURE_SUBSCRIPTION_COOKIE = 'pulse360_azure_subscription';
export const AZURE_SERVICE_HEALTH_PATH = '/azure-service-health';

const burstLimiter = createWindowLimiter(60, 60_000);

const STATUS_BY_KIND: Record<HealthErrorKind, number> = {
  'not-configured': 503,
  forbidden: 502,
  throttled: 429,
  quota: 429,
  'not-found': 404,
  unavailable: 503,
};

export function azureJsonError(
  status: number,
  message: string,
  extra: { kind?: HealthErrorKind; code?: string; headers?: Record<string, string> } = {}
) {
  const { headers, ...body } = extra;
  return NextResponse.json(
    { error: { message, ...body } },
    { status, headers: { 'Cache-Control': 'no-store', ...headers } }
  );
}

export function azureHealthErrorResponse(error: unknown) {
  const healthError = toHealthError(error);
  console.error('Azure Service Health API failed:', healthError.kind, healthError.status ?? '');
  return azureJsonError(STATUS_BY_KIND[healthError.kind], describeAzureHealthError(healthError.kind).title, {
    kind: healthError.kind,
  });
}

export function azureSubscriptionDenialResponse(
  denial: Extract<SubscriptionDecision, { allowed: false }>
) {
  return azureJsonError(denial.status, denial.message, { code: denial.code });
}

/**
 * Shared gate for the Azure Service Health API routes: tenant access, ARM
 * configuration, and a per-instance burst limit. Returns a response to send,
 * or null to continue.
 */
export async function guardAzureHealthRequest() {
  const access = await getServiceHealthAccess();
  if (access === 'authentication-required') return azureJsonError(401, 'Authentication required');
  if (access === 'unconfigured') return azureJsonError(403, 'Access disabled');
  if (!isAzureHealthConfigured()) {
    return azureJsonError(503, describeAzureHealthError('not-configured').title, {
      kind: 'not-configured',
    });
  }
  const waitSeconds = burstLimiter.hit();
  if (waitSeconds !== null) {
    return azureJsonError(429, 'Too many requests. Try again shortly.', {
      headers: { 'Retry-After': String(waitSeconds) },
    });
  }
  return null;
}

export async function readSelectedSubscriptionCookie(): Promise<string | undefined> {
  return (await cookies()).get(AZURE_SUBSCRIPTION_COOKIE)?.value;
}

/** Resolve which subscription to show from the user's cookie, the env default, or the only one available. */
export async function resolveAzureSelection(): Promise<{
  selectable: AzureSubscription[];
  selection: SubscriptionSelection;
}> {
  const [selectable, requested] = await Promise.all([
    getSelectableAzureSubscriptions(),
    readSelectedSubscriptionCookie(),
  ]);
  return {
    selectable,
    selection: resolveSubscriptionSelection(selectable, requested, getAzureSubscriptionAllowlist()),
  };
}

/**
 * Use the requested subscription when given (after checking it), otherwise the
 * resolved selection. Returns a response to send on failure.
 */
export async function resolveRequestedSubscription(
  requestedId: string | null
): Promise<{ subscription: AzureSubscription } | { response: Response }> {
  if (requestedId) {
    const decision = await checkAzureSubscription(requestedId);
    if (!decision.allowed) return { response: azureSubscriptionDenialResponse(decision) };
    const selectable = await getSelectableAzureSubscriptions();
    const subscription = selectable.find(item => item.id === decision.id);
    if (!subscription) {
      return { response: azureJsonError(403, 'That subscription is not accessible to this service.') };
    }
    return { subscription };
  }

  const { selection } = await resolveAzureSelection();
  if (selection.kind === 'selected') return { subscription: selection.subscription };
  return {
    response: azureJsonError(
      400,
      selection.kind === 'choose'
        ? 'Choose a subscription with the subscription query parameter.'
        : 'No Azure subscriptions are readable by this service.',
      { code: selection.kind === 'choose' ? 'SUBSCRIPTION_REQUIRED' : 'NO_SUBSCRIPTIONS' }
    ),
  };
}
