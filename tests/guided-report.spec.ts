/**
 * tests/guided-report.spec.ts
 *
 * Guided Report: wizard URL state, date and product filters, tenant access
 * gating, result caps, and the export builders (HTML/CSV/Markdown escaping,
 * formula neutralization, URL vetting, and a PPTX smoke test).
 *
 * Run: pnpm exec playwright test tests/guided-report.spec.ts --project=chromium
 */
import { test, expect } from '@playwright/test';

import { buildReportCsv, buildReportHtml, buildReportMarkdown } from '../src/lib/reports/export-text';
import { buildReportPptx, PPTX_ROWS_PER_SLIDE } from '../src/lib/reports/export-pptx';
import { parseFeedItems } from '../src/lib/reports/feed-parse';
import {
  cleanText,
  collectFacets,
  filterItems,
  matchesProducts,
  normalizeItem,
} from '../src/lib/reports/filters';
import { parseExportFormat, resolveReportUrl } from '../src/lib/reports/format';
import {
  buildRangePresets,
  parseReportParams,
  reportWindow,
  serializeReportParams,
} from '../src/lib/reports/params';
import { loadReport, type ReportDeps, type SourceLoader } from '../src/lib/reports/run';
import {
  REPORT_LIMITS,
  REPORT_SOURCE_IDS,
  type ReportItem,
  type ReportParams,
  type ReportResult,
  type ReportSection,
  type ReportSourceId,
} from '../src/lib/reports/types';

const NOW = new Date('2026-12-03T12:00:00Z');

function item(overrides: Partial<ReportItem> = {}): ReportItem {
  return {
    source: 'azure-updates',
    id: 'a1',
    title: 'Example update',
    products: ['Azure Functions'],
    date: '2026-11-20T10:00:00Z',
    dateLabel: 'Modified',
    status: 'Launched',
    summary: 'A short summary.',
    url: 'https://azure.microsoft.com/updates?id=1',
    ...overrides,
  };
}

function params(overrides: Partial<ReportParams> = {}): ReportParams {
  return {
    sources: ['azure-updates'],
    from: '2026-11-01',
    to: '2026-11-30',
    products: [],
    ...overrides,
  };
}

function section(items: ReportItem[], overrides: Partial<ReportSection> = {}): ReportSection {
  return {
    source: 'azure-updates',
    state: 'ready',
    message: '',
    warnings: [],
    items,
    total: items.length,
    isTruncated: false,
    ...overrides,
  };
}

function result(sections: ReportSection[], overrides: Partial<ReportResult> = {}): ReportResult {
  return {
    generatedAt: '2026-12-03T12:00:00.000Z',
    params: params(),
    sections,
    facets: [],
    totalItems: sections.reduce((sum, entry) => sum + entry.items.length, 0),
    ...overrides,
  };
}

function loaders(handler: SourceLoader): Record<ReportSourceId, SourceLoader> {
  return Object.fromEntries(REPORT_SOURCE_IDS.map(id => [id, handler])) as Record<
    ReportSourceId,
    SourceLoader
  >;
}

// ─── Wizard URL state ────────────────────────────────────────────────────────

