/**
 * tests/azure-health.spec.ts
 *
 * Azure Service Health: ARM token acquisition, subscription access decisions,
 * ARM response normalization, and the ARM client, all with env and fetch
 * injected so no network, Azure account, or credentials are needed.
 *
 * Run: pnpm exec playwright test tests/azure-health.spec.ts --project=chromium
 */
import { test, expect } from '@playwright/test';

import {
  ARM_SCOPE,
  getArmAuthConfig,
  getArmToken,
  isArmConfigured,
  resetArmTokenCache,
  tokenLifetimeSeconds,
} from '../src/lib/azure-token';
import {
  createArmClient,
  fetchAzureHealth,
  fetchImpactedResources,
  formatQueryStartTime,
  htmlToText,
  isAllowedArmPath,
  normalizeArmEvent,
  normalizeAvailabilityStatus,
  normalizeEmergingIssues,
  normalizeImpactedResource,
  parseResourceId,
  resolveArmNextLink,
  summarizeAvailability,
} from '../src/lib/health/arm';
import { summarizeAzureHealth } from '../src/lib/health/azure-summary';
import type { AzureSubscription } from '../src/lib/health/azure-types';
import { HealthError } from '../src/lib/health/errors';
import {
  isValidSubscriptionId,
  normalizeSubscriptions,
  parseSubscriptionIdList,
  resolveSubscriptionSelection,
  selectableSubscriptions,
  subscriptionAccessDecision,
} from '../src/lib/health/subscriptions';
import { EnvValidationError, parseEnv } from '../src/lib/env';

const NOW = Date.parse('2026-11-13T12:00:00Z');
const SUB_A = '11111111-1111-4111-8111-111111111111';
const SUB_B = '22222222-2222-4222-8222-222222222222';
const SUB_C = '33333333-3333-4333-8333-333333333333';

const CLIENT_ENV = {
  AZURE_CLIENT_ID: '99999999-9999-4999-8999-999999999999',
  AZURE_TENANT_ID: '88888888-8888-4888-8888-888888888888',
  AZURE_CLIENT_SECRET: 'super-secret-value-1234',
};

function json(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), { status: 200, ...init });
}

function subscription(id: string, displayName = `Sub ${id.slice(0, 2)}`): AzureSubscription {
  return { id, displayName, state: 'Enabled' };
}

