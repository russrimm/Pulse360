/**
 * Parsing, sandboxed evaluation and validation for the Copilot and Agentic Platform data.
 *
 * The source page (https://www.russrimmerman.com/copilot-agentic-platform/, owned by the same
 * author as Pulse 360) embeds the catalog, descriptions and icons as JSON script blocks and loads
 * the release review and roadmap data from three small ES modules. This file turns that into the
 * JSON files under src/data/copilot-agentic-platform/.
 *
 * Nothing here touches the network or the file system, so every function can be tested with small
 * fixtures. The CLI in scripts/update-copilot-agentic-platform-data.mjs does the I/O.
 *
 * Trust model: the modules are evaluated in an empty `node:vm` context (no require, process, fetch
 * or timers) with a time limit, and the result is round-tripped through JSON. A vm context is not a
 * hard security boundary, so the workflow runs this step in a job without write permissions.
 */
import { Buffer } from 'node:buffer';
import vm from 'node:vm';

export const SOURCE_URL = 'https://www.russrimmerman.com/copilot-agentic-platform/';

/** Keep in sync with `officialHosts` in src/lib/copilot-agentic-platform-releases.ts (a spec checks parity). */
export const OFFICIAL_HOSTS = [
  'learn.microsoft.com',
  'docs.github.com',
  'blog.github.com',
  'github.blog',
  'techcommunity.microsoft.com',
  'www.microsoft.com',
  'azure.microsoft.com',
];

/** Products below this count are never plausible, whatever the previous snapshot held. */
export const MIN_PRODUCTS = 100;
/** A refresh may not drop below this share of the previous product count. */
export const MIN_RETAINED_RATIO = 0.8;
/** A refresh may not grow beyond this multiple of the previous product count. */
export const MAX_GROWTH_RATIO = 2;
export const MAX_ICON_BYTES = 200_000;

export class SourceError extends Error {
  constructor(message) {
    super(message);
    this.name = 'SourceError';
  }
}

function fail(message) {
  throw new SourceError(message);
}

export function isOfficialUrl(value) {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === 'https:' &&
      OFFICIAL_HOSTS.includes(url.hostname) &&
      !url.username &&
      !url.password &&
      !url.port
    );
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ page */

function readJsonBlock(html, id) {
  const match = new RegExp(`<script[^>]*\\sid="${id}"[^>]*>([\\s\\S]*?)</script>`).exec(html);
  if (!match) fail(`Embedded data block "${id}" was not found; the page structure has changed.`);
  try {
    return JSON.parse(match[1]);
  } catch (error) {
    return fail(`Embedded data block "${id}" is not valid JSON: ${error.message}`);
  }
}

