'use client';

import { useState, type ReactNode, type Ref } from 'react';
import {
  ArrowTopRightOnSquareIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClipboardDocumentIcon,
} from '@heroicons/react/24/outline';
import { cn } from '@/lib/cn';
import { ChartIcon, StatusMarker } from '@/components/CopilotAgenticPlatformParts';
import {
  LAYER_SHORT,
  STATUS_ORDER,
  catalog,
  computeCoverage,
  index,
  layerProducts,
  provenance,
  readingTips,
  statusById,
  tally,
  totalProducts,
  type CatalogFamily,
  type CatalogLayer,
  type EnrichmentItem,
  type IndexedProduct,
  type StatusId,
} from '@/lib/copilot-agentic-platform-data';
import {
  formatReleaseDate,
  releaseReviews,
  releasesChecked,
  safeReleaseUrl,
  sourcesForProduct,
} from '@/lib/copilot-agentic-platform-releases';
import { formatRoadmapMonth, roadmap, roadmapUrl } from '@/lib/copilot-agentic-platform-roadmap';

export type ChartSelection =
  { kind: 'product'; id: string } | { kind: 'family'; id: string } | { kind: 'layer'; id: string };

export type EnrichmentState = 'loading' | 'ready' | 'error';

interface PanelProps {
  selection: ChartSelection | null;
  enrichment: Record<string, EnrichmentItem> | null;
  enrichmentState: EnrichmentState;
  enrichmentGenerated: string | null;
  activeStatuses: ReadonlySet<StatusId>;
  nowMs: number;
  panelRef: Ref<HTMLDivElement>;
  onSelect: (id: string) => void;
  onToggleStatus: (status: StatusId) => void;
  onStep: (delta: 1 | -1) => void;
}

const focusRing = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-accent';
const linkClass = cn(
  'inline-flex items-center gap-1.5 rounded font-medium text-accent-ink underline-offset-2 hover:underline',
  focusRing
);
const quietButton = cn(
  'inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-sm font-medium text-ink transition-colors hover:bg-surface-sunken disabled:cursor-not-allowed disabled:opacity-45',
  focusRing
);

const ALSO_HOSTS: Record<string, string> = {
  'docs.github.com': 'GitHub Docs',
  'blog.github.com': 'GitHub Changelog',
};

function hostLabel(url: string): string {
  try {
    return ALSO_HOSTS[new URL(url).hostname] ?? 'Learn';
  } catch {
    return 'Learn';
  }
}

function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={linkClass}>
      <span>
        {children}
        <span className="sr-only"> (opens in a new tab)</span>
      </span>
      <ArrowTopRightOnSquareIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
    </a>
  );
}

function SectionTitle({ children }: { children: ReactNode }) {
  return <h3 className="type-eyebrow mt-6 mb-2 text-ink-subtle">{children}</h3>;
}

function Crumbs({
  parts,
  onSelect,
}: {
  parts: Array<{ label: string; id?: string }>;
  onSelect: (id: string) => void;
}) {
  return (
    <ol className="type-meta flex flex-wrap items-center gap-x-1.5 gap-y-1 text-ink-subtle">
      {parts.map((part, i) => (
        <li key={`${part.label}-${i}`} className="flex items-center gap-1.5">
          {i > 0 ? <span aria-hidden="true">›</span> : null}
          {part.id ? (
            <button
              type="button"
              onClick={() => onSelect(part.id as string)}
              className={cn('rounded text-ink-muted underline-offset-2 hover:underline', focusRing)}
            >
              {part.label}
            </button>
          ) : (
            <span>{part.label}</span>
          )}
        </li>
      ))}
    </ol>
  );
}

function layerCrumb(layer: CatalogLayer): string {
  return `${layer.kind === 'rail' ? 'Trust rail' : layer.kicker} · ${LAYER_SHORT[layer.id]}`;
}

