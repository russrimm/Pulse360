/**
 * Azure Service Health via the Azure Resource Manager REST API
 * (`Microsoft.ResourceHealth` on management.azure.com): subscription Service
 * Health events, tenant emerging issues, resource availability statuses and
 * impacted resources.
 *
 * Pure of Next.js and the database so it can be unit tested with an injected
 * `fetch`. The app identity needs the Azure RBAC Reader role on each
 * subscription it should show.
 */
import { getArmToken, ARM_RESOURCE } from '../azure-token';
import type {
  AvailabilityState,
  AzureAvailabilitySummary,
  AzureBanner,
  AzureHealthSnapshot,
  AzureImpactedResource,
  AzureResourceStatus,
  AzureSubscription,
} from './azure-types';
import { HealthError } from './errors';
import { readBodyCapped } from './http';
import { normalizeSubscriptions } from './subscriptions';
import { compareEvents, compareServicesByImpact, isValidHealthIssueId } from './status';
import type {
  HealthEvent,
  HealthLevel,
  HealthPost,
  HealthSectionState,
  HealthSeverity,
  HealthService,
} from './types';

export const ARM_API_VERSION = '2025-05-01';
const SUBSCRIPTIONS_API_VERSION = '2022-12-01';

export const AZURE_HEALTH_WINDOW_DAYS = 30;
/** Cap on the non-available resources kept in a snapshot. */
export const MAX_LISTED_RESOURCES = 200;

const PAGE_LIMITS = { subscriptions: 10, events: 10, emerging: 5, availability: 20, impacted: 10 };
const MAX_ATTEMPTS = 3;
const BASE_RETRY_DELAY_MS = 250;
const MAX_RETRY_DELAY_MS = 3_000;
const REQUEST_TIMEOUT_MS = 20_000;
const MAX_RESPONSE_BYTES = 8 * 1024 * 1024;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_TEXT_LENGTH = 2_000;

type EnvSource = Record<string, string | undefined>;

