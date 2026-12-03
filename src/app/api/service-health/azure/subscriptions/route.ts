import { NextResponse } from 'next/server';
import {
  azureHealthErrorResponse,
  guardAzureHealthRequest,
  resolveAzureSelection,
} from '@/lib/health/azure-route';

export const dynamic = 'force-dynamic';

/** Tenant-gated list of the Azure subscriptions this service can read, and the current selection. */
export async function GET() {
  const blocked = await guardAzureHealthRequest();
  if (blocked) return blocked;

  try {
    const { selectable, selection } = await resolveAzureSelection();
    return NextResponse.json(
      {
        subscriptions: selectable,
        selectedId: selection.kind === 'selected' ? selection.subscription.id : null,
      },
      { headers: { 'Cache-Control': 'private, max-age=30' } }
    );
  } catch (error) {
    return azureHealthErrorResponse(error);
  }
}
