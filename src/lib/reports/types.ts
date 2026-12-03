/**
 * Guided Report model. Every source loader normalizes into `ReportItem`, which
 * holds plain text only (never HTML), so exporters can escape once at the
 * boundary and no feed markup can reach a slide, HTML file, CSV, or Markdown.
 */

export const REPORT_SOURCE_IDS = [
  'message-center',
  'm365-updates',
  'release-plans',
  'azure-updates',
  'service-health',
  'msrc',
  'product-news',
] as const;

export type ReportSourceId = (typeof REPORT_SOURCE_IDS)[number];

export interface ReportSourceDefinition {
  id: ReportSourceId;
  label: string;
  description: string;
  /** Tenant data: loaded only when the caller passes the tenant access gate. */
  isTenantScoped: boolean;
  /** What the date range filters on, shown next to the source. */
  dateMeaning: string;
}

export const REPORT_SOURCES: ReportSourceDefinition[] = [
  {
    id: 'message-center',
    label: 'Message Center',
    description: 'Microsoft 365 Message Center posts for your tenant.',
    isTenantScoped: true,
    dateMeaning: 'Published or last updated',
  },
  {
    id: 'm365-updates',
    label: 'Microsoft 365 updates',
    description: 'Feature updates from the AI at Work roadmap.',
    isTenantScoped: false,
    dateMeaning: 'Last modified',
  },
  {
    id: 'release-plans',
    label: 'Release plans',
    description: 'Preview and general availability milestones from the AI at Work roadmap.',
    isTenantScoped: false,
    dateMeaning: 'Preview or general availability date',
  },
  {
    id: 'azure-updates',
    label: 'Azure updates',
    description: 'Azure update announcements.',
    isTenantScoped: false,
    dateMeaning: 'Last modified',
  },
  {
    id: 'service-health',
    label: 'Service Health',
    description:
      'Microsoft 365 incidents and advisories for your tenant, with post-incident reviews when published.',
    isTenantScoped: true,
    dateMeaning: 'Started or last updated',
  },
  {
    id: 'msrc',
    label: 'Security updates (MSRC)',
    description: 'Monthly Microsoft Security Response Center release notes.',
    isTenantScoped: false,
    dateMeaning: 'Release date',
  },
  {
    id: 'product-news',
    label: 'Product news',
    description: 'Posts from Microsoft product and community blogs.',
    isTenantScoped: false,
    dateMeaning: 'Published',
  },
];

export function getReportSource(id: ReportSourceId): ReportSourceDefinition {
  return REPORT_SOURCES.find(source => source.id === id) ?? REPORT_SOURCES[0];
}

export interface ReportItem {
  source: ReportSourceId;
  id: string;
  title: string;
  /** Products, services, or areas. Used for the product/area filter. */
  products: string[];
  /** ISO 8601 timestamp or YYYY-MM-DD. */
  date: string;
  /** What `date` means for this item, for example "Published". */
  dateLabel: string;
  status: string;
  /** Plain-text excerpt. */
  summary: string;
  /** Absolute https URL, or a site-relative path resolved at export time. */
  url: string;
}

/**
 * - ready: loaded (the list may legitimately be empty).
 * - sign-in-required: tenant source and the caller is not signed in.
 * - not-configured: the deployment lacks what the source needs.
 * - unavailable: the source could not be loaded right now.
 */
export type ReportSectionState = 'ready' | 'sign-in-required' | 'not-configured' | 'unavailable';

export interface ReportSection {
  source: ReportSourceId;
  state: ReportSectionState;
  message: string;
  warnings: string[];
  /** Capped list, newest first. */
  items: ReportItem[];
  /** Items matching the filters before the per-source cap. */
  total: number;
  isTruncated: boolean;
}

export interface ReportParams {
  sources: ReportSourceId[];
  /** Inclusive YYYY-MM-DD (UTC). */
  from: string;
  /** Inclusive YYYY-MM-DD (UTC). */
  to: string;
  products: string[];
}

export interface ReportResult {
  generatedAt: string;
  params: ReportParams;
  sections: ReportSection[];
  /** Product/area values available inside the date range, before the product filter. */
  facets: string[];
  totalItems: number;
}

export const REPORT_LIMITS = {
  /** Items kept per source after filtering. */
  maxItemsPerSource: 200,
  maxProductFilters: 25,
  maxProductLength: 80,
  maxFacets: 200,
  maxRangeDays: 366,
  defaultRangeDays: 30,
  maxTitleLength: 200,
  maxSummaryLength: 400,
  maxProductsPerItem: 10,
  /** PowerPoint keeps decks reviewable; CSV carries the full capped list. */
  maxPptxItemsPerSource: 48,
  sourceTimeoutMs: 20_000,
} as const;
