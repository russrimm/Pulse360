import Link from 'next/link';
import { incidentReportHref } from '@/lib/health/pir';
import { formatHealthDate } from '@/lib/health/status';
import type { HealthEvent, HealthSectionState } from '@/lib/health/types';

interface ServiceHealthPostIncidentReviewsProps {
  events: HealthEvent[];
  eventsState: HealthSectionState;
  windowDays: number;
}

/**
 * Resolved issues for which Microsoft has published a post-incident review.
 * Hidden when issue history could not load, because the list would be a guess.
 */
export function ServiceHealthPostIncidentReviews({
  events,
  eventsState,
  windowDays,
}: ServiceHealthPostIncidentReviewsProps) {
  if (eventsState === 'unavailable') return null;

  const reviews = events
    .filter(event => event.hasPostIncidentReview && !event.isActive)
    .sort(
      (a, b) =>
        Date.parse(b.endedAt || b.lastModifiedAt) - Date.parse(a.endedAt || a.lastModifiedAt)
    );

  return (
    <section
      id="post-incident-reviews"
      aria-labelledby="post-incident-reviews-heading"
      data-service-health-section="post-incident-reviews"
      className="scroll-mt-40"
    >
      <h2 id="post-incident-reviews-heading" className="type-h3 text-ink">
        Post-incident reviews
      </h2>
      <p className="type-body-sm mt-1 text-ink-muted">
        Microsoft publishes a review after a significant incident is resolved. Reviews download as
        Word documents.
      </p>

      {reviews.length === 0 ? (
        <p
          role="status"
          data-service-health-section-state="reviews-empty"
          className="type-body-sm mt-3 rounded-xl border border-line bg-surface px-4 py-6 text-center text-ink-muted"
        >
          No post-incident reviews were published for issues in the last {windowDays} days.
          {eventsState === 'partial' ? ' Issue history is partial, so some may be missing.' : ''}
        </p>
      ) : (
        <ul className="mt-3 flex flex-col divide-y divide-line rounded-xl border border-line bg-surface">
          {reviews.map(event => {
            const href = incidentReportHref(event.id);
            return (
              <li
                key={event.id}
                data-post-incident-review-id={event.id}
                className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3"
              >
                <div className="min-w-0">
                  <Link
                    href={`/service-health/${encodeURIComponent(event.id)}`}
                    className="type-body font-medium text-ink hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    {event.title}
                  </Link>
                  <p className="type-meta mt-0.5 text-ink-subtle">
                    {event.id} · {event.service}
                    {event.endedAt ? ` · Resolved ${formatHealthDate(event.endedAt)}` : ''}
                  </p>
                </div>
                {href ? (
                  <a
                    href={href}
                    data-post-incident-review-link={event.id}
                    className="type-body-sm inline-flex min-h-9 items-center rounded-lg border border-line-strong bg-surface px-4 font-medium text-ink hover:bg-surface-sunken focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    Download review
                  </a>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
