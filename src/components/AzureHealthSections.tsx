import Link from 'next/link';
import { HealthEventCard } from '@/components/HealthEventCard';
import { StatusChip, type ChipTone } from '@/components/StatusChip';
import type {
  AzureHealthSnapshot,
  AzureImpactedResource,
  AzureResourceStatus,
  AvailabilityState,
} from '@/lib/health/azure-types';
import type { AzureHealthSummary } from '@/lib/health/azure-summary';
import type { AzureImpactedResourcesResult } from '@/lib/health/azure';
import { formatHealthDate } from '@/lib/health/status';
import type { HealthEvent } from '@/lib/health/types';

const STATE_TONES: Record<AvailabilityState, ChipTone> = {
  available: 'ok',
  unavailable: 'critical',
  degraded: 'warn',
  unknown: 'neutral',
};

const bannerTone = {
  ok: 'border-ok/30 bg-ok-soft text-ok-ink',
  warn: 'border-warn/30 bg-warn-soft text-warn-ink',
  neutral: 'border-line bg-surface text-ink',
} as const;

function plural(count: number, noun: string): string {
  return `${count.toLocaleString('en-US')} ${noun}${count === 1 ? '' : 's'}`;
}

function headline(summary: AzureHealthSummary): { text: string; tone: keyof typeof bannerTone } {
  switch (summary.headline) {
    case 'healthy':
      return { text: 'No active Azure incidents, and all checked resources are available.', tone: 'ok' };
    case 'impact':
      return {
        text: `${plural(summary.criticalEventCount, 'critical event')} and ${plural(summary.unhealthyResourceCount, 'resource')} unavailable or degraded in this subscription.`,
        tone: 'warn',
      };
    case 'advisories-only':
      return {
        text: `${plural(summary.activeEventCount + summary.activeEmergingCount, 'active event')} and ${plural(summary.unhealthyResourceCount, 'resource')} unavailable or degraded.`,
        tone: 'warn',
      };
    case 'unknown':
      return {
        text: 'Some Azure health data could not be loaded, so overall health is not confirmed.',
        tone: 'neutral',
      };
  }
}

export function AzureHealthOverview({
  snapshot,
  summary,
}: {
  snapshot: AzureHealthSnapshot;
  summary: AzureHealthSummary;
}) {
  const copy = headline(summary);
  const { availability } = snapshot;

  return (
    <section aria-labelledby="azure-overview-heading" data-azure-health-section="overview">
      <h2 id="azure-overview-heading" className="type-h3 mb-3 text-ink">
        Status
      </h2>
      <p
        role="status"
        data-azure-health-headline={summary.headline}
        className={`type-body-sm mb-4 rounded-xl border px-4 py-3 font-medium ${bannerTone[copy.tone]}`}
      >
        {copy.text}
      </p>

      {snapshot.sections.resources === 'unavailable' ? null : (
        <dl
          data-azure-availability-summary
          className="type-body-sm grid grid-cols-2 gap-3 sm:grid-cols-4"
        >
          {(
            [
              ['Available', availability.available, 'available'],
              ['Degraded', availability.degraded, 'degraded'],
              ['Unavailable', availability.unavailable, 'unavailable'],
              ['Unknown', availability.unknown, 'unknown'],
            ] as const
          ).map(([label, count, state]) => (
            <div
              key={state}
              data-availability-state={state}
              className="rounded-xl border border-line bg-surface px-4 py-3"
            >
              <dt className="type-meta font-semibold uppercase tracking-wide text-ink-subtle">{label}</dt>
              <dd className="type-h3 mt-0.5 tabular-nums text-ink">{count.toLocaleString('en-US')}</dd>
            </div>
          ))}
        </dl>
      )}

      {snapshot.services.length > 0 ? (
        <p className="type-body-sm mt-4 text-ink-muted">
          <span className="font-medium text-ink">Services with active events:</span>{' '}
          {snapshot.services.map(service => service.name).join(', ')}
        </p>
      ) : null}
    </section>
  );
}

export function AzureBanners({ snapshot }: { snapshot: AzureHealthSnapshot }) {
  if (snapshot.banners.length === 0) return null;
  return (
    <ul className="flex flex-col gap-2" data-azure-health-banners>
      {snapshot.banners.map((banner, index) => (
        <li
          key={`${banner.title}-${index}`}
          role="status"
          className="type-body-sm rounded-xl border border-warn/30 bg-warn-soft px-4 py-3 text-warn-ink"
        >
          <p className="font-semibold">{banner.title}</p>
          {banner.message ? <p className="mt-1 whitespace-pre-line">{banner.message}</p> : null}
        </li>
      ))}
    </ul>
  );
}