test.describe('ARM token helper', () => {
  test.beforeEach(() => resetArmTokenCache());

  test('detects the auth mode, preferring an explicit managed identity, then a secret', () => {
    expect(getArmAuthConfig({}).mode).toBe('none');
    expect(isArmConfigured({})).toBe(false);
    expect(getArmAuthConfig(CLIENT_ENV).mode).toBe('client-secret');
    expect(getArmAuthConfig({ ...CLIENT_ENV, AZURE_USE_MANAGED_IDENTITY: 'true' }).mode).toBe(
      'managed-identity'
    );
    expect(getArmAuthConfig({ AZURE_USE_MANAGED_IDENTITY: 'TRUE' }).mode).toBe('managed-identity');
    // An App Service identity is picked up only when no secret is configured.
    const platform = { IDENTITY_ENDPOINT: 'http://127.0.0.1:8081/msi/token', IDENTITY_HEADER: 'abc' };
    expect(getArmAuthConfig(platform).mode).toBe('managed-identity');
    expect(getArmAuthConfig({ ...platform, ...CLIENT_ENV }).mode).toBe('client-secret');
    // A partial secret configuration is not usable.
    expect(getArmAuthConfig({ AZURE_CLIENT_ID: CLIENT_ENV.AZURE_CLIENT_ID }).mode).toBe('none');
  });

  test('requests the ARM scope with client credentials and caches the token', async () => {
    const calls: { url: string; body: string }[] = [];
    const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), body: String(init?.body) });
      return json({ access_token: 'arm-token', expires_in: 3600 });
    }) as typeof fetch;

    const first = await getArmToken({ env: CLIENT_ENV, fetchImpl, now: () => NOW });
    const second = await getArmToken({ env: CLIENT_ENV, fetchImpl, now: () => NOW + 60_000 });
    expect(first).toBe('arm-token');
    expect(second).toBe('arm-token');
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(
      `https://login.microsoftonline.com/${CLIENT_ENV.AZURE_TENANT_ID}/oauth2/v2.0/token`
    );
    const body = new URLSearchParams(calls[0].body);
    expect(body.get('scope')).toBe(ARM_SCOPE);
    expect(body.get('scope')).toBe('https://management.azure.com/.default');
    expect(body.get('grant_type')).toBe('client_credentials');
  });

  test('refreshes after the token expires', async () => {
    let count = 0;
    const fetchImpl = (async () => json({ access_token: `t${++count}`, expires_in: 3600 })) as typeof fetch;
    expect(await getArmToken({ env: CLIENT_ENV, fetchImpl, now: () => NOW })).toBe('t1');
    expect(await getArmToken({ env: CLIENT_ENV, fetchImpl, now: () => NOW + 3_600_000 })).toBe('t2');
  });

  test('shares one request between concurrent callers', async () => {
    let count = 0;
    const fetchImpl = (async () => {
      count++;
      await new Promise(resolve => setTimeout(resolve, 10));
      return json({ access_token: 'shared', expires_in: 3600 });
    }) as typeof fetch;
    const tokens = await Promise.all([
      getArmToken({ env: CLIENT_ENV, fetchImpl, now: () => NOW }),
      getArmToken({ env: CLIENT_ENV, fetchImpl, now: () => NOW }),
    ]);
    expect(tokens).toEqual(['shared', 'shared']);
    expect(count).toBe(1);
  });

  test('uses the App Service identity endpoint for managed identity', async () => {
    const seen: { url: URL; headers: Record<string, string> }[] = [];
    const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
      seen.push({ url: new URL(String(url)), headers: init?.headers as Record<string, string> });
      return json({ access_token: 'mi-token', expires_on: String(Math.floor(NOW / 1000) + 3600) });
    }) as typeof fetch;

    const token = await getArmToken({
      env: {
        IDENTITY_ENDPOINT: 'http://127.0.0.1:8081/msi/token',
        IDENTITY_HEADER: 'header-secret',
        AZURE_USE_MANAGED_IDENTITY: 'true',
        AZURE_MANAGED_IDENTITY_CLIENT_ID: CLIENT_ENV.AZURE_CLIENT_ID,
      },
      fetchImpl,
      now: () => NOW,
    });
    expect(token).toBe('mi-token');
    expect(seen[0].url.searchParams.get('resource')).toBe('https://management.azure.com');
    expect(seen[0].url.searchParams.get('api-version')).toBe('2019-08-01');
    expect(seen[0].url.searchParams.get('client_id')).toBe(CLIENT_ENV.AZURE_CLIENT_ID);
    expect(seen[0].headers['X-IDENTITY-HEADER']).toBe('header-secret');
  });

  test('falls back to the instance metadata service for managed identity on a VM', async () => {
    const seen: { url: URL; headers: Record<string, string> }[] = [];
    const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
      seen.push({ url: new URL(String(url)), headers: init?.headers as Record<string, string> });
      return json({ access_token: 'imds-token', expires_in: '3599' });
    }) as typeof fetch;
    await getArmToken({ env: { AZURE_USE_MANAGED_IDENTITY: 'true' }, fetchImpl, now: () => NOW });
    expect(seen[0].url.origin).toBe('http://169.254.169.254');
    expect(seen[0].headers.Metadata).toBe('true');
  });

  test('computes the lifetime from expires_in or expires_on', () => {
    expect(tokenLifetimeSeconds({ expires_in: '3599' }, NOW)).toBe(3599);
    expect(tokenLifetimeSeconds({ expires_on: String(NOW / 1000 + 120) }, NOW)).toBe(120);
    expect(tokenLifetimeSeconds({}, NOW)).toBe(3600);
  });

  test('without configuration it reports not-configured and never calls out', async () => {
    let called = false;
    const fetchImpl = (async () => {
      called = true;
      return json({});
    }) as typeof fetch;
    await expect(getArmToken({ env: {}, fetchImpl })).rejects.toMatchObject({ kind: 'not-configured' });
    expect(called).toBe(false);
  });

  test('failures never echo the upstream body or the secret', async () => {
    const fetchImpl = (async () =>
      new Response(`{"error_description":"bad secret ${CLIENT_ENV.AZURE_CLIENT_SECRET}"}`, {
        status: 401,
      })) as typeof fetch;
    const error = await getArmToken({ env: CLIENT_ENV, fetchImpl }).catch(caught => caught);
    expect(error).toBeInstanceOf(HealthError);
    expect(error.kind).toBe('unavailable');
    expect(error.message).not.toContain(CLIENT_ENV.AZURE_CLIENT_SECRET);
    expect(error.message).toContain('401');
  });

  test('a response without an access token is unavailable, not a crash', async () => {
    const fetchImpl = (async () => json({ expires_in: 3600 })) as typeof fetch;
    await expect(getArmToken({ env: CLIENT_ENV, fetchImpl })).rejects.toMatchObject({
      kind: 'unavailable',
    });
  });
});