function StatusBar({
  counts,
  total,
}: {
  counts: Partial<Record<StatusId, number>>;
  total: number;
}) {
  const present = STATUS_ORDER.filter(id => counts[id]);
  const summary = present.map(id => `${counts[id]} ${statusById[id].label}`).join(', ');
  return (
    <div>
      <div
        role="img"
        aria-label={summary}
        className="flex h-2 overflow-hidden rounded-full bg-surface-sunken"
      >
        {present.map(id => (
          <span
            key={id}
            className={cn('h-full', barTone(id))}
            style={{ width: `${((counts[id] ?? 0) / total) * 100}%` }}
          />
        ))}
      </div>
      <ul className="type-meta mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-ink-muted">
        {present.map(id => (
          <li key={id} className="inline-flex items-center gap-1.5">
            <StatusMarker status={id} />
            {counts[id]} {statusById[id].label}
          </li>
        ))}
      </ul>
    </div>
  );
}

function barTone(status: StatusId): string {
  switch (status) {
    case 'ga':
      return 'bg-ok';
    case 'available':
    case 'rolling':
      return 'bg-info';
    case 'frontier':
      return 'bg-accent';
    case 'preview':
      return 'bg-warn';
    case 'retiring':
      return 'bg-critical';
    case 'development':
      return 'bg-ink-muted';
    default:
      return 'bg-ink-subtle';
  }
}

