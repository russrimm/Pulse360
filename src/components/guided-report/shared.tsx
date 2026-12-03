import type { ReactNode } from 'react';
import { REPORT_LIMITS, type ReportParams, type ReportSection } from '@/lib/reports/types';
import { serializeReportParams } from '@/lib/reports/params';

export const GUIDED_REPORT_PATH = '/guided-report';

export const FIELD_CLASS =
  'type-body-sm mt-1 w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent';
export const BUTTON_CLASS =
  'type-body-sm inline-flex min-h-9 items-center justify-center rounded-lg border border-line-strong bg-surface px-4 font-medium text-ink hover:bg-surface-sunken focus:outline-none focus-visible:ring-2 focus-visible:ring-accent';
export const PRIMARY_BUTTON_CLASS =
  'type-body-sm inline-flex min-h-9 items-center justify-center rounded-lg bg-accent px-4 font-medium text-canvas hover:bg-accent-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas';

export function stepHref(params: ReportParams, step: 1 | 2 | 3): string {
  return `${GUIDED_REPORT_PATH}?${serializeReportParams(params, { step: String(step) })}`;
}

export function exportHref(params: ReportParams, format: string): string {
  return `/api/reports/export?${serializeReportParams(params, { format })}`;
}

/** Carries wizard state through a GET form without exposing it as editable fields. */
export function HiddenFields({ params, omit = [] }: { params: ReportParams; omit?: string[] }) {
  const fields: { name: string; value: string }[] = [];
  if (!omit.includes('sources') && params.sources.length) {
    fields.push({ name: 'sources', value: params.sources.join(',') });
  }
  if (!omit.includes('dates')) {
    fields.push({ name: 'from', value: params.from }, { name: 'to', value: params.to });
  }
  if (!omit.includes('product')) {
    for (const product of params.products) fields.push({ name: 'product', value: product });
  }
  return (
    <>
      {fields.map(field => (
        <input key={`${field.name}:${field.value}`} type="hidden" name={field.name} value={field.value} />
      ))}
    </>
  );
}

const NOTICE_TONES: Record<ReportSection['state'], string> = {
  ready: 'border-line bg-surface text-ink',
  'sign-in-required': 'border-warn bg-warn-soft text-warn-ink',
  'not-configured': 'border-line-strong bg-surface-sunken text-ink',
  unavailable: 'border-critical bg-critical-soft text-critical-ink',
};

export const STATE_LABELS: Record<ReportSection['state'], string> = {
  ready: 'Ready',
  'sign-in-required': 'Sign-in required',
  'not-configured': 'Not configured',
  unavailable: 'Unavailable',
};

export function SectionNotice({
  state,
  children,
  signInHref,
}: {
  state: ReportSection['state'];
  children: ReactNode;
  signInHref?: string;
}) {
  return (
    <div
      role="status"
      data-report-state={state}
      className={`type-body-sm rounded-lg border px-4 py-3 ${NOTICE_TONES[state]}`}
    >
      <p>
        <span className="font-semibold">{STATE_LABELS[state]}.</span> {children}
      </p>
      {state === 'sign-in-required' && signInHref ? (
        <p className="mt-2">
          <a href={signInHref} className="font-medium underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
            Sign in
          </a>
        </p>
      ) : null}
    </div>
  );
}

export const LIMIT_NOTE = `Each source keeps up to ${REPORT_LIMITS.maxItemsPerSource} items per report.`;