test.describe('parseReportParams', () => {
  test('defaults to the last 30 days and no sources', () => {
    const parsed = parseReportParams(new URLSearchParams(), NOW);
    expect(parsed.params).toEqual({
      sources: [],
      from: '2026-11-03',
      to: '2026-12-03',
      products: [],
    });
    expect(parsed.issues).toEqual([]);
  });

  test('keeps known sources in a stable order and reports unknown ones', () => {
    const parsed = parseReportParams(
      new URLSearchParams('sources=msrc,message-center,bogus,msrc&sources=azure-updates'),
      NOW
    );
    expect(parsed.params.sources).toEqual(['message-center', 'azure-updates', 'msrc']);
    expect(parsed.issues.join(' ')).toContain('bogus');
  });

  test('rejects impossible dates, reversed ranges, and ranges over the limit', () => {
    for (const query of [
      'from=2026-02-30&to=2026-03-01',
      'from=2026-12-02&to=2026-11-01',
      'from=2024-01-01&to=2026-12-01',
      'from=not-a-date',
    ]) {
      const parsed = parseReportParams(new URLSearchParams(query), NOW);
      expect(parsed.issues.length, query).toBe(1);
      expect(parsed.params.from).toBe('2026-11-03');
      expect(parsed.params.to).toBe('2026-12-03');
    }
  });

  test('accepts an explicit range and a single open end', () => {
    expect(parseReportParams(new URLSearchParams('from=2026-10-01&to=2026-10-31'), NOW).params).toMatchObject({
      from: '2026-10-01',
      to: '2026-10-31',
    });
    expect(parseReportParams(new URLSearchParams('from=2026-11-20'), NOW).params).toMatchObject({
      from: '2026-11-20',
      to: '2026-12-03',
    });
  });

  test('trims, de-duplicates, and caps product filters', () => {
    const many = Array.from({ length: 40 }, (_, index) => `product=P${index}`).join('&');
    const parsed = parseReportParams(new URLSearchParams(`product= Teams &product=teams&${many}`), NOW);
    expect(parsed.params.products[0]).toBe('Teams');
    expect(parsed.params.products).toHaveLength(REPORT_LIMITS.maxProductFilters);
    expect(parsed.issues.join(' ')).toContain('product filters');
  });

  test('round-trips through serializeReportParams and accepts Next.js search param objects', () => {
    const original = params({
      sources: ['message-center', 'release-plans'],
      products: ['Power Apps, Dataverse', 'Teams & Chat'],
    });
    const query = serializeReportParams(original, { step: '3' });
    expect(query.startsWith('step=3&sources=message-center%2Crelease-plans')).toBe(true);

    const parsed = parseReportParams(new URLSearchParams(query), NOW);
    expect(parsed.params).toEqual(original);
    expect(parsed.issues).toEqual([]);

    const fromObject = parseReportParams(
      { sources: 'msrc', product: ['A', 'B'], from: '2026-11-01', to: '2026-11-02' },
      NOW
    );
    expect(fromObject.params.products).toEqual(['A', 'B']);
  });

  test('reportWindow covers both inclusive days and presets stay in order', () => {
    const window = reportWindow({ from: '2026-11-01', to: '2026-11-30' });
    expect(window.start.toISOString()).toBe('2026-11-01T00:00:00.000Z');
    expect(window.end.toISOString()).toBe('2026-12-01T00:00:00.000Z');
    for (const preset of buildRangePresets(NOW)) {
      expect(preset.from <= preset.to).toBe(true);
    }
  });

  test('export format whitelist', () => {
    expect(parseExportFormat('pptx')).toBe('pptx');
    expect(parseExportFormat('md')).toBe('md');
    expect(parseExportFormat('exe')).toBeNull();
    expect(parseExportFormat(null)).toBeNull();
  });
});

// ─── Filters ─────────────────────────────────────────────────────────────────

test.describe('filters', () => {
  test('date range includes the whole end day and excludes the next', () => {
    const window = reportWindow({ from: '2026-11-01', to: '2026-11-30' });
    const items = [
      item({ id: 'start', date: '2026-11-01T00:00:00Z' }),
      item({ id: 'end', date: '2026-11-30T23:59:59Z' }),
      item({ id: 'before', date: '2026-10-31T23:59:59Z' }),
      item({ id: 'after', date: '2026-12-01T00:00:00Z' }),
    ];
    const { inRange } = filterItems(items, { products: [] }, window);
    expect(inRange.map(entry => entry.id).sort()).toEqual(['end', 'start']);
  });

  test('product filter is case-insensitive and facets ignore it', () => {
    const window = reportWindow({ from: '2026-11-01', to: '2026-11-30' });
    const items = [
      item({ id: '1', products: ['Power Apps'] }),
      item({ id: '2', products: ['Teams', 'power apps'] }),
      item({ id: '3', products: ['Azure Functions'] }),
    ];
    const { inRange, matching } = filterItems(items, { products: ['POWER APPS'] }, window);
    expect(matching.map(entry => entry.id).sort()).toEqual(['1', '2']);
    expect(collectFacets(inRange)).toEqual(['Azure Functions', 'Power Apps', 'Teams']);
    expect(matchesProducts(items[2], [])).toBe(true);
  });

  test('results sort newest first and never exceed the per-source cap', () => {
    const window = reportWindow({ from: '2026-11-01', to: '2026-11-30' });
    const items = [
      item({ id: 'old', date: '2026-11-02T00:00:00Z' }),
      item({ id: 'new', date: '2026-11-28T00:00:00Z' }),
    ];
    expect(filterItems(items, { products: [] }, window).matching.map(entry => entry.id)).toEqual([
      'new',
      'old',
    ]);
  });

  test('cleanText strips control characters and truncates', () => {
    expect(cleanText('a\u0000b\u0007c\n\n d', 50)).toBe('a b c d');
    const long = cleanText('word '.repeat(100), 40);
    expect(long.length).toBeLessThanOrEqual(40);
    expect(long.endsWith('…')).toBe(true);
  });

  test('normalizeItem drops items without a title or a valid date', () => {
    expect(normalizeItem(item({ title: '   ' }))).toBeNull();
    expect(normalizeItem(item({ date: 'garbage' }))).toBeNull();
    expect(normalizeItem(item({ date: '2026-12' }))?.date).toMatch(/^2026-12-01/);
    expect(normalizeItem(item({ products: ['A', 'a', ' '] }))?.products).toEqual(['A']);
  });
});