test.describe('subscription access decision', () => {
  const complete = { subscriptions: [subscription(SUB_A), subscription(SUB_B)], isComplete: true };

  test('validates GUIDs and parses allowlists', () => {
    expect(isValidSubscriptionId(SUB_A)).toBe(true);
    for (const value of ['', 'abc', `${SUB_A}/x`, `${SUB_A}?a=1`, '../' + SUB_A, null, undefined, 5]) {
      expect(isValidSubscriptionId(value), String(value)).toBe(false);
    }
    expect(parseSubscriptionIdList(`${SUB_A.toUpperCase()}, ${SUB_B} not-a-guid ${SUB_A}`)).toEqual([
      SUB_A,
      SUB_B,
    ]);
    expect(parseSubscriptionIdList(undefined)).toEqual([]);
  });

  test('allows a readable subscription, case-insensitively', () => {
    expect(subscriptionAccessDecision(complete, SUB_A)).toEqual({ allowed: true, id: SUB_A });
    expect(subscriptionAccessDecision(complete, SUB_A.toUpperCase())).toEqual({ allowed: true, id: SUB_A });
  });

  test('rejects malformed IDs before anything else', () => {
    const decision = subscriptionAccessDecision(complete, '../etc');
    expect(decision).toMatchObject({ allowed: false, status: 400, code: 'INVALID_SUBSCRIPTION' });
  });

  test('forbids a well-formed subscription the identity cannot read', () => {
    expect(subscriptionAccessDecision(complete, SUB_C)).toMatchObject({
      allowed: false,
      status: 403,
      code: 'SUBSCRIPTION_FORBIDDEN',
    });
  });

  test('enforces the allowlist even for readable subscriptions', () => {
    expect(subscriptionAccessDecision(complete, SUB_B, [SUB_A])).toMatchObject({
      allowed: false,
      status: 403,
    });
    expect(subscriptionAccessDecision(complete, SUB_A, [SUB_A])).toEqual({ allowed: true, id: SUB_A });
  });

  test('fails closed when discovery failed', () => {
    expect(subscriptionAccessDecision(null, SUB_A)).toMatchObject({
      allowed: false,
      status: 502,
      code: 'SUBSCRIPTION_CHECK_FAILED',
    });
  });

  test('a partial list can confirm access but never deny it', () => {
    const partial = { subscriptions: [subscription(SUB_A)], isComplete: false };
    expect(subscriptionAccessDecision(partial, SUB_A)).toEqual({ allowed: true, id: SUB_A });
    expect(subscriptionAccessDecision(partial, SUB_B)).toMatchObject({
      allowed: false,
      status: 503,
      code: 'SUBSCRIPTION_LIST_INCOMPLETE',
    });
  });

  test('normalizes ARM subscriptions, dropping deleted and malformed entries', () => {
    const result = normalizeSubscriptions([
      { subscriptionId: SUB_B.toUpperCase(), displayName: 'Beta', state: 'Enabled' },
      { subscriptionId: SUB_A, displayName: 'Alpha', state: 'Enabled' },
      { subscriptionId: SUB_C, displayName: 'Gone', state: 'Deleted' },
      { subscriptionId: 'nope', displayName: 'Bad' },
      null,
      { subscriptionId: SUB_A, displayName: 'Alpha again' },
    ]);
    expect(result.map(item => item.displayName)).toEqual(['Alpha again', 'Beta']);
    expect(result.every(item => item.id === item.id.toLowerCase())).toBe(true);
  });

  test('selectable subscriptions honor the allowlist', () => {
    expect(selectableSubscriptions(complete, []).map(item => item.id)).toEqual([SUB_A, SUB_B]);
    expect(selectableSubscriptions(complete, [SUB_B, SUB_C]).map(item => item.id)).toEqual([SUB_B]);
  });

  test('selection ignores a forged cookie and falls back safely', () => {
    const selectable = [subscription(SUB_A), subscription(SUB_B)];
    expect(resolveSubscriptionSelection(selectable, SUB_B, [])).toMatchObject({
      kind: 'selected',
      subscription: { id: SUB_B },
    });
    // Not selectable: ignored, then default, then ask the user to choose.
    expect(resolveSubscriptionSelection(selectable, SUB_C, [])).toEqual({ kind: 'choose' });
    expect(resolveSubscriptionSelection(selectable, 'garbage', [SUB_B])).toMatchObject({
      kind: 'selected',
      subscription: { id: SUB_B },
    });
    expect(resolveSubscriptionSelection([subscription(SUB_A)], undefined, [])).toMatchObject({
      kind: 'selected',
      subscription: { id: SUB_A },
    });
    expect(resolveSubscriptionSelection([], SUB_A, [SUB_A])).toEqual({ kind: 'none' });
  });
});

