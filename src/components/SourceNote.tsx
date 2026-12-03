import { formatFetchedAt } from '@/lib/roadmap-source';

interface SourceNoteProps {
  source: string;
  href: string;
  cadence?: string;
  fetchedAt?: number | null;
  children?: React.ReactNode;
}

export function SourceNote({
  source,
  href,
  cadence = 'Refreshed hourly',
  fetchedAt,
  children,
}: SourceNoteProps) {
  const fetchedLabel = formatFetchedAt(fetchedAt);

  return (
    <div className="type-body-sm mb-6 text-center text-ink-muted" data-testid="source-note">
      <p>
        Source:{' '}
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-accent-ink underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {source}
        </a>
        {' · '}
        {cadence}
        {fetchedLabel ? ` · Last fetched ${fetchedLabel}` : ''}
      </p>
      {children ? <p className="mt-1">{children}</p> : null}
    </div>
  );
}
