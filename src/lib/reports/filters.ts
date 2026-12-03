/**
 * Pure filtering, sanitizing, and capping for report items.
 */

import { isInWindow, parseIsoDate, toIsoDate, type DateWindow } from '../briefing/week';
import { REPORT_LIMITS, type ReportItem, type ReportParams } from './types';

const CONTROL_CHARACTERS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\uFFFE\uFFFF]/g;

/** Remove control characters, collapse whitespace, and truncate on a word boundary when possible. */
export function cleanText(value: unknown, maxLength: number): string {
  const text = String(value ?? '')
    .replace(CONTROL_CHARACTERS, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= maxLength) return text;
  const cut = text.slice(0, maxLength - 1);
  const wordBoundary = cut.lastIndexOf(' ');
  return `${(wordBoundary > maxLength * 0.6 ? cut.slice(0, wordBoundary) : cut).trimEnd()}…`;
}

/**
 * Normalizes one loader-produced item defensively. Loaders already strip HTML;
 * this guarantees the invariants exporters rely on (plain, bounded text and a
 * non-empty valid date) no matter what a loader returned.
 */
export function normalizeItem(item: ReportItem): ReportItem | null {
  const title = cleanText(item.title, REPORT_LIMITS.maxTitleLength);
  const date = normalizeDate(item.date);
  if (!title || !date) return null;

  const seen = new Set<string>();
  const products: string[] = [];
  for (const product of item.products ?? []) {
    const value = cleanText(product, REPORT_LIMITS.maxProductLength);
    const key = value.toLowerCase();
    if (!value || seen.has(key)) continue;
    seen.add(key);
    products.push(value);
    if (products.length >= REPORT_LIMITS.maxProductsPerItem) break;
  }

  return {
    source: item.source,
    id: cleanText(item.id, 120),
    title,
    products,
    date,
    dateLabel: cleanText(item.dateLabel, 40),
    status: cleanText(item.status, 120),
    summary: cleanText(item.summary, REPORT_LIMITS.maxSummaryLength),
    url: String(item.url ?? '').trim().slice(0, 600),
  };
}

/** Accepts ISO timestamps, YYYY-MM-DD, and YYYY-MM; returns an ISO string or '' when invalid. */
export function normalizeDate(value: unknown): string {
  const text = String(value ?? '').trim();
  if (!text) return '';
  const day = parseIsoDate(text.slice(0, 10));
  if (day && /^\d{4}-\d{2}-\d{2}$/.test(text)) return toIsoDate(day);
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString();
}

/** First candidate inside the window, otherwise the first valid one. */
export function pickDateInWindow<T extends { date: string }>(
  candidates: (T | null)[],
  window: DateWindow
): T | null {
  const valid = candidates.filter((candidate): candidate is T => Boolean(candidate));
  return valid.find(candidate => isInWindow(candidate.date, window)) ?? valid[0] ?? null;
}

export function isItemInWindow(item: ReportItem, window: DateWindow): boolean {
  return isInWindow(item.date, window);
}

export function matchesProducts(item: ReportItem, products: string[]): boolean {
  if (products.length === 0) return true;
  const wanted = new Set(products.map(product => product.toLowerCase()));
  return item.products.some(product => wanted.has(product.toLowerCase()));
}

export function compareItems(a: ReportItem, b: ReportItem): number {
  return (
    Date.parse(b.date) - Date.parse(a.date) ||
    a.title.localeCompare(b.title, 'en-US') ||
    a.id.localeCompare(b.id, 'en-US')
  );
}

/** Sorted, case-insensitively de-duplicated product/area values, capped. */
export function collectFacets(items: ReportItem[]): string[] {
  const byKey = new Map<string, string>();
  for (const item of items) {
    for (const product of item.products) {
      const key = product.toLowerCase();
      if (!byKey.has(key)) byKey.set(key, product);
    }
  }
  return [...byKey.values()]
    .sort((a, b) => a.localeCompare(b, 'en-US', { sensitivity: 'base' }))
    .slice(0, REPORT_LIMITS.maxFacets);
}

export interface FilteredItems {
  /** In range, before the product filter. */
  inRange: ReportItem[];
  /** In range and matching the product filter, sorted, uncapped. */
  matching: ReportItem[];
}

export function filterItems(
  items: ReportItem[],
  params: Pick<ReportParams, 'products'>,
  window: DateWindow
): FilteredItems {
  const inRange = items.filter(item => isItemInWindow(item, window));
  const matching = inRange.filter(item => matchesProducts(item, params.products)).sort(compareItems);
  return { inRange, matching };
}

export function capItems(items: ReportItem[]): { items: ReportItem[]; isTruncated: boolean } {
  const isTruncated = items.length > REPORT_LIMITS.maxItemsPerSource;
  return { items: isTruncated ? items.slice(0, REPORT_LIMITS.maxItemsPerSource) : items, isTruncated };
}
