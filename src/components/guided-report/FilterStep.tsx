import Link from 'next/link';
import { Suspense } from 'react';
import { buildRangePresets, serializeReportParams } from '@/lib/reports/params';
import { loadReportFromSources } from '@/lib/reports/sources.server';
import { REPORT_LIMITS, type ReportParams } from '@/lib/reports/types';
import {
  BUTTON_CLASS,
  FIELD_CLASS,
  GUIDED_REPORT_PATH,
  HiddenFields,
  PRIMARY_BUTTON_CLASS,
  SectionNotice,
} from './shared';

interface FilterStepProps {
  params: ReportParams;
  now: Date;
}

export function FilterStep({ params, now }: FilterStepProps) {
  const presets = buildRangePresets(now);

  return (
    <form method="get" action={GUIDED_REPORT_PATH} data-report-step="filters">
      <HiddenFields params={params} omit={['dates', 'product']} />

      <fieldset className="rounded-xl border border-line bg-surface p-4 sm:p-5">
        <legend className="type-h3 px-1 text-ink">Date range</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="type-body-sm font-medium text-ink">
            From
            <input type="date" name="from" defaultValue={params.from} required className={FIELD_CLASS} />
          </label>
          <label className="type-body-sm font-medium text-ink">
            To
            <input type="date" name="to" defaultValue={params.to} required className={FIELD_CLASS} />
          </label>
        </div>
        <p className="type-meta mt-2 text-ink-subtle">
          Dates are UTC and inclusive, up to {REPORT_LIMITS.maxRangeDays} days. Use a forward range
          for release plans.
        </p>
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Quick ranges">
          {presets.map(preset => (
            <li key={preset.id}>
              <Link
                href={`${GUIDED_REPORT_PATH}?${serializeReportParams(
                  { ...params, from: preset.from, to: preset.to },
                  { step: '2' }
                )}`}
                className={BUTTON_CLASS}
              >
                {preset.label}
              </Link>
            </li>
          ))}
        </ul>
      </fieldset>

      <fieldset className="mt-4 rounded-xl border border-line bg-surface p-4 sm:p-5">
        <legend className="type-h3 px-1 text-ink">Products and areas</legend>
        <p className="type-body-sm mb-3 text-ink-muted">
          Leave everything unchecked to include all products. The list shows what exists in the
          date range above; choose Update product list after changing the dates.
        </p>
        <Suspense
          fallback={
            <p role="status" className="type-body-sm text-ink-muted">
              Loading product options…
            </p>
          }
        >
          <ProductFacets params={params} />
        </Suspense>
      </fieldset>

      <div className="mt-4 flex flex-wrap gap-2">
        <button type="submit" name="step" value="3" className={PRIMARY_BUTTON_CLASS}>
          Preview report
        </button>
        <button type="submit" name="step" value="2" formNoValidate className={BUTTON_CLASS}>
          Update product list
        </button>
      </div>
    </form>
  );
}

async function ProductFacets({ params }: { params: ReportParams }) {
  // Facets come from the unfiltered report so choosing one product does not hide the rest.
  const result = await loadReportFromSources({ ...params, products: [] });
  const selectedKeys = new Set(params.products.map(product => product.toLowerCase()));
  const facets = [...result.facets];
  const facetKeys = new Set(facets.map(facet => facet.toLowerCase()));
  // Keep selections that fall outside the current range visible so they can be cleared.
  for (const product of params.products) {
    if (!facetKeys.has(product.toLowerCase())) facets.push(product);
  }

  const problems = result.sections.filter(section => section.state !== 'ready');

  return (
    <div className="space-y-3">
      {problems.map(section => (
        <SectionNotice key={section.source} state={section.state}>
          {section.message}
        </SectionNotice>
      ))}
      {facets.length === 0 ? (
        <p role="status" data-report-state="no-facets" className="type-body-sm text-ink-muted">
          No products or areas were found in this date range. Widen the dates, or continue to
          preview an empty report.
        </p>
      ) : (
        <ul
          tabIndex={0}
          aria-label="Products and areas"
          className="grid max-h-80 gap-x-4 gap-y-1 overflow-y-auto rounded-lg border border-line p-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:grid-cols-2 lg:grid-cols-3"
        >
          {facets.map((facet, index) => {
            const inputId = `product-${index}`;
            return (
              <li key={facet}>
                <label htmlFor={inputId} className="type-body-sm flex cursor-pointer items-start gap-2 py-1 text-ink">
                  <input
                    id={inputId}
                    type="checkbox"
                    name="product"
                    value={facet}
                    defaultChecked={selectedKeys.has(facet.toLowerCase())}
                    className="mt-1 h-4 w-4 shrink-0 accent-[var(--c-accent)]"
                  />
                  <span className="min-w-0 break-words">{facet}</span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
