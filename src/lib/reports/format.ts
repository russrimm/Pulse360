/**
 * Shared helpers for the report exporters. Items hold plain text, so each
 * exporter only has to escape for its own format.
 */

import { getReportSource, type ReportItem, type ReportResult, type ReportSection } from './types';

export interface ExportContext {
  /** Origin used to resolve site-relative links, for example https://pulse360.example. */
  origin?: string;
}

export type ExportFormat = 'pptx' | 'html' | 'csv' | 'md';

export const EXPORT_FORMATS: {
  id: ExportFormat;
  label: string;
  extension: string;
  contentType: string;
  description: string;
}[] = [
  {
    id: 'pptx',
    label: 'PowerPoint (.pptx)',
    extension: 'pptx',
    contentType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    description: 'Title, overview, and table slides per source.',
  },
  {
    id: 'html',
    label: 'Word-friendly HTML',
    extension: 'html',
    contentType: 'text/html; charset=utf-8',
    description: 'Opens in Word or any browser, with tables and links.',
  },
  {
    id: 'csv',
    label: 'CSV',
    extension: 'csv',
    contentType: 'text/csv; charset=utf-8',
    description: 'One row per item for Excel; formulas are neutralized.',
  },
  {
    id: 'md',
    label: 'Markdown',
    extension: 'md',
    contentType: 'text/markdown; charset=utf-8',
    description: 'Tables you can paste into a wiki or pull request.',
  },
];

export function parseExportFormat(value: string | null | undefined): ExportFormat | null {
  return EXPORT_FORMATS.find(format => format.id === value)?.id ?? null;
}

/**
 * Only absolute https links, or site-relative paths resolved against a known
 * origin, may reach an export. Anything else (javascript:, data:, protocol-relative
 * URLs, whitespace tricks) is dropped.
 */
export function resolveReportUrl(url: string | null | undefined, origin?: string): string {
  const raw = String(url ?? '').trim();
  if (!raw || /[\u0000-\u001f\s]/.test(raw)) return '';

  if (raw.startsWith('/')) {
    if (raw.startsWith('//') || raw.startsWith('/\\') || !origin) return '';
    try {
      const base = new URL(origin);
      if (base.protocol !== 'https:' && base.protocol !== 'http:') return '';
      return new URL(raw, base.origin).href;
    } catch {
      return '';
    }
  }

  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' ? parsed.href : '';
  } catch {
    return '';
  }
}

/** Link for the on-page preview: a same-site path or an https URL, otherwise null. */
export function previewLink(url: string | null | undefined): { href: string; isExternal: boolean } | null {
  const raw = String(url ?? '').trim();
  if (raw.startsWith('/')) {
    const resolved = resolveReportUrl(raw, 'https://placeholder.invalid');
    return resolved ? { href: raw, isExternal: false } : null;
  }
  const absolute = resolveReportUrl(raw);
  return absolute ? { href: absolute, isExternal: true } : null;
}

/** YYYY-MM-DD for display and export, in UTC. */
export function displayDate(value: string): string {
  return /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : value;
}

export function sectionLabel(section: ReportSection): string {
  return getReportSource(section.source).label;
}

export function reportTitle(): string {
  return 'Pulse 360 Guided Report';
}

export function reportSubtitle(result: ReportResult): string {
  const { from, to, products } = result.params;
  const scope = products.length ? ` · Filtered to ${products.join(', ')}` : '';
  return `${from} to ${to} (UTC) · Generated ${result.generatedAt.slice(0, 10)}${scope}`;
}

/** Describes why a section has no table, or null when it does. */
export function sectionNote(section: ReportSection): string | null {
  if (section.state !== 'ready') return section.message;
  if (section.items.length === 0) return 'No items match this date range and filters.';
  return null;
}

export function truncationNote(section: ReportSection, shown = section.items.length): string | null {
  if (section.state !== 'ready' || shown >= section.total) return null;
  return `Showing ${shown} of ${section.total} items.`;
}

export function exportFilename(result: ReportResult, extension: string): string {
  return `pulse360-report-${result.generatedAt.slice(0, 10)}.${extension}`;
}

export function flattenItems(result: ReportResult): ReportItem[] {
  return result.sections.flatMap(section => section.items);
}
