import { NextResponse } from 'next/server';
import { getAzureImpactedResources } from '@/lib/health/azure';
import {
  azureHealthErrorResponse,
  azureJsonError,
  guardAzureHealthRequest,
  resolveRequestedSubscription,
} from '@/lib/health/azure-route';
import { isValidHealthIssueId } from '@/lib/health/status';

export const dynamic = 'force-dynamic';

/** Tenant-gated impacted resources for one Azure Service Health event. */
export async function GET(request: Request) {
  const blocked = await guardAzureHealthRequest();
  if (blocked) return blocked;

  const params = new URL(request.url).searchParams;
  const eventId = params.get('event') ?? '';
  if (!isValidHealthIssueId(eventId)) return azureJsonError(400, 'Invalid event id.');

  try {
    const resolved = await resolveRequestedSubscription(params.get('subscription'));
    if ('response' in resolved) return resolved.response;

    const result = await getAzureImpactedResources(resolved.subscription.id, eventId);
    return NextResponse.json(result, { headers: { 'Cache-Control': 'private, max-age=30' } });
  } catch (error) {
    return azureHealthErrorResponse(error);
  }
}
