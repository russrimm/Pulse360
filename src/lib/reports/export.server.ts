import 'server-only';

import { createWindowLimiter } from '@/lib/health/window-limit';
import { buildReportCsv, buildReportHtml, buildReportMarkdown } from './export-text';
import { buildReportPptx } from './export-pptx';
import {
  EXPORT_FORMATS,
  exportFilename,
  type ExportContext,
  type ExportFormat,
} from './format';
import type { ReportResult } from './types';

export interface ExportedReport {
  body: Uint8Array | string;
  contentType: string;
  filename: string;
}

export async function exportReport(
  result: ReportResult,
  format: ExportFormat,
  context: ExportContext
): Promise<ExportedReport> {
  const definition = EXPORT_FORMATS.find(candidate => candidate.id === format) ?? EXPORT_FORMATS[0];
  const filename = exportFilename(result, definition.extension);
  const contentType = definition.contentType;

  switch (format) {
    case 'pptx':
      return { body: await buildReportPptx(result, context), contentType, filename };
    case 'html':
      return { body: buildReportHtml(result, context), contentType, filename };
    case 'md':
      return { body: buildReportMarkdown(result, context), contentType, filename };
    default:
      return { body: buildReportCsv(result, context), contentType, filename };
  }
}

/** Per-instance burst guard for the export route; building a deck is the costly path. */
export const exportLimiter = createWindowLimiter(30, 60_000);