export function AzureEmergingIssues({ snapshot }: { snapshot: AzureHealthSnapshot }) {
  const events = snapshot.emerging.filter(event => event.isActive);

  return (
    <section
      id="emerging-issues"
      aria-labelledby="azure-emerging-heading"
      data-azure-health-section="emerging"
      className="scroll-mt-40"
    >
      <h2 id="azure-emerging-heading" className="type-h3 text-ink">
        Emerging issues
      </h2>
      <p className="type-body-sm mt-1 text-ink-muted">
        Problems Microsoft is still scoping. They apply across Azure, not only to this subscription.
      </p>

      {snapshot.sections.emerging === 'unavailable' ? (
        <div
          role="alert"
          data-azure-health-section-state="emerging-unavailable"
          className="type-body-sm mt-3 rounded-xl border border-warn/30 bg-warn-soft px-4 py-5 text-warn-ink"
        >
          Emerging issues could not be loaded. This is not a report that there are none.
        </div>
      ) : events.length === 0 ? (
        <p
          role="status"
          data-azure-health-section-state="emerging-empty"
          className="type-body-sm mt-3 rounded-xl border border-line bg-surface px-4 py-5 text-center text-ink-muted"
        >
          No emerging issues are being reported.
        </p>
      ) : (
        <ul className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {events.map(event => (
            <HealthEventCard key={event.id} event={event} href="#emerging-issues" />
          ))}
        </ul>
      )}
    </section>
  );
}

export function AzureResourceStatuses({ snapshot }: { snapshot: AzureHealthSnapshot }) {
  const { resources } = snapshot;

  return (
    <section
      id="resources"
      aria-labelledby="azure-resources-heading"
      data-azure-health-section="resources"
      className="scroll-mt-40"
    >
      <h2 id="azure-resources-heading" className="type-h3 text-ink">
        Resource availability
      </h2>
      <p className="type-body-sm mt-1 text-ink-muted">
        Resources in this subscription that are not reporting as available.
      </p>

      {snapshot.sections.resources === 'unavailable' ? (
        <div
          role="alert"
          data-azure-health-section-state="resources-unavailable"
          className="type-body-sm mt-3 rounded-xl border border-warn/30 bg-warn-soft px-4 py-5 text-warn-ink"
        >
          Resource availability could not be loaded. This is not a report that all resources are
          available.
        </div>
      ) : resources.length === 0 ? (
        <p
          role="status"
          data-azure-health-section-state="resources-empty"
          className="type-body-sm mt-3 rounded-xl border border-line bg-surface px-4 py-5 text-center text-ink-muted"
        >
          {snapshot.availability.total === 0
            ? 'No resources reported an availability status for this subscription.'
            : `All ${snapshot.availability.total.toLocaleString('en-US')} resources are available.`}
        </p>
      ) : (
        <div className="mt-3 overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="type-body-sm w-full min-w-[40rem] text-left" data-azure-resource-table>
            <caption className="sr-only">Resources that are unavailable, degraded, or unknown</caption>
            <thead className="type-meta border-b border-line text-ink-subtle">
              <tr>
                <th scope="col" className="px-4 py-2 font-semibold">Resource</th>
                <th scope="col" className="px-4 py-2 font-semibold">State</th>
                <th scope="col" className="px-4 py-2 font-semibold">Type</th>
                <th scope="col" className="px-4 py-2 font-semibold">Resource group</th>
                <th scope="col" className="px-4 py-2 font-semibold">Since</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {resources.map(resource => (
                <ResourceRow key={resource.resourceId} resource={resource} />
              ))}
            </tbody>
          </table>
        </div>
      )}
      {snapshot.isResourceListTruncated ? (
        <p className="type-meta mt-2 text-ink-subtle">
          Showing the {resources.length.toLocaleString('en-US')} most severe resources.
        </p>
      ) : null}
    </section>
  );
}

