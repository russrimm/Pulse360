import Link from 'next/link';
import type { ReportParams } from '@/lib/reports/types';
import { stepHref } from './shared';

const STEPS = [
  { step: 1, label: 'Sources' },
  { step: 2, label: 'Dates and filters' },
  { step: 3, label: 'Preview and export' },
] as const;

interface WizardStepsProps {
  current: 1 | 2 | 3;
  params: ReportParams;
}

export function WizardSteps({ current, params }: WizardStepsProps) {
  const hasSources = params.sources.length > 0;
  return (
    <nav aria-label="Guided report steps" className="mb-6">
      <ol className="flex flex-wrap gap-2">
        {STEPS.map(({ step, label }) => {
          const isCurrent = step === current;
          const isReachable = step === 1 || hasSources;
          const classes = `type-body-sm inline-flex min-h-9 items-center gap-2 rounded-lg border px-3 font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
            isCurrent
              ? 'border-accent bg-accent-soft text-accent-ink'
              : 'border-line-strong bg-surface text-ink hover:bg-surface-sunken'
          }`;
          const content = (
            <>
              <span
                aria-hidden="true"
                className={`grid h-5 w-5 place-items-center rounded-full text-xs ${
                  isCurrent ? 'bg-accent text-canvas' : 'bg-surface-sunken text-ink-muted'
                }`}
              >
                {step}
              </span>
              {label}
            </>
          );
          return (
            <li key={step}>
              {isReachable ? (
                <Link
                  href={stepHref(params, step)}
                  aria-current={isCurrent ? 'step' : undefined}
                  className={classes}
                >
                  {content}
                </Link>
              ) : (
                <span
                  aria-disabled="true"
                  className={`${classes} cursor-not-allowed text-ink-subtle opacity-70`}
                >
                  {content}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
