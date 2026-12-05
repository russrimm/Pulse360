/**
 * tests/copilot-agentic-platform-refresh.spec.ts
 *
 * Parser, sandbox and validator behind scripts/update-copilot-agentic-platform-data.mjs, using a
 * small synthetic fixture (no network), plus checks that the committed data passes the same rules.
 *
 * Run: pnpm exec playwright test tests/copilot-agentic-platform-refresh.spec.ts --project=chromium
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

import {
  OFFICIAL_HOSTS,
  SourceError,
  buildDataset,
  decodeIcons,
  evaluateModule,
  extractPage,
  findPreviewAuditUrl,
  isOfficialUrl,
  validateDataset,
} from '../scripts/lib/copilot-agentic-platform-source.mjs';
import { officialHosts, safeReleaseUrl } from '../src/lib/copilot-agentic-platform-releases';

const dataDir = path.join(process.cwd(), 'src', 'data', 'copilot-agentic-platform');
const readData = (name: string) =>
  JSON.parse(readFileSync(path.join(dataDir, name), 'utf8')) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const PNG_BASE64 = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from('fixture'),
]).toString('base64');
const SVG_ICON = `data:image/svg+xml;utf8,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1 1'><path d='M0 0h1v1z'/></svg>")}`;

function makeCatalog(productCount = 6) {
  const product = (n: number) => ({ id: `p-${n}`, name: `Product ${n}`, status: 'ga' });
  const half = Math.ceil(productCount / 2);
  const family = (id: string, products: ReturnType<typeof product>[]) => ({
    id,
    name: id,
    subtitle: '',
    icons: ['copilot'],
    cols: 2,
    products,
  });
  const layer = (id: string, zone: string, products: ReturnType<typeof product>[]) => ({
    id,
    zone,
    kind: 'layer',
    kicker: `Layer ${id}`,
    name: `Layer ${id}`,
    description: 'A layer.',
    count: 999,
    icon: 'layer-x',
    families: [family(`f-${id}`, products)],
  });
  const all = Array.from({ length: productCount }, (_, i) => product(i + 1));
  return {
    meta: {
      titleLead: 'Lead',
      titleAccent: 'Accent',
      subtitle: 'Sub',
      total: 295,
      asOf: '1 January 2027',
      readSubtitle: 'Read',
      source: 'Source',
      sourceNote: 'Note',
      buildStrip: ['a', 'b', 'c'],
      gutters: { context: 'c', platform: 'p' },
      banner: 'Banner',
      readingTips: ['one', 'two'],
    },
    statuses: [
      { id: 'ga', label: 'Generally available', color: '#107C10', definition: 'GA' },
      { id: 'preview', label: 'Preview', color: '#FFB900', definition: 'Preview' },
    ],
    zones: [{ id: 'z', name: 'Zone', layers: ['a', 'b'] }],
    layers: [layer('a', 'z', all.slice(0, half)), layer('b', 'z', all.slice(half))],
  };
}

const learn = {
  url: 'https://learn.microsoft.com/en-us/copilot/',
  title: 'Copilot',
  match: 'dedicated',
};

function makeEnrichment() {
  return {
    generated: 'January 1, 2027',
    items: {
      'p-1': { summary: 'One.', learn },
      'p-2': { summary: 'Two.' },
      'p-3': { summary: 'Three.' },
    },
  };
}

const PREVIEW_AUDIT_JS = `
export const previewChecked = "2027-01-02";
const doc = (path) => ({ title: "Doc", url: "https://learn.microsoft.com/en-us/" + path, checked: previewChecked, verdict: "verified", status: "preview", scope: "Scope" });
export const previewReviews = { "p-2": doc("copilot/") };
export const enrichmentCorrections = { "p-1": { note: "Corrected." } };
`;

const RELEASES_JS = `
import { enrichmentCorrections, previewReviews } from "./preview-audit.js";
export const releasesChecked = "2027-01-02";
export const releaseSources = { m365: { title: "Notes", url: "https://learn.microsoft.com/en-us/microsoft-365/copilot/release-notes", scope: "Scope" } };
export const familyReleaseSources = { "f-a": ["m365"] };
export const productReleaseSources = {};
export const releaseReviews = { ...previewReviews };
`;

const ROADMAP_JS = `
export const roadmap = {
  checked: "2027-01-01",
  source: "https://www.microsoft.com/releasecommunications/api/v2/m365/rss",
  records: { 100: { title: "Record", status: "Launched", ga: "2026-12", modified: "2026-12-01", clouds: "Worldwide", platforms: "Web" } },
  items: { "p-3": { records: ["100"], note: "Note." } },
};
export function roadmapUrl(id) { return "https://www.microsoft.com/microsoft-365/roadmap?id=" + id; }
`;

function makePage(overrides: Record<string, unknown> = {}) {
  const blocks = {
    'catalog-data': makeCatalog(),
    'enrichment-data': makeEnrichment(),
    'icon-data': {
      copilot: `data:image/png;base64,${PNG_BASE64}`,
      'layer-x': SVG_ICON,
      'hero-x': '@copilot',
    },
    ...overrides,
  };
  const scripts = Object.entries(blocks)
    .map(
      ([id, value]) =>
        `<script type="application/json" id="${id}">${JSON.stringify(value)}</script>`
    )
    .join('\n');
  return `<html><body>${scripts}<script type="module">
import { a } from '/copilot-agentic-platform/releases.js';
import { b } from '/copilot-agentic-platform/roadmap.js';
</script></body></html>`;
}

const modules = {
  previewAuditCode: PREVIEW_AUDIT_JS,
  releasesCode: RELEASES_JS,
  roadmapCode: ROADMAP_JS,
};
const relaxed = { minProducts: 3 };

function build(page = makePage(), options: Record<string, unknown> = relaxed, mods = modules) {
  return buildDataset({ page: extractPage(page), modules: mods, ...options });
}

test.describe('success path', () => {
  test('builds validated, normalized, deterministic output', () => {
    const first = build();
    expect(first.summary).toMatchObject({ products: 6, layers: 2, snapshotDate: '1 January 2027' });

    const catalog = JSON.parse(first.files['catalog.json']);
    expect(catalog.meta.total).toBe(6);
    expect(catalog.layers.map((layer: { count: number }) => layer.count)).toEqual([3, 3]);

    const evidence = JSON.parse(first.files['release-evidence.json']);
    expect(evidence.releasesChecked).toBe('2027-01-02');
    expect(Object.keys(evidence.reviews)).toEqual(['p-2']);
    expect(JSON.parse(first.files['icons.json'])).toEqual({
      aliases: { 'hero-x': 'copilot' },
      files: { copilot: 'png', 'layer-x': 'svg' },
    });
    expect(first.iconFiles.map(icon => icon.fileName).sort()).toEqual([
      'copilot.png',
      'layer-x.svg',
    ]);

    const second = build();
    expect(second.files).toEqual(first.files);
    for (const content of Object.values(first.files)) expect(content.endsWith('}\n')).toBe(true);
  });

  test('a plausible change relative to the previous snapshot is accepted', () => {
    expect(() => build(makePage(), { ...relaxed, previous: { products: 5 } })).not.toThrow();
  });
});

test.describe('structure changes fail loudly', () => {
  test('a missing data block', () => {
    const html = makePage().replace('id="enrichment-data"', 'id="renamed"');
    expect(() => extractPage(html)).toThrow(/enrichment-data/);
  });

  test('invalid JSON in a block', () => {
    const html = makePage().replace(/(id="catalog-data">)[\s\S]*?(<\/script>)/, '$1{oops$2');
    expect(() => extractPage(html)).toThrow(/not valid JSON/);
  });

  test('missing module imports and an unrecognized preview-audit import', () => {
    expect(() => extractPage('<html></html>')).toThrow(SourceError);
    expect(() =>
      findPreviewAuditUrl('export const x = 1;', 'https://example.test/a/releases.js')
    ).toThrow(/previewReviews/);
    expect(
      findPreviewAuditUrl(
        RELEASES_JS,
        'https://www.russrimmerman.com/copilot-agentic-platform/releases.js'
      )
    ).toBe('https://www.russrimmerman.com/copilot-agentic-platform/preview-audit.js');
  });

  test('a module that drops an expected export', () => {
    expect(() =>
      build(makePage(), relaxed, { ...modules, roadmapCode: 'export const other = {};' })
    ).toThrow(/roadmap/);
  });

  test('an empty layer, duplicate id and unknown status', () => {
    const emptyLayer = makeCatalog();
    emptyLayer.layers[1].families = [];
    expect(() => build(makePage({ 'catalog-data': emptyLayer }))).toThrow(/Layer "b" is empty/);

    const duplicate = makeCatalog();
    duplicate.layers[1].families[0].products[0].id = 'p-1';
    expect(() => build(makePage({ 'catalog-data': duplicate }))).toThrow(/Duplicate id "p-1"/);

    const unknown = makeCatalog();
    unknown.layers[0].families[0].products[0].status = 'shipping';
    expect(() => build(makePage({ 'catalog-data': unknown }))).toThrow(/unknown status/);
  });

  test('a missing icon', () => {
    const icons = { copilot: `data:image/png;base64,${PNG_BASE64}` };
    expect(() => build(makePage({ 'icon-data': icons }))).toThrow(/Icon "layer-x"/);
  });
});

test.describe('implausible data is refused', () => {
  test('a large drop in product count', () => {
    expect(() => build(makePage(), { ...relaxed, previous: { products: 10 } })).toThrow(
      /fell from 10 to 6/
    );
    expect(() =>
      build(makePage(), { ...relaxed, previous: { products: 10 }, allowLargeChange: true })
    ).not.toThrow();
  });

  test('implausible growth and a product floor', () => {
    expect(() => build(makePage(), { ...relaxed, previous: { products: 2 } })).toThrow(
      /grew from 2 to 6/
    );
    expect(() => build(makePage(), {})).toThrow(/at least 100/);
  });

  test('too few descriptions', () => {
    const thin = { generated: 'x', items: { 'p-1': { summary: 'One.' } } };
    expect(() => build(makePage({ 'enrichment-data': thin }))).toThrow(/descriptions/);
  });
});

test.describe('untrusted content is rejected', () => {
  test('links outside the official hosts', () => {
    const enrichment = makeEnrichment();
    enrichment.items['p-1'].learn.url = 'https://evil.example/learn.microsoft.com';
    expect(() => build(makePage({ 'enrichment-data': enrichment }))).toThrow(
      /non-official Learn link/
    );

    const roadmapCode = ROADMAP_JS.replace('www.microsoft.com', 'evil.example');
    expect(() => build(makePage(), relaxed, { ...modules, roadmapCode })).toThrow(/official/);

    const releasesCode = RELEASES_JS.replace('learn.microsoft.com', 'evil.example');
    expect(() => build(makePage(), relaxed, { ...modules, releasesCode })).toThrow(/official/);
  });

  test('unsafe or malformed icons', () => {
    const base = { copilot: `data:image/png;base64,${PNG_BASE64}` };
    const svg = (body: string) => `data:image/svg+xml;utf8,${encodeURIComponent(body)}`;
    expect(() =>
      decodeIcons({ ...base, bad: svg('<svg><script>alert(1)</script></svg>') })
    ).toThrow(/safe/);
    expect(() => decodeIcons({ ...base, bad: svg('<svg onload="x()"></svg>') })).toThrow(/safe/);
    expect(() => decodeIcons({ ...base, bad: svg('<svg><a href="https://x"/></svg>') })).toThrow(
      /safe/
    );
    expect(() => decodeIcons({ ...base, bad: 'data:image/png;base64,AAAA' })).toThrow(/PNG/);
    expect(() => decodeIcons({ ...base, '../x': SVG_ICON })).toThrow(/not allowed/);
    expect(() => decodeIcons({ ...base, alias: '@missing' })).toThrow(/alias/);
  });

  test('module code runs in an empty sandbox', () => {
    expect(() => evaluateModule('export const x = process.env;', 'm.js', ['x'])).toThrow(
      /Could not evaluate/
    );
    expect(() => evaluateModule('export const x = require("fs");', 'm.js', ['x'])).toThrow(
      /Could not evaluate/
    );
    expect(() => evaluateModule('while (true) {}\nexport const x = 1;', 'm.js', ['x'])).toThrow(
      /Could not evaluate/
    );
    expect(() => evaluateModule('export default 1;', 'm.js', ['x'])).toThrow(/not supported/);
    expect(evaluateModule('export const x = { a: [1, 2] };', 'm.js', ['x'])).toEqual({
      x: { a: [1, 2] },
    });
  });
});

test.describe('committed data', () => {
  test('passes the same validation the refresh applies', () => {
    const icons = readData('icons.json');
    const dataset = {
      catalog: readData('catalog.json'),
      enrichment: readData('enrichment.json'),
      releaseEvidence: readData('release-evidence.json'),
      roadmap: readData('roadmap.json'),
      icons: { manifest: icons },
    };
    const known = validateDataset(dataset, { previous: { products: dataset.catalog.meta.total } });
    expect(known.total).toBe(dataset.catalog.meta.total);
    expect(dataset.catalog.meta.asOf).toBeTruthy();
    expect(dataset.releaseEvidence.releasesChecked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  test('the script and the app agree on the official hosts', () => {
    expect([...officialHosts].sort()).toEqual([...OFFICIAL_HOSTS].sort());
    for (const url of [
      'https://learn.microsoft.com/en-us/',
      'http://learn.microsoft.com/',
      'https://evil.example/',
      'https://user@learn.microsoft.com/',
      'https://learn.microsoft.com:444/',
    ]) {
      expect(isOfficialUrl(url), url).toBe(safeReleaseUrl(url));
    }
  });
});
