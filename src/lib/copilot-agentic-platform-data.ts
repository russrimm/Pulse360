import catalogJson from '@/data/copilot-agentic-platform/catalog.json';
import iconManifestJson from '@/data/copilot-agentic-platform/icons.json';
import {
  applyEnrichmentCorrections,
  applyReleaseReviews,
  formatReleaseDate,
  releaseReviews,
  releasesChecked,
  sourcesForProduct,
} from '@/lib/copilot-agentic-platform-releases';
import { roadmap } from '@/lib/copilot-agentic-platform-roadmap';
import type {
  CatalogFamily,
  CatalogLayer,
  CatalogProduct,
  CatalogZone,
  EnrichmentDocument,
  EnrichmentItem,
  RawCatalog,
  StatusDefinition,
  StatusId,
} from '@/lib/copilot-agentic-platform-types';

export type * from '@/lib/copilot-agentic-platform-types';

/** Canonical location of the original interactive chart. */
export const SOURCE_URL = 'https://www.russrimmerman.com/copilot-agentic-platform/';
export const SOURCE_AUTHOR = 'Russ Rimmerman';
export const SOURCE_SITE = 'russrimmerman.com';

export const PAGE_TITLE = 'Microsoft Copilot and Agentic Platform: interactive chart';
export const PAGE_DESCRIPTION =
  'Select any product on the Microsoft Copilot and Agentic Platform chart to read what it is, how it is released, and open its Microsoft Learn documentation.';

const rawCatalog = catalogJson as unknown as RawCatalog;

const DEVELOPMENT_STATUS: StatusDefinition = {
  id: 'development',
  label: 'In development',
  definition: 'Roadmap status: In development; release timing is not confirmation of rollout',
};

/** Catalog snapshot with verified lifecycle statuses applied (a copy; the JSON is never mutated). */
export const catalog: RawCatalog = applyReleaseReviews(rawCatalog);

export const statuses: StatusDefinition[] = [
  ...catalog.statuses.map(({ id, label, definition }) => ({ id, label, definition })),
  DEVELOPMENT_STATUS,
];

export const statusById = Object.fromEntries(statuses.map(status => [status.id, status])) as Record<
  StatusId,
  StatusDefinition
>;

export const STATUS_ORDER: StatusId[] = statuses.map(status => status.id);

/** Short layer names used in the jump bar and breadcrumbs. */
export const LAYER_SHORT: Record<string, string> = {
  l1: 'People',
  l2: 'Agentic work',
  l3: 'Agents',
  l4: 'Build',
  l5: 'IQ',
  l6: 'Platform',
  t1: 'Govern',
  t2: 'Protect',
  t3: 'Defend',
};

export interface IndexedProduct extends CatalogProduct {
  familyId: string;
  layerId: string;
  /** Position in reading order across the whole chart. */
  order: number;
}

export interface CatalogIndex {
  layerById: Map<string, CatalogLayer>;
  familyById: Map<string, CatalogFamily>;
  familyLayer: Map<string, CatalogLayer>;
  productById: Map<string, IndexedProduct>;
  zoneById: Map<string, CatalogZone>;
  readingOrder: IndexedProduct[];
  statusTotals: Partial<Record<StatusId, number>>;
}

export function buildIndex(source: RawCatalog = catalog): CatalogIndex {
  const layerById = new Map<string, CatalogLayer>();
  const familyById = new Map<string, CatalogFamily>();
  const familyLayer = new Map<string, CatalogLayer>();
  const productById = new Map<string, IndexedProduct>();
  const zoneById = new Map(source.zones.map(zone => [zone.id, zone]));
  const readingOrder: IndexedProduct[] = [];
  const statusTotals: Partial<Record<StatusId, number>> = {};

  for (const layer of source.layers) {
    layerById.set(layer.id, layer);
    for (const family of layer.families) {
      familyById.set(family.id, family);
      familyLayer.set(family.id, layer);
      for (const product of family.products) {
        const indexed: IndexedProduct = {
          ...product,
          familyId: family.id,
          layerId: layer.id,
          order: readingOrder.length,
        };
        productById.set(product.id, indexed);
        readingOrder.push(indexed);
        statusTotals[product.status] = (statusTotals[product.status] ?? 0) + 1;
      }
    }
  }

  return { layerById, familyById, familyLayer, productById, zoneById, readingOrder, statusTotals };
}

export const index: CatalogIndex = buildIndex();

export const totalProducts = index.readingOrder.length;

export function tally(
  products: Pick<CatalogProduct, 'status'>[]
): Partial<Record<StatusId, number>> {
  const counts: Partial<Record<StatusId, number>> = {};
  for (const product of products) counts[product.status] = (counts[product.status] ?? 0) + 1;
  return counts;
}

/** Layer-level product list in reading order. */
export function layerProducts(layer: CatalogLayer): CatalogProduct[] {
  return layer.families.flatMap(family => family.products);
}

