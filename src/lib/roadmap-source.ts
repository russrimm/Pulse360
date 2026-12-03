import type { M365Update, ProductNews } from './types';

/**
 * Shared facts and helpers for the AI at Work roadmap data source
 * (Release Communications API). Release Planner (releaseplans.microsoft.com) was
 * retired and every path now redirects to this roadmap, so this is the single
 * live source for Microsoft 365, Copilot, Dynamics 365, and Power Platform plans.
 */
export const ROADMAP_SOURCE_LABEL = 'AI at Work roadmap (Release Communications API)';
export const ROADMAP_URL = 'https://www.microsoft.com/microsoft-365/roadmap';

export const RELEASE_PLANNER_RETIRED_NOTE =
  'Release Planner (releaseplans.microsoft.com) was retired on November 15, 2026 (Message Center MC1461529). Dynamics 365, Power Platform, and Dataverse plans now live on the AI at Work roadmap.';

export const ROADMAP_UNAVAILABLE_MESSAGE =
  'The AI at Work roadmap returned no data. Release Planner is retired, so there is no fallback source. Check the roadmap directly or try again in a few minutes.';

export function roadmapItemUrl(id: string): string {
  return `${ROADMAP_URL}?id=${encodeURIComponent(id)}`;
}

/** Updates whose product list matches the pattern, newest change first. */
export function selectProductUpdates(updates: M365Update[], productPattern: RegExp): M365Update[] {
  return updates
    .filter(update => update.service.some(product => productPattern.test(product)))
    .toSorted((a, b) => Date.parse(b.lastUpdated) - Date.parse(a.lastUpdated));
}

export function toRoadmapProductNews(update: M365Update): ProductNews {
  const phases = [
    update.status ? `Status: ${update.status}` : '',
    update.previewAvailabilityDate ? `Public Preview: ${update.previewAvailabilityDate}` : '',
    update.generalAvailabilityDate ? `General Availability: ${update.generalAvailabilityDate}` : '',
  ].filter(Boolean);

  return {
    id: `roadmap-${update.id}`,
    title: update.title,
    description: [update.content, ...phases].filter(Boolean).join('\n'),
    link: roadmapItemUrl(update.id),
    publishDate: update.lastUpdated || update.published || '',
    author: '',
    categories: ['Roadmap', update.status].filter(Boolean),
  };
}

/** Deterministic (UTC) label for when a data source was last fetched. */
export function formatFetchedAt(fetchedAt: number | null | undefined): string {
  if (!fetchedAt || !Number.isFinite(fetchedAt)) return '';
  return `${new Date(fetchedAt).toLocaleString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })} UTC`;
}