function ResourceRow({ resource }: { resource: AzureResourceStatus }) {
  return (
    <tr data-resource-name={resource.name} className="align-top">
      <th scope="row" className="min-w-0 px-4 py-2 font-medium text-ink">
        <span className="break-words">{resource.name}</span>
        {resource.title ? (
          <span className="type-meta mt-0.5 block font-normal text-ink-subtle">{resource.title}</span>
        ) : null}
      </th>
      <td className="px-4 py-2">
        <StatusChip tone={STATE_TONES[resource.state]}>{resource.stateLabel}</StatusChip>
      </td>
      <td className="break-words px-4 py-2 text-ink-muted">{resource.type || 'Not available'}</td>
      <td className="break-words px-4 py-2 text-ink-muted">{resource.resourceGroup || 'Not available'}</td>
      <td className="px-4 py-2 text-ink-muted">{formatHealthDate(resource.occurredAt)}</td>
    </tr>
  );
}

export function AzureEventDetail({
  event,
  impacted,
  impactedError,
  basePath,
}: {
  event: HealthEvent;
  impacted: AzureImpactedResourcesResult | null;
  impactedError: string | null;
  basePath: string;
}) {
  return (
    <section
      id="event-detail"
      aria-labelledby="azure-event-heading"
      data-azure-health-section="event-detail"
      data-azure-event-id={event.id}
      className="scroll-mt-40 rounded-xl border border-line bg-surface p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="azure-event-heading" className="type-h3 break-words text-ink">
            {event.title}
          </h2>
          <p className="type-meta mt-1 text-ink-subtle">
            {event.id} · {event.statusLabel} · {event.isActive ? 'Active' : 'Resolved'} · Updated{' '}
            {formatHealthDate(event.lastModifiedAt)}
          </p>
        </div>
        <Link
          href={basePath}
          className="type-body-sm font-medium text-accent-ink underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          Close details
        </Link>
      </div>

      {event.impact ? (
        <p className="type-body mt-4 whitespace-pre-line text-ink-muted">{event.impact}</p>
      ) : null}

      {event.posts.length > 0 ? (
        <ol className="mt-4 flex flex-col gap-3">
          {[...event.posts].reverse().map((post, index) => (
            <li key={`${post.createdAt}-${index}`} className="rounded-lg border border-line px-4 py-3">
              <p className="type-meta text-ink-subtle">{formatHealthDate(post.createdAt)}</p>
              <p className="type-body-sm mt-1 whitespace-pre-line break-words text-ink-muted">
                {post.content}
              </p>
            </li>
          ))}
        </ol>
      ) : null}

      <h3 className="type-card-title mt-6 text-ink">Impacted resources</h3>
      {impactedError ? (
        <p
          role="alert"
          data-azure-health-section-state="impacted-unavailable"
          className="type-body-sm mt-2 rounded-xl border border-warn/30 bg-warn-soft px-4 py-3 text-warn-ink"
        >
          {impactedError}
        </p>
      ) : impacted && impacted.resources.length === 0 ? (
        <p
          role="status"
          data-azure-health-section-state="impacted-empty"
          className="type-body-sm mt-2 rounded-xl border border-line px-4 py-3 text-ink-muted"
        >
          Microsoft has not listed any impacted resources in this subscription for this event.
        </p>
      ) : impacted ? (
        <>
          <ImpactedResourceTable resources={impacted.resources} />
          {impacted.warning ? (
            <p className="type-meta mt-2 text-ink-subtle">{impacted.warning}</p>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

function ImpactedResourceTable({ resources }: { resources: AzureImpactedResource[] }) {
  return (
    <div className="mt-2 overflow-x-auto rounded-lg border border-line">
      <table className="type-body-sm w-full min-w-[32rem] text-left" data-azure-impacted-table>
        <caption className="sr-only">Resources impacted by this event</caption>
        <thead className="type-meta border-b border-line text-ink-subtle">
          <tr>
            <th scope="col" className="px-4 py-2 font-semibold">Resource</th>
            <th scope="col" className="px-4 py-2 font-semibold">Type</th>
            <th scope="col" className="px-4 py-2 font-semibold">Region</th>
            <th scope="col" className="px-4 py-2 font-semibold">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {resources.map(resource => (
            <tr key={resource.id} className="align-top">
              <th scope="row" className="px-4 py-2 font-medium break-words text-ink">
                {resource.name}
                {resource.resourceGroup ? (
                  <span className="type-meta block font-normal text-ink-subtle">
                    {resource.resourceGroup}
                  </span>
                ) : null}
              </th>
              <td className="break-words px-4 py-2 text-ink-muted">{resource.type || 'Not available'}</td>
              <td className="px-4 py-2 text-ink-muted">{resource.region || 'Not available'}</td>
              <td className="px-4 py-2 text-ink-muted">{resource.status || 'Not available'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
