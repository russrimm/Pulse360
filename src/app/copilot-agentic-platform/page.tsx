import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ArrowTopRightOnSquareIcon } from '@heroicons/react/24/outline';
import { CopilotAgenticPlatformChart } from '@/components/CopilotAgenticPlatformChart';
import { LoadingSpinner } from '@/components/LoadingSpinner';
import {
  PAGE_DESCRIPTION,
  PAGE_TITLE,
  SOURCE_AUTHOR,
  SOURCE_SITE,
  SOURCE_URL,
  catalog,
  catalogSourceNote,
  provenance,
  totalProducts,
} from '@/lib/copilot-agentic-platform-data';

const ROUTE = '/copilot-agentic-platform';
const TITLE = `${PAGE_TITLE} | Pulse 360`;

export const metadata: Metadata = {
  title: TITLE,
  description: PAGE_DESCRIPTION,
  alternates: { canonical: ROUTE },
  openGraph: {
    type: 'website',
    title: TITLE,
    description: PAGE_DESCRIPTION,
    url: ROUTE,
    siteName: 'Pulse 360',
  },
  twitter: {
    card: 'summary',
    title: TITLE,
    description: PAGE_DESCRIPTION,
  },
};

export default function CopilotAgenticPlatformPage() {
  const layerCount = catalog.layers.filter(layer => layer.kind === 'layer').length;
  const railCount = catalog.layers.length - layerCount;
  const facts = [
    { label: 'Catalog snapshot', value: provenance.asOf },
    { label: 'Release evidence checked', value: provenance.releasesChecked },
    { label: 'Solutions', value: String(totalProducts) },
    { label: 'Structure', value: `${layerCount} layers, ${railCount} trust rails` },
  ];

  return (
    <div className="mx-auto w-full max-w-[96rem] px-4 pt-8 pb-14 sm:px-6 lg:px-8">
      <header className="mb-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
        <div className="max-w-3xl">
          <p className="type-eyebrow mb-3 text-accent-ink">Interactive chart</p>
          <h1 className="type-display text-ink">Microsoft Copilot and Agentic Platform</h1>
          <p className="type-body mt-3 text-ink-muted">
            Every current Copilot, agent, build, intelligence, platform and trust product on one
            chart. Select any product to read what it is, how it is released, and open its Microsoft
            Learn documentation.
          </p>
          <p className="type-body-sm mt-4 text-ink-muted">
            <span className="font-semibold text-ink">Source and attribution:</span> this chart is
            ported from the{' '}
            <a
              href={SOURCE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded font-medium text-accent-ink underline underline-offset-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <span>
                original interactive chart on {SOURCE_SITE}
                <span className="sr-only"> (opens in a new tab)</span>
              </span>
              <ArrowTopRightOnSquareIcon className="h-4 w-4" aria-hidden="true" />
            </a>{' '}
            by {SOURCE_AUTHOR}, who also created Pulse 360. It is a personal page, not an official
            Microsoft publication. Microsoft product names and icons are trademarks of the Microsoft
            group of companies.
          </p>
        </div>

        <dl className="grid grid-cols-2 gap-x-8 gap-y-3 border-t border-line pt-4 lg:min-w-72 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
          {facts.map(fact => (
            <div key={fact.label}>
              <dt className="type-eyebrow text-ink-subtle">{fact.label}</dt>
              <dd className="type-body-sm mt-0.5 font-semibold text-ink">{fact.value}</dd>
            </div>
          ))}
        </dl>
      </header>

      <Suspense fallback={<LoadingSpinner />}>
        <CopilotAgenticPlatformChart />
      </Suspense>

      <footer className="type-meta mt-12 max-w-4xl space-y-2 border-t border-line pt-5 text-ink-subtle">
        <p>{catalogSourceNote}</p>
        <p>{catalog.meta.sourceNote}</p>
        <p>
          Roadmap timing checked {provenance.roadmapChecked} against the{' '}
          <a
            href={provenance.roadmapFeedUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded text-accent-ink underline underline-offset-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            official Microsoft 365 Roadmap feed
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
          . Matched entries show feature-specific evidence in Details. Preview and General
          Availability (GA) months are roadmap targets, not rollout-completion dates. Unmatched
          catalog labels have not been reverified against the roadmap; coverage is not exhaustive.
        </p>
      </footer>
    </div>
  );
}
