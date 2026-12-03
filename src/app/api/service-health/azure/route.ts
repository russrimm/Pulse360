import { NextResponse } from 'next/server';
import { getAzureHealth } from '@/lib/health/azure';
import {
  azureHealthErrorResponse,
  guardAzureHealthRequest,
  resolveRequestedSubscription,
} from '@/lib/health/azure-route';

export const dynamic = 'force-dynamic';

/**
 * Tenant-gated JSON snapshot of Azure Service Health for one subscription.
 * The `subscription` query parameter is checked against the subscriptions the
 * app identity can read; without it the user's selection or the default is used.
 */
export async function GET(request: Request) {
  const blocked = await guardAzureHealthRequest();
  if (blocked) return blocked;

  try {
    const requested = new URL(request.url).searchParams.get('subscription');
    const resolved = await resolveRequestedSubscription(requested);
    if ('response' in resolved) return resolved.response;

    const snapshot = await getAzureHealth(resolved.subscription);
    return NextResponse.json(snapshot, { headers: { 'Cache-Control': 'private, max-age=30' } });
  } catch (error) {
    return azureHealthErrorResponse(error);
  }
}
