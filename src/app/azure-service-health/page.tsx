import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import {
  AzureBanners,
  AzureEmergingIssues,
  AzureEventDetail,
  AzureHealthOverview,
  AzureResourceStatuses,
} from '@/components/AzureHealthSections';
import { AzureSubscriptionPicker } from '@/components/AzureSubscriptionPicker';
import { ServiceHealthEvents } from '@/components/ServiceHealthEvents';
import { ServiceHealthStatusPanel } from '@/components/ServiceHealthStatusPanel';
import { getServiceHealthAccess } from '@/lib/health/access';
import {
  getAzureHealth,
  getAzureImpactedResources,
  isAzureHealthConfigured,
  type AzureImpactedResourcesResult,
} from '@/lib/health/azure';
import { AZURE_SERVICE_HEALTH_PATH, resolveAzureSelection } from '@/lib/health/azure-route';
import { summarizeAzureHealth } from '@/lib/health/azure-summary';
import type { AzureHealthSnapshot, AzureSubscription } from '@/lib/health/azure-types';
import { HealthError, toHealthError } from '@/lib/health/errors';
import { HEALTH_FACET_KEYS, healthListConfig } from '@/lib/health/query';
import { formatHealthDate, isValidHealthIssueId } from '@/lib/health/status';
import type { SubscriptionSelection } from '@/lib/health/subscriptions';
import { parseListParams, queryList } from '@/lib/list-query';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Azure Service Health | Pulse 360',
  description: 'Azure Resource Health events, emerging issues, and resource availability.',
  robots: { index: false, follow: false },
};

type SearchParams = Record<string, string | string[] | undefined>;

interface AzureServiceHealthPageProps {
  searchParams: Promise<SearchParams>;
}

type SubscriptionLoad =
  | { state: 'ready'; selectable: AzureSubscription[]; selection: SubscriptionSelection }
  | { state: 'error'; error: HealthError };

type SnapshotLoad =
  | { state: 'ready'; snapshot: AzureHealthSnapshot }
  | { state: 'error'; error: HealthError };

async function loadSubscriptions(): Promise<SubscriptionLoad> {
  try {
    return { state: 'ready', ...(await resolveAzureSelection()) };
  } catch (error) {
    const healthError = toHealthError(error);
    console.error('Azure subscription load failed:', healthError.kind, healthError.status ?? '');
    return { state: 'error', error: healthError };
  }
}

async function loadSnapshot(subscription: AzureSubscription): Promise<SnapshotLoad> {
  try {
    return { state: 'ready', snapshot: await getAzureHealth(subscription) };
  } catch (error) {
    const healthError = toHealthError(error);
    console.error('Azure Service Health load failed:', healthError.kind, healthError.status ?? '');
    return { state: 'error', error: healthError };
  }
}

function firstParam(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? '';
}

export default async function AzureServiceHealthPage({ searchParams }: AzureServiceHealthPageProps) {
  const access = await getServiceHealthAccess();
  if (access === 'unconfigured') {
    return (
      <section className="mx-auto max-w-2xl px-4 py-16 text-center" role="alert">
        <h1 className="type-h1 text-ink">Azure Service Health unavailable</h1>
        <p className="type-body mt-3 text-ink-muted">
          Anonymous access is disabled by SERVICE_HEALTH_PUBLIC=false. Configure tenant sign-in or
          remove the override to view Service Health data.
        </p>
      </section>
    );
  }
  if (access === 'authentication-required') {
    redirect(`/api/auth/signin?callbackUrl=${encodeURIComponent(AZURE_SERVICE_HEALTH_PATH)}`);
  }

  const rawParams = await searchParams;
  const isConfigured = isAzureHealthConfigured();
  const subscriptions: SubscriptionLoad | null = isConfigured ? await loadSubscriptions() : null;
  const selected =
    subscriptions?.state === 'ready' && subscriptions.selection.kind === 'selected'
      ? subscriptions.selection.subscription
      : null;
  const snapshotLoad = selected ? await loadSnapshot(selected) : null;

  return (
    <div className="min-h-screen">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <header className="mb-6">
          <p className="type-eyebrow text-accent">Azure</p>
          <h1 className="type-h1 mt-1 text-ink">Azure Service Health</h1>
          <p className="type-body mt-2 max-w-3xl text-ink-muted">
            Service Health events, emerging issues, and resource availability for an Azure
            subscription.
          </p>
          <p className="type-meta mt-3 text-ink-subtle">
            Source: Azure Resource Health through Azure Resource Manager
            {snapshotLoad?.state === 'ready' ? (
              <>
                {' · '}
                Refreshed{' '}
                <time dateTime={snapshotLoad.snapshot.fetchedAt} className="whitespace-nowrap">
                  {formatHealthDate(snapshotLoad.snapshot.fetchedAt)}
                </time>
              </>
            ) : null}
            . Always use the Azure portal as the source of truth.
          </p>
        </header>

        {!isConfigured ? (
          <ServiceHealthStatusPanel
            kind="not-configured"
            provider="azure"
            retryHref={AZURE_SERVICE_HEALTH_PATH}
          />
        ) : subscriptions?.state === 'error' ? (
          <ServiceHealthStatusPanel
            kind={subscriptions.error.kind}
            provider="azure"
            retryHref={AZURE_SERVICE_HEALTH_PATH}
          />
        ) : subscriptions ? (
          <AzureHealthBody
            subscriptions={subscriptions}
            snapshotLoad={snapshotLoad}
            rawParams={rawParams}
          />
        ) : null}
      </div>
    </div>
  );
}