export interface ArmClientOptions {
  env?: EnvSource;
  fetchImpl?: typeof fetch;
  /** Overrides token acquisition (defaults to the shared app-only ARM token). */
  getToken?: () => Promise<string>;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

export interface PagedResult {
  items: unknown[];
  state: HealthSectionState;
  warning?: string;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function retryDelayMs(response: Response, attempt: number): number {
  const seconds = Number(response.headers.get('retry-after'));
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(MAX_RETRY_DELAY_MS, seconds * 1000);
  return Math.min(MAX_RETRY_DELAY_MS, BASE_RETRY_DELAY_MS * 2 ** (attempt - 1));
}

/** The only paths the app ever asks ARM for. Anything else is a bug or an attack. */
const ALLOWED_PATH_PATTERNS = [
  /^\/subscriptions\?/,
  /^\/providers\/Microsoft\.ResourceHealth\/emergingIssues\?/,
  /^\/subscriptions\/[0-9a-f-]{36}\/providers\/Microsoft\.ResourceHealth\/(?:events|availabilityStatuses)\?/i,
  /^\/subscriptions\/[0-9a-f-]{36}\/providers\/Microsoft\.ResourceHealth\/events\/[A-Za-z0-9_-]{1,64}\/impactedResources\?/i,
];

export function isAllowedArmPath(path: string): boolean {
  return ALLOWED_PATH_PATTERNS.some(pattern => pattern.test(path));
}

/**
 * Keep pagination on management.azure.com. ARM returns absolute `nextLink`
 * URLs; anything pointing elsewhere is refused so the bearer token is never
 * sent to an unexpected origin.
 */
export function resolveArmNextLink(nextLink: string): string | null {
  let url: URL;
  try {
    url = new URL(nextLink);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.hostname.toLowerCase() !== new URL(ARM_RESOURCE).hostname) {
    return null;
  }
  if (url.username || url.password || (url.port && url.port !== '443')) return null;
  return `${ARM_RESOURCE}${url.pathname}${url.search}`;
}

export function createArmClient(options: ArmClientOptions = {}) {
  const {
    env = process.env,
    fetchImpl = fetch,
    sleep = defaultSleep,
    getToken = () => getArmToken({ env, fetchImpl }),
  } = options;

  async function getJson(target: string, isAbsolute = false): Promise<Record<string, unknown>> {
    if (!isAbsolute && !isAllowedArmPath(target)) {
      throw new HealthError('unavailable', 'Refusing an unexpected Azure Resource Manager path');
    }
    const url = isAbsolute ? target : `${ARM_RESOURCE}${target}`;

    for (let attempt = 1; ; attempt++) {
      const token = await getToken();
      let response: Response;
      try {
        response = await fetchImpl(url, {
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
          redirect: 'manual',
          cache: 'no-store',
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
      } catch {
        if (attempt < MAX_ATTEMPTS) {
          await sleep(Math.min(MAX_RETRY_DELAY_MS, BASE_RETRY_DELAY_MS * 2 ** (attempt - 1)));
          continue;
        }
        throw new HealthError('unavailable', 'Azure Resource Manager request failed');
      }

      if (response.ok) {
        try {
          const bytes = await readBodyCapped(response, MAX_RESPONSE_BYTES);
          if (!bytes) throw new Error('too large');
          const parsed: unknown = JSON.parse(Buffer.from(bytes).toString('utf8'));
          return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
        } catch {
          throw new HealthError('unavailable', 'Azure Resource Manager returned an unreadable response', 502);
        }
      }

      if (response.status === 401 || response.status === 403) {
        throw new HealthError(
          'forbidden',
          `Azure Resource Manager returned ${response.status}; the identity needs the Reader role`,
          response.status
        );
      }
      if (response.status === 404) throw new HealthError('not-found', 'Not found', 404);
      if ((response.status === 429 || response.status >= 500) && attempt < MAX_ATTEMPTS) {
        await sleep(retryDelayMs(response, attempt));
        continue;
      }
      throw new HealthError(
        response.status === 429 ? 'throttled' : 'unavailable',
        `Azure Resource Manager returned ${response.status}`,
        response.status
      );
    }
  }

  async function getPages(path: string, maxPages: number, label: string): Promise<PagedResult> {
    const items: unknown[] = [];
    let target: string | null = path;
    let isAbsolute = false;
    let pages = 0;

    while (target && pages < maxPages) {
      let page: Record<string, unknown>;
      try {
        page = await getJson(target, isAbsolute);
      } catch (error) {
        if (pages === 0) throw error;
        return {
          items,
          state: 'partial',
          warning: `${label} stopped after ${pages} page${pages === 1 ? '' : 's'} because a later page failed. Results are partial.`,
        };
      }
      pages++;
      if (Array.isArray(page.value)) items.push(...page.value);

      const next = typeof page.nextLink === 'string' && page.nextLink ? page.nextLink : null;
      if (!next) {
        target = null;
      } else {
        target = resolveArmNextLink(next);
        isAbsolute = true;
        if (!target) {
          return {
            items,
            state: 'partial',
            warning: `${label} returned an unexpected pagination link. Results are partial.`,
          };
        }
      }
    }

    if (target) {
      return {
        items,
        state: 'partial',
        warning: `${label} reached its ${maxPages}-page safety limit. Results are partial.`,
      };
    }
    return { items, state: 'ok' };
  }

  return { getJson, getPages };
}

export type ArmClient = ReturnType<typeof createArmClient>;

// ── Normalization ───────────────────────────────────────────────────────────

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asIsoOrEmpty(value: unknown): string {
  const text = asString(value);
  return text && !Number.isNaN(Date.parse(text)) ? new Date(text).toISOString() : '';
}

const HTML_ENTITIES: Record<string, string> = {
  '&nbsp;': ' ',
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
};

/** ARM summaries are HTML. The UI renders plain text only, so strip markup here. */
export function htmlToText(html: string): string {
  const text = html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
    .replace(/<\s*(br|\/p|\/div|\/li|\/h\d)\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(?:nbsp|amp|lt|gt|quot|apos|#39);/g, entity => HTML_ENTITIES[entity] ?? entity)
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
  return text.length > MAX_TEXT_LENGTH ? `${text.slice(0, MAX_TEXT_LENGTH).trimEnd()}…` : text;
}

function distinct(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

function summarizeList(values: string[], limit: number): string {
  if (values.length <= limit) return values.join(', ');
  return `${values.slice(0, limit).join(', ')} +${values.length - limit} more`;
}

const EVENT_TYPE_LABELS: Record<string, string> = {
  serviceissue: 'Service issue',
  plannedmaintenance: 'Planned maintenance',
  healthadvisory: 'Health advisory',
  securityadvisory: 'Security advisory',
  rca: 'Root cause analysis',
};

function eventTypeLabel(type: string): string {
  const known = EVENT_TYPE_LABELS[type.toLowerCase()];
  if (known) return known;
  return type
    ? type.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, character => character.toUpperCase())
    : 'Event';
}

function classificationFor(type: string): HealthEvent['classification'] {
  switch (type.toLowerCase()) {
    case 'serviceissue':
      return 'incident';
    case 'plannedmaintenance':
    case 'healthadvisory':
    case 'securityadvisory':
      return 'advisory';
    default:
      return 'other';
  }
}

/** Colour level for an event; the chip text comes from the event type. */
export function levelForArmEvent(type: string, eventLevel: string, isActive: boolean): HealthLevel {
  if (!isActive) return 'operational';
  switch (type.toLowerCase()) {
    case 'serviceissue':
      return eventLevel.toLowerCase() === 'critical' ? 'interruption' : 'degraded';
    case 'plannedmaintenance':
      return 'degraded';
    case 'healthadvisory':
    case 'securityadvisory':
      return 'investigating';
    default:
      return 'unknown';
  }
}

function severityForArm(level: string, isActive: boolean): HealthSeverity {
  if (!isActive) return 'informational';
  switch (level.toLowerCase()) {
    case 'critical':
    case 'error':
      return 'critical';
    case 'warning':
      return 'warning';
    default:
      return 'informational';
  }
}

function normalizeUpdates(impact: unknown): HealthPost[] {
  if (!Array.isArray(impact)) return [];
  const seen = new Set<string>();
  const posts: HealthPost[] = [];
  for (const service of impact) {
    const regions = asRecord(service)?.impactedRegions;
    if (!Array.isArray(regions)) continue;
    for (const region of regions) {
      const updates = asRecord(region)?.updates;
      if (!Array.isArray(updates)) continue;
      for (const update of updates) {
        const record = asRecord(update);
        const content = htmlToText(asString(record?.summary));
        const createdAt = asIsoOrEmpty(record?.updateDateTime);
        const key = `${createdAt}|${content}`;
        if (!content || seen.has(key)) continue;
        seen.add(key);
        posts.push({ createdAt, kind: 'update', contentType: 'text', content });
      }
    }
  }
  return posts.sort((a, b) => Date.parse(a.createdAt || '') - Date.parse(b.createdAt || ''));
}

export function normalizeArmEvent(raw: unknown): HealthEvent | null {
  const event = asRecord(raw);
  const id = asString(event?.name);
  const props = asRecord(event?.properties);
  if (!event || !props || !id || !isValidHealthIssueId(id)) return null;

  const type = asString(props.eventType);
  const status = asString(props.status);
  const isActive = status.toLowerCase() === 'active';
  const level = levelForArmEvent(type, asString(props.eventLevel) || asString(props.level), isActive);
  const impact = Array.isArray(props.impact) ? props.impact : [];
  const services = distinct(impact.map(entry => asString(asRecord(entry)?.impactedService)));
  const regions = distinct(
    impact.flatMap(entry => {
      const list = asRecord(entry)?.impactedRegions;
      return Array.isArray(list) ? list.map(region => asString(asRecord(region)?.impactedRegion)) : [];
    })
  );
  const startedAt = asIsoOrEmpty(props.impactStartTime);
  const summary = htmlToText(
    asString(props.summary) || asString(asRecord(props.article)?.articleContent) || asString(props.header)
  );
  const tags = Array.isArray(props.eventTags)
    ? props.eventTags.filter((tag): tag is string => typeof tag === 'string' && tag.length > 0)
    : [];

  const details = [
    { name: 'Event type', value: eventTypeLabel(type) },
    { name: 'Event level', value: asString(props.eventLevel) || asString(props.level) },
    { name: 'Source', value: asString(props.eventSource) },
    { name: 'Tags', value: tags.join(', ') },
  ].filter(detail => detail.value);

  return {
    id,
    provider: 'azure',
    title: asString(props.title) || id,
    service: summarizeList(services, 3) || 'Azure',
    feature: summarizeList(regions, 4),
    featureGroup: eventTypeLabel(type),
    classification: classificationFor(type),
    severity: severityForArm(asString(props.eventLevel) || asString(props.level), isActive),
    level,
    statusLabel: eventTypeLabel(type),
    isActive,
    impact: summary,
    startedAt,
    lastModifiedAt: asIsoOrEmpty(props.lastUpdateTime) || startedAt,
    endedAt: isActive ? null : asIsoOrEmpty(props.impactMitigationTime) || null,
    origin: asString(props.eventSource),
    hasPostIncidentReview: false,
    details,
    posts: normalizeUpdates(props.impact),
  };
}

export interface NormalizedEmergingIssues {
  events: HealthEvent[];
  banners: AzureBanner[];
}

/** Flatten the `emergingIssues` collection (normally one "default" entry). */
export function normalizeEmergingIssues(rawItems: unknown[]): NormalizedEmergingIssues {
  const events: HealthEvent[] = [];
  const banners: AzureBanner[] = [];

  for (const rawItem of rawItems) {
    const container = asRecord(rawItem);
    const props = asRecord(container?.properties) ?? container;
    if (!props) continue;

    const active = Array.isArray(props.statusActiveEvents) ? props.statusActiveEvents : [];
    active.forEach(raw => {
      const item = asRecord(raw);
      if (!item) return;
      const stage = asString(item.stage);
      const isActive = stage.toLowerCase() !== 'archive';
      const severity = asString(item.severity);
      const startedAt = asIsoOrEmpty(item.startTime);
      const impacts = Array.isArray(item.impacts)
        ? distinct(item.impacts.map(entry => asString(asRecord(entry)?.name)))
        : [];
      const trackingId = asString(item.trackingId);
      events.push({
        id: isValidHealthIssueId(trackingId) ? trackingId : `emerging-${events.length}`,
        provider: 'azure',
        title: asString(item.title) || 'Emerging issue',
        service: summarizeList(impacts, 3) || 'Azure',
        feature: '',
        featureGroup: 'Emerging issue',
        classification: 'incident',
        severity: severityForArm(severity, isActive),
        level: !isActive
          ? 'operational'
          : severity.toLowerCase() === 'error'
            ? 'interruption'
            : severity.toLowerCase() === 'warning'
              ? 'degraded'
              : 'investigating',
        statusLabel: stage || 'Emerging issue',
        isActive,
        impact: htmlToText(asString(item.description)),
        startedAt,
        lastModifiedAt: asIsoOrEmpty(item.lastModifiedTime) || startedAt,
        endedAt: null,
        origin: 'EmergingIssue',
        hasPostIncidentReview: false,
        details: [],
        posts: [],
      });
    });

    const rawBanners = Array.isArray(props.statusBanners) ? props.statusBanners : [];
    for (const raw of rawBanners) {
      const banner = asRecord(raw);
      const title = asString(banner?.title);
      const message = htmlToText(asString(banner?.message));
      if (!banner || (!title && !message)) continue;
      banners.push({
        title: title || 'Notice',
        message,
        lastModifiedAt: asIsoOrEmpty(banner.lastModifiedTime),
      });
    }
  }

  return { events: events.sort(compareEvents), banners };
}

const AVAILABILITY_LABELS: Record<AvailabilityState, string> = {
  available: 'Available',
  unavailable: 'Unavailable',
  degraded: 'Degraded',
  unknown: 'Unknown',
};

export function availabilityStateLabel(state: AvailabilityState): string {
  return AVAILABILITY_LABELS[state];
}

function availabilityStateFrom(value: string): AvailabilityState {
  const normalized = value.toLowerCase();
  return normalized === 'available' || normalized === 'unavailable' || normalized === 'degraded'
    ? normalized
    : 'unknown';
}

const STATUS_SUFFIX = /\/providers\/Microsoft\.ResourceHealth\/availabilityStatuses\/[^/]+$/i;

export interface ParsedResourceId {
  resourceId: string;
  name: string;
  type: string;
  resourceGroup: string;
}

/** Split an ARM resource ID into its name, provider type and resource group. */
export function parseResourceId(id: string): ParsedResourceId {
  const resourceId = id.replace(STATUS_SUFFIX, '');
  const resourceGroup = /\/resourceGroups\/([^/]+)/i.exec(resourceId)?.[1] ?? '';
  const providerIndex = resourceId.toLowerCase().lastIndexOf('/providers/');
  const segments = providerIndex >= 0 ? resourceId.slice(providerIndex + '/providers/'.length).split('/') : [];
  const namespace = segments[0] ?? '';
  const typeSegments = segments.slice(1).filter((_, index) => index % 2 === 0);
  return {
    resourceId,
    name: segments.length > 1 ? (segments[segments.length - 1] ?? '') : (resourceId.split('/').pop() ?? ''),
    type: namespace ? [namespace, ...typeSegments].join('/') : '',
    resourceGroup,
  };
}

export function normalizeAvailabilityStatus(raw: unknown): AzureResourceStatus | null {
  const item = asRecord(raw);
  const props = asRecord(item?.properties);
  const id = asString(item?.id);
  if (!item || !props || !id) return null;

  const parsed = parseResourceId(id);
  const state = availabilityStateFrom(asString(props.availabilityState));
  return {
    resourceId: parsed.resourceId,
    name: parsed.name,
    type: parsed.type,
    resourceGroup: parsed.resourceGroup,
    location: asString(item.location),
    state,
    stateLabel: availabilityStateLabel(state),
    title: asString(props.title),
    summary: htmlToText(asString(props.summary) || asString(props.detailedStatus)),
    reasonType: asString(props.reasonType),
    occurredAt: asIsoOrEmpty(props.occurredTime),
    resolutionEta: asIsoOrEmpty(props.resolutionETA),
    eventId: asString(props.healthEventId),
  };
}

const STATE_RANK: Record<AvailabilityState, number> = {
  unavailable: 0,
  degraded: 1,
  unknown: 2,
  available: 3,
};

export interface AvailabilityResult {
  summary: AzureAvailabilitySummary;
  /** Non-available resources, worst first, capped at MAX_LISTED_RESOURCES. */
  resources: AzureResourceStatus[];
  isTruncated: boolean;
}

export function summarizeAvailability(
  rawItems: unknown[],
  limit: number = MAX_LISTED_RESOURCES
): AvailabilityResult {
  const summary: AzureAvailabilitySummary = { total: 0, available: 0, unavailable: 0, degraded: 0, unknown: 0 };
  const nonAvailable: AzureResourceStatus[] = [];

  for (const raw of rawItems) {
    const status = normalizeAvailabilityStatus(raw);
    if (!status) continue;
    summary.total++;
    summary[status.state]++;
    if (status.state !== 'available') nonAvailable.push(status);
  }

  nonAvailable.sort(
    (a, b) => STATE_RANK[a.state] - STATE_RANK[b.state] || a.name.localeCompare(b.name)
  );
  return {
    summary,
    resources: nonAvailable.slice(0, limit),
    isTruncated: nonAvailable.length > limit,
  };
}

export function normalizeImpactedResource(raw: unknown): AzureImpactedResource | null {
  const item = asRecord(raw);
  const props = asRecord(item?.properties);
  if (!item || !props) return null;
  const targetId = asString(props.targetResourceId);
  const parsed = targetId ? parseResourceId(targetId) : null;
  const name = asString(props.resourceName) || parsed?.name || asString(item.name);
  if (!name) return null;
  return {
    id: targetId || asString(item.id) || name,
    name,
    type: asString(props.targetResourceType) || parsed?.type || '',
    resourceGroup: asString(props.resourceGroup) || parsed?.resourceGroup || '',
    region: asString(props.targetRegion),
    status: asString(props.status),
    maintenanceStartAt: asIsoOrEmpty(props.maintenanceStartTime),
    maintenanceEndAt: asIsoOrEmpty(props.maintenanceEndTime),
  };
}

/** Services named by active events, worst first. Azure has no per-tenant service roll-up. */
export function buildAffectedServices(events: HealthEvent[]): HealthService[] {
  const byName = new Map<string, HealthService>();
  for (const event of events) {
    if (!event.isActive) continue;
    for (const rawName of event.service.split(', ')) {
      const name = rawName.replace(/\s\+\d+ more$/, '').trim();
      if (!name) continue;
      const existing = byName.get(name);
      if (existing) {
        existing.activeEventCount++;
        if (compareServicesByImpact({ ...existing, level: event.level }, existing) < 0) {
          existing.level = event.level;
          existing.statusLabel = event.statusLabel;
        }
      } else {
        byName.set(name, {
          id: name,
          provider: 'azure',
          name,
          level: event.level,
          statusLabel: event.statusLabel,
          activeEventCount: 1,
        });
      }
    }
  }
  return [...byName.values()].sort(compareServicesByImpact);
}

// ── Fetchers ────────────────────────────────────────────────────────────────

/** Subscriptions the app identity can read. Throws HealthError on a first-page failure. */
export async function fetchAzureSubscriptions(
  client: ArmClient
): Promise<{ subscriptions: AzureSubscription[]; isComplete: boolean; warning?: string }> {
  const result = await client.getPages(
    `/subscriptions?api-version=${SUBSCRIPTIONS_API_VERSION}`,
    PAGE_LIMITS.subscriptions,
    'Subscription discovery'
  );
  return {
    subscriptions: normalizeSubscriptions(result.items),
    isComplete: result.state === 'ok',
    warning: result.warning,
  };
}

export async function fetchEmergingIssues(client: ArmClient) {
  const result = await client.getPages(
    `/providers/Microsoft.ResourceHealth/emergingIssues?api-version=${ARM_API_VERSION}`,
    PAGE_LIMITS.emerging,
    'Emerging issues'
  );
  return { ...normalizeEmergingIssues(result.items), state: result.state, warning: result.warning };
}

/** `queryStartTime` takes M/D/YYYY and filters on the event's last update. */
export function formatQueryStartTime(date: Date): string {
  return `${date.getUTCMonth() + 1}/${date.getUTCDate()}/${date.getUTCFullYear()}`;
}

export async function fetchSubscriptionEvents(
  client: ArmClient,
  subscriptionId: string,
  now: number = Date.now()
) {
  const since = formatQueryStartTime(new Date(now - AZURE_HEALTH_WINDOW_DAYS * DAY_MS));
  const result = await client.getPages(
    `/subscriptions/${encodeURIComponent(subscriptionId)}/providers/Microsoft.ResourceHealth/events?api-version=${ARM_API_VERSION}&queryStartTime=${encodeURIComponent(since)}`,
    PAGE_LIMITS.events,
    'Service Health events'
  );
  const events = result.items
    .map(normalizeArmEvent)
    .filter((event): event is HealthEvent => event !== null)
    .sort(compareEvents);
  return { events, state: result.state, warning: result.warning };
}

export async function fetchAvailabilityStatuses(client: ArmClient, subscriptionId: string) {
  const result = await client.getPages(
    `/subscriptions/${encodeURIComponent(subscriptionId)}/providers/Microsoft.ResourceHealth/availabilityStatuses?api-version=${ARM_API_VERSION}`,
    PAGE_LIMITS.availability,
    'Resource availability'
  );
  return { ...summarizeAvailability(result.items), state: result.state, warning: result.warning };
}

export async function fetchImpactedResources(
  client: ArmClient,
  subscriptionId: string,
  eventId: string
) {
  if (!isValidHealthIssueId(eventId)) throw new HealthError('not-found', 'Event not found', 404);
  const result = await client.getPages(
    `/subscriptions/${encodeURIComponent(subscriptionId)}/providers/Microsoft.ResourceHealth/events/${encodeURIComponent(eventId)}/impactedResources?api-version=${ARM_API_VERSION}`,
    PAGE_LIMITS.impacted,
    'Impacted resources'
  );
  const resources = result.items
    .map(normalizeImpactedResource)
    .filter((resource): resource is AzureImpactedResource => resource !== null)
    .sort((a, b) => a.name.localeCompare(b.name));
  return { resources, state: result.state, warning: result.warning };
}

function sectionOf(state: HealthSectionState | 'failed'): HealthSectionState {
  return state === 'failed' ? 'unavailable' : state;
}

/**
 * Events, emerging issues and resource availability for a subscription that
 * has already been checked against the readable-subscription list. Throws
 * HealthError when nothing could be loaded or the identity lacks the Reader
 * role; other partial failures degrade to per-section states.
 */
export async function fetchAzureHealth(
  client: ArmClient,
  subscription: AzureSubscription,
  now: () => number = Date.now
): Promise<AzureHealthSnapshot> {
  const [events, emerging, availability] = await Promise.allSettled([
    fetchSubscriptionEvents(client, subscription.id, now()),
    fetchEmergingIssues(client),
    fetchAvailabilityStatuses(client, subscription.id),
  ]);

  // Permission and configuration problems need fixing before any data is trustworthy.
  for (const result of [events, emerging, availability]) {
    if (
      result.status === 'rejected' &&
      result.reason instanceof HealthError &&
      (result.reason.kind === 'forbidden' || result.reason.kind === 'not-configured')
    ) {
      throw result.reason;
    }
  }
  if (events.status === 'rejected' && emerging.status === 'rejected' && availability.status === 'rejected') {
    throw events.reason;
  }

  const warnings: string[] = [];
  if (events.status === 'fulfilled' && events.value.warning) warnings.push(events.value.warning);
  if (events.status === 'rejected') warnings.push('Service Health events are temporarily unavailable.');
  if (emerging.status === 'fulfilled' && emerging.value.warning) warnings.push(emerging.value.warning);
  if (emerging.status === 'rejected') warnings.push('Emerging issues are temporarily unavailable.');
  if (availability.status === 'fulfilled' && availability.value.warning) {
    warnings.push(availability.value.warning);
  }
  if (availability.status === 'rejected') warnings.push('Resource availability is temporarily unavailable.');

  const eventList = events.status === 'fulfilled' ? events.value.events : [];
  const availabilityValue = availability.status === 'fulfilled' ? availability.value : null;

  return {
    provider: 'azure',
    fetchedAt: new Date(now()).toISOString(),
    windowDays: AZURE_HEALTH_WINDOW_DAYS,
    subscription,
    services: buildAffectedServices(eventList),
    events: eventList,
    emerging: emerging.status === 'fulfilled' ? emerging.value.events : [],
    banners: emerging.status === 'fulfilled' ? emerging.value.banners : [],
    resources: availabilityValue?.resources ?? [],
    availability: availabilityValue?.summary ?? {
      total: 0,
      available: 0,
      unavailable: 0,
      degraded: 0,
      unknown: 0,
    },
    isResourceListTruncated: availabilityValue?.isTruncated ?? false,
    sections: {
      events: sectionOf(events.status === 'fulfilled' ? events.value.state : 'failed'),
      emerging: sectionOf(emerging.status === 'fulfilled' ? emerging.value.state : 'failed'),
      resources: sectionOf(availability.status === 'fulfilled' ? availability.value.state : 'failed'),
    },
    warnings,
  };
}