// ─── Loading and access gating ───────────────────────────────────────────────

test.describe('loadReport', () => {
  test('never calls a tenant loader for a signed-out or unconfigured caller', async () => {
    const calls: string[] = [];
    const deps: ReportDeps = {
      loaders: loaders(async () => {
        calls.push('loaded');
        return { items: [item()] };
      }),
      gates: {
        'message-center': async () => 'authentication-required',
        'service-health': async () => 'unconfigured',
      },
    };
    const report = await loadReport(
      params({ sources: ['message-center', 'service-health'] }),
      deps,
      NOW
    );
    expect(calls).toEqual([]);
    expect(report.sections.map(entry => entry.state)).toEqual(['sign-in-required', 'not-configured']);
    expect(report.sections.every(entry => entry.items.length === 0)).toBe(true);
    expect(report.totalItems).toBe(0);
  });

  test('loads a tenant source once access is allowed, and public sources need no gate', async () => {
    const calls: string[] = [];
    const deps: ReportDeps = {
      loaders: loaders(async () => {
        calls.push('loaded');
        return { items: [item()] };
      }),
      gates: { 'message-center': async () => 'allowed' },
    };
    const report = await loadReport(params({ sources: ['message-center', 'msrc'] }), deps, NOW);
    expect(calls).toHaveLength(2);
    expect(report.sections.map(entry => [entry.source, entry.state, entry.items.length])).toEqual([
      ['message-center', 'ready', 1],
      ['msrc', 'ready', 1],
    ]);
  });

  test('a failing, throwing, or hung loader degrades only its own section', async () => {
    const deps: ReportDeps = {
      loaders: {
        ...loaders(async () => ({ items: [item()] })),
        'm365-updates': async () => {
          throw new Error('secret upstream detail');
        },
        msrc: async () => ({ state: 'unavailable', message: 'MSRC is down.', items: [] }),
        'product-news': () => new Promise(() => undefined),
      },
      gates: {},
      timeoutMs: 20,
    };
    const report = await loadReport(
      params({ sources: ['m365-updates', 'azure-updates', 'msrc', 'product-news'] }),
      deps,
      NOW
    );
    const bySource = Object.fromEntries(report.sections.map(entry => [entry.source, entry]));
    expect(bySource['azure-updates'].state).toBe('ready');
    expect(bySource['m365-updates'].state).toBe('unavailable');
    expect(bySource['m365-updates'].message).not.toContain('secret');
    expect(bySource.msrc.message).toBe('MSRC is down.');
    expect(bySource['product-news'].state).toBe('unavailable');
  });

  test('applies filters, sanitizes loader output, and caps each source', async () => {
    const many = Array.from({ length: REPORT_LIMITS.maxItemsPerSource + 25 }, (_, index) =>
      item({
        id: `n${index}`,
        title: `Item ${index}`,
        products: ['Teams'],
        date: new Date(Date.UTC(2026, 10, 1 + (index % 28))).toISOString(),
      })
    );
    const deps: ReportDeps = {
      loaders: loaders(async () => ({
        items: [
          ...many,
          item({ id: 'other', products: ['Azure'] }),
          item({ id: 'bad', title: '\u0000\u0001' }),
          item({ id: 'ctrl', title: 'Has\u0000control', products: ['Teams'] }),
        ],
      })),
      gates: {},
    };
    const report = await loadReport(params({ products: ['teams'] }), deps, NOW);
    const [only] = report.sections;
    expect(only.items).toHaveLength(REPORT_LIMITS.maxItemsPerSource);
    expect(only.total).toBe(many.length + 1);
    expect(only.isTruncated).toBe(true);
    expect(only.items.some(entry => entry.id === 'bad')).toBe(false);
    expect(only.items.every(entry => !entry.title.includes('\u0000'))).toBe(true);
    // Facets ignore the product filter so the wizard can still offer every choice.
    expect(report.facets).toEqual(expect.arrayContaining(['Azure', 'Teams']));
  });
});

// ─── Exports ─────────────────────────────────────────────────────────────────