async function AzureHealthBody({
  subscriptions,
  snapshotLoad,
  rawParams,
}: {
  subscriptions: Extract<SubscriptionLoad, { state: 'ready' }>;
  snapshotLoad: SnapshotLoad | null;
  rawParams: SearchParams;
}) {
  const { selectable, selection } = subscriptions;
  const selectedId = selection.kind === 'selected' ? selection.subscription.id : null;

  if (selection.kind === 'none') {
    return (
      <div
        role="status"
        data-azure-health-state="no-subscriptions"
        className="type-body-sm rounded-xl border border-line bg-surface px-6 py-8 text-center text-ink"
      >
        <h2 className="type-h3">No Azure subscriptions to show</h2>
        <p className="mx-auto mt-2 max-w-xl text-ink-muted">
          The app identity cannot read any subscription. Assign it the Azure Reader role on each
          subscription to show, and make sure AZURE_HEALTH_SUBSCRIPTION_IDS, if set, lists them.
          Role assignments can take a few minutes to apply.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      {firstParam(rawParams.notice) === 'subscription-unavailable' ? (
        <p
          role="status"
          data-azure-health-notice="subscription-unavailable"
          className="type-body-sm rounded-xl border border-warn/30 bg-warn-soft px-4 py-3 text-warn-ink"
        >
          That subscription is not available to this service, so it was not selected.
        </p>
      ) : null}

      <AzureSubscriptionPicker subscriptions={selectable} selectedId={selectedId} />

      {selection.kind === 'choose' || !snapshotLoad ? (
        <p
          role="status"
          data-azure-health-state="choose-subscription"
          className="type-body-sm rounded-xl border border-line bg-surface px-4 py-6 text-center text-ink-muted"
        >
          Choose a subscription to see its Azure health.
        </p>
      ) : snapshotLoad.state === 'error' ? (
        <ServiceHealthStatusPanel
          kind={snapshotLoad.error.kind}
          provider="azure"
          retryHref={AZURE_SERVICE_HEALTH_PATH}
        />
      ) : (
        <AzureHealthReady
          snapshot={snapshotLoad.snapshot}
          rawParams={rawParams}
          eventId={firstParam(rawParams.event)}
        />
      )}
    </div>
  );
}

async function AzureHealthReady({
  snapshot,
  rawParams,
  eventId,
}: {
  snapshot: AzureHealthSnapshot;
  rawParams: SearchParams;
  eventId: string;
}) {
  const params = parseListParams(rawParams, [...HEALTH_FACET_KEYS]);
  const result = queryList(snapshot.events, params, healthListConfig);
  const summary = summarizeAzureHealth(snapshot);

  const detailEvent = isValidHealthIssueId(eventId)
    ? snapshot.events.find(event => event.id === eventId)
    : undefined;
  let impacted: AzureImpactedResourcesResult | null = null;
  let impactedError: string | null = null;
  if (detailEvent) {
    try {
      impacted = await getAzureImpactedResources(snapshot.subscription.id, detailEvent.id);
    } catch (error) {
      const healthError = toHealthError(error);
      console.error('Azure impacted resources load failed:', healthError.kind, healthError.status ?? '');
      impactedError =
        'Impacted resources could not be loaded. This is not a report that none are affected.';
    }
  }

  return (
    <div className="flex flex-col gap-10">
      <p className="type-body-sm text-ink-muted" data-azure-subscription-name>
        Showing{' '}
        <span className="font-medium text-ink">{snapshot.subscription.displayName}</span>
      </p>

      {snapshot.warnings.length > 0 ? (
        <div
          role="status"
          data-azure-health-warnings
          className="type-body-sm rounded-xl border border-warn/30 bg-warn-soft px-4 py-3 text-warn-ink"
        >
          <p className="font-semibold">Some data may be incomplete</p>
          <ul className="mt-1 list-disc pl-5">
            {snapshot.warnings.map(warning => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <AzureBanners snapshot={snapshot} />
      <AzureHealthOverview snapshot={snapshot} summary={summary} />

      <AzureEmergingIssues snapshot={snapshot} />

      <ServiceHealthEvents
        basePath={AZURE_SERVICE_HEALTH_PATH}
        params={params}
        result={result}
        eventsState={snapshot.sections.events}
        windowDays={snapshot.windowDays}
        getEventHref={event =>
          `${AZURE_SERVICE_HEALTH_PATH}?event=${encodeURIComponent(event.id)}#event-detail`
        }
      />

      {detailEvent ? (
        <AzureEventDetail
          event={detailEvent}
          impacted={impacted}
          impactedError={impactedError}
          basePath={AZURE_SERVICE_HEALTH_PATH}
        />
      ) : null}

      <AzureResourceStatuses snapshot={snapshot} />

      <p className="type-meta text-ink-subtle">
        Events are limited to those updated in the last {snapshot.windowDays} days. Need something
        older?{' '}
        <a
          href="https://portal.azure.com/#view/Microsoft_Azure_Health/AzureHealthBrowseBlade/~/serviceIssues"
          target="_blank"
          rel="noopener noreferrer"
          className="underline"
        >
          Open Azure Service Health in the portal
        </a>
        .
      </p>
    </div>
  );
}
