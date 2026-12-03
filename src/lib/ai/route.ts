import 'server-only';

import { NextResponse } from 'next/server';
import { rateLimitHeaders } from '../rate-limit';
import { getAiConfig } from './config';
import { AiProviderError } from './provider';
import { AiDisabledError, AiQuotaError, type AiDeps } from './service';
import { getDefaultAiStores } from './stores';

export const AI_NO_STORE = { 'Cache-Control': 'private, no-store, max-age=0', Vary: 'Cookie' } as const;

/** Production dependencies: env-selected provider, Postgres (or in-memory) cache and quota. */
export function getAiDeps(): AiDeps {
  return { ...getAiConfig(), ...getDefaultAiStores() };
}

export function aiJson(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return NextResponse.json(body, { status, headers: { ...AI_NO_STORE, ...headers } });
}

export function aiDisabledResponse() {
  return aiJson({ error: 'AI Insights is not configured', code: 'AI_NOT_CONFIGURED' }, 503);
}

/** Map service errors to generic client messages. Provider detail is logged, never returned. */
export function aiErrorResponse(error: unknown) {
  if (error instanceof AiDisabledError) return aiDisabledResponse();

  if (error instanceof AiQuotaError) {
    const headers = rateLimitHeaders({
      allowed: false,
      limit: error.limit,
      remaining: 0,
      resetAt: error.resetAt,
    });
    return aiJson(
      { error: 'Daily AI call budget exhausted. Try again after midnight UTC.', code: 'AI_DAILY_LIMIT' },
      429,
      headers
    );
  }

  if (error instanceof AiProviderError) {
    console.error('AI provider request failed:', error.kind, error.status ?? '');
  } else {
    console.error('AI Insights request failed:', error instanceof Error ? error.name : 'unknown');
  }
  return aiJson({ error: 'AI provider request failed', code: 'AI_UPSTREAM_ERROR' }, 502);
}

/**
 * Cookie-authenticated POSTs must come from this site. Requests with no Origin
 * (curl, server-to-server) are allowed because they carry no ambient cookies
 * from a browser session.
 */
export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  try {
    return host !== null && new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** Read a JSON body no larger than `maxBytes`; returns null when it is missing, oversized, or malformed. */
export async function readBoundedJson(request: Request, maxBytes: number): Promise<unknown | null> {
  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) return null;

  const text = await request.text();
  if (new TextEncoder().encode(text).length > maxBytes) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
