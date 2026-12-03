import { NextResponse } from 'next/server';
import { getServiceHealthAccess } from '@/lib/health/access';
import {
  describeIncidentReport,
  fetchIncidentReport,
  isValidPirIssueId,
  type IncidentReportResult,
} from '@/lib/health/pir';
import { consumeDailyQuota, rateLimitHeaders } from '@/lib/rate-limit';
import { createWindowLimiter } from '@/lib/health/window-limit';

export const dynamic = 'force-dynamic';

const BURST_LIMIT_PER_MINUTE = 30;
const DAILY_LIMIT = 1_000;
const burstLimiter = createWindowLimiter(BURST_LIMIT_PER_MINUTE, 60_000);

function jsonError(status: number, message: string, headers: Record<string, string> = {}) {
  return NextResponse.json(
    { error: { message } },
    { status, headers: { 'Cache-Control': 'no-store', ...headers } }
  );
}

function failureResponse(result: Exclude<IncidentReportResult, { kind: 'ok' }>) {
  switch (result.kind) {
    case 'not-found':
      return jsonError(404, 'No post-incident review has been published for this issue.');
    case 'not-configured':
      return jsonError(
        503,
        'Post-incident reviews need AZURE_CLIENT_ID, AZURE_TENANT_ID and AZURE_CLIENT_SECRET.'
      );
    case 'forbidden':
      return jsonError(502, 'Microsoft Graph denied access to the post-incident review.');
    case 'too-large':
      return jsonError(502, 'The post-incident review is too large to relay.');
    case 'unavailable':
      return jsonError(502, 'The post-incident review is temporarily unavailable.');
  }
}

/** Tenant-gated relay of a Microsoft 365 post-incident review document. */
export async function GET(request: Request) {
  const access = await getServiceHealthAccess();
  if (access === 'authentication-required') return jsonError(401, 'Authentication required');
  if (access === 'unconfigured') return jsonError(403, 'Access disabled');

  const waitSeconds = burstLimiter.hit();
  if (waitSeconds !== null) {
    return jsonError(429, 'Too many requests. Try again shortly.', {
      'Retry-After': String(waitSeconds),
    });
  }

  const issueId = new URL(request.url).searchParams.get('id') ?? '';
  if (!isValidPirIssueId(issueId)) return jsonError(400, 'Invalid issue id.');

  if (process.env.DATABASE_URL) {
    const quota = await consumeDailyQuota({
      route: 'm365-health-pir',
      limit: DAILY_LIMIT,
      onStoreError: 'allow',
    });
    if (!quota.allowed) {
      return jsonError(429, 'Daily post-incident review limit reached.', rateLimitHeaders(quota));
    }
  }

  const result = await fetchIncidentReport(issueId);
  if (result.kind !== 'ok') {
    if (result.kind !== 'not-found') console.error('Incident report relay failed:', result.kind);
    return failureResponse(result);
  }

  const { contentType, contentDisposition } = describeIncidentReport(result.bytes, issueId);
  return new Response(Buffer.from(result.bytes), {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'Content-Disposition': contentDisposition,
      'Content-Length': String(result.bytes.length),
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cache-Control': 'private, max-age=300',
    },
  });
}
