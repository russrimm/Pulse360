'use client';

import Link from 'next/link';
import { useId, useState } from 'react';
import {
  AiRequestError,
  describeAiFailure,
  requestDigest,
  requestSummaries,
  safeInternalHref,
} from '@/lib/ai/client';
import type { AiDigest, AiImpact, AiSummary } from '@/lib/ai/types';
import { StatusChip, type ChipTone } from './StatusChip';
import type { AiInsightsProps } from './AiInsights';

const IMPACT_TONE: Record<AiImpact, ChipTone> = { high: 'critical', medium: 'warn', low: 'neutral' };
const IMPACT_LABEL: Record<AiImpact, string> = {
  high: 'High impact',
  medium: 'Medium impact',
  low: 'Low impact',
};

const BUTTON_CLASSES =
  'type-body-sm inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 font-medium text-ink transition-colors hover:border-accent/40 hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-wait disabled:opacity-60';

type LoadState<T> =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'done'; value: T };

function failureMessage(error: unknown): string {
  return error instanceof AiRequestError ? error.message : describeAiFailure(500);
}

const DISCLAIMER = 'AI-generated. Verify against the original post before acting.';

export function AiInsightsPanel(props: AiInsightsProps) {
  return props.mode === 'digest' ? <DigestPanel {...props} /> : <ItemPanel {...props} />;
}

function ImpactLine({ impact, reason, isActionRequired }: { impact: AiImpact; reason: string; isActionRequired: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <StatusChip tone={IMPACT_TONE[impact]}>{IMPACT_LABEL[impact]}</StatusChip>
      {isActionRequired ? <StatusChip tone="warn">Action required</StatusChip> : null}
      {reason ? <span className="type-meta text-ink-subtle">{reason}</span> : null}
    </div>
  );
}

function ItemPanel(props: Extract<AiInsightsProps, { mode?: 'item' }>) {
  const { source, id, title, text, published, className } = props;
  const regionId = useId();
  const [state, setState] = useState<LoadState<AiSummary | null>>({ status: 'idle' });

  async function summarize() {
    setState({ status: 'loading' });
    try {
      const summaries = await requestSummaries(
        title === undefined
          ? { source, ids: [id] }
          : { source, items: [{ id, title, text: text ?? '', published }] }
      );
      setState({ status: 'done', value: summaries.find(summary => summary.id === id) ?? null });
    } catch (error) {
      setState({ status: 'error', message: failureMessage(error) });
    }
  }

  const isLoading = state.status === 'loading';

  return (
    <div className={className} data-ai-insights="item">
      {state.status !== 'done' ? (
        <button
          type="button"
          className={BUTTON_CLASSES}
          onClick={summarize}
          disabled={isLoading}
          aria-controls={regionId}
        >
          <span aria-hidden="true">✨</span>
          {isLoading ? 'Summarizing…' : 'Summarize with AI'}
        </button>
      ) : null}
      <div id={regionId} aria-live="polite">
        {state.status === 'error' ? (
          <p className="type-body-sm mt-2 text-critical-ink" role="alert">
            {state.message}
          </p>
        ) : null}
        {state.status === 'done' ? (
          <section
            aria-label="AI summary"
            className="rounded-xl border border-line bg-surface-sunken p-3.5"
          >
            {state.value ? (
              <div className="flex flex-col gap-2">
                <p className="type-body-sm whitespace-pre-line break-words text-ink">{state.value.summary}</p>
                <ImpactLine
                  impact={state.value.impact}
                  reason={state.value.impactReason}
                  isActionRequired={state.value.actionRequired}
                />
                {state.value.audience.length > 0 ? (
                  <p className="type-meta text-ink-subtle">Audience: {state.value.audience.join(', ')}</p>
                ) : null}
              </div>
            ) : (
              <p className="type-body-sm text-ink-muted">No summary was returned for this item.</p>
            )}
            <p className="type-meta mt-2 text-ink-subtle">{DISCLAIMER}</p>
          </section>
        ) : null}
      </div>
    </div>
  );
}

function DigestPanel(props: Extract<AiInsightsProps, { mode: 'digest' }>) {
  const { source, heading = 'Top 5 most impactful changes this week', className } = props;
  const headingId = useId();
  const [state, setState] = useState<LoadState<AiDigest>>({ status: 'idle' });

  async function load() {
    setState({ status: 'loading' });
    try {
      setState({ status: 'done', value: await requestDigest(source, 5) });
    } catch (error) {
      setState({ status: 'error', message: failureMessage(error) });
    }
  }

  const isLoading = state.status === 'loading';

  return (
    <section
      aria-labelledby={headingId}
      className={className}
      data-ai-insights="digest"
    >
      <div className="rounded-xl border border-line bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id={headingId} className="type-h3 text-ink">
            {heading}
          </h2>
          <button type="button" className={BUTTON_CLASSES} onClick={load} disabled={isLoading}>
            <span aria-hidden="true">✨</span>
            {isLoading ? 'Analyzing…' : state.status === 'done' ? 'Refresh' : 'Generate with AI'}
          </button>
        </div>
        <div aria-live="polite">
          {state.status === 'error' ? (
            <p className="type-body-sm mt-3 text-critical-ink" role="alert">
              {state.message}
            </p>
          ) : null}
          {state.status === 'done' ? <DigestBody digest={state.value} /> : null}
        </div>
        <p className="type-meta mt-3 text-ink-subtle">{DISCLAIMER}</p>
      </div>
    </section>
  );
}

function DigestBody({ digest }: { digest: AiDigest }) {
  if (digest.topItems.length === 0) {
    return (
      <p className="type-body-sm mt-3 text-ink-muted">
        Nothing stood out in the last {digest.windowDays} days.
      </p>
    );
  }

  return (
    <div className="mt-3 flex flex-col gap-3">
      {digest.headline ? <p className="type-body-sm text-ink-muted">{digest.headline}</p> : null}
      {digest.themes.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5" aria-label="Themes">
          {digest.themes.map(theme => (
            <li key={theme}>
              <StatusChip tone="info">{theme}</StatusChip>
            </li>
          ))}
        </ul>
      ) : null}
      <ol className="flex flex-col gap-3">
        {digest.topItems.map(item => {
          const href = safeInternalHref(item.href);
          return (
            <li key={item.id} className="rounded-lg border border-line p-3" data-ai-digest-item={item.id}>
              <h3 className="type-card-title break-words text-ink">
                {href ? (
                  <Link
                    href={href}
                    className="rounded hover:text-accent hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    {item.title}
                  </Link>
                ) : (
                  item.title
                )}
              </h3>
              {item.summary ? (
                <p className="type-body-sm mt-1 break-words text-ink-muted">{item.summary}</p>
              ) : null}
              <div className="mt-2">
                <ImpactLine
                  impact={item.impact}
                  reason={item.impactReason}
                  isActionRequired={item.actionRequired}
                />
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
