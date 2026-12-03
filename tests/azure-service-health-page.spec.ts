/**
 * tests/azure-service-health-page.spec.ts
 *
 * E2E checks for /azure-service-health. Azure Resource Manager is called
 * server-side and cannot be intercepted with page.route, so these assert the
 * invariants that hold for whichever state the configured test server is in
 * (not configured, forbidden, unavailable, choose a subscription, or ready),
 * above all that states never contradict each other and nothing leaks. The
 * mocked-upstream behavior (ARM client, normalization, subscription checks) is
 * covered in tests/azure-health.spec.ts.
 *
 * Run: pnpm exec playwright test tests/azure-service-health-page.spec.ts --project=chromium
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

const ERROR_STATES = ['not-configured', 'forbidden', 'throttled', 'quota', 'unavailable'];
const FORGED_SUBSCRIPTION = '00000000-0000-4000-8000-000000000000';

test('lists Azure Service Health in the main navigation', async ({ page }) => {
  await page.goto('/home');
  const link = page
    .getByRole('navigation', { name: 'Sections' })
    .getByRole('link', { name: 'Azure Health' });
  await expect(link).toHaveAttribute('href', '/azure-service-health');
});

test('renders exactly one coherent state', async ({ page }) => {
  const response = await page.goto('/azure-service-health');
  expect(response?.status()).toBeLessThan(500);

  // Anonymous callers may be redirected to sign-in when auth is configured.
  if (!new URL(page.url()).pathname.startsWith('/azure-service-health')) return;

  await expect(page.getByRole('heading', { level: 1, name: /Azure Service Health/ })).toBeVisible();

  const errorState = page.locator('[data-service-health-state]');
  const hasOverview = (await page.locator('[data-azure-health-section="overview"]').count()) > 0;
  const hasChoice = (await page.locator('[data-azure-health-state="choose-subscription"]').count()) > 0;
  const hasNoSubscriptions =
    (await page.locator('[data-azure-health-state="no-subscriptions"]').count()) > 0;

  if (hasOverview) {
    await expect(errorState).toHaveCount(0);
    await expect(page.locator('[data-azure-health-headline]')).toHaveCount(1);
    await expect(page.locator('[data-azure-subscription-picker]')).toHaveCount(1);
    // "No items" and "unavailable" must never appear together for a section.
    for (const section of ['emerging', 'resources']) {
      const empty = await page.locator(`[data-azure-health-section-state="${section}-empty"]`).count();
      const unavailable = await page
        .locator(`[data-azure-health-section-state="${section}-unavailable"]`)
        .count();
      expect(empty + unavailable).toBeLessThanOrEqual(1);
    }
  } else if (hasChoice) {
    await expect(page.locator('[data-azure-subscription-picker]')).toHaveCount(1);
    await expect(page.locator('[data-azure-health-headline]')).toHaveCount(0);
  } else if (hasNoSubscriptions) {
    await expect(page.locator('[data-azure-health-headline]')).toHaveCount(0);
  } else {
    await expect(errorState).toHaveCount(1);
    expect(ERROR_STATES).toContain(await errorState.getAttribute('data-service-health-state'));
    // An error state must not also show status, lists, or a picker.
    await expect(page.locator('[data-azure-health-headline]')).toHaveCount(0);
    await expect(page.locator('[data-service-health-section="issues"]')).toHaveCount(0);
    await expect(page.locator('[data-azure-subscription-picker]')).toHaveCount(0);
  }
});

test('the JSON endpoints are gated and never leak upstream details', async ({ request }) => {
  for (const path of [
    '/api/service-health/azure',
    '/api/service-health/azure/subscriptions',
    `/api/service-health/azure/impacted-resources?subscription=${FORGED_SUBSCRIPTION}&event=ABCD-123`,
  ]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect([200, 400, 401, 403, 404, 429, 502, 503], path).toContain(response.status());
    const body = await response.text();
    expect(body, path).not.toMatch(/client_secret|Bearer\s|eyJ[A-Za-z0-9_-]{10,}/i);
  }
});

test('a forged or malformed subscription id is never served', async ({ request }) => {
  const forged = await request.get(`/api/service-health/azure?subscription=${FORGED_SUBSCRIPTION}`, {
    maxRedirects: 0,
  });
  // 400 (rejected), 401/403 (gated), 502/503 (could not verify) are all safe; 200 would be a leak.
  expect(forged.status()).not.toBe(200);

  const malformed = await request.get('/api/service-health/azure?subscription=../../providers', {
    maxRedirects: 0,
  });
  expect(malformed.status()).not.toBe(200);
});

test('an invalid event id is rejected', async ({ request }) => {
  const response = await request.get(
    '/api/service-health/azure/impacted-resources?event=..%2F..%2Fx&subscription=' + FORGED_SUBSCRIPTION,
    { maxRedirects: 0 }
  );
  expect([400, 401, 403, 429, 503]).toContain(response.status());
});

test('the subscription selection endpoint refuses cross-origin posts and sets no cookie for forged ids', async ({
  request,
}) => {
  const crossOrigin = await request.post('/api/service-health/azure/selection', {
    maxRedirects: 0,
    headers: { origin: 'https://evil.example.com' },
    form: { subscription: FORGED_SUBSCRIPTION },
  });
  expect(crossOrigin.status()).toBe(403);
  expect(crossOrigin.headers()['set-cookie'] ?? '').not.toContain('pulse360_azure_subscription');

  const forged = await request.post('/api/service-health/azure/selection', {
    maxRedirects: 0,
    form: { subscription: FORGED_SUBSCRIPTION },
  });
  expect([303, 401, 403, 429, 503]).toContain(forged.status());
  expect(forged.headers()['set-cookie'] ?? '').not.toContain(FORGED_SUBSCRIPTION);
});

test('an unknown event parameter does not break the page', async ({ page }) => {
  const response = await page.goto('/azure-service-health?event=NOT-AN-EVENT');
  expect(response?.status()).toBeLessThan(500);
  await expect(page.locator('[data-azure-health-section="event-detail"]')).toHaveCount(0);
});
