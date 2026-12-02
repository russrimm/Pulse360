/**
 * tests/copilot-agentic-platform.spec.ts
 *
 * Data integrity for the Copilot and Agentic Platform chart (catalog, enrichment,
 * release evidence, roadmap mapping), the filter logic, and the route boundary.
 *
 * Run: pnpm exec playwright test tests/copilot-agentic-platform.spec.ts --project=chromium
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

import {
  buildEnrichmentDocument,
  catalog,
  computeCoverage,
  iconPath,
  index,
  matchingProductIds,
  statusById,
  statuses,
  totalProducts,
  type EnrichmentDocument,
  type StatusId,
} from '../src/lib/copilot-agentic-platform-data';
import {
  formatReleaseDate,
  releaseReviews,
  safeReleaseUrl,
} from '../src/lib/copilot-agentic-platform-releases';
import {
  formatRoadmapMonth,
  roadmap,
  roadmapUrl,
} from '../src/lib/copilot-agentic-platform-roadmap';
import sitemap from '../src/app/sitemap';

test.describe('catalog data', () => {
  test('ids are unique and every layer count matches its products', () => {
    const ids = [
      ...catalog.layers.map(layer => layer.id),
      ...catalog.layers.flatMap(layer => layer.families.map(family => family.id)),
      ...index.readingOrder.map(product => product.id),
    ];
    expect(new Set(ids).size).toBe(ids.length);

    for (const layer of catalog.layers) {
      const products = layer.families.flatMap(family => family.products);
      expect(products.length, layer.id).toBe(layer.count);
    }
    expect(totalProducts).toBe(catalog.meta.total);
    expect(index.readingOrder.map(product => product.order)).toEqual(
      index.readingOrder.map((_, position) => position)
    );
  });

  test('zones reference real layers and cover each layer once', () => {
    const zoned = catalog.zones.flatMap(zone => zone.layers);
    expect(new Set(zoned).size).toBe(zoned.length);
    expect([...zoned].sort()).toEqual(catalog.layers.map(layer => layer.id).sort());
  });

  test('every product status is a defined status', () => {
    for (const product of index.readingOrder) {
      expect(statusById[product.status], product.id).toBeDefined();
    }
    expect(statuses.map(status => status.id)).toContain('development');
  });

  test('every icon id resolves to a bundled asset', () => {
    const ids = new Set<string>();
    for (const layer of catalog.layers) {
      ids.add(layer.icon);
      for (const family of layer.families) {
        family.icons.forEach(icon => ids.add(icon));
        family.products.forEach(product => product.icon && ids.add(product.icon));
      }
    }
    for (const id of ids) {
      const src = iconPath(id);
      expect(src, id).not.toBeNull();
      expect(existsSync(path.join(process.cwd(), 'public', src as string)), id).toBe(true);
    }
    expect(iconPath('../secrets')).toBeNull();
    expect(iconPath(undefined)).toBeNull();
  });
});

test.describe('enrichment and release evidence', () => {
  test('descriptions only describe known entries and use official https links', () => {
    const raw = JSON.parse(
      readFileSync(
        path.join(process.cwd(), 'src', 'data', 'copilot-agentic-platform', 'enrichment.json'),
        'utf8'
      )
    ) as EnrichmentDocument;
    const { items, generated } = buildEnrichmentDocument(raw);
    expect(generated).toBeTruthy();
    expect(items['p-microsoft-copilot-harness'].summary).not.toBe(
      raw.items['p-microsoft-copilot-harness'].summary
    );

    const known = new Set([
      ...catalog.layers.map(layer => layer.id),
      ...catalog.layers.flatMap(layer => layer.families.map(family => family.id)),
      ...index.readingOrder.map(product => product.id),
    ]);
    for (const [id, item] of Object.entries(items)) {
      expect(known.has(id), id).toBe(true);
      if (item.learn) expect(safeReleaseUrl(item.learn.url), `${id} learn`).toBe(true);
      for (const link of item.also ?? []) expect(safeReleaseUrl(link.url), `${id} also`).toBe(true);
    }
  });

  test('release reviews and roadmap mappings point at real products with safe links', () => {
    for (const [id, review] of Object.entries(releaseReviews)) {
      expect(index.productById.has(id), id).toBe(true);
      expect(safeReleaseUrl(review.url), `${id} url`).toBe(true);
      for (const source of review.also ?? []) {
        expect(safeReleaseUrl(source.url), `${id} also`).toBe(true);
      }
      for (const change of review.changes ?? []) {
        expect(safeReleaseUrl(change.url), `${id} change`).toBe(true);
      }
    }
    for (const [id, mapping] of Object.entries(roadmap.items)) {
      expect(index.productById.has(id), id).toBe(true);
      for (const recordId of mapping.records) {
        expect(roadmap.records[recordId], `${id} -> ${recordId}`).toBeDefined();
      }
    }
  });

  test('verified reviews set the displayed status and unconfirmed ones never stay Preview', () => {
    for (const product of index.readingOrder) {
      const review = releaseReviews[product.id];
      if (review?.verdict === 'verified' && review.status) {
        expect(product.status, product.id).toBe(review.status);
      } else if (review) {
        expect(product.status, product.id).not.toBe('preview');
      }
    }
    const coverage = computeCoverage();
    expect(coverage.verified + coverage.mixed + coverage.unresolved + coverage.unprocessed).toBe(
      totalProducts
    );
  });

  test('link and date helpers reject untrusted input', () => {
    expect(safeReleaseUrl('https://learn.microsoft.com/en-us/copilot/')).toBe(true);
    for (const bad of [
      'http://learn.microsoft.com/en-us/copilot/',
      'https://evil.example/learn.microsoft.com',
      'https://user:pass@learn.microsoft.com/',
      'https://learn.microsoft.com:8443/',
      'javascript:alert(1)',
      'not a url',
      '',
      undefined,
    ]) {
      expect(safeReleaseUrl(bad), String(bad)).toBe(false);
    }

    expect(formatReleaseDate('2026-12-02')).toBe('December 2, 2026');
    expect(formatReleaseDate('2026-12')).toBe('December 2026');
    expect(() => formatReleaseDate('2026-02-31')).toThrow();
    expect(formatRoadmapMonth('2026-11')).toBe('November 2026');
    expect(() => formatRoadmapMonth('2026-13')).toThrow();
    expect(roadmapUrl('499153')).toBe('https://www.microsoft.com/microsoft-365/roadmap?id=499153');
    expect(() => roadmapUrl('1/../2')).toThrow();
  });
});

test.describe('filtering', () => {
  const none = new Set<StatusId>();

  test('no filters matches everything', () => {
    expect(matchingProductIds({ query: '', statuses: none }, null).size).toBe(totalProducts);
  });

  test('search tokens are case-insensitive and all must match', () => {
    const mcp = matchingProductIds({ query: 'MCP', statuses: none }, null);
    expect(mcp.size).toBeGreaterThan(0);
    expect(mcp.size).toBeLessThan(totalProducts);
    expect(mcp.has('p-dataverse-mcp-server')).toBe(true);

    const narrowed = matchingProductIds({ query: 'mcp  dataverse', statuses: none }, null);
    expect([...narrowed].every(id => mcp.has(id))).toBe(true);
    expect(narrowed.size).toBeLessThan(mcp.size);
    expect(matchingProductIds({ query: 'zzzz-no-such-product', statuses: none }, null).size).toBe(
      0
    );
  });

  test('status filters combine with search', () => {
    const retiring = matchingProductIds(
      { query: '', statuses: new Set<StatusId>(['retiring']) },
      null
    );
    expect(retiring.size).toBe(index.statusTotals.retiring);
    for (const id of retiring) expect(index.productById.get(id)?.status).toBe('retiring');

    const both = matchingProductIds(
      { query: 'copilot', statuses: new Set<StatusId>(['retiring', 'frontier']) },
      null
    );
    for (const id of both) {
      expect(['retiring', 'frontier']).toContain(index.productById.get(id)?.status);
    }
  });
});

test.describe('route boundary', () => {
  test('serves the chart page with metadata, canonical link and attribution', async ({
    request,
  }) => {
    const response = await request.get('/copilot-agentic-platform');
    expect(response.status()).toBe(200);
    const html = await response.text();
    expect(html).toContain('Microsoft Copilot and Agentic Platform');
    expect(html).toContain(
      '<link rel="canonical" href="https://www.mspulse360.app/copilot-agentic-platform"'
    );
    expect(html).toContain('https://www.russrimmerman.com/copilot-agentic-platform/');
    expect(html).toContain('Source and attribution');
  });

  test('unknown child paths are not routed', async ({ request }) => {
    const response = await request.get('/copilot-agentic-platform/unknown');
    expect(response.status()).toBe(404);
  });

  test('is listed in the sitemap', () => {
    const urls = sitemap().map(entry => entry.url);
    expect(urls).toContain('https://www.mspulse360.app/copilot-agentic-platform');
  });
});
