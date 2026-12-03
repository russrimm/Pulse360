import { REPORT_SOURCES, type ReportParams } from '@/lib/reports/types';
import {
  BUTTON_CLASS,
  GUIDED_REPORT_PATH,
  HiddenFields,
  PRIMARY_BUTTON_CLASS,
} from './shared';

export function SourceStep({ params }: { params: ReportParams }) {
  return (
    <form method="get" action={GUIDED_REPORT_PATH} data-report-step="sources">
      <input type="hidden" name="step" value="2" />
      <HiddenFields params={params} omit={['sources']} />
      <fieldset className="rounded-xl border border-line bg-surface p-4 sm:p-5">
        <legend className="type-h3 px-1 text-ink">Choose sources</legend>
        <p className="type-body-sm mb-4 text-ink-muted">
          Pick every source that belongs in the report. Tenant sources need sign-in or
          configuration and show their state if they are not available.
        </p>
        <ul className="divide-y divide-line">
          {REPORT_SOURCES.map(source => {
            const inputId = `source-${source.id}`;
            return (
              <li key={source.id} className="py-3 first:pt-0 last:pb-0">
                <label htmlFor={inputId} className="flex cursor-pointer items-start gap-3">
                  <input
                    id={inputId}
                    type="checkbox"
                    name="sources"
                    value={source.id}
                    defaultChecked={params.sources.includes(source.id)}
                    className="mt-1 h-4 w-4 shrink-0 accent-[var(--c-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  />
                  <span className="min-w-0">
                    <span className="type-body flex flex-wrap items-center gap-2 font-medium text-ink">
                      {source.label}
                      {source.isTenantScoped ? (
                        <span className="type-meta rounded-full border border-line-strong px-2 text-ink-muted">
                          Tenant data
                        </span>
                      ) : null}
                    </span>
                    <span className="type-body-sm block text-ink-muted">{source.description}</span>
                    <span className="type-meta block text-ink-subtle">
                      Date range uses: {source.dateMeaning}
                    </span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      </fieldset>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="submit" className={PRIMARY_BUTTON_CLASS}>
          Continue to dates and filters
        </button>
        <button type="reset" className={BUTTON_CLASS}>
          Reset
        </button>
      </div>
    </form>
  );
}
