/**
 * Text exporters: CSV, Markdown, and Word-friendly HTML. Every dynamic value
 * is escaped for its format, links are https-only, and CSV cells that could be
 * read as spreadsheet formulas are neutralized.
 */

import { csvCell } from '../briefing/digest';
import { esc } from '../briefing/email';
import {
  displayDate,
  reportSubtitle,
  reportTitle,
  resolveReportUrl,
  sectionLabel,
  sectionNote,
  truncationNote,
  type ExportContext,
} from './format';
import { getReportSource, type ReportItem, type ReportResult } from './types';

// ─── CSV ─────────────────────────────────────────────────────────────────────

const CSV_COLUMNS: { header: string; value: (item: ReportItem, url: string) => string }[] = [
  { header: 'Source', value: item => sourceName(item) },
  { header: 'ID', value: item => item.id },
  { header: 'Title', value: item => item.title },
  { header: 'Products', value: item => item.products.join('; ') },
  { header: 'Date', value: item => displayDate(item.date) },
  { header: 'Date type', value: item => item.dateLabel },
  { header: 'Status', value: item => item.status },
  { header: 'Summary', value: item => item.summary },
  { header: 'Link', value: (_item, url) => url },
];

function sourceName(item: ReportItem): string {
  return getReportSource(item.source).label;
}

/** UTF-8 BOM first so Excel detects the encoding. */
export function buildReportCsv(result: ReportResult, context: ExportContext = {}): string {
  const lines = [CSV_COLUMNS.map(column => csvCell(column.header)).join(',')];
  for (const section of result.sections) {
    for (const item of section.items) {
      const url = resolveReportUrl(item.url, context.origin);
      lines.push(CSV_COLUMNS.map(column => csvCell(column.value(item, url))).join(','));
    }
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

// ─── Markdown ────────────────────────────────────────────────────────────────

/** Escapes a table cell so feed text cannot add columns, links, HTML, or formatting. */
export function mdCell(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\|/g, '\\|')
    .replace(/[`*_[\]#]/g, match => `\\${match}`)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\r?\n/g, ' ');
}

function mdLink(label: string, url: string): string {
  if (!url) return mdCell(label);
  return `[${mdCell(label)}](${url.replace(/\(/g, '%28').replace(/\)/g, '%29')})`;
}

export function buildReportMarkdown(result: ReportResult, context: ExportContext = {}): string {
  const lines = [`# ${mdCell(reportTitle())}`, '', mdCell(reportSubtitle(result)), ''];

  for (const section of result.sections) {
    lines.push(`## ${mdCell(sectionLabel(section))}`, '');
    const note = sectionNote(section);
    if (note) {
      lines.push(mdCell(note), '');
      continue;
    }
    lines.push('| Title | Products | Date | Status | Summary |', '|---|---|---|---|---|');
    for (const item of section.items) {
      const url = resolveReportUrl(item.url, context.origin);
      lines.push(
        `| ${mdLink(item.title, url)} | ${mdCell(item.products.join(', '))} | ${displayDate(
          item.date
        )} | ${mdCell(item.status)} | ${mdCell(item.summary)} |`
      );
    }
    const truncated = truncationNote(section);
    if (truncated) lines.push('', mdCell(truncated));
    for (const warning of section.warnings) lines.push('', `_${mdCell(warning)}_`);
    lines.push('');
  }
  return `${lines.join('\n')}\n`;
}

// ─── Word-friendly HTML ──────────────────────────────────────────────────────

const FONT = "'Segoe UI',Aptos,Calibri,Arial,sans-serif";
const STYLE = `
  body { font-family: ${FONT}; color: #1f2937; font-size: 11pt; }
  h1 { color: #075985; font-size: 20pt; margin: 0 0 4pt 0; }
  h2 { color: #075985; font-size: 14pt; margin: 18pt 0 4pt 0; }
  p.meta { color: #4b5563; font-size: 9pt; margin: 0 0 8pt 0; }
  table { border-collapse: collapse; width: 100%; }
  th { background: #0369a1; color: #ffffff; text-align: left; font-size: 9pt; padding: 4pt 6pt; border: 1px solid #cbd5e1; }
  td { vertical-align: top; font-size: 9pt; padding: 4pt 6pt; border: 1px solid #cbd5e1; }
  a { color: #0f6cbd; }
`;

/**
 * A self-contained HTML document with Word namespaces and inline-safe table
 * markup. It carries no scripts, no external resources, and no raw feed HTML.
 */
export function buildReportHtml(result: ReportResult, context: ExportContext = {}): string {
  const parts: string[] = [];
  parts.push(
    '<!DOCTYPE html>',
    '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40" lang="en-US">',
    '<head>',
    '<meta charset="utf-8">',
    `<title>${esc(reportTitle())}</title>`,
    '<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View></w:WordDocument></xml><![endif]-->',
    `<style>${STYLE}</style>`,
    '</head>',
    '<body>',
    `<h1>${esc(reportTitle())}</h1>`,
    `<p class="meta">${esc(reportSubtitle(result))}</p>`
  );

  for (const section of result.sections) {
    parts.push(`<h2>${esc(sectionLabel(section))}</h2>`);
    const note = sectionNote(section);
    if (note) {
      parts.push(`<p>${esc(note)}</p>`);
      continue;
    }
    parts.push(
      '<table>',
      '<thead><tr><th>Title</th><th>Products</th><th>Date</th><th>Status</th><th>Summary</th></tr></thead>',
      '<tbody>'
    );
    for (const item of section.items) {
      const url = resolveReportUrl(item.url, context.origin);
      const title = url
        ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(item.title)}</a>`
        : esc(item.title);
      parts.push(
        `<tr><td>${title}</td><td>${esc(item.products.join(', '))}</td><td>${esc(
          `${displayDate(item.date)}${item.dateLabel ? ` (${item.dateLabel})` : ''}`
        )}</td><td>${esc(item.status)}</td><td>${esc(item.summary)}</td></tr>`
      );
    }
    parts.push('</tbody>', '</table>');
    const truncated = truncationNote(section);
    if (truncated) parts.push(`<p class="meta">${esc(truncated)}</p>`);
    for (const warning of section.warnings) parts.push(`<p class="meta">${esc(warning)}</p>`);
  }

  parts.push('</body>', '</html>');
  return `${parts.join('\n')}\n`;
}