/* ------------------------------------------------------------------ icons */

interface IconManifest {
  /** Icon ids that reuse another icon's file. */
  aliases: Record<string, string>;
  /** File extension per bundled icon, written by the refresh script. */
  files: Record<string, 'png' | 'svg'>;
}

const iconManifest = iconManifestJson as IconManifest;

/** Public path of a chart icon, or null when the id has no bundled asset. */
export function iconPath(id: string | undefined): string | null {
  if (!id) return null;
  const name = iconManifest.aliases[id] ?? id;
  const extension = Object.hasOwn(iconManifest.files, name) ? iconManifest.files[name] : null;
  return extension ? `/images/copilot-agentic-platform/${name}.${extension}` : null;
}

/* ------------------------------------------------------------- enrichment */

/**
 * The descriptions and Learn links are large, so they are loaded on demand in a
 * separate chunk instead of shipping with the chart itself.
 */
export function buildEnrichmentDocument(raw: EnrichmentDocument): EnrichmentDocument {
  return { generated: raw.generated, items: applyEnrichmentCorrections(raw.items) };
}

export async function loadEnrichment(): Promise<EnrichmentDocument> {
  const mod = await import('@/data/copilot-agentic-platform/enrichment.json');
  return buildEnrichmentDocument(mod.default as unknown as EnrichmentDocument);
}

/* ----------------------------------------------------------------- search */

export interface ChartFilters {
  query: string;
  statuses: ReadonlySet<StatusId>;
}

export function tokenize(query: string): string[] {
  return query.trim().toLowerCase().split(/\s+/).filter(Boolean);
}

export function isFiltering(filters: ChartFilters): boolean {
  return tokenize(filters.query).length > 0 || filters.statuses.size > 0;
}

function searchText(
  product: IndexedProduct,
  enrichment: Record<string, EnrichmentItem> | null,
  source: CatalogIndex
): string {
  const family = source.familyById.get(product.familyId);
  const layer = source.layerById.get(product.layerId);
  const item = enrichment?.[product.id];
  return [
    product.name,
    family?.name ?? '',
    layer?.name ?? '',
    item?.summary ?? '',
    ...(item?.highlights ?? []),
  ]
    .join(' ')
    .toLowerCase();
}

/** Ids of the products that match the status filter and every search token. */
export function matchingProductIds(
  filters: ChartFilters,
  enrichment: Record<string, EnrichmentItem> | null,
  source: CatalogIndex = index
): Set<string> {
  const tokens = tokenize(filters.query);
  const hits = new Set<string>();
  for (const product of source.readingOrder) {
    const statusOk = filters.statuses.size === 0 || filters.statuses.has(product.status);
    if (!statusOk) continue;
    if (tokens.length === 0) {
      hits.add(product.id);
      continue;
    }
    const haystack = searchText(product, enrichment, source);
    if (tokens.every(token => haystack.includes(token))) hits.add(product.id);
  }
  return hits;
}

/* ------------------------------------------------------------- provenance */

export interface Coverage {
  verified: number;
  mixed: number;
  unresolved: number;
  unprocessed: number;
  sourceMapped: number;
  previewsAccounted: number;
  previewsOriginal: number;
}

export function computeCoverage(source: CatalogIndex = index): Coverage {
  const verdict = (id: string) => releaseReviews[id]?.verdict;
  const products = source.readingOrder;
  const verified = products.filter(p => verdict(p.id) === 'verified').length;
  const mixed = products.filter(p => verdict(p.id) === 'mixed').length;
  const unresolved = products.filter(p => verdict(p.id) === 'unresolved').length;
  const originalPreviews = rawCatalog.layers.flatMap(layer =>
    layer.families.flatMap(family =>
      family.products.filter(p => p.status === 'preview').map(p => p.id)
    )
  );
  return {
    verified,
    mixed,
    unresolved,
    unprocessed: products.length - verified - mixed - unresolved,
    sourceMapped: products.filter(p => sourcesForProduct(p.id, p.familyId).length > 0).length,
    previewsAccounted: originalPreviews.filter(id => releaseReviews[id]).length,
    previewsOriginal: originalPreviews.length,
  };
}

export const provenance = {
  asOf: catalog.meta.asOf,
  releasesChecked: formatReleaseDate(releasesChecked),
  roadmapChecked: formatReleaseDate(roadmap.checked),
  roadmapFeedUrl: roadmap.source,
};

export const catalogSourceNote = `Source: Microsoft Copilot and Agentic Platform Catalog snapshot (${catalog.meta.asOf}), with scoped official release evidence. Lifecycle review is partial; unreviewed labels are retained, not certified.`;

export const readingTips: string[] = [
  'Each box is one product or capability from the catalog snapshot. Lifecycle review is partial; see Details for evidence and coverage.',
  ...catalog.meta.readingTips.slice(1),
];