test.describe('ARM response normalization', () => {
  test('maps a service issue event to the provider-neutral model', () => {
    const event = normalizeArmEvent({
      id: '/providers/Microsoft.ResourceHealth/events/BC_1-FXZ',
      name: 'BC_1-FXZ',
      properties: {
        eventType: 'ServiceIssue',
        eventSource: 'ServiceHealth',
        status: 'Active',
        eventLevel: 'Critical',
        title: 'Virtual Machines - East US',
        summary: '<p>Customers may <b>experience</b> errors &amp; delays.</p><script>alert(1)</script>',
        eventTags: ['Action Recommended'],
        impactStartTime: '2026-11-13T08:00:00Z',
        lastUpdateTime: '2026-11-13T10:00:00Z',
        impact: [
          {
            impactedService: 'Virtual Machines',
            impactedRegions: [
              {
                impactedRegion: 'East US',
                updates: [
                  { summary: '<p>Mitigation underway.</p>', updateDateTime: '2026-11-13T09:00:00Z' },
                  { summary: '<p>Mitigation underway.</p>', updateDateTime: '2026-11-13T09:00:00Z' },
                ],
              },
            ],
          },
          { impactedService: 'Storage', impactedRegions: [{ impactedRegion: 'East US' }] },
        ],
      },
    });
    expect(event).toMatchObject({
      id: 'BC_1-FXZ',
      provider: 'azure',
      title: 'Virtual Machines - East US',
      service: 'Virtual Machines, Storage',
      feature: 'East US',
      classification: 'incident',
      severity: 'critical',
      level: 'interruption',
      statusLabel: 'Service issue',
      isActive: true,
      endedAt: null,
      hasPostIncidentReview: false,
      startedAt: '2026-11-13T08:00:00.000Z',
    });
    expect(event?.impact).toBe('Customers may experience errors & delays.');
    expect(event?.impact).not.toContain('<');
    expect(event?.posts).toHaveLength(1);
    expect(event?.details).toContainEqual({ name: 'Tags', value: 'Action Recommended' });
  });

  test('a resolved event is inactive, operational, and informational', () => {
    const event = normalizeArmEvent({
      name: 'ABCD-123',
      properties: {
        eventType: 'PlannedMaintenance',
        status: 'Resolved',
        eventLevel: 'Warning',
        title: 'Maintenance',
        impactStartTime: '2026-11-01T00:00:00Z',
        impactMitigationTime: '2026-11-01T04:00:00Z',
      },
    });
    expect(event).toMatchObject({
      isActive: false,
      level: 'operational',
      severity: 'informational',
      classification: 'advisory',
      endedAt: '2026-11-01T04:00:00.000Z',
    });
  });

  test('drops events without a safe id and tolerates missing fields', () => {
    expect(normalizeArmEvent(null)).toBeNull();
    expect(normalizeArmEvent({ name: '../x', properties: {} })).toBeNull();
    expect(normalizeArmEvent({ name: 'OK-1' })).toBeNull();
    const sparse = normalizeArmEvent({ name: 'OK-1', properties: {} });
    expect(sparse).toMatchObject({ title: 'OK-1', service: 'Azure', isActive: false });
  });

  test('flattens emerging issues and banners', () => {
    const { events, banners } = normalizeEmergingIssues([
      {
        name: 'default',
        properties: {
          statusBanners: [
            { title: 'Notice', message: '<p>Portal slow</p>', lastModifiedTime: '2026-11-13T09:00:00Z' },
            { title: '', message: '' },
          ],
          statusActiveEvents: [
            {
              title: 'Networking issue',
              trackingId: 'NET-1',
              severity: 'Error',
              stage: 'Active',
              startTime: '2026-11-13T07:00:00Z',
              description: '<p>Investigating</p>',
              impacts: [{ id: '1', name: 'Virtual Network' }],
            },
            { title: 'Old', trackingId: 'OLD-1', stage: 'Archive', severity: 'Warning' },
          ],
        },
      },
    ]);
    expect(banners).toEqual([
      { title: 'Notice', message: 'Portal slow', lastModifiedAt: '2026-11-13T09:00:00.000Z' },
    ]);
    const active = events.find(event => event.id === 'NET-1');
    expect(active).toMatchObject({ isActive: true, severity: 'critical', level: 'interruption', service: 'Virtual Network' });
    expect(events.find(event => event.id === 'OLD-1')).toMatchObject({ isActive: false, level: 'operational' });
    expect(events[0].id).toBe('NET-1');
  });

  test('parses resource IDs into name, type and resource group', () => {
    expect(
      parseResourceId(
        `/subscriptions/${SUB_A}/resourceGroups/rg-prod/providers/Microsoft.Compute/virtualMachines/vm1/providers/Microsoft.ResourceHealth/availabilityStatuses/current`
      )
    ).toEqual({
      resourceId: `/subscriptions/${SUB_A}/resourceGroups/rg-prod/providers/Microsoft.Compute/virtualMachines/vm1`,
      name: 'vm1',
      type: 'Microsoft.Compute/virtualMachines',
      resourceGroup: 'rg-prod',
    });
    expect(
      parseResourceId(
        `/subscriptions/${SUB_A}/resourceGroups/rg/providers/Microsoft.Sql/servers/s1/databases/db1`
      )
    ).toMatchObject({ name: 'db1', type: 'Microsoft.Sql/servers/databases' });
  });

  test('normalizes availability statuses and summarizes them worst first', () => {
    const status = (name: string, state: string, extra: Record<string, unknown> = {}) => ({
      id: `/subscriptions/${SUB_A}/resourceGroups/rg/providers/Microsoft.Compute/virtualMachines/${name}/providers/Microsoft.ResourceHealth/availabilityStatuses/current`,
      location: 'eastus',
      properties: { availabilityState: state, title: `${name} ${state}`, summary: '<b>Details</b>', ...extra },
    });
    const normalized = normalizeAvailabilityStatus(status('vm1', 'Unavailable', { reasonType: 'Unplanned' }));
    expect(normalized).toMatchObject({
      name: 'vm1',
      state: 'unavailable',
      stateLabel: 'Unavailable',
      summary: 'Details',
      reasonType: 'Unplanned',
      location: 'eastus',
    });
    expect(normalizeAvailabilityStatus({})).toBeNull();

    const result = summarizeAvailability(
      [status('a', 'Available'), status('b', 'Degraded'), status('c', 'Unavailable'), status('d', 'Weird'), status('e', 'Available')],
      2
    );
    expect(result.summary).toEqual({ total: 5, available: 2, degraded: 1, unavailable: 1, unknown: 1 });
    expect(result.resources.map(item => item.name)).toEqual(['c', 'b']);
    expect(result.isTruncated).toBe(true);
  });

  test('normalizes impacted resources', () => {
    expect(
      normalizeImpactedResource({
        id: '/x',
        name: 'r1',
        properties: {
          targetResourceId: `/subscriptions/${SUB_A}/resourceGroups/rg/providers/Microsoft.Compute/virtualMachines/vm9`,
          targetRegion: 'East US',
          status: 'Impacted',
        },
      })
    ).toMatchObject({ name: 'vm9', type: 'Microsoft.Compute/virtualMachines', resourceGroup: 'rg', region: 'East US', status: 'Impacted' });
    expect(normalizeImpactedResource({ properties: {} })).toBeNull();
  });

  test('strips markup and caps text', () => {
    expect(htmlToText('<style>x{}</style>A<br>B &lt;c&gt;')).toBe('A\nB <c>');
    expect(htmlToText('x'.repeat(5000)).length).toBeLessThanOrEqual(2001);
  });

  test('formats queryStartTime as M/D/YYYY in UTC', () => {
    expect(formatQueryStartTime(new Date('2026-01-05T23:59:00Z'))).toBe('1/5/2026');
  });

  test('summary claims health only when every section loaded and nothing is wrong', () => {
    const base = {
      provider: 'azure' as const,
      fetchedAt: '',
      windowDays: 30,
      subscription: subscription(SUB_A),
      services: [],
      events: [],
      emerging: [],
      banners: [],
      resources: [],
      availability: { total: 3, available: 3, unavailable: 0, degraded: 0, unknown: 0 },
      isResourceListTruncated: false,
      sections: { events: 'ok', emerging: 'ok', resources: 'ok' } as const,
      warnings: [],
    };
    expect(summarizeAzureHealth(base).headline).toBe('healthy');
    expect(
      summarizeAzureHealth({ ...base, sections: { ...base.sections, emerging: 'unavailable' } }).headline
    ).toBe('unknown');
    expect(
      summarizeAzureHealth({ ...base, availability: { ...base.availability, unavailable: 1 } }).headline
    ).toBe('impact');
    expect(
      summarizeAzureHealth({ ...base, availability: { ...base.availability, degraded: 1 } }).headline
    ).toBe('advisories-only');
  });
});

