import Image from 'next/image';
import { cn } from '@/lib/cn';
import { iconPath, type StatusId } from '@/lib/copilot-agentic-platform-data';

const STATUS_TONE: Record<StatusId, string> = {
  ga: 'text-ok',
  available: 'text-info',
  rolling: 'text-info',
  frontier: 'text-accent',
  preview: 'text-warn',
  development: 'text-ink-muted',
  nostatus: 'text-ink-subtle',
  retiring: 'text-critical',
};

/**
 * Status glyph. Each status has its own shape as well as its own tone, so the
 * meaning never depends on color alone.
 */
export function StatusMarker({ status, className }: { status: StatusId; className?: string }) {
  return (
    <svg
      viewBox="0 0 14 14"
      width="14"
      height="14"
      aria-hidden="true"
      focusable="false"
      className={cn('shrink-0', STATUS_TONE[status], className)}
    >
      <StatusShape status={status} />
    </svg>
  );
}

function StatusShape({ status }: { status: StatusId }) {
  switch (status) {
    case 'ga':
      return <circle cx="7" cy="7" r="5.5" fill="currentColor" />;
    case 'available':
      return (
        <>
          <circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" strokeWidth="1.75" />
          <circle cx="7" cy="7" r="2" fill="currentColor" />
        </>
      );
    case 'rolling':
      return (
        <>
          <circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" strokeWidth="1.75" />
          <path d="M7 2a5 5 0 0 1 0 10Z" fill="currentColor" />
        </>
      );
    case 'frontier':
      return <path d="M7 .8 13.2 7 7 13.2.8 7Z" fill="currentColor" />;
    case 'preview':
      return <circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" strokeWidth="2" />;
    case 'development':
      return (
        <circle
          cx="7"
          cy="7"
          r="5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeDasharray="2.4 2"
        />
      );
    case 'nostatus':
      return <path d="M3 7h8" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" />;
    case 'retiring':
      return <path d="M7 1.4 13.2 12.4H.8Z" fill="currentColor" />;
  }
}

/** Product, family or layer icon. Renders nothing when the id has no bundled asset. */
export function ChartIcon({
  id,
  size,
  className,
}: {
  id: string | undefined;
  size: number;
  className?: string;
}) {
  const src = iconPath(id);
  if (!src) return null;
  return (
    <Image
      src={src}
      alt=""
      width={size}
      height={size}
      unoptimized
      draggable={false}
      className={cn('shrink-0 object-contain', className)}
    />
  );
}

/** Wraps search-token matches in <mark>. */
export function HighlightedText({ text, tokens }: { text: string; tokens: string[] }) {
  if (tokens.length === 0) return <>{text}</>;
  const escaped = tokens.map(token => token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const parts = text.split(new RegExp(`(${escaped.join('|')})`, 'ig'));
  return (
    <>
      {parts.map((part, i) =>
        part === '' ? null : i % 2 === 1 ? (
          <mark key={i} className="rounded-sm bg-warn-soft px-0.5 text-warn-ink">
            {part}
          </mark>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </>
  );
}
