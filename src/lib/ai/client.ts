/**
 * Browser-side helpers for AI Insights. Talks only to same-origin API routes;
 * no provider URL or key ever exists in client code.
 */
import type { AiClientItem, AiDigest, AiDigestSource, AiItemSource, AiStatus, AiSummary } from './types';

let statusRequest: Promise<AiStatus> | null = null;

/** One status request per page load, shared by every slot on the page. */
export function fetchAiStatus(): Promise<AiStatus> {
  statusRequest ??= fetch('/api/ai/status', { credentials: 'same-origin' })
    .then(async response => {
      if (!response.ok) return { enabled: false, provider: null } satisfies AiStatus;
      const body = (await response.json()) as Partial<AiStatus>;
      return { enabled: body.enabled === true, provider: body.provider ?? null } satisfies AiStatus;
    })
    .catch(() => ({ enabled: false, provider: null }) satisfies AiStatus);
  return statusRequest;
}

/** Test hook. */
export function resetAiStatusCache(): void {
  statusRequest = null;
}

export class AiRequestError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'AiRequestError';
    this.status = status;
  }
}

/** User-facing copy for a failed AI request. Never shows upstream detail. */
export function describeAiFailure(status: number): string {
  if (status === 429) return 'The daily AI limit has been reached. Try again tomorrow.';
  if (status === 401) return 'Sign in to use AI summaries.';
  if (status === 403) return 'AI summaries are not available for this content.';
  if (status === 503) return 'AI summaries are not available right now.';
  return 'The AI summary could not be generated. Try again in a moment.';
}

async function readJson<T>(response: Response): Promise<T> {
  if (!response.ok) throw new AiRequestError(describeAiFailure(response.status), response.status);
  return (await response.json()) as T;
}

export type SummarizeRequest =
  | { source: AiItemSource; ids: string[] }
  | { source: AiItemSource; items: AiClientItem[] };

export async function requestSummaries(body: SummarizeRequest): Promise<AiSummary[]> {
  const response = await fetch('/api/ai/summarize', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return (await readJson<{ summaries: AiSummary[] }>(response)).summaries;
}

export async function requestDigest(source: AiDigestSource, limit = 5): Promise<AiDigest> {
  const response = await fetch(
    `/api/ai/impact-digest?source=${encodeURIComponent(source)}&limit=${limit}`,
    { credentials: 'same-origin' }
  );
  return readJson<AiDigest>(response);
}

/** Only same-site paths are rendered as links, regardless of what a response contains. */
export function safeInternalHref(href: string): string | null {
  return href.startsWith('/') && !href.startsWith('//') && !href.includes('\\') ? href : null;
}
