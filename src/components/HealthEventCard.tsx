import Link from 'next/link';
import { LevelChip, SeverityChip } from '@/components/HealthBadges';
import { MetaRow } from '@/components/MetaRow';
import { StatusChip } from '@/components/StatusChip';
import { SurfaceCard, type SurfaceTone } from '@/components/SurfaceCard';
import { incidentReportHref } from '@/lib/health/pir';
import { CLASSIFICATION_LABELS, formatHealthDate } from '@/lib/health/status';
import type { HealthEvent } from '@/lib/health/types';

const ACCENTS: Record<HealthEvent['severity'], SurfaceTone> = {
  critical: 'critical',
  warning: 'warn',
  informational: 'info',
};

interface HealthEventCardProps {
  event: HealthEvent;
  /** Where the card links. Defaults to the Microsoft 365 issue page. */
  href?: string;
}

export function HealthEventCard({ event, href }: HealthEventCardProps) {
  const accent = event.isActive ? ACCENTS[event.severity] : 'ok';
  const pirHref = event.hasPostIncidentReview ? incidentReportHref(event.id) : null;

  return (
    <li data-health-event-id={event.id} className="flex min-w-0 flex-col gap-1.5">
      <Link
        href={href ?? `/service-health/${encodeURIComponent(event.id)}`}
        className="group block min-w-0 flex-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <SurfaceCard interactive accent={accent} className="gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {event.isActive ? <SeverityChip severity={event.severity} /> : null}
            <StatusChip tone="neutral">{CLASSIFICATION_LABELS[event.classification]}</StatusChip>
            <LevelChip level={event.isActive ? event.level : 'operational'} label={event.statusLabel} />
          </div>

          <h3 className="type-card-title line-clamp-3 break-words text-ink transition-colors group-hover:text-accent">
            {event.title}
          </h3>

          <p className="type-body-sm text-ink-muted">
            {event.service}
            {event.feature ? ` · ${event.feature}` : ''}
          </p>

          {event.impact ? (
            <p className="type-body-sm line-clamp-3 text-ink-muted">{event.impact}</p>
          ) : null}

          <MetaRow
            className="mt-auto pt-1"
            items={[
              event.id,
              `Updated ${formatHealthDate(event.lastModifiedAt)}`,
              event.endedAt ? `Ended ${formatHealthDate(event.endedAt)}` : null,
            ]}
          />
        </SurfaceCard>
      </Link>
      {pirHref ? (
        <a
          href={pirHref}
          data-post-incident-review-link={event.id}
          className="type-body-sm w-fit px-1 font-medium text-accent-ink underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          Download post-incident review
        </a>
      ) : null}
    </li>
  );
}
