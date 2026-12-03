/**
 * Post-incident review (PIR) documents for Microsoft 365 Service Health.
 *
 * Graph serves a PIR only through an authenticated call
 * (`/admin/serviceAnnouncement/issues/{id}/incidentReport`) that returns the
 * document as a binary stream, so the browser cannot link to it directly. This
 * module holds the pure pieces: ID validation, the download-versus-inline
 * decision, and a size-capped fetch that only ever talks to graph.microsoft.com.
 * It is free of Next.js and the database so it can be unit tested.
 */
import { DIRECT_GRAPH_BASE_URL, getGraphConfig, getGraphToken } from '../graph-token';

/** Service Health issue IDs look like "MO248163" or "EX123456". */
const PIR_ISSUE_ID_PATTERN = /^[A-Za-z]{2,4}\d{3,10}$/;

export const INCIDENT_REPORT_MAX_BYTES = 25 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 20_000;
const POST_INCIDENT_REVIEW_STATUS = 'postincidentreviewpublished';

export const DOCX_CONTENT_TYPE =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export function isValidPirIssueId(id: unknown): id is string {
  return typeof id === 'string' && PIR_ISSUE_ID_PATTERN.test(id);
}

/** Graph reports a published PIR through the issue status, and only then. */
export function hasPublishedPostIncidentReview(status: string, id: string): boolean {
  return status.trim().toLowerCase() === POST_INCIDENT_REVIEW_STATUS && isValidPirIssueId(id);
}

/** Same-origin download URL for an issue's PIR. Returns null for IDs that could not be valid. */
export function incidentReportHref(id: string): string | null {
  return isValidPirIssueId(id)
    ? `/api/service-health/m365/incident-report?id=${encodeURIComponent(id)}`
    : null;
}

export interface IncidentReportDelivery {
  contentType: string;
  contentDisposition: string;
}

function startsWith(bytes: Uint8Array, signature: number[]): boolean {
  return bytes.length >= signature.length && signature.every((byte, index) => bytes[index] === byte);
}

/**
 * Decide how to relay a PIR stream. Graph serves Word (.docx) today and PDFs are
 * also recognized by their magic bytes. Only a real PDF is shown inline; every
 * other payload is forced to download so upstream content can never render as
 * HTML on this origin. The upstream Content-Type header is never trusted.
 */
export function describeIncidentReport(bytes: Uint8Array, issueId: string): IncidentReportDelivery {
  const isPdf = startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-
  const isZip = startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]); // PK\x03\x04
  const isDocx = !isPdf && isZip && Buffer.from(bytes).includes('word/');

  const kind = isPdf
    ? { type: 'application/pdf', extension: 'pdf', disposition: 'inline' }
    : isDocx
      ? { type: DOCX_CONTENT_TYPE, extension: 'docx', disposition: 'attachment' }
      : { type: 'application/octet-stream', extension: 'bin', disposition: 'attachment' };

  const safeId = isValidPirIssueId(issueId) ? issueId : 'issue';
  return {
    contentType: kind.type,
    contentDisposition: `${kind.disposition}; filename="${safeId}-post-incident-review.${kind.extension}"`,
  };
}

export type IncidentReportResult =
  | { kind: 'ok'; bytes: Uint8Array }
  | { kind: 'not-found' }
  | { kind: 'not-configured' }
  | { kind: 'forbidden' }
  | { kind: 'too-large' }
  | { kind: 'unavailable' };

export interface FetchIncidentReportOptions {
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  getToken?: () => Promise<string>;
  maxBytes?: number;
}

async function readCapped(response: Response, maxBytes: number): Promise<Uint8Array | null> {
  const declared = Number(response.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) return null;
  if (!response.body) {
    const whole = new Uint8Array(await response.arrayBuffer());
    return whole.length > maxBytes ? null : whole;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.length;
    if (received > maxBytes) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

/**
 * Fetch the PIR document for an issue. The bearer token is only ever sent to
 * graph.microsoft.com: this ignores any API Management gateway configured for
 * the JSON endpoints, and refuses redirects so the token cannot follow one.
 */
export async function fetchIncidentReport(
  issueId: string,
  options: FetchIncidentReportOptions = {}
): Promise<IncidentReportResult> {
  if (!isValidPirIssueId(issueId)) return { kind: 'not-found' };

  const {
    env = process.env,
    fetchImpl = fetch,
    maxBytes = INCIDENT_REPORT_MAX_BYTES,
    getToken = () => getGraphToken({ env, fetchImpl }),
  } = options;

  if (!getGraphConfig(env).hasLocalCredentials) return { kind: 'not-configured' };

  let token: string;
  try {
    token = await getToken();
  } catch {
    return { kind: 'unavailable' };
  }

  const url = `${DIRECT_GRAPH_BASE_URL}/v1.0/admin/serviceAnnouncement/issues/${encodeURIComponent(
    issueId
  )}/incidentReport`;

  let response: Response;
  try {
    response = await fetchImpl(url, {
      headers: { Authorization: `Bearer ${token}`, Accept: '*/*' },
      redirect: 'manual',
      cache: 'no-store',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    return { kind: 'unavailable' };
  }

  // Graph answers 404 (or 400 for a malformed or report-less issue) when no PIR exists.
  if (response.status === 404 || response.status === 400) return { kind: 'not-found' };
  if (response.status === 401 || response.status === 403) return { kind: 'forbidden' };
  if (!response.ok) return { kind: 'unavailable' };

  try {
    const bytes = await readCapped(response, maxBytes);
    if (!bytes) return { kind: 'too-large' };
    return bytes.length === 0 ? { kind: 'not-found' } : { kind: 'ok', bytes };
  } catch {
    return { kind: 'unavailable' };
  }
}
