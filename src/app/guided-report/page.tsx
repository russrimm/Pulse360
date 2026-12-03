import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AiInsights } from '@/components/AiInsights';
import { ExportPanel } from '@/components/guided-report/ExportPanel';
import { FilterStep } from '@/components/guided-report/FilterStep';
import { ReportPreview } from '@/components/guided-report/ReportPreview';
import { SourceStep } from '@/components/guided-report/SourceStep';
import { WizardSteps } from '@/components/guided-report/WizardSteps';
import { stepHref } from '@/components/guided-report/shared';
import { parseReportParams } from '@/lib/reports/params';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Guided Report',
  description:
    'Build a report from Message Center, updates, release plans, Service Health, security updates, and product news, then export it as PowerPoint, Word-friendly HTML, CSV, or Markdown.',
  robots: { index: false, follow: false },
};

interface GuidedReportPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function parseStep(value: string | string[] | undefined): 1 | 2 | 3 {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw === '2' ? 2 : raw === '3' ? 3 : 1;
}

export default async function GuidedReportPage({ searchParams }: GuidedReportPageProps) {
  const raw = await searchParams;
  const now = new Date();
  const { params, issues } = parseReportParams(raw, now);
  const requestedStep = parseStep(raw.step);
  const hasSources = params.sources.length > 0;
  // Steps 2 and 3 need at least one source; send everyone else back to step 1.
  const step = hasSources ? requestedStep : 1;
  const hasMissingSources = !hasSources && requestedStep > 1;

  return (
    <div className="min-h-screen">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <header className="mb-6">
          <p className="type-eyebrow text-accent">Report</p>
          <h1 className="type-h1 mt-1 text-ink">Guided Report</h1>
          <p className="type-body mt-2 max-w-3xl text-ink-muted">
            Choose sources, set a date range and filters, preview the combined results, then export
            a PowerPoint deck, Word-friendly HTML, CSV, or Markdown.
          </p>
        </header>

        <WizardSteps current={step} params={params} />

        {hasMissingSources ? (
          <p
            role="alert"
            data-report-issue
            className="type-body-sm mb-4 rounded-lg border border-warn bg-warn-soft px-4 py-3 text-warn-ink"
          >
            Choose at least one source to continue.
          </p>
        ) : null}
        {issues.length > 0 ? (
          <ul
            role="alert"
            data-report-issue
            className="type-body-sm mb-4 space-y-1 rounded-lg border border-warn bg-warn-soft px-4 py-3 text-warn-ink"
          >
            {issues.map(issue => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        ) : null}

        {step === 1 ? <SourceStep params={params} /> : null}
        {step === 2 ? <FilterStep params={params} now={now} /> : null}
        {step === 3 ? (
          <div className="space-y-6">
            <ExportPanel params={params} />
            {params.sources.includes('message-center') ? (
              <AiInsights
                mode="digest"
                source="messagecenter"
                heading="Top 5 Message Center changes this week"
              />
            ) : null}
            <Suspense
              fallback={
                <p
                  role="status"
                  data-report-state="loading"
                  className="type-body rounded-xl border border-line bg-surface px-6 py-8 text-center text-ink-muted"
                >
                  Loading report data from the selected sources…
                </p>
              }
            >
              <ReportPreview params={params} returnPath={stepHref(params, 3)} />
            </Suspense>
            <p className="type-body-sm">
              <a
                href={stepHref(params, 2)}
                className="font-medium text-accent-ink underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                Back to dates and filters
              </a>
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
