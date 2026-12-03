/**
 * tests/guided-report-page.spec.ts
 *
 * E2E checks for /guided-report and /api/reports/export. Source data comes
 * from live upstreams read on the server and cannot be intercepted with
 * page.route, so these assert invariants that hold whichever state each source
 * is in (ready, empty, unavailable, not configured, or sign-in required).
 * Builder-level behavior is covered in tests/guided-report.spec.ts.
 *
 * Run: pnpm exec playwright test tests/guided-report-page.spec.ts --project=chromium
 */
import { test, expect, type APIRequestContext } from '@playwright/test';

let serverAvailable = false;

test.beforeAll(async ({ request }: { request: APIRequestContext }) => {
  try {
    serverAvailable = (await request.get('/', { timeout: 8_000 })).status() < 500;
  } catch {
    serverAvailable = false;
  }
});

test.beforeEach(() => {
  test.skip(!serverAvailable, 'Configured test server is not reachable.');
});

const SECTION_STATES = ['ready', 'sign-in-required', 'not-configured', 'unavailable', 'empty'];

test('lists Guided Report once in the main navigation', async ({ page }) => {
  await page.goto('/home');
  const link = page
    .getByRole('navigation', { name: 'Sections' })
    .getByRole('link', { name: 'Guided Report' });
  await expect(link).toHaveCount(1);
  await expect(link).toHaveAttribute('href', '/guided-report');
});

test('step 1 starts empty and sends a request for steps 2 and 3 back with a message', async ({
  page,
}) => {
  await page.goto('/guided-report');
  await expect(page.getByRole('heading', { level: 1, name: 'Guided Report' })).toBeVisible();
  await expect(page.getByRole('checkbox')).toHaveCount(7);
  await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(0);

  await page.goto('/guided-report?step=3');
  await expect(page.locator('[data-report-issue]')).toContainText('Choose at least one source');
  await expect(page.locator('[data-report-step="sources"]')).toBeVisible();
});

test('wizard is keyboard operable and keeps its state in the URL', async ({ page }) => {
  await page.goto('/guided-report');

  const msrc = page.getByRole('checkbox', { name: /Security updates/ });
  await msrc.focus();
  await page.keyboard.press('Space');
  await expect(msrc).toBeChecked();

  await page.getByRole('button', { name: 'Continue to dates and filters' }).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/step=2/);
  await expect(page).toHaveURL(/sources=msrc/);
  await expect(page.locator('[data-report-step="filters"]')).toBeVisible();

  await page.getByLabel('From', { exact: true }).fill('2026-10-01');
  await page.getByLabel('To', { exact: true }).fill('2026-10-31');
  await page.getByRole('button', { name: 'Preview report' }).click();

  await expect(page).toHaveURL(/step=3/);
  await expect(page).toHaveURL(/from=2026-10-01/);
  await expect(page).toHaveURL(/to=2026-10-31/);
  await expect(
    page.locator('nav[aria-label="Guided report steps"] a[aria-current="step"]')
  ).toContainText('Preview and export');
});

test('preview shows one explicit state or table per selected source', async ({ page }) => {
  await page.goto(
    '/guided-report?step=3&sources=msrc,message-center,service-health&from=2026-11-01&to=2026-11-30'
  );

  await expect(page.locator('[data-report-section]')).toHaveCount(3, { timeout: 60_000 });
  for (const source of ['msrc', 'message-center', 'service-health']) {
    const section = page.locator(`[data-report-section="${source}"]`);
    await expect(section).toHaveCount(1);
    const states = await section.locator('[data-report-state]').evaluateAll(nodes =>
      nodes.map(node => node.getAttribute('data-report-state'))
    );
    const hasTable = (await section.locator('table').count()) > 0;
    // A source is a table or exactly one state notice, never both and never blank.
    expect(states.length).toBe(hasTable ? 0 : 1);
    for (const state of states) expect(SECTION_STATES).toContain(state);
  }
  await expect(page.locator('[data-report-state="loading"]')).toHaveCount(0);

  for (const format of ['pptx', 'html', 'csv', 'md']) {
    const link = page.locator(`[data-report-export-format="${format}"]`);
    await expect(link).toHaveAttribute('href', new RegExp(`^/api/reports/export\\?format=${format}&sources=`));
  }
});

test('invalid dates show a visible correction instead of failing', async ({ page }) => {
  await page.goto('/guided-report?step=2&sources=msrc&from=2026-02-30&to=2026-03-01');
  await expect(page.locator('[data-report-issue]')).toContainText('real calendar dates');
  await expect(page.locator('[data-report-step="filters"]')).toBeVisible();
});

test('layout does not overflow horizontally on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto('/guided-report?step=2&sources=msrc');
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(overflow).toBeLessThanOrEqual(1);
});

test.describe('export API', () => {
  test('rejects bad input with 400', async ({ request }) => {
    expect((await request.get('/api/reports/export?format=exe&sources=msrc')).status()).toBe(400);
    expect((await request.get('/api/reports/export?format=csv')).status()).toBe(400);
    expect(
      (await request.get('/api/reports/export?format=csv&sources=msrc&from=2026-12-01&to=2026-01-01')).status()
    ).toBe(400);
    expect((await request.get('/api/reports/export?format=csv&sources=nope')).status()).toBe(400);
  });

  test('CSV download is attachment-only, never cached, and starts with the header row', async ({
    request,
  }) => {
    const response = await request.get(
      '/api/reports/export?format=csv&sources=message-center&from=2026-11-01&to=2026-11-30'
    );
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('text/csv');
    expect(response.headers()['content-disposition']).toMatch(/^attachment; filename="pulse360-report-\d{4}-\d{2}-\d{2}\.csv"$/);
    expect(response.headers()['cache-control']).toContain('no-store');
    expect(response.headers()['x-content-type-options']).toBe('nosniff');
    expect((await response.text()).replace(/^\uFEFF/, '')).toMatch(/^Source,ID,Title,Products,Date,Date type,Status,Summary,Link/);
  });

  test('PowerPoint download is a zip package', async ({ request }) => {
    const response = await request.get(
      '/api/reports/export?format=pptx&sources=message-center&from=2026-11-01&to=2026-11-30'
    );
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('presentationml.presentation');
    const body = await response.body();
    expect(body.subarray(0, 2).toString()).toBe('PK');
  });

  test('HTML download is sandboxed against script execution', async ({ request }) => {
    const response = await request.get(
      '/api/reports/export?format=html&sources=message-center&from=2026-11-01&to=2026-11-30'
    );
    expect(response.status()).toBe(200);
    expect(response.headers()['content-security-policy']).toContain("default-src 'none'");
    const html = await response.text();
    expect(html).toContain('<h1>Pulse 360 Guided Report</h1>');
    expect(html).not.toMatch(/<script/i);
  });
});