test.describe('ARM client', () => {
  const getToken = async () => 'arm-token';
  const noSleep = async () => undefined;

  test('only allows the known Resource Health and subscription paths', () => {
    for (const path of [
      '/subscriptions?api-version=2022-12-01',
      '/providers/Microsoft.ResourceHealth/emergingIssues?api-version=2025-05-01',
      `/subscriptions/${SUB_A}/providers/Microsoft.ResourceHealth/events?api-version=2025-05-01`,
      `/subscriptions/${SUB_A}/providers/Microsoft.ResourceHealth/availabilityStatuses?api-version=2025-05-01`,
      `/subscriptions/${SUB_A}/providers/Microsoft.ResourceHealth/events/BC_1-FXZ/impactedResources?api-version=2025-05-01`,
    ]) {
      expect(isAllowedArmPath(path), path).toBe(true);
    }
    for (const path of [
      '/subscriptions/x/resourceGroups/rg?api-version=1',
      `/subscriptions/${SUB_A}/providers/Microsoft.Authorization/roleAssignments?api-version=1`,
      '//evil.example.com/subscriptions?x',
      'https://evil.example.com/subscriptions?x',
      `/subscriptions/${SUB_A}/providers/Microsoft.ResourceHealth/events/../../x?api-version=1`,
    ]) {
      expect(isAllowedArmPath(path), path).toBe(false);
    }
  });

  test('refuses pagination links that leave management.azure.com', () => {
    expect(resolveArmNextLink('https://management.azure.com/subscriptions?x=1&$skiptoken=a')).toBe(
      'https://management.azure.com/subscriptions?x=1&$skiptoken=a'
    );
    for (const link of [
      'https://evil.example.com/subscriptions',
      'http://management.azure.com/subscriptions',
      'https://management.azure.com.evil.example.com/x',
      'https://user:pw@management.azure.com/x',
      'https://management.azure.com:8443/x',
      'not a url',
    ]) {
      expect(resolveArmNextLink(link), link).toBeNull();
    }
  });

  test('sends the bearer token only to management.azure.com and never follows redirects', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const client = createArmClient({
      getToken,
      fetchImpl: (async (url: string | URL | Request, init?: RequestInit) => {
        calls.push({ url: String(url), init });
        return json({ value: [] });
      }) as typeof fetch,
    });
    await client.getPages('/subscriptions?api-version=2022-12-01', 3, 'Subscriptions');
    expect(calls[0].url).toBe('https://management.azure.com/subscriptions?api-version=2022-12-01');
    expect((calls[0].init?.headers as Record<string, string>).Authorization).toBe('Bearer arm-token');
    expect(calls[0].init?.redirect).toBe('manual');
  });

  test('refuses a disallowed path without calling Azure', async () => {
    let called = false;
    const client = createArmClient({
      getToken,
      fetchImpl: (async () => {
        called = true;
        return json({});
      }) as typeof fetch,
    });
    await expect(client.getJson('/subscriptions/x/resourceGroups/rg')).rejects.toMatchObject({
      kind: 'unavailable',
    });
    expect(called).toBe(false);
  });

  test('follows nextLink pages, and a hostile link yields partial data with a warning', async () => {
    const urls: string[] = [];
    const client = createArmClient({
      getToken,
      sleep: noSleep,
      fetchImpl: (async (url: string | URL | Request) => {
        urls.push(String(url));
        return urls.length === 1
          ? json({ value: [{ n: 1 }], nextLink: 'https://management.azure.com/subscriptions?page=2' })
          : urls.length === 2
            ? json({ value: [{ n: 2 }], nextLink: 'https://evil.example.com/steal' })
            : json({ value: [] });
      }) as typeof fetch,
    });
    const result = await client.getPages('/subscriptions?api-version=2022-12-01', 5, 'Subscriptions');
    expect(result.items).toHaveLength(2);
    expect(result.state).toBe('partial');
    expect(result.warning).toMatch(/unexpected pagination link/);
    expect(urls.every(url => new URL(url).hostname === 'management.azure.com')).toBe(true);
  });

  test('a later page failing yields partial data; the safety limit is reported', async () => {
    let call = 0;
    const failing = createArmClient({
      getToken,
      sleep: noSleep,
      fetchImpl: (async () => {
        call++;
        return call === 1
          ? json({ value: [{}], nextLink: 'https://management.azure.com/subscriptions?page=2' })
          : new Response('{}', { status: 400 });
      }) as typeof fetch,
    });
    expect((await failing.getPages('/subscriptions?api-version=2022-12-01', 5, 'Subscriptions')).state).toBe(
      'partial'
    );

    const endless = createArmClient({
      getToken,
      fetchImpl: (async () =>
        json({ value: [{}], nextLink: 'https://management.azure.com/subscriptions?more=1' })) as typeof fetch,
    });
    const limited = await endless.getPages('/subscriptions?api-version=2022-12-01', 2, 'Subscriptions');
    expect(limited.items).toHaveLength(2);
    expect(limited.warning).toMatch(/2-page safety limit/);
  });

  test('maps HTTP failures: 403 forbidden, 404 not found, 429 retried then throttled', async () => {
    const run = (status: number, headers: Record<string, string> = {}) =>
      createArmClient({
        getToken,
        sleep: noSleep,
        fetchImpl: (async () => new Response('{}', { status, headers })) as typeof fetch,
      })
        .getJson('/subscriptions?api-version=2022-12-01')
        .catch((error: HealthError) => error.kind);
    expect(await run(403)).toBe('forbidden');
    expect(await run(401)).toBe('forbidden');
    expect(await run(404)).toBe('not-found');
    expect(await run(429, { 'retry-after': '0' })).toBe('throttled');
    expect(await run(500)).toBe('unavailable');
    expect(await run(302)).toBe('unavailable');
  });

  test('retries 429 using Retry-After, then succeeds', async () => {
    let call = 0;
    const sleeps: number[] = [];
    const client = createArmClient({
      getToken,
      sleep: async ms => {
        sleeps.push(ms);
      },
      fetchImpl: (async () =>
        ++call === 1 ? new Response('{}', { status: 429, headers: { 'retry-after': '2' } }) : json({ value: [1] })) as typeof fetch,
    });
    expect((await client.getJson('/subscriptions?api-version=2022-12-01')).value).toEqual([1]);
    expect(sleeps).toEqual([2000]);
  });

  test('an unreadable or oversized body is unavailable', async () => {
    const run = (body: BodyInit) =>
      createArmClient({
        getToken,
        fetchImpl: (async () => new Response(body, { status: 200 })) as typeof fetch,
      })
        .getJson('/subscriptions?api-version=2022-12-01')
        .catch((error: HealthError) => error.kind);
    expect(await run('<html>')).toBe('unavailable');
  });
});