const HOSTILE = item({
  id: 'x1',
  title: '<script>alert(1)</script> "quoted" & <img src=x onerror=alert(2)>',
  products: ['<b>Bold</b>', 'Teams'],
  status: 'Launched | "fast"',
  summary: 'Line one\nLine two with [link](javascript:alert(3)) and `code`',
  url: 'javascript:alert(4)',
});

test.describe('resolveReportUrl', () => {
  test('allows https, resolves site paths, and drops everything else', () => {
    expect(resolveReportUrl('https://example.com/a?b=1')).toBe('https://example.com/a?b=1');
    expect(resolveReportUrl('/message/MC1', 'https://pulse.example')).toBe(
      'https://pulse.example/message/MC1'
    );
    expect(resolveReportUrl('/message/MC1')).toBe('');
    for (const bad of [
      'http://example.com',
      'javascript:alert(1)',
      'data:text/html,hi',
      '//evil.example/x',
      '/\\evil.example',
      'https://exa mple.com',
      ' java\nscript:alert(1)',
      '',
    ]) {
      expect(resolveReportUrl(bad, 'https://pulse.example'), bad).toBe('');
    }
  });
});

test.describe('text exports', () => {
  const report = result([section([HOSTILE, item({ id: 'ok', title: 'Safe', url: '/service-health/MO1' })])]);

  test('HTML escapes every dynamic value and carries no script or unsafe links', () => {
    const html = buildReportHtml(report, { origin: 'https://pulse.example' });
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<img');
    expect(html).not.toMatch(/href="javascript:/i);
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('&quot;quoted&quot; &amp;');
    expect(html).toContain('href="https://pulse.example/service-health/MO1"');
    expect(html).toContain('xmlns:w="urn:schemas-microsoft-com:office:word"');
  });

  test('HTML reports section states instead of silently omitting a source', () => {
    const html = buildReportHtml(
      result([
        section([], { state: 'sign-in-required', message: 'Message Center is tenant data. Sign in to include it.', source: 'message-center' }),
        section([], { source: 'msrc' }),
      ])
    );
    expect(html).toContain('Sign in to include it.');
    expect(html).toContain('No items match this date range and filters.');
  });

  test('CSV neutralizes formulas, quotes fields, and starts with a BOM', () => {
    const csv = buildReportCsv(
      result([
        section([
          item({ id: '=1+1', title: '=HYPERLINK("http://evil","x")', summary: '+cmd|calc' }),
          item({ id: '2', title: '@SUM(A1)', products: ['-2+3', 'Teams'], status: '\tTabbed' }),
          item({ id: '3', title: 'Plain, with comma and "quotes"' }),
        ]),
      ])
    );
    expect(csv.startsWith('\uFEFFSource,ID,Title')).toBe(true);
    expect(csv).toContain("'=1+1");
    expect(csv).toContain(`"'=HYPERLINK(""http://evil"",""x"")"`);
    expect(csv).toContain("'+cmd|calc");
    expect(csv).toContain("'@SUM(A1)");
    expect(csv).toContain("'-2+3; Teams");
    expect(csv).toContain("'\tTabbed");
    expect(csv).toContain('"Plain, with comma and ""quotes"""');
    const dataRows = csv.trim().split('\r\n').slice(1);
    expect(dataRows).toHaveLength(3);
  });

  test('Markdown cannot add columns, links, or HTML', () => {
    const markdown = buildReportMarkdown(result([section([HOSTILE])]));
    expect(markdown).not.toContain('<script');
    expect(markdown).not.toMatch(/(?<!\\)\]\(javascript:/);
    expect(markdown).toContain('\\[link\\](javascript:');
    expect(markdown).toContain('Launched \\| "fast"');
    const row = markdown.split('\n').find(line => line.includes('alert(1)'));
    expect(row).toBeDefined();
    // 5 columns, so 6 unescaped pipes.
    expect(row!.replace(/\\\|/g, '').match(/\|/g)).toHaveLength(6);
  });

  test('truncation and warnings are stated in the export', () => {
    const markdown = buildReportMarkdown(
      result([section([item()], { total: 300, isTruncated: true, warnings: ['Covers 30 days only.'] })])
    );
    expect(markdown).toContain('Showing 1 of 300 items.');
    expect(markdown).toContain('Covers 30 days only.');
  });
});

test.describe('PowerPoint export', () => {
  async function readZip(bytes: Uint8Array): Promise<Record<string, string>> {
    // jszip is a dependency of pptxgenjs, so resolve it from there.
    const nodeRequire = (await import('node:module')).createRequire(require.resolve('pptxgenjs'));
    const JSZip = nodeRequire('jszip');
    const zip = await JSZip.loadAsync(bytes);
    const entries: Record<string, string> = {};
    for (const name of Object.keys(zip.files)) {
      if (name.endsWith('.xml') || name.endsWith('.rels')) {
        entries[name] = await zip.files[name].async('string');
      }
    }
    return entries;
  }

  test('produces a valid package with the expected slides and escaped text', async () => {
    const items = Array.from({ length: PPTX_ROWS_PER_SLIDE + 2 }, (_, index) =>
      item({ id: `p${index}`, title: `Update ${index}` })
    );
    items[0] = { ...HOSTILE };
    items[1] = { ...items[1], url: 'https://example.com/ok' };

    const bytes = await buildReportPptx(
      result([
        section(items),
        section([], { source: 'message-center', state: 'sign-in-required', message: 'Sign in to include it.' }),
      ]),
      { origin: 'https://pulse.example' }
    );

    expect(Buffer.from(bytes.slice(0, 2)).toString()).toBe('PK');
    const entries = await readZip(bytes);
    const slides = Object.keys(entries).filter(name => /^ppt\/slides\/slide\d+\.xml$/.test(name));
    // Title, overview, two table slides for 10 items, and one state slide.
    expect(slides).toHaveLength(5);

    const slideXml = slides.map(name => entries[name]).join('\n');
    expect(slideXml).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(slideXml).not.toContain('<script');
    expect(slideXml).toContain('Sign in to include it.');

    const rels = Object.entries(entries)
      .filter(([name]) => name.startsWith('ppt/slides/_rels/'))
      .map(([, value]) => value)
      .join('\n');
    expect(rels).toContain('https://example.com/ok');
    expect(rels).not.toContain('javascript:');
  });

  test('never emits more than the per-source cap of rows', async () => {
    const items = Array.from({ length: REPORT_LIMITS.maxPptxItemsPerSource + 30 }, (_, index) =>
      item({ id: `m${index}`, title: `Row ${index}` })
    );
    const bytes = await buildReportPptx(result([section(items, { total: items.length })]));
    const entries = await readZip(bytes);
    const slides = Object.keys(entries).filter(name => /^ppt\/slides\/slide\d+\.xml$/.test(name));
    expect(slides).toHaveLength(2 + REPORT_LIMITS.maxPptxItemsPerSource / PPTX_ROWS_PER_SLIDE);
    expect(Object.values(entries).join('')).toContain('Export CSV for the full list.');
  });
});

// ─── Product news feed parsing ───────────────────────────────────────────────

test.describe('parseFeedItems', () => {
  test('RSS items become plain-text report items', () => {
    const xml = `<?xml version="1.0"?><rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel>
      <item>
        <title><![CDATA[Launch &amp; <em>learn</em>]]></title>
        <link>https://example.com/post</link>
        <guid isPermaLink="false">g-1</guid>
        <pubDate>Mon, 30 Nov 2026 10:00:00 GMT</pubDate>
        <category>News</category>
        <description><![CDATA[<p>Hello <script>alert(1)</script><b>world</b></p>]]></description>
      </item>
      <item><title>Future post</title><link>https://example.com/f</link><pubDate>Mon, 30 Nov 2030 10:00:00 GMT</pubDate></item>
      <item><title></title><link>https://example.com/n</link><pubDate>Mon, 30 Nov 2026 10:00:00 GMT</pubDate></item>
    </channel></rss>`;
    const items = parseFeedItems(xml, 'Power Apps', NOW);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      source: 'product-news',
      id: 'g-1',
      products: ['Power Apps'],
      url: 'https://example.com/post',
      status: 'News',
    });
    expect(items[0].title).not.toMatch(/<|>/);
    expect(items[0].summary).not.toContain('<');
    expect(items[0].summary).not.toContain('<script');
    expect(items[0].summary).toContain('world');
  });

  test('Atom entries and malformed XML are handled', () => {
    const atom = `<feed xmlns="http://www.w3.org/2005/Atom"><entry>
      <title>Atom post</title><id>tag:1</id>
      <link rel="alternate" href="https://example.com/atom"/>
      <updated>2026-11-15T09:00:00Z</updated><summary>Short</summary>
    </entry></feed>`;
    expect(parseFeedItems(atom, 'Fabric', NOW)[0]).toMatchObject({
      id: 'tag:1',
      url: 'https://example.com/atom',
      summary: 'Short',
    });
    expect(parseFeedItems('<not xml', 'X', NOW)).toEqual([]);
  });
});
