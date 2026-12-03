import { gateAiAccess } from '@/lib/ai/access';
import { aiDisabledResponse, aiErrorResponse, aiJson, getAiDeps } from '@/lib/ai/route';
import { buildImpactDigest } from '@/lib/ai/service';
import { loadDigestItems } from '@/lib/ai/sources';
import { AI_DIGEST_SOURCES, AI_LIMITS, type AiDigestSource } from '@/lib/ai/types';

export const dynamic = 'force-dynamic';

function parseSource(value: string | null): AiDigestSource | null {
  return (AI_DIGEST_SOURCES as readonly string[]).includes(value ?? '') ? (value as AiDigestSource) : null;
}

function parseLimit(value: string | null): number {
  const parsed = Number.parseInt(value ?? '', 10);
  if (!Number.isFinite(parsed)) return AI_LIMITS.defaultDigestItems;
  return Math.min(AI_LIMITS.maxDigestItems, Math.max(1, parsed));
}

/** "Top N most impactful this week" for Message Center (tenant data) or the public release-plan feeds. */
export async function GET(request: Request) {
  const deps = getAiDeps();
  if (!deps.provider) return aiDisabledResponse();

  const url = new URL(request.url);
  const source = parseSource(url.searchParams.get('source'));
  if (!source) return aiJson({ error: 'source must be messagecenter or releaseplans' }, 400);

  const gate = await gateAiAccess(source);
  if (!gate.allowed) return aiJson({ error: gate.message }, gate.status);

  const limit = parseLimit(url.searchParams.get('limit'));
  const windowDays = AI_LIMITS.digestWindowDays;

  let items;
  try {
    items = await loadDigestItems(source, windowDays);
  } catch (error) {
    console.error(`AI digest could not load ${source}:`, error instanceof Error ? error.name : '');
    return aiJson({ error: 'Source data is unavailable', code: 'SOURCE_UNAVAILABLE' }, 503);
  }

  try {
    return aiJson(await buildImpactDigest(source, items, limit, windowDays, deps));
  } catch (error) {
    return aiErrorResponse(error);
  }
}
