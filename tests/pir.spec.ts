/**
 * tests/pir.spec.ts
 *
 * Post-incident review (PIR) helpers: issue ID validation, the inline-versus-
 * download decision, and the size-capped Graph fetch, with fetch injected so no
 * network or credentials are needed.
 *
 * Run: pnpm exec playwright test tests/pir.spec.ts --project=chromium
 */
import { test, expect } from '@playwright/test';

import { normalizeGraphIssue } from '../src/lib/health/graph-health';
import {
  DOCX_CONTENT_TYPE,
  describeIncidentReport,
  fetchIncidentReport,
  hasPublishedPostIncidentReview,
  incidentReportHref,
  isValidPirIssueId,
} from '../src/lib/health/pir';
import { createWindowLimiter } from '../src/lib/health/window-limit';

const DIRECT_ENV = {
  AZURE_CLIENT_ID: 'client-id',
  AZURE_TENANT_ID: 'tenant-id',
  AZURE_CLIENT_SECRET: 'secret',
};
const DOCX_BYTES = Buffer.concat([
  Buffer.from([0x50, 0x4b, 0x03, 0x04]),
  Buffer.from('....[Content_Types].xml....word/document.xml'),
]);

test.describe('PIR issue ids', () => {
  test('only Service Health style ids are accepted', () => {
    for (const id of ['MO248163', 'EX123456', 'SP1234', 'DZ1500900']) {
      expect(isValidPirIssueId(id), id).toBe(true);
    }
    for (const id of [
      '',
      'MO',
      'M1234',
      'TOOLONG123456',
      '../MO248163',
      'MO248163/incidentReport',
      'MO24816?x=1',
      'MO248163%2F..',
      '12345',
      'MO12',
      'MO12345678901',
    ]) {
      expect(isValidPirIssueId(id), id).toBe(false);
    }
    expect(isValidPirIssueId(null)).toBe(false);
    expect(isValidPirIssueId(undefined)).toBe(false);
  });

  test('builds a same-origin download link only for valid ids', () => {
    expect(incidentReportHref('MO248163')).toBe('/api/service-health/m365/incident-report?id=MO248163');
    expect(incidentReportHref('../x')).toBeNull();
  });

  test('a PIR exists only for the postIncidentReviewPublished status', () => {
    expect(hasPublishedPostIncidentReview('postIncidentReviewPublished', 'MO248163')).toBe(true);
    expect(hasPublishedPostIncidentReview('serviceRestored', 'MO248163')).toBe(false);
    expect(hasPublishedPostIncidentReview('postIncidentReviewPublished', 'bad id')).toBe(false);
  });

  test('normalized Graph issues flag published reviews', () => {
    const base = { id: 'EX123456', title: 'Mail delays', service: 'Exchange Online' };
    expect(
      normalizeGraphIssue({ ...base, status: 'postIncidentReviewPublished', isResolved: true })
        ?.hasPostIncidentReview
    ).toBe(true);
    expect(normalizeGraphIssue({ ...base, status: 'serviceRestored', isResolved: true })?.hasPostIncidentReview).toBe(
      false
    );
  });
});

test.describe('describeIncidentReport', () => {
  test('shows a real PDF inline', () => {
    const result = describeIncidentReport(Buffer.from('%PDF-1.7\n...'), 'MO248163');
    expect(result.contentType).toBe('application/pdf');
    expect(result.contentDisposition).toBe('inline; filename="MO248163-post-incident-review.pdf"');
  });

  test('labels Word documents and forces download', () => {
    const result = describeIncidentReport(DOCX_BYTES, 'EX1500900');
    expect(result.contentType).toBe(DOCX_CONTENT_TYPE);
    expect(result.contentDisposition).toBe('attachment; filename="EX1500900-post-incident-review.docx"');
  });

  test('never renders anything else inline', () => {
    for (const payload of [
      Buffer.from('<script>alert(1)</script>'),
      Buffer.from('<html>%PDF-</html>'),
      Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00]), // a zip that is not a Word document
      Buffer.alloc(0),
    ]) {
      const result = describeIncidentReport(payload, 'MO248163');
      expect(result.contentType).toBe('application/octet-stream');
      expect(result.contentDisposition).toMatch(/^attachment;/);
    }
  });

  test('does not echo an invalid id into the filename', () => {
    const result = describeIncidentReport(DOCX_BYTES, 'x"; evil=1');
    expect(result.contentDisposition).toBe('attachment; filename="issue-post-incident-review.docx"');
  });
});

