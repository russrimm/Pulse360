import evidenceJson from '@/data/copilot-agentic-platform/release-evidence.json';
import type {
  EnrichmentItem,
  RawCatalog,
  ReleaseReview,
  ReleaseSourceLink,
} from '@/lib/copilot-agentic-platform-types';

/**
 * Release and lifecycle evidence. The data lives in
 * src/data/copilot-agentic-platform/release-evidence.json and is refreshed by
 * scripts/update-copilot-agentic-platform-data.mjs; only the logic is hand-written here.
 */
interface ReleaseEvidence {
  releasesChecked: string;
  previewChecked: string;
  sources: Record<string, ReleaseSourceLink>;
  familyReleaseSources: Record<string, string[]>;
  productReleaseSources: Record<string, string[]>;
  reviews: Record<string, ReleaseReview>;
  enrichmentCorrections: Record<string, Partial<EnrichmentItem>>;
}

const evidence = evidenceJson as unknown as ReleaseEvidence;

export const releasesChecked = evidence.releasesChecked;
export const releaseSources = evidence.sources;
export const familyReleaseSources = evidence.familyReleaseSources;
export const productReleaseSources = evidence.productReleaseSources;
export const releaseReviews = evidence.reviews;
export const enrichmentCorrections = evidence.enrichmentCorrections;

/** Keep in sync with OFFICIAL_HOSTS in scripts/lib/copilot-agentic-platform-source.mjs (a spec checks parity). */
export const officialHosts = new Set([
  'learn.microsoft.com',
  'docs.github.com',
  'blog.github.com',
  'github.blog',
  'techcommunity.microsoft.com',
  'www.microsoft.com',
  'azure.microsoft.com',
]);

export function safeReleaseUrl(value: string | undefined | null): boolean {
  if (!value) return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === 'https:' &&
      officialHosts.has(url.hostname) &&
      !url.username &&
      !url.password &&
      !url.port
    );
  } catch {
    return false;
  }
}

export function sourcesForProduct(productId: string, familyId: string): ReleaseSourceLink[] {
  return [
    ...new Set([
      ...(productReleaseSources[productId] || []),
      ...(familyReleaseSources[familyId] || []),
    ]),
  ].map(id => releaseSources[id]);
}

/** Returns a copy of the catalog with verified or demoted lifecycle statuses applied. */
export function applyReleaseReviews(catalog: RawCatalog): RawCatalog {
  return {
    ...catalog,
    layers: catalog.layers.map(layer => ({
      ...layer,
      families: layer.families.map(family => ({
        ...family,
        products: family.products.map(product => {
          const review = releaseReviews[product.id];
          if (review?.verdict === 'verified' && review.status)
            return { ...product, status: review.status };
          if (review && product.status === 'preview')
            return { ...product, status: 'nostatus' as const };
          return product;
        }),
      })),
    })),
  };
}

/** Returns a copy of the enrichment items with the reviewed corrections merged in. */
export function applyEnrichmentCorrections(
  items: Record<string, EnrichmentItem>
): Record<string, EnrichmentItem> {
  const merged = { ...items };
  for (const [id, correction] of Object.entries(enrichmentCorrections)) {
    if (!merged[id]) throw new Error(`Unknown enrichment correction: ${id}`);
    merged[id] = { ...merged[id], ...correction };
  }
  return merged;
}

export function formatReleaseDate(value: string): string {
  if (!/^\d{4}-\d{2}(?:-\d{2})?$/.test(value)) {
    throw new Error(`Invalid release date: ${value}`);
  }
  const day = value.length === 10;
  const date = new Date(`${value}${day ? '' : '-01'}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, value.length) !== value) {
    throw new Error(`Invalid release date: ${value}`);
  }
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'long',
    ...(day ? { day: 'numeric' } : {}),
    timeZone: 'UTC',
  }).format(date);
}
