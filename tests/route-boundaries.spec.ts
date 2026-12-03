import { expect, test } from '@playwright/test';

test('renders a branded not-found page with a recovery link', async ({ page }) => {
  const response = await page.goto('/definitely-missing-route');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'This update could not be found' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to Pulse 360' })).toHaveAttribute(
    'href',
    '/home'
  );
});

test.describe('legacy Dynamics 365 / Power Platform release plan routes', () => {
  for (const source of [
    '/release-plans/dynamics-power',
    '/powerplatd365/release-plans',
    '/release-plans/roadmap',
  ]) {
    test(`${source} permanently redirects to the AI at Work roadmap`, async ({ request }) => {
      const response = await request.get(source, { maxRedirects: 0 });
      expect(response.status()).toBe(308);
      const location = new URL(response.headers().location, 'http://localhost');
      expect(location.pathname).toBe('/release-plans/m365');
      expect(location.searchParams.getAll('family')).toEqual([
        'Dynamics 365',
        'Power Platform and Dataverse',
      ]);
    });
  }

  test('legacy release plan detail URLs redirect to the AI at Work roadmap', async ({
    request,
  }) => {
    const response = await request.get('/release-plan/some-old-guid', { maxRedirects: 0 });
    expect(response.status()).toBe(308);
    expect(response.headers().location).toContain('/release-plans/m365');
  });
});

test.describe('retired Release Planner source', () => {
  test('the hub explains the retirement', async ({ page }) => {
    await page.goto('/release-plans');
    await expect(page.getByTestId('release-planner-retired-note')).toContainText(
      'releaseplans.microsoft.com'
    );
  });

  test('the AI at Work roadmap names its source', async ({ page }) => {
    await page.goto('/release-plans/m365');
    await expect(page.getByTestId('source-note')).toContainText('AI at Work roadmap');
  });

  test('the Copilot Studio feed is JSON from the roadmap, never scraped HTML', async ({
    request,
  }) => {
    const response = await request.get('/api/copilot-studio-news');
    expect([200, 502]).toContain(response.status());
    expect(response.headers()['content-type']).toContain('application/json');
    if (response.status() === 200) {
      const items = (await response.json()) as { link: string }[];
      expect(items.length).toBeGreaterThan(0);
      expect(items.every(item => item.link.startsWith('https://www.microsoft.com/'))).toBe(true);
    }
  });
});