/** Reads the three embedded JSON blocks and locates the modules the page imports. */
export function extractPage(html, sourceUrl = SOURCE_URL) {
  if (typeof html !== 'string' || html.length === 0) fail('The page is empty.');
  const base = new URL(sourceUrl);
  const imports = [...html.matchAll(/from\s*['"](\/[A-Za-z0-9/_-]+\.js)['"]/g)].map(m => m[1]);
  const find = name => imports.find(path => path.endsWith(`/${name}.js`));
  const releasesPath = find('releases');
  const roadmapPath = find('roadmap');
  if (!releasesPath || !roadmapPath) {
    fail('The page no longer imports releases.js and roadmap.js; the page structure has changed.');
  }
  const resolve = path => {
    const url = new URL(path, base);
    if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) {
      fail(`Refusing to load a module outside ${base.href}: ${url.href}`);
    }
    return url.href;
  };
  return {
    catalog: readJsonBlock(html, 'catalog-data'),
    enrichment: readJsonBlock(html, 'enrichment-data'),
    icons: readJsonBlock(html, 'icon-data'),
    releasesUrl: resolve(releasesPath),
    roadmapUrl: resolve(roadmapPath),
  };
}

/** Finds the module that releases.js imports `previewReviews` from (preview-audit.js). */
export function findPreviewAuditUrl(releasesCode, releasesUrl) {
  for (const match of releasesCode.matchAll(/import\s*\{([^}]*)\}\s*from\s*["']([^"']+)["']/g)) {
    const names = match[1].split(',').map(name => name.trim());
    if (names.includes('previewReviews')) {
      const url = new URL(match[2], releasesUrl);
      const base = new URL(releasesUrl);
      if (url.origin !== base.origin) fail(`Refusing to load a module from ${url.origin}.`);
      return url.href;
    }
  }
  return fail('releases.js no longer imports previewReviews; the module structure has changed.');
}

/* ------------------------------------------------------- sandboxed modules */

function prepareModuleSource(code, filename) {
  if (/^\s*export\s+(default\b|\{|\*)/m.test(code)) {
    fail(`${filename} uses an export form that is not supported.`);
  }
  const prepared = code
    .replace(/^\s*import\s[\s\S]*?;[ \t]*$/gm, '')
    .replace(/^export\s+(?=const\b|let\b|function\b|async\s+function\b)/gm, '');
  if (/^\s*(import|export)\s/m.test(prepared)) {
    fail(`${filename} contains import or export syntax that could not be removed.`);
  }
  return prepared;
}

/** Runs one ES module in an empty context and returns the named values as plain JSON data. */
export function evaluateModule(code, filename, exposed, context = {}) {
  const source = prepareModuleSource(code, filename);
  const script = `(function () {\n${source}\n;return { ${exposed.join(', ')} };\n})()`;
  let result;
  try {
    result = vm.runInNewContext(script, vm.createContext({ ...context }), {
      filename,
      timeout: 2000,
    });
  } catch (error) {
    return fail(`Could not evaluate ${filename}: ${error.message}`);
  }
  const plain = JSON.parse(JSON.stringify(result));
  for (const name of exposed) {
    if (plain[name] === undefined) fail(`${filename} no longer defines ${name}.`);
  }
  return plain;
}

export function evaluateReleaseModules({ previewAuditCode, releasesCode, roadmapCode }) {
  const audit = evaluateModule(previewAuditCode, 'preview-audit.js', [
    'previewChecked',
    'previewReviews',
    'enrichmentCorrections',
  ]);
  const releases = evaluateModule(
    releasesCode,
    'releases.js',
    [
      'releasesChecked',
      'releaseSources',
      'familyReleaseSources',
      'productReleaseSources',
      'releaseReviews',
    ],
    { previewReviews: audit.previewReviews, enrichmentCorrections: audit.enrichmentCorrections }
  );
  const { roadmap } = evaluateModule(roadmapCode, 'roadmap.js', ['roadmap']);
  return {
    releaseEvidence: {
      releasesChecked: releases.releasesChecked,
      previewChecked: audit.previewChecked,
      sources: releases.releaseSources,
      familyReleaseSources: releases.familyReleaseSources,
      productReleaseSources: releases.productReleaseSources,
      reviews: releases.releaseReviews,
      enrichmentCorrections: audit.enrichmentCorrections,
    },
    roadmap,
  };
}

/* ------------------------------------------------------------------ icons */

const NAME_RE = /^[a-z0-9-]+$/;
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const UNSAFE_SVG =
  /<script|<foreignObject|<iframe|<image\b|<style\b|<!ENTITY|<!DOCTYPE|javascript:|\son[a-z]+\s*=|\b(?:xlink:)?href\s*=/i;

/** Decodes the page's icon map into files plus an alias map; rejects anything unsafe. */
export function decodeIcons(rawIcons) {
  if (!rawIcons || typeof rawIcons !== 'object' || Array.isArray(rawIcons)) {
    fail('The embedded icon data is not an object.');
  }
  const files = {};
  const aliases = {};
  const bytes = {};
  for (const [name, value] of Object.entries(rawIcons)) {
    if (!NAME_RE.test(name)) fail(`Icon name "${name}" is not allowed.`);
    if (typeof value !== 'string') fail(`Icon "${name}" is not a string.`);
    if (value.startsWith('@')) {
      aliases[name] = value.slice(1);
      continue;
    }
    const png = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(value);
    const svg = /^data:image\/svg\+xml;utf8,(.+)$/s.exec(value);
    if (png) {
      const data = Buffer.from(png[1], 'base64');
      if (data.length > MAX_ICON_BYTES)
        fail(`Icon "${name}" is larger than ${MAX_ICON_BYTES} bytes.`);
      if (!data.subarray(0, 8).equals(PNG_MAGIC)) fail(`Icon "${name}" is not a PNG image.`);
      files[name] = 'png';
      bytes[name] = data;
    } else if (svg) {
      let text;
      try {
        text = decodeURIComponent(svg[1]);
      } catch {
        return fail(`Icon "${name}" has invalid SVG encoding.`);
      }
      if (text.length > MAX_ICON_BYTES)
        fail(`Icon "${name}" is larger than ${MAX_ICON_BYTES} bytes.`);
      if (!/^\s*<svg[\s>]/i.test(text) || UNSAFE_SVG.test(text)) {
        fail(`Icon "${name}" is not a safe, self-contained SVG.`);
      }
      files[name] = 'svg';
      bytes[name] = Buffer.from(text, 'utf8');
    } else {
      fail(`Icon "${name}" has an unsupported format.`);
    }
  }
  for (const [name, target] of Object.entries(aliases)) {
    if (!NAME_RE.test(target) || !files[target])
      fail(`Icon alias "${name}" points at "${target}".`);
  }
  return { manifest: { aliases, files }, bytes };
}

/* ------------------------------------------------------------- validation */

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isText(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

export function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}(-\d{2})?$/.test(value)) return false;
  const date = new Date(`${value}${value.length === 10 ? '' : '-01'}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, value.length) === value;
}

const isMonth = value => typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
const VERDICTS = ['verified', 'mixed', 'unresolved'];
const LEARN_MATCHES = ['dedicated', 'related', 'hub'];

function validateCatalog(catalog, { minProducts }) {
  if (!isRecord(catalog)) fail('Catalog data is not an object.');
  const { meta, statuses, zones, layers } = catalog;
  if (!isRecord(meta)) fail('Catalog meta is missing.');
  for (const key of [
    'titleLead',
    'titleAccent',
    'asOf',
    'banner',
    'source',
    'sourceNote',
    'readSubtitle',
  ]) {
    if (!isText(meta[key])) fail(`Catalog meta.${key} is missing.`);
  }
  if (!Array.isArray(meta.buildStrip) || meta.buildStrip.length !== 3) {
    fail('Catalog meta.buildStrip must list three steps.');
  }
  if (!isRecord(meta.gutters) || !isText(meta.gutters.context) || !isText(meta.gutters.platform)) {
    fail('Catalog meta.gutters is incomplete.');
  }
  if (!Array.isArray(meta.readingTips) || meta.readingTips.length === 0) {
    fail('Catalog meta.readingTips is empty.');
  }

  if (!Array.isArray(statuses) || statuses.length === 0) fail('Catalog statuses are missing.');
  // "development" is added by the app; the source page adds it at runtime as well.
  const statusIds = new Set(['development']);
  for (const status of statuses) {
    if (
      !isRecord(status) ||
      !isText(status.id) ||
      !isText(status.label) ||
      !isText(status.definition)
    ) {
      fail('A catalog status is missing id, label or definition.');
    }
    if (status.id !== 'development' && statusIds.has(status.id)) {
      fail(`Duplicate status "${status.id}".`);
    }
    statusIds.add(status.id);
  }

  if (!Array.isArray(zones) || zones.length === 0) fail('Catalog zones are missing.');
  if (!Array.isArray(layers) || layers.length === 0) fail('Catalog layers are missing.');

  const ids = new Set();
  const claim = (id, what) => {
    if (!isText(id)) fail(`A ${what} has no id.`);
    if (ids.has(id)) fail(`Duplicate id "${id}".`);
    ids.add(id);
  };
  const productIds = new Set();
  const familyIds = new Set();
  const iconIds = new Set();
  let total = 0;

  for (const layer of layers) {
    if (!isRecord(layer)) fail('A layer is not an object.');
    claim(layer.id, 'layer');
    if (!['layer', 'rail'].includes(layer.kind)) fail(`Layer "${layer.id}" has an unknown kind.`);
    for (const key of ['zone', 'kicker', 'name', 'description', 'icon']) {
      if (!isText(layer[key])) fail(`Layer "${layer.id}" is missing ${key}.`);
    }
    iconIds.add(layer.icon);
    if (!Array.isArray(layer.families) || layer.families.length === 0) {
      fail(`Layer "${layer.id}" is empty.`);
    }
    for (const family of layer.families) {
      if (!isRecord(family)) fail(`A family in layer "${layer.id}" is not an object.`);
      claim(family.id, 'family');
      familyIds.add(family.id);
      if (!isText(family.name)) fail(`Family "${family.id}" has no name.`);
      if (!Array.isArray(family.icons)) fail(`Family "${family.id}" has no icons list.`);
      family.icons.forEach(icon => iconIds.add(icon));
      if (typeof family.cols !== 'number' || family.cols < 1) {
        fail(`Family "${family.id}" has an invalid cols value.`);
      }
      if (!Array.isArray(family.products) || family.products.length === 0) {
        fail(`Family "${family.id}" is empty.`);
      }
      for (const product of family.products) {
        if (!isRecord(product)) fail(`A product in family "${family.id}" is not an object.`);
        claim(product.id, 'product');
        productIds.add(product.id);
        if (!isText(product.name)) fail(`Product "${product.id}" has no name.`);
        if (!statusIds.has(product.status)) {
          fail(`Product "${product.id}" has unknown status "${product.status}".`);
        }
        if (product.icon) iconIds.add(product.icon);
        total += 1;
      }
    }
  }

  const zoned = zones.flatMap(zone => {
    if (!isRecord(zone) || !isText(zone.id) || !isText(zone.name) || !Array.isArray(zone.layers)) {
      fail('A zone is missing id, name or layers.');
    }
    return zone.layers;
  });
  const layerIds = layers.map(layer => layer.id);
  if (
    new Set(zoned).size !== zoned.length ||
    [...zoned].sort().join() !== [...layerIds].sort().join()
  ) {
    fail('Zones do not reference every layer exactly once.');
  }
  for (const layer of layers) {
    if (!zones.some(zone => zone.id === layer.zone)) {
      fail(`Layer "${layer.id}" is in an unknown zone.`);
    }
  }
  if (total < minProducts) {
    fail(`Only ${total} products were found; at least ${minProducts} are expected.`);
  }
  return { productIds, familyIds, layerIds: new Set(layerIds), iconIds, statusIds, total };
}

function validateEnrichment(doc, known, productCount) {
  if (!isRecord(doc) || !isText(doc.generated) || !isRecord(doc.items)) {
    fail('Enrichment data must contain "generated" and "items".');
  }
  const entries = Object.entries(doc.items);
  if (entries.length < productCount * 0.5) {
    fail(`Only ${entries.length} descriptions were found for ${productCount} products.`);
  }
  for (const [id, item] of entries) {
    if (!known.has(id)) fail(`Enrichment item "${id}" does not match any catalog entry.`);
    if (!isRecord(item)) fail(`Enrichment item "${id}" is not an object.`);
    for (const key of ['summary', 'note', 'alm']) {
      if (item[key] !== undefined && typeof item[key] !== 'string') {
        fail(`Enrichment item "${id}" has an invalid ${key}.`);
      }
    }
    if (
      item.highlights !== undefined &&
      !(Array.isArray(item.highlights) && item.highlights.every(isText))
    ) {
      fail(`Enrichment item "${id}" has invalid highlights.`);
    }
    if (item.learn !== undefined) {
      if (
        !isRecord(item.learn) ||
        !isOfficialUrl(item.learn.url) ||
        !isText(item.learn.title) ||
        !LEARN_MATCHES.includes(item.learn.match)
      ) {
        fail(`Enrichment item "${id}" has an invalid or non-official Learn link.`);
      }
    }
    for (const link of item.also ?? []) {
      if (!isRecord(link) || !isText(link.label) || !isOfficialUrl(link.url)) {
        fail(`Enrichment item "${id}" has an invalid or non-official related link.`);
      }
    }
  }
}

function validateReleaseEvidence(evidence, { productIds, familyIds, statusIds }) {
  if (!isRecord(evidence)) fail('Release evidence is not an object.');
  for (const key of ['releasesChecked', 'previewChecked']) {
    if (!isValidDate(evidence[key])) fail(`Release evidence ${key} is not a valid date.`);
  }
  const { sources, familyReleaseSources, productReleaseSources, reviews, enrichmentCorrections } =
    evidence;
  if (!isRecord(sources) || Object.keys(sources).length === 0) fail('Release sources are missing.');
  for (const [key, source] of Object.entries(sources)) {
    if (!isRecord(source) || !isText(source.title) || !isOfficialUrl(source.url)) {
      fail(`Release source "${key}" is invalid or not on an official host.`);
    }
  }
  for (const [what, map, owners] of [
    ['family', familyReleaseSources, familyIds],
    ['product', productReleaseSources, productIds],
  ]) {
    if (!isRecord(map)) fail(`Release ${what} source map is missing.`);
    for (const [id, keys] of Object.entries(map)) {
      if (!owners.has(id)) fail(`Release ${what} source map names unknown id "${id}".`);
      if (!Array.isArray(keys) || keys.some(key => !sources[key])) {
        fail(`Release ${what} source map entry "${id}" names an unknown source.`);
      }
    }
  }
  if (!isRecord(reviews)) fail('Release reviews are missing.');
  for (const [id, review] of Object.entries(reviews)) {
    if (!productIds.has(id)) fail(`Release review "${id}" does not match any product.`);
    if (!isRecord(review) || !VERDICTS.includes(review.verdict)) {
      fail(`Release review "${id}" has an unknown verdict.`);
    }
    if (!isText(review.title) || !isText(review.scope) || !isOfficialUrl(review.url)) {
      fail(`Release review "${id}" is incomplete or links outside the official hosts.`);
    }
    if (review.verdict === 'verified' && !statusIds.has(review.status)) {
      fail(`Release review "${id}" has an unknown status.`);
    }
    if (!isValidDate(review.checked)) fail(`Release review "${id}" has an invalid checked date.`);
    for (const key of ['published', 'modified']) {
      if (review[key] !== undefined && !isValidDate(review[key])) {
        fail(`Release review "${id}" has an invalid ${key} date.`);
      }
    }
    for (const link of review.also ?? []) {
      if (!isText(link.title) || !isOfficialUrl(link.url)) {
        fail(`Release review "${id}" has a non-official related link.`);
      }
    }
    for (const change of review.changes ?? []) {
      if (
        !isOfficialUrl(change.url) ||
        !isText(change.title) ||
        !isText(change.summary) ||
        !isValidDate(change.published)
      ) {
        fail(`Release review "${id}" has an invalid change entry.`);
      }
    }
  }
  if (!isRecord(enrichmentCorrections)) fail('Enrichment corrections are missing.');
}

function validateRoadmap(roadmap, productIds) {
  if (!isRecord(roadmap) || !isValidDate(roadmap.checked) || !isOfficialUrl(roadmap.source)) {
    fail('Roadmap data needs a valid "checked" date and an official "source".');
  }
  if (!isRecord(roadmap.records) || !isRecord(roadmap.items)) {
    fail('Roadmap records or items are missing.');
  }
  for (const [id, record] of Object.entries(roadmap.records)) {
    if (!/^\d+$/.test(id)) fail(`Roadmap record id "${id}" is not numeric.`);
    if (
      !isRecord(record) ||
      !isText(record.title) ||
      !isText(record.status) ||
      !isText(record.clouds) ||
      !isText(record.platforms) ||
      !isText(record.modified)
    ) {
      fail(`Roadmap record ${id} is incomplete.`);
    }
    for (const key of ['preview', 'ga']) {
      if (record[key] !== undefined && !isMonth(record[key])) {
        fail(`Roadmap record ${id} has an invalid ${key} month.`);
      }
    }
  }
  for (const [id, mapping] of Object.entries(roadmap.items)) {
    if (!productIds.has(id)) fail(`Roadmap mapping "${id}" does not match any product.`);
    if (
      !isRecord(mapping) ||
      !isText(mapping.note) ||
      !Array.isArray(mapping.records) ||
      mapping.records.length === 0
    ) {
      fail(`Roadmap mapping "${id}" is incomplete.`);
    }
    for (const recordId of [
      ...mapping.records,
      ...(mapping.statusRecord ? [mapping.statusRecord] : []),
    ]) {
      if (!roadmap.records[recordId]) {
        fail(`Roadmap mapping "${id}" names unknown record ${recordId}.`);
      }
    }
  }
}

/**
 * Validates a whole dataset. `previous` is the committed snapshot ({ products }) or null on the
 * first run and drives the plausibility checks; pass `minProducts` to relax the floor in tests.
 */
export function validateDataset(
  dataset,
  {
    previous = /** @type {{ products: number } | null} */ (null),
    minProducts = MIN_PRODUCTS,
    allowLargeChange = false,
  } = {}
) {
  const known = validateCatalog(dataset.catalog, { minProducts });
  const described = new Set([...known.productIds, ...known.familyIds, ...known.layerIds]);
  validateEnrichment(dataset.enrichment, described, known.total);
  validateReleaseEvidence(dataset.releaseEvidence, known);
  for (const id of Object.keys(dataset.releaseEvidence.enrichmentCorrections)) {
    if (!dataset.enrichment.items[id]) {
      fail(`Enrichment correction "${id}" does not match any description.`);
    }
  }
  validateRoadmap(dataset.roadmap, known.productIds);

  const { manifest } = dataset.icons;
  for (const id of known.iconIds) {
    const target = manifest.aliases[id] ?? id;
    if (!manifest.files[target]) {
      fail(`Icon "${id}" is used by the catalog but missing from the icon data.`);
    }
  }

  if (previous && !allowLargeChange) {
    if (known.total < previous.products * MIN_RETAINED_RATIO) {
      fail(
        `Product count fell from ${previous.products} to ${known.total} (more than ${Math.round(
          (1 - MIN_RETAINED_RATIO) * 100
        )}%). Refusing to overwrite the data.`
      );
    }
    if (known.total > previous.products * MAX_GROWTH_RATIO) {
      fail(
        `Product count grew from ${previous.products} to ${known.total} (more than ${MAX_GROWTH_RATIO}x). Refusing to overwrite the data.`
      );
    }
  }
  return known;
}

/* ---------------------------------------------------------------- dataset */

/** Counts are computed from the data, never trusted from the page. */
export function normalizeCatalog(catalog) {
  if (!isRecord(catalog)) return catalog;
  const copy = JSON.parse(JSON.stringify(catalog));
  let total = 0;
  for (const layer of copy.layers ?? []) {
    const count = (layer.families ?? []).reduce(
      (sum, family) => sum + (family.products?.length ?? 0),
      0
    );
    layer.count = count;
    total += count;
  }
  if (copy.meta) copy.meta.total = total;
  return copy;
}

export const DATA_FILES = {
  catalog: 'catalog.json',
  enrichment: 'enrichment.json',
  releaseEvidence: 'release-evidence.json',
  roadmap: 'roadmap.json',
  icons: 'icons.json',
};

/** Stable formatting: source key order, two-space indent, trailing newline. */
export function serialize(value) {
  return `${JSON.stringify(value, null, 2)}\n`;
}

/** Builds and validates the dataset from the fetched page and modules. */
export function buildDataset({
  page,
  modules,
  previous = /** @type {{ products: number } | null} */ (null),
  ...options
}) {
  const { releaseEvidence, roadmap } = evaluateReleaseModules(modules);
  const icons = decodeIcons(page.icons);
  const dataset = {
    catalog: normalizeCatalog(page.catalog),
    enrichment: page.enrichment,
    releaseEvidence,
    roadmap,
    icons,
  };
  const known = validateDataset(dataset, { previous, ...options });
  const files = {
    [DATA_FILES.catalog]: serialize(dataset.catalog),
    [DATA_FILES.enrichment]: serialize(dataset.enrichment),
    [DATA_FILES.releaseEvidence]: serialize(dataset.releaseEvidence),
    [DATA_FILES.roadmap]: serialize(dataset.roadmap),
    [DATA_FILES.icons]: serialize(icons.manifest),
  };
  return {
    files,
    iconFiles: Object.entries(icons.bytes).map(([name, data]) => ({
      fileName: `${name}.${icons.manifest.files[name]}`,
      data,
    })),
    summary: {
      snapshotDate: dataset.catalog.meta.asOf,
      products: known.total,
      layers: known.layerIds.size,
      releasesChecked: releaseEvidence.releasesChecked,
      roadmapChecked: roadmap.checked,
    },
  };
}
