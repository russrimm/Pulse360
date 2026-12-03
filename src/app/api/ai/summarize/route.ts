import { z } from 'zod';
import { gateAiAccess } from '@/lib/ai/access';
import {
  aiDisabledResponse,
  aiErrorResponse,
  aiJson,
  getAiDeps,
  isSameOriginRequest,
  readBoundedJson,
} from '@/lib/ai/route';
import { summarizeItems } from '@/lib/ai/service';
import { isValidAiItemId, normalizeClientItems, resolveServerItems } from '@/lib/ai/sources';
import {
  AI_ITEM_SOURCES,
  AI_LIMITS,
  CLIENT_SUPPLIED_SOURCES,
  type AiItem,
  type AiItemSource,
} from '@/lib/ai/types';

export const dynamic = 'force-dynamic';

const idSchema = z.string().trim().min(1).max(AI_LIMITS.maxIdLength);

const bodySchema = z.object({
  source: z.enum(AI_ITEM_SOURCES),
  ids: z.array(idSchema).max(AI_LIMITS.maxSummarizeItems).optional(),
  items: z
    .array(
      z.object({
        id: idSchema,
        title: z.string().max(2_000),
        text: z.string().max(20_000),
        published: z.string().max(60).optional(),
      })
    )
    .max(AI_LIMITS.maxSummarizeItems)
    .optional(),
});

function isClientSupplied(source: AiItemSource): boolean {
  return (CLIENT_SUPPLIED_SOURCES as readonly string[]).includes(source);
}

/**
 * Plain-language summaries. Tenant and feed sources are resolved server-side
 * from IDs, so a caller cannot make this route summarize arbitrary text.
 * Fabric and product news items cannot be looked up by ID, so their text is
 * accepted, reduced to capped plain text, and treated as untrusted.
 */
export async function POST(request: Request) {
  const deps = getAiDeps();
  if (!deps.provider) return aiDisabledResponse();

  if (!isSameOriginRequest(request)) return aiJson({ error: 'Cross-origin request rejected' }, 403);

  const raw = await readBoundedJson(request, AI_LIMITS.maxRequestBodyBytes);
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) return aiJson({ error: 'Invalid request body' }, 400);
  const { source, ids, items } = parsed.data;

  const gate = await gateAiAccess(source);
  if (!gate.allowed) return aiJson({ error: gate.message }, gate.status);

  let resolved: AiItem[];
  if (isClientSupplied(source)) {
    if (!items?.length) return aiJson({ error: 'items[] is required for this source' }, 400);
    resolved = normalizeClientItems(source, items);
  } else {
    const validIds = [...new Set(ids ?? [])].filter(id => isValidAiItemId(source, id));
    if (validIds.length === 0) return aiJson({ error: 'ids[] is required for this source' }, 400);
    resolved = await resolveServerItems(source, validIds);
  }
  resolved = resolved.filter(item => item.id);
  if (resolved.length === 0) return aiJson({ summaries: [], missing: ids ?? [] });

  try {
    const summaries = await summarizeItems(resolved, deps);
    return aiJson({
      summaries: [...summaries.values()],
      missing: resolved.filter(item => !summaries.has(item.id)).map(item => item.id),
    });
  } catch (error) {
    return aiErrorResponse(error);
  }
}
