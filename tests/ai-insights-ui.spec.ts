/**
 * tests/ai-insights-ui.spec.ts
 *
 * E2E checks for optional AI Insights. Provider calls happen server-side and
 * cannot be intercepted, and no AI key is configured for the test server, so:
 *  - the disabled state is asserted against the real routes, and
 *  - the enabled UI is exercised by mocking the same-origin /api/ai/* calls
 *    the browser makes. Server behavior (providers, prompts, cache, quota) is
 *    covered in tests/ai-insights.spec.ts.
 *
 * Run: pnpm exec playwright test tests/ai-insights-ui.spec.ts --project=chromium
 */
import { test, expect, type APIRequestContext, type Page } from '@playwright/test';

let serverAvailable = false;
let isAiConfigured = false;

test.beforeAll(async ({ request }: { request: APIRequestContext }) => {
  try {
    serverAvailable = (await request.get('/', { timeout: 8_000 })).status() < 500;
    if (serverAvailable) {
      const status = await request.get('/api/ai/status');
      isAiConfigured = ((await status.json()) as { enabled?: boolean }).enabled === true;
    }
  } catch {
    serverAvailable = false;
  }
});

test.beforeEach(() => {
  test.skip(!serverAvailable, 'Configured test server is not reachable.');
});

const DIGEST = {
  source: 'releaseplans',
  headline: 'Two retirements land this week.',
  themes: ['Retirements'],
  windowDays: 7,
  generatedAt: '2026-03-03T00:00:00.000Z',
  topItems: [
    {
      id: 'azure:1',
      title: 'Retire the legacy API',
      href: '/azure-update/1',
      source: 'azure',
      summary: 'Plain text with <img src=x onerror="window.__aiXss=1"> markup.',
      impact: 'high',
      impactReason: 'Breaking change',
      actionRequired: true,
    },
    {
      id: 'm365:2',
      title: 'Unsafe link entry',
      href: 'javascript:window.__aiXss=1',
      source: 'm365',
      summary: 'Second item.',
      impact: 'low',
      impactReason: '',
      actionRequired: false,
    },
  ],
};

async function mockStatus(page: Page, enabled: boolean) {
  await page.route('**/api/ai/status', route =>
    route.fulfill({ json: { enabled, provider: enabled ? 'openai' : null } })
  );
}

test.describe('disabled by default', () => {
  test('status reports disabled and AI routes answer 503 without leaking configuration', async ({ request }) => {
    test.skip(isAiConfigured, 'An AI provider is configured on this server.');

    const status = await request.get('/api/ai/status');
    expect(status.status()).toBe(200);
    expect(await status.json()).toEqual({ enabled: false, provider: null });

    const digest = await request.get('/api/ai/impact-digest?source=releaseplans');
    expect(digest.status()).toBe(503);
    expect(await digest.json()).toMatchObject({ code: 'AI_NOT_CONFIGURED' });

    const summarize = await request.post('/api/ai/summarize', {
      data: { source: 'azure', ids: ['1'] },
    });
    expect(summarize.status()).toBe(503);
  });

  test('the release plans hub shows no AI controls', async ({ page }) => {
    await mockStatus(page, false);
    await page.goto('/release-plans');
    await expect(page.getByRole('heading', { level: 1, name: 'Release Plans' })).toBeVisible();
    await expect(page.locator('[data-ai-insights]')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /AI/ })).toHaveCount(0);
  });
});

test.describe('enabled', () => {
  test('digest renders model output as inert text and only links same-site paths', async ({ page }) => {
    await mockStatus(page, true);
    await page.route('**/api/ai/impact-digest**', route => route.fulfill({ json: DIGEST }));

    await page.goto('/release-plans');
    const section = page.locator('[data-ai-insights="digest"]');
    await expect(section.getByRole('heading', { name: 'Top 5 release plan changes this week' })).toBeVisible();
    await expect(section).toContainText('AI-generated');

    await section.getByRole('button', { name: 'Generate with AI' }).click();

    const first = section.locator('[data-ai-digest-item="azure:1"]');
    await expect(first.getByRole('link', { name: 'Retire the legacy API' })).toHaveAttribute('href', '/azure-update/1');
    await expect(first).toContainText('<img src=x onerror="window.__aiXss=1">');
    await expect(first).toContainText('Action required');
    await expect(section.locator('img')).toHaveCount(0);

    const unsafe = section.locator('[data-ai-digest-item="m365:2"]');
    await expect(unsafe.getByRole('heading', { name: 'Unsafe link entry' })).toBeVisible();
    await expect(unsafe.getByRole('link')).toHaveCount(0);

    expect(await page.evaluate(() => (window as unknown as { __aiXss?: number }).__aiXss)).toBeUndefined();
  });

  test('shows a clear message when the daily limit is reached', async ({ page }) => {
    await mockStatus(page, true);
    await page.route('**/api/ai/impact-digest**', route =>
      route.fulfill({ status: 429, json: { error: 'Daily AI call budget exhausted.', code: 'AI_DAILY_LIMIT' } })
    );

    await page.goto('/release-plans');
    await page.getByRole('button', { name: 'Generate with AI' }).click();
    await expect(page.locator('[data-ai-insights="digest"]').getByRole('alert')).toContainText('daily AI limit');
  });

  test('a product news card requests a summary with only that item and shows it', async ({ page }) => {
    await mockStatus(page, true);
    await page.route('**/api/copilot-news', route =>
      route.fulfill({
        contentType: 'application/xml',
        body:
          '<?xml version="1.0"?><rss version="2.0"><channel><title>Copilot</title>' +
          '<item><title>Copilot gains new agents</title><link>https://www.microsoft.com/example</link>' +
          '<guid>copilot-agents-1</guid><description>Agents can now run scheduled tasks.</description>' +
          '<pubDate>Mon, 02 Mar 2026 10:00:00 GMT</pubDate></item></channel></rss>',
      })
    );
    let requestBody: { source?: string; items?: { id: string; title: string }[] } | null = null;
    await page.route('**/api/ai/summarize', async route => {
      requestBody = route.request().postDataJSON();
      const id = requestBody?.items?.[0]?.id ?? '';
      await route.fulfill({
        json: {
          summaries: [
            { id, summary: 'A short plain summary.', impact: 'medium', impactReason: 'Some admins affected', audience: ['IT admins'], actionRequired: false },
          ],
          missing: [],
        },
      });
    });

    await page.goto('/product-news/copilot');
    const card = page.locator('article').filter({ hasText: 'Copilot gains new agents' });
    await expect(card.getByRole('button', { name: 'Summarize with AI' })).toBeVisible();
    await card.getByRole('button', { name: 'Summarize with AI' }).click();
    await expect(card.getByLabel('AI summary')).toContainText('A short plain summary.');
    await expect(card).toContainText('Medium impact');

    expect(requestBody).not.toBeNull();
    expect(requestBody!.source).toBe('productnews');
    expect(requestBody!.items).toHaveLength(1);
  });
});
