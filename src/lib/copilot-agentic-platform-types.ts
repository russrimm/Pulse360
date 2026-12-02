/** Shared types for the Microsoft Copilot and Agentic Platform chart. */

export type StatusId =
  'ga' | 'available' | 'rolling' | 'frontier' | 'preview' | 'development' | 'nostatus' | 'retiring';

export interface StatusDefinition {
  id: StatusId;
  label: string;
  definition: string;
}

export interface CatalogProduct {
  id: string;
  name: string;
  status: StatusId;
  hero?: boolean;
  icon?: string;
}

export interface CatalogFamily {
  id: string;
  name: string;
  subtitle: string;
  icons: string[];
  /** Layout weight: how many card columns the family prefers. */
  cols: number;
  root?: boolean;
  products: CatalogProduct[];
}

export type LayerKind = 'layer' | 'rail';

export interface CatalogLayer {
  id: string;
  zone: string;
  kind: LayerKind;
  kicker: string;
  name: string;
  tagline?: string;
  description: string;
  count: number;
  icon: string;
  families: CatalogFamily[];
}

export interface CatalogZone {
  id: string;
  name: string;
  layers: string[];
}

export interface CatalogMeta {
  titleLead: string;
  titleAccent: string;
  subtitle: string;
  total: number;
  asOf: string;
  readSubtitle: string;
  source: string;
  sourceNote: string;
  buildStrip: [string, string, string];
  gutters: { context: string; platform: string };
  banner: string;
  readingTips: string[];
}

export interface RawCatalog {
  meta: CatalogMeta;
  statuses: Array<StatusDefinition & { color: string }>;
  zones: CatalogZone[];
  layers: CatalogLayer[];
}

export type LearnMatch = 'dedicated' | 'related' | 'hub';

export interface LabeledLink {
  label: string;
  url: string;
}

export interface EnrichmentItem {
  summary?: string;
  highlights?: string[];
  learn?: { url: string; title: string; match: LearnMatch };
  also?: LabeledLink[];
  note?: string;
  alm?: string;
}

export interface EnrichmentDocument {
  generated: string;
  items: Record<string, EnrichmentItem>;
}

export type ReleaseVerdict = 'verified' | 'mixed' | 'unresolved';

export interface ReleaseChange {
  published: string;
  title: string;
  url: string;
  summary: string;
}

export interface ReleaseSourceLink {
  title: string;
  url: string;
  scope?: string;
}

export interface ReleaseReview {
  verdict: ReleaseVerdict;
  status?: StatusId;
  title: string;
  url: string;
  scope: string;
  /** ISO date or month (YYYY-MM or YYYY-MM-DD). */
  published?: string;
  modified?: string;
  checked: string;
  also?: ReleaseSourceLink[];
  changes?: ReleaseChange[];
}

export interface RoadmapRecord {
  title: string;
  status: string;
  preview?: string;
  ga?: string;
  modified: string;
  clouds: string;
  platforms: string;
}

export interface RoadmapMapping {
  records: string[];
  statusRecord?: string;
  note: string;
}
