import { EXPORT_FORMATS } from '@/lib/reports/format';
import type { ReportParams } from '@/lib/reports/types';
import { PRIMARY_BUTTON_CLASS, BUTTON_CLASS, exportHref } from './shared';

export function ExportPanel({ params }: { params: ReportParams }) {
  return (
    <section
      aria-labelledby="export-heading"
      className="rounded-xl border border-line bg-surface p-4 sm:p-5"
      data-report-export
    >
      <h2 id="export-heading" className="type-h3 text-ink">
        Export
      </h2>
      <p className="type-body-sm mt-1 text-ink-muted">
        Each download runs the same query as the preview below, so tenant sources follow the same
        sign-in rules.
      </p>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {EXPORT_FORMATS.map(format => (
          <li key={format.id} className="flex flex-col gap-1">
            <a
              href={exportHref(params, format.id)}
              download
              data-report-export-format={format.id}
              className={format.id === 'pptx' ? PRIMARY_BUTTON_CLASS : BUTTON_CLASS}
            >
              {format.label}
            </a>
            <span className="type-meta text-ink-subtle">{format.description}</span>
          </li>
        ))}
      </ul>
      <p className="type-meta mt-3 text-ink-subtle">
        The address of this page holds your sources, dates, and filters, so you can bookmark it or
        share it. Anyone who opens it still needs access to tenant sources.
      </p>
    </section>
  );
}
