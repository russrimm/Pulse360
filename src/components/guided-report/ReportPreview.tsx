import { displayDate, previewLink, sectionLabel, truncationNote } from '@/lib/reports/format';
import { loadReportFromSources } from '@/lib/reports/sources.server';
import type { ReportParams, ReportSection } from '@/lib/reports/types';
import { REPORT_LIMITS } from '@/lib/reports/types';
import { SectionNotice, STATE_LABELS } from './shared';

const PREVIEW_ROWS_PER_SOURCE = 25;

interface ReportPreviewProps {
  params: ReportParams;
  /** Used to build the sign-in return path. */
  returnPath: string;
}

export async function ReportPreview({ params, returnPath }: ReportPreviewProps) {
  const result = await loadReportFromSources(params);

  return (
    <div className="space-y-6" data-report-preview>
      <section aria-labelledby="report-summary-heading">
        <h2 id="report-summary-heading" className="type-h3 text-ink">
          Summary
        </h2>
        <p className="type-meta mt-1 text-ink-subtle">
          Generated {result.generatedAt.slice(0, 16).replace('T', ' ')} UTC from live source
          data. Each source keeps up to {REPORT_LIMITS.maxItemsPerSource} items.
        </p>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {result.sections.map(section => (
            <li
              key={section.source}
              data-report-summary-source={section.source}
              className="rounded-lg border border-line bg-surface px-3 py-2"
            >
              <p className="type-body-sm font-medium text-ink">{sectionLabel(section)}</p>
              <p className="type-meta text-ink-muted">
                {section.state === 'ready'
                  ? `${section.total} ${section.total === 1 ? 'item' : 'items'}`
                  : STATE_LABELS[section.state]}
              </p>
            </li>
          ))}
        </ul>
      </section>

      {result.sections.map(section => (
        <PreviewSection key={section.source} section={section} returnPath={returnPath} />
      ))}
    </div>
  );
}

function PreviewSection({ section, returnPath }: { section: ReportSection; returnPath: string }) {
  const label = sectionLabel(section);
  const headingId = `report-section-${section.source}`;
  const rows = section.items.slice(0, PREVIEW_ROWS_PER_SOURCE);
  const truncated = truncationNote(section, rows.length);

  return (
    <section aria-labelledby={headingId} data-report-section={section.source}>
      <h2 id={headingId} className="type-h3 text-ink">
        {label}
      </h2>
      <div className="mt-2 space-y-2">
        {section.state !== 'ready' ? (
          <SectionNotice
            state={section.state}
            signInHref={`/api/auth/signin?callbackUrl=${encodeURIComponent(returnPath)}`}
          >
            {section.message}
          </SectionNotice>
        ) : rows.length === 0 ? (
          <p
            role="status"
            data-report-state="empty"
            className="type-body-sm rounded-lg border border-line bg-surface px-4 py-3 text-ink-muted"
          >
            No items match this date range and filters.
          </p>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-label={`${label} results`}
            className="overflow-x-auto rounded-lg border border-line focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <table className="w-full min-w-[40rem] border-collapse text-left">
              <caption className="sr-only">{`${label}: ${section.total} items`}</caption>
              <thead className="bg-surface-sunken">
                <tr>
                  {['Title', 'Products', 'Date', 'Status'].map(heading => (
                    <th
                      key={heading}
                      scope="col"
                      className="type-meta px-3 py-2 font-semibold text-ink-muted"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(item => {
                  const link = previewLink(item.url);
                  return (
                    <tr key={`${item.id}-${item.dateLabel}`} className="border-t border-line align-top">
                      <td className="type-body-sm px-3 py-2 text-ink">
                        {link ? (
                          <a
                            href={link.href}
                            {...(link.isExternal ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                            className="font-medium text-accent-ink underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                          >
                            {item.title}
                          </a>
                        ) : (
                          <span className="font-medium">{item.title}</span>
                        )}
                        {item.summary ? (
                          <span className="type-meta mt-0.5 line-clamp-2 block text-ink-muted">
                            {item.summary}
                          </span>
                        ) : null}
                      </td>
                      <td className="type-body-sm px-3 py-2 text-ink-muted">
                        {item.products.join(', ')}
                      </td>
                      <td className="type-body-sm whitespace-nowrap px-3 py-2 text-ink-muted">
                        {displayDate(item.date)}
                        <span className="type-meta block text-ink-subtle">{item.dateLabel}</span>
                      </td>
                      <td className="type-body-sm px-3 py-2 text-ink-muted">{item.status}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {truncated ? (
          <p className="type-meta text-ink-subtle">
            Preview {truncated.replace('Showing', 'shows')} Exports include up to{' '}
            {REPORT_LIMITS.maxItemsPerSource} items per source.
          </p>
        ) : null}
        {section.state === 'ready'
          ? section.warnings.map(warning => (
              <p key={warning} className="type-meta text-warn-ink">
                {warning}
              </p>
            ))
          : null}
      </div>
    </section>
  );
}
