import { NextRequest, NextResponse } from 'next/server';
import { parseReportParams } from '@/lib/reports/params';
import { parseExportFormat } from '@/lib/reports/format';
import { exportLimiter, exportReport } from '@/lib/reports/export.server';
import { loadReportFromSources } from '@/lib/reports/sources.server';

// Builds a Guided Report download from the same server loaders the wizard
// previews. Tenant-scoped sources are gated inside the loader pipeline, so a
// denied caller gets a report that says so rather than tenant data.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BASE_HEADERS = {
  'Cache-Control': 'private, no-store, max-age=0',
  Vary: 'Cookie',
  'X-Content-Type-Options': 'nosniff',
};

function jsonError(message: string, status: number, extra: Record<string, string> = {}) {
  return NextResponse.json({ error: message }, { status, headers: { ...BASE_HEADERS, ...extra } });
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const searchParams = request.nextUrl.searchParams;
  const format = parseExportFormat(searchParams.get('format'));
  if (!format) return jsonError('Unsupported format. Use pptx, html, csv, or md.', 400);

  const parsed = parseReportParams(searchParams);
  if (parsed.params.sources.length === 0) return jsonError('Choose at least one source.', 400);
  if (parsed.issues.length) return jsonError(parsed.issues.join(' '), 400);

  // Only valid requests count: they are the ones that load sources and build files.
  const retryAfter = exportLimiter.hit();
  if (retryAfter !== null) {
    return jsonError('Too many report exports. Try again shortly.', 429, {
      'Retry-After': String(retryAfter),
    });
  }

  try {
    const result = await loadReportFromSources(parsed.params);
    const exported = await exportReport(result, format, { origin: request.nextUrl.origin });
    return new NextResponse(exported.body as BodyInit, {
      headers: {
        ...BASE_HEADERS,
        'Content-Type': exported.contentType,
        'Content-Disposition': `attachment; filename="${exported.filename}"`,
        // The HTML export must never run script or load resources if opened in a browser.
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      },
    });
  } catch (error) {
    console.error('Error in /api/reports/export:', error);
    return jsonError('The report could not be generated. Try again in a few minutes.', 503);
  }
}
