#!/usr/bin/env node
/**
 * Refreshes the Copilot and Agentic Platform chart data from the author's own page,
 * https://www.russrimmerman.com/copilot-agentic-platform/.
 *
 * Usage:
 *   node scripts/update-copilot-agentic-platform-data.mjs                  # fetch, validate, write
 *   node scripts/update-copilot-agentic-platform-data.mjs --check          # no writes; exit 1 if changes
 *   node scripts/update-copilot-agentic-platform-data.mjs --summary out.json
 *   node scripts/update-copilot-agentic-platform-data.mjs --allow-large-change
 *
 * Everything is fetched and validated before the first file is written, so a failed run never
 * leaves partial output. Unchanged source data produces a zero-byte diff. Exit codes: 0 success
 * (changed or not), 1 `--check` found changes, 2 failure.
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DATA_FILES,
  SOURCE_URL,
  SourceError,
  buildDataset,
  extractPage,
  findPreviewAuditUrl,
} from './lib/copilot-agentic-platform-source.mjs';

const rootDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = path.join(rootDir, 'src', 'data', 'copilot-agentic-platform');
const iconDir = path.join(rootDir, 'public', 'images', 'copilot-agentic-platform');

const MAX_BYTES = 5 * 1024 * 1024;
const TIMEOUT_MS = 30_000;

async function fetchText(url) {
  const base = new URL(SOURCE_URL);
  const target = new URL(url);
  if (target.origin !== base.origin) throw new SourceError(`Refusing to fetch ${target.origin}.`);
  let response;
  try {
    response = await fetch(target, {
      headers: { 'User-Agent': 'Pulse360-data-refresh/1.0 (+https://www.mspulse360.app)' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    throw new SourceError(`Fetching ${url} failed: ${error.message}`);
  }
  if (!response.ok) throw new SourceError(`Fetching ${url} returned HTTP ${response.status}.`);
  if (new URL(response.url).origin !== base.origin) {
    throw new SourceError(`${url} redirected to ${new URL(response.url).origin}.`);
  }
  const text = await response.text();
  if (text.length > MAX_BYTES) throw new SourceError(`${url} is larger than ${MAX_BYTES} bytes.`);
  return text;
}

async function readIfExists(file) {
  try {
    return await readFile(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

async function readPrevious() {
  const raw = await readIfExists(path.join(dataDir, DATA_FILES.catalog));
  if (!raw) return null;
  const catalog = JSON.parse(raw);
  const products = catalog.layers.reduce(
    (sum, layer) => sum + layer.families.reduce((n, family) => n + family.products.length, 0),
    0
  );
  return { products, snapshotDate: catalog.meta.asOf };
}

async function writeAtomic(file, content) {
  await mkdir(path.dirname(file), { recursive: true });
  const temp = `${file}.tmp`;
  await writeFile(temp, content);
  await rename(temp, file);
}

async function main() {
  const args = process.argv.slice(2);
  const check = args.includes('--check');
  const allowLargeChange = args.includes('--allow-large-change');
  const summaryAt = args.includes('--summary') ? args[args.indexOf('--summary') + 1] : null;

  console.log(`Fetching ${SOURCE_URL}`);
  const html = await fetchText(SOURCE_URL);
  const page = extractPage(html);
  const releasesCode = await fetchText(page.releasesUrl);
  const modules = {
    releasesCode,
    roadmapCode: await fetchText(page.roadmapUrl),
    previewAuditCode: await fetchText(findPreviewAuditUrl(releasesCode, page.releasesUrl)),
  };

  const previous = await readPrevious();
  const { files, iconFiles, summary } = buildDataset({ page, modules, previous, allowLargeChange });

  const changed = [];
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(dataDir, name);
    if ((await readIfExists(file)) !== content) changed.push({ file, content, label: name });
  }
  for (const icon of iconFiles) {
    const file = path.join(iconDir, icon.fileName);
    let existing = null;
    try {
      existing = await readFile(file);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    if (!existing || !existing.equals(icon.data)) {
      changed.push({ file, content: icon.data, label: `icon ${icon.fileName}` });
    }
  }

  const result = {
    changed: changed.length > 0,
    changedFiles: changed.map(entry => path.relative(rootDir, entry.file).replaceAll('\\', '/')),
    old: previous,
    new: summary,
  };

  console.log(
    `Validated ${summary.products} products in ${summary.layers} layers; snapshot ${summary.snapshotDate}.`
  );
  if (previous) {
    console.log(`Previous snapshot: ${previous.snapshotDate} (${previous.products} products).`);
  }

  if (summaryAt) await writeAtomic(path.resolve(summaryAt), `${JSON.stringify(result, null, 2)}\n`);

  if (!result.changed) {
    console.log('Data is already current; no files changed.');
    return 0;
  }
  console.log(`Changes:\n${changed.map(entry => `  - ${entry.label}`).join('\n')}`);
  if (check) {
    console.error('Data is out of date (--check).');
    return 1;
  }
  for (const entry of changed) await writeAtomic(entry.file, entry.content);
  console.log('Data files updated.');
  return 0;
}

main().then(
  code => {
    process.exitCode = code;
  },
  error => {
    console.error(
      error instanceof SourceError
        ? `Data refresh failed: ${error.message}`
        : `Unexpected error: ${error.stack ?? error}`
    );
    process.exitCode = 2;
  }
);