function Locator({ layer, onSelect }: { layer: CatalogLayer; onSelect: (id: string) => void }) {
  const zone = index.zoneById.get(layer.zone);
  return (
    <>
      <SectionTitle>Where it sits</SectionTitle>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {catalog.zones.map(z => (
          <div key={z.id} className="flex items-center gap-1">
            {z.layers.map(id => {
              const l = index.layerById.get(id);
              if (!l) return null;
              const label = l.kind === 'rail' ? LAYER_SHORT[id] : id.slice(1);
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelect(id)}
                  aria-current={l.id === layer.id ? 'true' : undefined}
                  aria-label={`${l.kicker}: ${l.name}`}
                  title={`${l.kicker}: ${l.name}`}
                  className={cn(
                    'type-meta min-h-7 min-w-7 rounded-md border px-1.5 font-semibold',
                    focusRing,
                    l.id === layer.id
                      ? 'border-accent bg-accent-soft text-accent-ink'
                      : 'border-line text-ink-muted hover:bg-surface-sunken'
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <p className="type-meta mt-2 text-ink-subtle">
        {zone?.name} · {layer.kind === 'rail' ? 'Trust rail' : layer.kicker}: {layer.name}
      </p>
    </>
  );
}

function LearnBlock({
  name,
  item,
  isProduct,
}: {
  name: string;
  item: EnrichmentItem | undefined;
  isProduct: boolean;
}) {
  const learn = item?.learn && safeReleaseUrl(item.learn.url) ? item.learn : null;
  if (!learn) {
    return (
      <div className="mt-5">
        <ExternalLink
          href={`https://learn.microsoft.com/en-us/search/?terms=${encodeURIComponent(name)}`}
        >
          Search Microsoft Learn
        </ExternalLink>
        <p className="type-meta mt-1 text-ink-subtle">
          A reviewed Learn link for this item is not available yet.
        </p>
      </div>
    );
  }

  let label = 'Read on Microsoft Learn';
  let note = '';
  if (learn.match === 'related') {
    label = isProduct ? 'Open the closest Learn article' : 'Explore on Microsoft Learn';
    if (isProduct)
      note =
        'Learn has no page dedicated to this item. This article covers it as part of a broader topic.';
  } else if (learn.match === 'hub') {
    label = isProduct ? 'Open the Learn documentation hub' : 'Explore on Microsoft Learn';
    if (isProduct) note = 'Start page for the documentation set that covers this item.';
  }
  const also = (item?.also ?? []).filter(link => safeReleaseUrl(link.url));

  return (
    <div className="mt-5">
      <ExternalLink href={learn.url}>{label}</ExternalLink>
      <p className="type-body-sm mt-1 font-semibold text-ink">{learn.title}</p>
      {note ? <p className="type-meta mt-1 text-ink-subtle">{note}</p> : null}
      {also.length > 0 ? (
        <ul className="mt-3 space-y-1.5">
          {also.map(link => (
            <li key={link.url} className="flex flex-wrap items-center gap-x-2">
              <ExternalLink href={link.url}>{link.label}</ExternalLink>
              <span className="type-meta text-ink-subtle" aria-hidden="true">
                {hostLabel(link.url)}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function SourceLink({ href, children }: { href: string; children: ReactNode }) {
  return safeReleaseUrl(href) ? (
    <ExternalLink href={href}>{children}</ExternalLink>
  ) : (
    <>{children}</>
  );
}

function ReleaseBlock({
  target,
  item,
  nowMs,
}: {
  target: { kind: 'product'; product: IndexedProduct } | { kind: 'family'; family: CatalogFamily };
  item: EnrichmentItem | undefined;
  nowMs: number;
}) {
  const product = target.kind === 'product' ? target.product : null;
  const review = product ? releaseReviews[product.id] : undefined;
  const sources = sourcesForProduct(
    product?.id ?? '',
    product ? product.familyId : (target as { family: CatalogFamily }).family.id
  );
  const checkedAgeDays = review
    ? (nowMs - Date.parse(`${review.checked}T00:00:00Z`)) / 86_400_000
    : 0;
  const unconfirmed = !review || review.verdict !== 'verified';

  return (
    <section aria-label="Official releases and lifecycle review" className="space-y-2">
      <SectionTitle>Official releases and lifecycle</SectionTitle>
      {product ? (
        <p className="type-body-sm text-ink-muted">
          <strong className="font-semibold text-ink">
            {review?.verdict === 'verified' && review.status
              ? `Verified: ${statusById[review.status].label}. `
              : review?.verdict === 'mixed'
                ? 'Mixed scope; lifecycle not fully verified. '
                : review
                  ? 'Unresolved lifecycle. '
                  : 'Not reverified in this refresh. '}
          </strong>
          {review ? 'Checked' : 'Review snapshot:'}{' '}
          {formatReleaseDate(review?.checked ?? releasesChecked)}.{' '}
          {unconfirmed
            ? 'Unconfirmed Preview badges are shown as Status not stated; no GA is inferred. '
            : ''}
          {checkedAgeDays > 30 ? 'Evidence is over 30 days old; recheck current availability.' : ''}
        </p>
      ) : null}
      {review ? (
        <div className="type-body-sm space-y-2 text-ink-muted">
          <p>
            <SourceLink href={review.url}>{review.title}</SourceLink>
            {review.published ? ` — published ${formatReleaseDate(review.published)}.` : ''}
          </p>
          {review.modified ? (
            <p>Source updated {formatReleaseDate(review.modified)}; this is not a launch date.</p>
          ) : null}
          <p>{review.scope}</p>
          {review.also?.length ? (
            <ul className="space-y-1">
              {review.also.map(source => (
                <li key={source.url}>
                  <SourceLink href={source.url}>{source.title}</SourceLink>
                </li>
              ))}
            </ul>
          ) : null}
          {item?.alm ? (
            <>
              <SectionTitle>Application Lifecycle Management (&quot;ALM&quot;)</SectionTitle>
              <p>{item.alm}</p>
            </>
          ) : null}
        </div>
      ) : null}
      {review?.changes?.length ? (
        <div className="type-body-sm space-y-2 text-ink-muted">
          <SectionTitle>Recent app changes</SectionTitle>
          <p>
            Selected app-relevant announcements from GitHub Changelog, checked{' '}
            {formatReleaseDate(releasesChecked)}; not a live feed or an exhaustive release history.
            IDE-only and CLI-only updates are excluded.
          </p>
          <ul className="space-y-3">
            {review.changes.map(change => (
              <li key={change.url}>
                <SourceLink href={change.url}>
                  {`${formatReleaseDate(change.published)}: ${change.title}`}
                </SourceLink>
                <p>{change.summary}</p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {sources.length > 0 ? (
        <div className="type-body-sm space-y-2 text-ink-muted">
          <SectionTitle>Official change sources</SectionTitle>
          <ul className="space-y-2">
            {sources.map(source => (
              <li key={source.url}>
                <SourceLink href={source.url}>{source.title}</SourceLink>
                {source.scope ? <p>{source.scope}</p> : null}
              </li>
            ))}
          </ul>
          <p>
            A source link is a place to follow changes, not proof that every item in this family has
            the displayed lifecycle. Roadmap target months are forecasts, not launch confirmation.
          </p>
        </div>
      ) : (
        <p className="type-body-sm text-ink-muted">
          No exact official changelog or release-note source is mapped for this entry yet. The
          documentation link below is not a lifecycle recheck.
        </p>
      )}
    </section>
  );
}

function RoadmapBlock({ productId }: { productId: string }) {
  const mapping = roadmap.items[productId];
  if (!mapping) return null;
  return (
    <section aria-label="Official roadmap evidence">
      <SectionTitle>Official roadmap evidence</SectionTitle>
      <p className="type-body-sm text-ink-muted">{mapping.note}</p>
      <ul className="type-body-sm mt-3 space-y-3 text-ink-muted">
        {mapping.records.map(recordId => {
          const record = roadmap.records[recordId];
          if (!record) return null;
          return (
            <li key={recordId}>
              <ExternalLink href={roadmapUrl(recordId)}>
                {`${record.title} (Roadmap ${recordId})`}
              </ExternalLink>
              <p>
                <strong className="font-semibold text-ink">Roadmap status: {record.status}.</strong>
              </p>
              {record.preview ? <p>Preview target: {formatRoadmapMonth(record.preview)}.</p> : null}
              {record.ga ? <p>GA target: {formatRoadmapMonth(record.ga)}.</p> : null}
              <p>
                Scope: {record.clouds}; {record.platforms}.
              </p>
              <p>
                Record updated {record.modified}; checked {roadmap.checked}.
              </p>
            </li>
          );
        })}
      </ul>
      <p className="type-meta mt-3 text-ink-subtle">
        Dates are the roadmap release months, not actual completion dates. Worldwide means the
        standard multitenant cloud. Missing Preview timing is not inferred. Rollout can vary by
        tenant, platform, cloud and admin configuration.
      </p>
    </section>
  );
}

function Callout({
  title,
  tone,
  children,
}: {
  title: string;
  tone: 'neutral' | 'warn';
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'type-body-sm mt-4 rounded-lg border p-3',
        tone === 'warn'
          ? 'border-warn/40 bg-warn-soft text-warn-ink'
          : 'border-line bg-surface-sunken text-ink-muted'
      )}
    >
      <strong className="block font-semibold text-ink">{title}</strong>
      {children}
    </div>
  );
}

function Highlights({ list }: { list: string[] | undefined }) {
  if (!list?.length) return null;
  return (
    <>
      <SectionTitle>Highlights</SectionTitle>
      <ul className="type-body-sm list-disc space-y-1.5 pl-5 text-ink-muted marker:text-ink-subtle">
        {list.map(entry => (
          <li key={entry}>{entry}</li>
        ))}
      </ul>
    </>
  );
}

function MemberButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'type-body-sm flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-ink hover:bg-surface-sunken',
        focusRing
      )}
    >
      {children}
    </button>
  );
}

function PanelHeading({
  icon,
  title,
  sub,
  eyebrow,
}: {
  icon: ReactNode;
  title: string;
  sub?: string | null;
  eyebrow?: string | null;
}) {
  return (
    <div className="mt-3 flex items-start gap-3">
      {icon}
      <div className="min-w-0">
        {eyebrow ? <p className="type-eyebrow text-ink-subtle">{eyebrow}</p> : null}
        <h2 className="type-h2 break-words text-ink">{title}</h2>
        {sub ? <p className="type-body-sm mt-0.5 text-ink-muted">{sub}</p> : null}
      </div>
    </div>
  );
}

export function CopilotAgenticPlatformPanel({
  selection,
  enrichment,
  enrichmentState,
  enrichmentGenerated,
  activeStatuses,
  nowMs,
  panelRef,
  onSelect,
  onToggleStatus,
  onStep,
}: PanelProps) {
  const body = (() => {
    if (!selection) {
      return (
        <GuidePanel
          activeStatuses={activeStatuses}
          enrichmentGenerated={enrichmentGenerated}
          onToggleStatus={onToggleStatus}
        />
      );
    }
    if (selection.kind === 'product') {
      const product = index.productById.get(selection.id);
      if (!product) return null;
      return (
        <ProductPanel
          product={product}
          item={enrichment?.[product.id]}
          enrichmentState={enrichmentState}
          nowMs={nowMs}
          onSelect={onSelect}
          onStep={onStep}
        />
      );
    }
    if (selection.kind === 'family') {
      const family = index.familyById.get(selection.id);
      if (!family) return null;
      return (
        <FamilyPanel
          family={family}
          item={enrichment?.[family.id]}
          nowMs={nowMs}
          onSelect={onSelect}
        />
      );
    }
    const layer = index.layerById.get(selection.id);
    if (!layer) return null;
    return <LayerPanel layer={layer} item={enrichment?.[layer.id]} onSelect={onSelect} />;
  })();

  return (
    <div ref={panelRef} id="cap-panel" tabIndex={-1} className="outline-none">
      {body}
    </div>
  );
}

function ProductPanel({
  product,
  item,
  enrichmentState,
  nowMs,
  onSelect,
  onStep,
}: {
  product: IndexedProduct;
  item: EnrichmentItem | undefined;
  enrichmentState: EnrichmentState;
  nowMs: number;
  onSelect: (id: string) => void;
  onStep: (delta: 1 | -1) => void;
}) {
  const family = index.familyById.get(product.familyId) as CatalogFamily;
  const layer = index.layerById.get(product.layerId) as CatalogLayer;
  const status = statusById[product.status];
  const siblings = family.products.filter(s => s.id !== product.id);
  const iconId = product.hero ? product.icon : (family.icons[0] ?? layer.icon);
  const [copied, setCopied] = useState<'idle' | 'done' | 'failed'>('idle');

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied('done');
    } catch {
      setCopied('failed');
    }
    window.setTimeout(() => setCopied('idle'), 1800);
  }

  return (
    <article>
      <Crumbs
        parts={[
          { label: layerCrumb(layer), id: layer.id },
          { label: family.name, id: family.id },
        ]}
        onSelect={onSelect}
      />
      <PanelHeading icon={<ChartIcon id={iconId} size={40} />} title={product.name} />
      <p className="type-body-sm mt-3 inline-flex items-center gap-2 rounded-full border border-line bg-surface-sunken px-3 py-1 font-medium text-ink">
        <StatusMarker status={product.status} />
        {status.label}
      </p>
      {status.definition !== status.label ? (
        <p className="type-meta mt-1.5 text-ink-subtle">{status.definition}</p>
      ) : null}

      <div className="mt-2">
        <ReleaseBlock target={{ kind: 'product', product }} item={item} nowMs={nowMs} />
        <RoadmapBlock productId={product.id} />
      </div>

      <SectionTitle>About</SectionTitle>
      <p className="type-body text-ink">
        {item?.summary ??
          (enrichmentState === 'loading'
            ? 'Loading description…'
            : 'A short description for this item is not available yet.')}
      </p>
      <Highlights list={item?.highlights} />
      {product.status === 'retiring' ? (
        <Callout title="Retiring" tone="warn">
          {item?.note ??
            'The chart marks this item as retiring and names a replacement in the catalog.'}
        </Callout>
      ) : item?.note ? (
        <Callout title="Good to know" tone="neutral">
          {item.note}
        </Callout>
      ) : null}
      <LearnBlock name={product.name} item={item} isProduct />
      <Locator layer={layer} onSelect={onSelect} />

      {siblings.length > 0 ? (
        <>
          <SectionTitle>{`More in ${family.name}`}</SectionTitle>
          <ul className="-mx-2.5">
            {siblings.map(sibling => (
              <li key={sibling.id}>
                <MemberButton onClick={() => onSelect(sibling.id)}>
                  <StatusMarker status={sibling.status} />
                  <span className="min-w-0 break-words">{sibling.name}</span>
                  <span className="sr-only">, {statusById[sibling.status].label}</span>
                </MemberButton>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
        <button
          type="button"
          data-panel-nav="prev"
          onClick={() => onStep(-1)}
          disabled={product.order === 0}
          className={quietButton}
        >
          <ChevronLeftIcon className="h-4 w-4" aria-hidden="true" />
          Previous
        </button>
        <button type="button" onClick={copyLink} className={quietButton}>
          {copied === 'done' ? (
            <CheckIcon className="h-4 w-4 text-ok" aria-hidden="true" />
          ) : (
            <ClipboardDocumentIcon className="h-4 w-4" aria-hidden="true" />
          )}
          <span aria-live="polite">
            {copied === 'done'
              ? 'Link copied'
              : copied === 'failed'
                ? 'Copy not available'
                : 'Copy link'}
          </span>
        </button>
        <button
          type="button"
          data-panel-nav="next"
          onClick={() => onStep(1)}
          disabled={product.order === totalProducts - 1}
          className={quietButton}
        >
          Next
          <ChevronRightIcon className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}

function FamilyPanel({
  family,
  item,
  nowMs,
  onSelect,
}: {
  family: CatalogFamily;
  item: EnrichmentItem | undefined;
  nowMs: number;
  onSelect: (id: string) => void;
}) {
  const layer = index.familyLayer.get(family.id) as CatalogLayer;
  const count = family.products.length;
  return (
    <article>
      <Crumbs parts={[{ label: layerCrumb(layer), id: layer.id }]} onSelect={onSelect} />
      <PanelHeading
        icon={<ChartIcon id={family.icons[0] ?? layer.icon} size={40} />}
        title={family.name}
        sub={
          family.subtitle || `Product family · ${count} ${count === 1 ? 'solution' : 'solutions'}`
        }
      />
      {item?.summary ? <p className="type-body mt-4 text-ink">{item.summary}</p> : null}
      <div className="mt-2">
        <ReleaseBlock target={{ kind: 'family', family }} item={item} nowMs={nowMs} />
      </div>
      <Highlights list={item?.highlights} />
      {item?.note ? (
        <Callout title="Good to know" tone="neutral">
          {item.note}
        </Callout>
      ) : null}
      <LearnBlock name={family.name} item={item} isProduct={false} />
      <SectionTitle>Status mix</SectionTitle>
      <StatusBar counts={tally(family.products)} total={count} />
      <SectionTitle>{`In this family (${count})`}</SectionTitle>
      <ul className="-mx-2.5">
        {family.products.map(product => (
          <li key={product.id}>
            <MemberButton onClick={() => onSelect(product.id)}>
              <StatusMarker status={product.status} />
              <span className="min-w-0 break-words">{product.name}</span>
              <span className="sr-only">, {statusById[product.status].label}</span>
            </MemberButton>
          </li>
        ))}
      </ul>
      <Locator layer={layer} onSelect={onSelect} />
    </article>
  );
}

function LayerPanel({
  layer,
  item,
  onSelect,
}: {
  layer: CatalogLayer;
  item: EnrichmentItem | undefined;
  onSelect: (id: string) => void;
}) {
  const zone = index.zoneById.get(layer.zone);
  const products = layerProducts(layer);
  return (
    <article>
      <Crumbs parts={[{ label: zone?.name ?? '' }]} onSelect={onSelect} />
      <PanelHeading
        icon={<ChartIcon id={layer.icon} size={44} />}
        eyebrow={layer.kicker}
        title={layer.name}
        sub={layer.tagline}
      />
      <p className="type-body mt-4 text-ink">{layer.description}</p>
      <LearnBlock name={layer.name} item={item} isProduct={false} />
      <SectionTitle>{`Status mix · ${layer.count} solutions`}</SectionTitle>
      <StatusBar counts={tally(products)} total={products.length} />
      <SectionTitle>{`Product families (${layer.families.length})`}</SectionTitle>
      <ul className="-mx-2.5">
        {layer.families.map(family => (
          <li key={family.id}>
            <MemberButton onClick={() => onSelect(family.id)}>
              <ChartIcon id={family.icons[0]} size={18} />
              <span className="min-w-0 flex-1 break-words">{family.name}</span>
              <span className="type-meta text-ink-subtle">{family.products.length}</span>
            </MemberButton>
          </li>
        ))}
      </ul>
      <Locator layer={layer} onSelect={onSelect} />
    </article>
  );
}

function GuidePanel({
  activeStatuses,
  enrichmentGenerated,
  onToggleStatus,
}: {
  activeStatuses: ReadonlySet<StatusId>;
  enrichmentGenerated: string | null;
  onToggleStatus: (status: StatusId) => void;
}) {
  const coverage = computeCoverage();
  return (
    <article>
      <p className="type-eyebrow text-ink-subtle">How to read this chart</p>
      <h2 className="type-h2 mt-1 text-ink">Six layers, three trust rails</h2>
      <p className="type-body-sm mt-1 text-ink-muted">{catalog.meta.readSubtitle}</p>
      <p className="type-body-sm mt-4 rounded-lg border border-line bg-surface-sunken p-3 text-ink-muted">
        Select any box to see what it is and open its Microsoft Learn documentation. Press{' '}
        <kbd className="type-meta rounded border border-line-strong bg-surface px-1.5 py-0.5 font-mono">
          /
        </kbd>{' '}
        to search and use the arrow keys to move between boxes.
      </p>

      <SectionTitle>Status markers (select to filter)</SectionTitle>
      <ul className="-mx-2.5">
        {STATUS_ORDER.map(id => {
          const count = index.statusTotals[id] ?? 0;
          return (
            <li key={id}>
              <button
                type="button"
                aria-pressed={activeStatuses.has(id)}
                onClick={() => onToggleStatus(id)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left hover:bg-surface-sunken',
                  focusRing,
                  activeStatuses.has(id) && 'bg-accent-soft'
                )}
              >
                <StatusMarker status={id} />
                <span className="min-w-0 flex-1">
                  <span className="type-body-sm block font-medium text-ink">
                    {statusById[id].label}
                  </span>
                  <span className="type-meta block text-ink-subtle">
                    {statusById[id].definition}
                  </span>
                </span>
                <span className="type-meta text-ink-muted">{count}</span>
              </button>
            </li>
          );
        })}
      </ul>

      <SectionTitle>Reading the chart</SectionTitle>
      <ul className="type-body-sm list-disc space-y-1.5 pl-5 text-ink-muted marker:text-ink-subtle">
        {readingTips.map(tip => (
          <li key={tip}>{tip}</li>
        ))}
      </ul>

      <SectionTitle>Coverage and freshness</SectionTitle>
      <p className="type-meta text-ink-subtle">
        Catalog snapshot {provenance.asOf}.{' '}
        {enrichmentGenerated
          ? `Descriptions summarize Microsoft Learn pages checked on ${enrichmentGenerated}. `
          : ''}
        Preview inventory checked {provenance.releasesChecked}: {coverage.previewsAccounted} of{' '}
        {coverage.previewsOriginal} original Preview badges are accounted for, including mixed and
        unresolved cases. Across all {totalProducts} entries, {coverage.verified} have scoped
        lifecycle confirmation, {coverage.mixed} have mixed evidence, {coverage.unresolved} remain
        unresolved, and {coverage.unprocessed} are unprocessed. Official change sources are mapped
        for {coverage.sourceMapped} entries; source mapping is navigation, not lifecycle
        confirmation.
      </p>
    </article>
  );
}
