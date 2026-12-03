import { NextResponse } from 'next/server';
import { getAiConfig } from '@/lib/ai/config';
import { getStatus } from '@/lib/ai/service';

export const dynamic = 'force-dynamic';

/** Whether AI Insights is configured. Reveals the provider family only, never keys or endpoints. */
export async function GET() {
  return NextResponse.json(getStatus(getAiConfig().provider), {
    headers: { 'Cache-Control': 'public, max-age=60' },
  });
}