test.describe('fetchIncidentReport', () => {
  const getToken = async () => 'graph-token';

  test('sends the token only to graph.microsoft.com and never follows redirects', async () => {
    const calls: { url: string; init: RequestInit | undefined }[] = [];
    const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init });
      return new Response(DOCX_BYTES, { status: 200 });
    }) as typeof fetch;

    const result = await fetchIncidentReport('MO248163', { env: DIRECT_ENV, fetchImpl, getToken });
    expect(result.kind).toBe('ok');
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(
      'https://graph.microsoft.com/v1.0/admin/serviceAnnouncement/issues/MO248163/incidentReport'
    );
    expect((calls[0].init?.headers as Record<string, string>).Authorization).toBe('Bearer graph-token');
    expect(calls[0].init?.redirect).toBe('manual');
  });

  test('ignores an API Management gateway so the token stays on graph.microsoft.com', async () => {
    const urls: string[] = [];
    const fetchImpl = (async (url: string | URL | Request) => {
      urls.push(String(url));
      return new Response(DOCX_BYTES, { status: 200 });
    }) as typeof fetch;
    await fetchIncidentReport('MO248163', {
      env: { ...DIRECT_ENV, AZURE_API_URL: 'https://apim.example.net/graph' },
      fetchImpl,
      getToken,
    });
    expect(new URL(urls[0]).hostname).toBe('graph.microsoft.com');
  });

  test('rejects an invalid id without calling upstream', async () => {
    let called = false;
    const fetchImpl = (async () => {
      called = true;
      return new Response('x');
    }) as typeof fetch;
    const result = await fetchIncidentReport('../../me', { env: DIRECT_ENV, fetchImpl, getToken });
    expect(result.kind).toBe('not-found');
    expect(called).toBe(false);
  });

  test('requires local credentials', async () => {
    const result = await fetchIncidentReport('MO248163', {
      env: { AZURE_API_URL: 'https://apim.example.net/graph' },
      fetchImpl: (async () => new Response('x')) as typeof fetch,
      getToken,
    });
    expect(result.kind).toBe('not-configured');
  });

  test('maps upstream statuses', async () => {
    const run = async (status: number, body: BodyInit = 'x') =>
      (
        await fetchIncidentReport('MO248163', {
          env: DIRECT_ENV,
          fetchImpl: (async () => new Response(body, { status })) as typeof fetch,
          getToken,
        })
      ).kind;
    expect(await run(404)).toBe('not-found');
    expect(await run(400)).toBe('not-found');
    expect(await run(403)).toBe('forbidden');
    expect(await run(302)).toBe('unavailable');
    expect(await run(500)).toBe('unavailable');
    expect(await run(200, '')).toBe('not-found');
  });

  test('treats a failed token request as unavailable', async () => {
    const result = await fetchIncidentReport('MO248163', {
      env: DIRECT_ENV,
      fetchImpl: (async () => new Response('x')) as typeof fetch,
      getToken: async () => {
        throw new Error('boom');
      },
    });
    expect(result.kind).toBe('unavailable');
  });

  test('caps the body size by Content-Length and while streaming', async () => {
    const declared = await fetchIncidentReport('MO248163', {
      env: DIRECT_ENV,
      maxBytes: 10,
      getToken,
      fetchImpl: (async () =>
        new Response(Buffer.alloc(5), { status: 200, headers: { 'content-length': '5000' } })) as typeof fetch,
    });
    expect(declared.kind).toBe('too-large');

    const streamed = await fetchIncidentReport('MO248163', {
      env: DIRECT_ENV,
      maxBytes: 10,
      getToken,
      fetchImpl: (async () => new Response(Buffer.alloc(64), { status: 200 })) as typeof fetch,
    });
    expect(streamed.kind).toBe('too-large');

    const small = await fetchIncidentReport('MO248163', {
      env: DIRECT_ENV,
      maxBytes: 10,
      getToken,
      fetchImpl: (async () => new Response(Buffer.alloc(8, 1), { status: 200 })) as typeof fetch,
    });
    expect(small.kind).toBe('ok');
  });
});

test.describe('window limiter', () => {
  test('allows the limit, then reports a wait until the window resets', () => {
    const limiter = createWindowLimiter(2, 60_000);
    expect(limiter.hit(1_000)).toBeNull();
    expect(limiter.hit(2_000)).toBeNull();
    expect(limiter.hit(3_000)).toBe(58);
    expect(limiter.hit(61_000)).toBeNull();
  });
});
