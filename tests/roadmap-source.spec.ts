import { expect, test } from '@playwright/test';
import type { M365Update } from '../src/lib/types';
import {
  RELEASE_PLANNER_RETIRED_NOTE,
  ROADMAP_UNAVAILABLE_MESSAGE,
  formatFetchedAt,
  roadmapItemUrl,
  selectProductUpdates,
  toRoadmapProductNews,
} from '../src/lib/roadmap-source';

function makeUpdate(overrides: Partial<M365Update>): M365Update {
  return {
    id: '1',
    title: 'Sample',
    content: 'Sample content',
    product: 'Microsoft Copilot Studio',
    status: 'In development',
    published: '2026-10-01T00:00:00Z',
    lastUpdated: '2026-10-02T00:00:00Z',
    tags: [],
    service: ['Microsoft Copilot Studio'],
    generalAvailabilityDate: '',
    previewAvailabilityDate: '',
    cloudInstances: [],
    platforms: [],
    releaseRings: [],
    ...overrides,
  };
}

test.describe('AI at Work roadmap source helpers', () => {
  test('selects only matching products, newest change first', () => {
    const updates = [
      makeUpdate({ id: 'old', lastUpdated: '2026-09-01T00:00:00Z' }),
      makeUpdate({ id: 'other', service: ['Microsoft Teams'] }),
      makeUpdate({ id: 'new', lastUpdated: '2026-11-01T00:00:00Z' }),
    ];
    expect(selectProductUpdates(updates, /copilot studio/i).map(u => u.id)).toEqual(['new', 'old']);
    expect(selectProductUpdates([], /copilot studio/i)).toEqual([]);
  });

  test('maps a roadmap item to a product news card linked to the roadmap', () => {
    const news = toRoadmapProductNews(
      makeUpdate({
        id: '580866',
        title: 'Run Python code',
        previewAvailabilityDate: '2026-11',
        generalAvailabilityDate: '2027-01',
      })
    );
    expect(news.link).toBe('https://www.microsoft.com/microsoft-365/roadmap?id=580866');
    expect(news.link).not.toContain('releaseplans.microsoft.com');
    expect(news.description).toContain('Public Preview: 2026-11');
    expect(news.description).toContain('General Availability: 2027-01');
    expect(news.publishDate).toBe('2026-10-02T00:00:00Z');
    expect(roadmapItemUrl('a b')).toContain('id=a%20b');
  });

  test('omits phase lines that the roadmap does not provide', () => {
    const news = toRoadmapProductNews(makeUpdate({ status: '' }));
    expect(news.description).toBe('Sample content');
    expect(news.categories).toEqual(['Roadmap']);
  });

  test('formats the fetch time in UTC and stays empty without one', () => {
    expect(formatFetchedAt(Date.UTC(2026, 11, 3, 7, 8))).toBe('Dec 3, 2026, 7:08 AM UTC');
    expect(formatFetchedAt(null)).toBe('');
    expect(formatFetchedAt(Number.NaN)).toBe('');
  });

  test('retired-source copy names the retired host and the replacement', () => {
    expect(RELEASE_PLANNER_RETIRED_NOTE).toContain('releaseplans.microsoft.com');
    expect(RELEASE_PLANNER_RETIRED_NOTE).toContain('AI at Work roadmap');
    expect(ROADMAP_UNAVAILABLE_MESSAGE).toContain('no fallback source');
  });
});
