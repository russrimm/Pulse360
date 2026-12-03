/**
 * Parse, validate, and serialize the wizard state. The URL is the source of
 * truth: `?sources=a,b&from=YYYY-MM-DD&to=YYYY-MM-DD&product=X&product=Y`, so a
 * report can be shared or bookmarked and the same parser guards the export API.
 */

import { addDays, DAY_MS, parseIsoDate, toIsoDate, type DateWindow } from '../briefing/week';
import {
  REPORT_LIMITS,
  REPORT_SOURCE_IDS,
  type ReportParams,
  type ReportSourceId,
} from './types';

type RawParams = URLSearchParams | Record<string, string | string[] | undefined>;

export interface ParsedReportParams {
  params: ReportParams;
  /** Human-readable problems found in the input; the params are already corrected. */
  issues: string[];
  /** True when the input named a date range itself instead of using the default. */
  hasExplicitRange: boolean;
}

function readAll(raw: RawParams, name: string): string[] {
  if (raw instanceof URLSearchParams) return raw.getAll(name);
  const value = raw[name];
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

function isSourceId(value: string): value is ReportSourceId {
  return (REPORT_SOURCE_IDS as readonly string[]).includes(value);
}

export function defaultReportRange(now: Date): { from: string; to: string } {
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return {
    from: toIsoDate(addDays(today, -REPORT_LIMITS.defaultRangeDays)),
    to: toIsoDate(today),
  };
}

export function parseReportParams(raw: RawParams, now: Date = new Date()): ParsedReportParams {
  const issues: string[] = [];

  const sources: ReportSourceId[] = [];
  const unknown: string[] = [];
  for (const value of readAll(raw, 'sources').flatMap(entry => entry.split(','))) {
    const id = value.trim();
    if (!id) continue;
    if (!isSourceId(id)) unknown.push(id.slice(0, 40));
    else if (!sources.includes(id)) sources.push(id);
  }
  if (unknown.length) issues.push(`Unknown sources were ignored: ${unknown.join(', ')}.`);
  // Keep a stable order regardless of how the URL listed them.
  sources.sort((a, b) => REPORT_SOURCE_IDS.indexOf(a) - REPORT_SOURCE_IDS.indexOf(b));

  const defaults = defaultReportRange(now);
  const rawFrom = readAll(raw, 'from')[0]?.trim() ?? '';
  const rawTo = readAll(raw, 'to')[0]?.trim() ?? '';
  const hasExplicitRange = Boolean(rawFrom || rawTo);

  let from = defaults.from;
  let to = defaults.to;
  if (hasExplicitRange) {
    const parsedFrom = rawFrom ? parseIsoDate(rawFrom) : null;
    const parsedTo = rawTo ? parseIsoDate(rawTo) : null;
    if ((rawFrom && !parsedFrom) || (rawTo && !parsedTo)) {
      issues.push('Dates must be real calendar dates in YYYY-MM-DD form; the default range is used.');
    } else {
      const start = parsedFrom ?? parseIsoDate(defaults.from)!;
      const end = parsedTo ?? parseIsoDate(defaults.to)!;
      if (start.getTime() > end.getTime()) {
        issues.push('The start date is after the end date; the default range is used.');
      } else if ((end.getTime() - start.getTime()) / DAY_MS >= REPORT_LIMITS.maxRangeDays) {
        issues.push(
          `The date range is limited to ${REPORT_LIMITS.maxRangeDays} days; the default range is used.`
        );
      } else {
        from = toIsoDate(start);
        to = toIsoDate(end);
      }
    }
  }

  const products: string[] = [];
  const seen = new Set<string>();
  for (const value of readAll(raw, 'product')) {
    const product = value.replace(/\s+/g, ' ').trim().slice(0, REPORT_LIMITS.maxProductLength);
    const key = product.toLowerCase();
    if (!product || seen.has(key)) continue;
    seen.add(key);
    products.push(product);
  }
  if (products.length > REPORT_LIMITS.maxProductFilters) {
    issues.push(`Only the first ${REPORT_LIMITS.maxProductFilters} product filters are used.`);
    products.length = REPORT_LIMITS.maxProductFilters;
  }

  return { params: { sources, from, to, products }, issues, hasExplicitRange };
}

/** The date range as a [start, end) UTC window covering both inclusive days. */
export function reportWindow(params: Pick<ReportParams, 'from' | 'to'>): DateWindow {
  const start = parseIsoDate(params.from) ?? new Date(0);
  const end = addDays(parseIsoDate(params.to) ?? start, 1);
  return { start, end };
}

/** Query string for the wizard and export links, in a stable key order. */
export function serializeReportParams(
  params: ReportParams,
  extra: Record<string, string> = {}
): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(extra)) query.set(key, value);
  if (params.sources.length) query.set('sources', params.sources.join(','));
  query.set('from', params.from);
  query.set('to', params.to);
  for (const product of params.products) query.append('product', product);
  return query.toString();
}

export interface RangePreset {
  id: string;
  label: string;
  from: string;
  to: string;
}

/** Quick ranges; the forward-looking ones suit release plans. */
export function buildRangePresets(now: Date): RangePreset[] {
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const back = (days: number) => ({ from: toIsoDate(addDays(today, -days)), to: toIsoDate(today) });
  const forward = (days: number) => ({ from: toIsoDate(today), to: toIsoDate(addDays(today, days)) });
  return [
    { id: 'last-7', label: 'Last 7 days', ...back(7) },
    { id: 'last-30', label: 'Last 30 days', ...back(30) },
    { id: 'last-90', label: 'Last 90 days', ...back(90) },
    { id: 'next-30', label: 'Next 30 days', ...forward(30) },
    { id: 'next-90', label: 'Next 90 days', ...forward(90) },
  ];
}