test.describe('Azure health snapshot with a mocked ARM', () => {
  const event = (name: string, status: string, level = 'Warning') => ({
    name,
    properties: {
      eventType: 'ServiceIssue',
      status,
      eventLevel: level,
      title: `Event ${name}`,
      impactStartTime: '2026-11-12T00:00:00Z',
      lastUpdateTime: '2026-11-13T00:00:00Z',
      impact: [{ impactedService: 'Storage', impactedRegions: [{ impactedRegion: 'West US' }] }],
    },
  });
  const status = (name: string, state: string) => ({
    id: `/subscriptions/${SUB_A}/resourceGroups/rg/providers/Microsoft.Compute/virtualMachines/${name}/providers/Microsoft.ResourceHealth/availabilityStatuses/current`,
    properties: { availabilityState: state },
  });

  function mockArm(overrides: Partial<Record<'events' | 'emerging' | 'availability', Response>> = {}) {
    const urls: string[] = [];
    const fetchImpl = (async (url: string | URL | Request) => {
      const target = String(url);
      urls.push(target);
      if (target.includes('/events?')) {
        return overrides.events ?? json({ value: [event('ACT-1', 'Active', 'Critical'), event('RES-1', 'Resolved')] });
      }
      if (target.includes('/emergingIssues?')) {
        return (
          overrides.emerging ??
          json({ value: [{ name: 'default', properties: { statusActiveEvents: [], statusBanners: [] } }] })
        );
      }
      return overrides.availability ?? json({ value: [status('vm1', 'Available'), status('vm2', 'Unavailable')] });
    }) as typeof fetch;
    return { urls, client: createArmClient({ getToken: async () => 't', fetchImpl, sleep: async () => undefined }) };
  }

  test('loads events, emerging issues and availability for one subscription', async () => {
    const { client, urls } = mockArm();
    const snapshot = await fetchAzureHealth(client, subscription(SUB_A, 'Prod'), () => NOW);
    expect(snapshot.subscription.displayName).toBe('Prod');
    expect(snapshot.events.map(item => item.id)).toEqual(['ACT-1', 'RES-1']);
    expect(snapshot.services).toMatchObject([{ name: 'Storage', activeEventCount: 1, level: 'interruption' }]);
    expect(snapshot.availability).toMatchObject({ total: 2, available: 1, unavailable: 1 });
    expect(snapshot.resources.map(item => item.name)).toEqual(['vm2']);
    expect(snapshot.sections).toEqual({ events: 'ok', emerging: 'ok', resources: 'ok' });
    expect(snapshot.fetchedAt).toBe(new Date(NOW).toISOString());
    expect(urls.some(url => url.includes(`queryStartTime=${encodeURIComponent('10/14/2026')}`))).toBe(true);
    expect(urls.every(url => url.startsWith('https://management.azure.com/'))).toBe(true);
    expect(urls.filter(url => url.includes(SUB_A))).toHaveLength(2);
  });

  test('a failed section is unavailable with a warning, never silently empty', async () => {
    const { client } = mockArm({ availability: new Response('{}', { status: 503 }) });
    const snapshot = await fetchAzureHealth(client, subscription(SUB_A), () => NOW);
    expect(snapshot.sections.resources).toBe('unavailable');
    expect(snapshot.sections.events).toBe('ok');
    expect(snapshot.warnings.join(' ')).toMatch(/Resource availability is temporarily unavailable/);
    expect(summarizeAzureHealth(snapshot).headline).not.toBe('healthy');
  });

  test('a missing Reader role surfaces as forbidden instead of an empty page', async () => {
    const { client } = mockArm({ events: new Response('{}', { status: 403 }) });
    await expect(fetchAzureHealth(client, subscription(SUB_A), () => NOW)).rejects.toMatchObject({
      kind: 'forbidden',
    });
  });

  test('every section failing throws', async () => {
    const down = () => new Response('{}', { status: 503 });
    const { client } = mockArm({ events: down(), emerging: down(), availability: down() });
    await expect(fetchAzureHealth(client, subscription(SUB_A), () => NOW)).rejects.toBeInstanceOf(HealthError);
  });

  test('impacted resources validate the event id before calling Azure', async () => {
    let called = false;
    const client = createArmClient({
      getToken: async () => 't',
      fetchImpl: (async () => {
        called = true;
        return json({ value: [] });
      }) as typeof fetch,
    });
    await expect(fetchImpactedResources(client, SUB_A, '../../x')).rejects.toMatchObject({ kind: 'not-found' });
    expect(called).toBe(false);

    const ok = createArmClient({
      getToken: async () => 't',
      fetchImpl: (async () =>
        json({ value: [{ properties: { resourceName: 'vm1', targetResourceType: 'Microsoft.Compute/virtualMachines' } }] })) as typeof fetch,
    });
    expect((await fetchImpactedResources(ok, SUB_A, 'BC_1-FXZ')).resources).toMatchObject([{ name: 'vm1' }]);
  });
});

test.describe('environment validation', () => {
  test('accepts Azure Service Health settings and rejects malformed ones by name only', () => {
    expect(
      parseEnv({
        AZURE_HEALTH_SUBSCRIPTION_IDS: `${SUB_A}, ${SUB_B}`,
        AZURE_USE_MANAGED_IDENTITY: 'true',
        AZURE_MANAGED_IDENTITY_CLIENT_ID: SUB_C,
      }).AZURE_HEALTH_SUBSCRIPTION_IDS
    ).toBe(`${SUB_A}, ${SUB_B}`);
    expect(parseEnv({ AZURE_HEALTH_SUBSCRIPTION_IDS: '  ' }).AZURE_HEALTH_SUBSCRIPTION_IDS).toBeUndefined();

    const error = (() => {
      try {
        parseEnv({ AZURE_HEALTH_SUBSCRIPTION_IDS: `${SUB_A}, not-a-guid-secret` });
      } catch (caught) {
        return caught as EnvValidationError;
      }
      return null;
    })();
    expect(error).toBeInstanceOf(EnvValidationError);
    expect(error?.message).toContain('AZURE_HEALTH_SUBSCRIPTION_IDS');
    expect(error?.message).not.toContain('not-a-guid-secret');
  });
});
