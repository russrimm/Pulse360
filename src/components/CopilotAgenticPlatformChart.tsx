'use client';

import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import {
  AdjustmentsHorizontalIcon,
  InformationCircleIcon,
  MagnifyingGlassIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { cn } from '@/lib/cn';
import { ChartIcon, HighlightedText, StatusMarker } from '@/components/CopilotAgenticPlatformParts';
import {
  CopilotAgenticPlatformPanel,
  type ChartSelection,
  type EnrichmentState,
} from '@/components/CopilotAgenticPlatformPanel';
import {
  LAYER_SHORT,
  STATUS_ORDER,
  catalog,
  index,
  isFiltering,
  loadEnrichment,
  matchingProductIds,
  statusById,
  tokenize,
  totalProducts,
  type CatalogFamily,
  type CatalogLayer,
  type CatalogProduct,
  type EnrichmentItem,
  type StatusId,
} from '@/lib/copilot-agentic-platform-data';

const focusRing = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-accent';
const SHEET_QUERY = '(max-width: 1279.98px)';
const scrollTarget =
  'scroll-mt-[calc(var(--app-header-h,6.5rem)+0.75rem)] lg:scroll-mt-[calc(var(--app-header-h,6.5rem)+var(--cap-toolbar-h,7rem)+0.75rem)]';

/* ---------------------------------------------------------- URL hash state */

const hashListeners = new Set<() => void>();

function subscribeHash(listener: () => void) {
  hashListeners.add(listener);
  window.addEventListener('hashchange', listener);
  return () => {
    hashListeners.delete(listener);
    window.removeEventListener('hashchange', listener);
  };
}

function readHash(): string {
  try {
    return decodeURIComponent(window.location.hash.slice(1));
  } catch {
    return '';
  }
}

function writeHash(id: string | null) {
  const url = id ? `#${id}` : `${window.location.pathname}${window.location.search}`;
  try {
    window.history.replaceState(null, '', url);
  } catch {
    // The hash is a convenience only; some embedded browsers disallow replaceState.
  }
  hashListeners.forEach(listener => listener());
}

function resolveSelection(id: string): ChartSelection | null {
  if (index.productById.has(id)) return { kind: 'product', id };
  if (index.familyById.has(id)) return { kind: 'family', id };
  if (index.layerById.has(id)) return { kind: 'layer', id };
  return null;
}

/* ------------------------------------------------------------------- chart */

type PendingFocus = 'panel' | 'prev' | 'next' | null;

export function CopilotAgenticPlatformChart() {
  const rootRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const asideRef = useRef<HTMLElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const pendingFocusRef = useRef<PendingFocus>(null);

  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [statuses, setStatuses] = useState<ReadonlySet<StatusId>>(() => new Set());
  const [onlyMatches, setOnlyMatches] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [activeLayer, setActiveLayer] = useState<string | null>(null);
  const [nowMs] = useState(() => Date.now());
  const [enrichment, setEnrichment] = useState<{
    state: EnrichmentState;
    items: Record<string, EnrichmentItem> | null;
    generated: string | null;
  }>({ state: 'loading', items: null, generated: null });

  const hash = useSyncExternalStore(subscribeHash, readHash, () => '');
  const selection = useMemo(() => resolveSelection(hash), [hash]);

  useEffect(() => {
    let isCurrent = true;
    loadEnrichment()
      .then(doc => {
        if (isCurrent)
          setEnrichment({ state: 'ready', items: doc.items, generated: doc.generated });
      })
      .catch(() => {
        if (isCurrent) setEnrichment({ state: 'error', items: null, generated: null });
      });
    return () => {
      isCurrent = false;
    };
  }, []);

  /* ------------------------------------------------------------- filtering */

  const filters = useMemo(() => ({ query: deferredQuery, statuses }), [deferredQuery, statuses]);
  const tokens = useMemo(() => tokenize(deferredQuery), [deferredQuery]);
  const filtering = isFiltering(filters);
  const hideNonMatches = filtering && onlyMatches;
  const matches = useMemo(
    () => matchingProductIds(filters, enrichment.items),
    [filters, enrichment.items]
  );

  const { familyHits, layerHits } = useMemo(() => {
    const families = new Set<string>();
    const layers = new Set<string>();
    for (const product of index.readingOrder) {
      if (!matches.has(product.id)) continue;
      families.add(product.familyId);
      layers.add(product.layerId);
    }
    return { familyHits: families, layerHits: layers };
  }, [matches]);

  const toggleStatus = useCallback((id: StatusId) => {
    setStatuses(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  function resetFilters() {
    setQuery('');
    setStatuses(new Set());
  }

  /* ------------------------------------------------------------- selection */

  const reveal = useCallback((id: string) => {
    const root = chartRef.current;
    if (!root) return;
    const node =
      root.querySelector(`[data-id="${id}"]`) ??
      root.querySelector(`[data-family="${id}"]`) ??
      root.querySelector(`[data-layer="${id}"]`);
    if (!node) return;
    const isSheet = window.matchMedia(SHEET_QUERY).matches;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    node.scrollIntoView({
      block: isSheet ? 'nearest' : 'center',
      inline: 'nearest',
      behavior: reduced ? 'auto' : 'smooth',
    });
  }, []);

  const select = useCallback(
    (id: string, options: { reveal?: boolean; focus?: PendingFocus } = {}) => {
      if (!resolveSelection(id)) return;
      if (!selection) {
        const active = document.activeElement;
        if (active instanceof HTMLElement && active !== document.body) {
          returnFocusRef.current = active;
        }
      }
      const isSheet = window.matchMedia(SHEET_QUERY).matches;
      pendingFocusRef.current = options.focus ?? (isSheet ? 'panel' : null);
      setSheetOpen(true);
      writeHash(id);
      if (options.reveal) reveal(id);
    },
    [reveal, selection]
  );

  const closeDetails = useCallback((restoreFocus = true) => {
    setSheetOpen(false);
    writeHash(null);
    if (restoreFocus && returnFocusRef.current && document.contains(returnFocusRef.current)) {
      returnFocusRef.current.focus({ preventScroll: true });
    }
    returnFocusRef.current = null;
  }, []);

  function showGuide() {
    returnFocusRef.current = null;
    pendingFocusRef.current = window.matchMedia(SHEET_QUERY).matches ? 'panel' : null;
    setSheetOpen(true);
    writeHash(null);
  }

  function step(delta: 1 | -1) {
    if (selection?.kind !== 'product') return;
    const current = index.productById.get(selection.id);
    const next = current ? index.readingOrder[current.order + delta] : undefined;
    if (next) select(next.id, { reveal: true, focus: delta > 0 ? 'next' : 'prev' });
  }

  // Each new selection starts at the top of the details panel.
  useEffect(() => {
    asideRef.current?.scrollTo({ top: 0 });
  }, [hash]);

  // Deep links (#product-id) scroll the selected box into view once on load.
  useEffect(() => {
    const id = readHash();
    if (!id || !resolveSelection(id)) return;
    const frame = window.requestAnimationFrame(() => reveal(id));
    return () => window.cancelAnimationFrame(frame);
  }, [reveal]);

  // Moves focus into the details panel after it renders, never before.
  useEffect(() => {
    const pending = pendingFocusRef.current;
    if (!pending) return;
    pendingFocusRef.current = null;
    const panel = panelRef.current;
    if (!panel) return;
    if (pending === 'panel') {
      panel.focus({ preventScroll: true });
      return;
    }
    const button = panel.querySelector<HTMLButtonElement>(`[data-panel-nav="${pending}"]`);
    if (button && !button.disabled) button.focus({ preventScroll: true });
    else panel.focus({ preventScroll: true });
  }, [selection, sheetOpen]);

  /* ------------------------------------------------------------- shortcuts */

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target;
      const isTyping =
        target instanceof HTMLElement &&
        (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable);
      if (event.key === '/' && !isTyping) {
        event.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      } else if (event.key === 'Escape' && !isTyping) {
        if (readHash() || sheetOpen) closeDetails();
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [closeDetails, sheetOpen]);

  function onSearchKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault();
      const first = index.readingOrder.find(product => matches.has(product.id));
      if (first && isFiltering({ query, statuses })) select(first.id, { reveal: true });
    } else if (event.key === 'Escape') {
      event.stopPropagation();
      if (query) setQuery('');
      else event.currentTarget.blur();
    }
  }

  function onChartKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const card =
      event.target instanceof Element ? event.target.closest<HTMLElement>('[data-card]') : null;
    const root = chartRef.current;
    if (!card || !root) return;
    const cards = Array.from(root.querySelectorAll<HTMLElement>('[data-card]'));
    const at = cards.indexOf(card);
    let next: HTMLElement | undefined;
    if (event.key === 'ArrowRight') next = cards[at + 1];
    else if (event.key === 'ArrowLeft') next = cards[at - 1];
    else if (event.key === 'ArrowDown') next = verticalNeighbor(card, cards, 1);
    else if (event.key === 'ArrowUp') next = verticalNeighbor(card, cards, -1);
    if (next) {
      event.preventDefault();
      next.focus();
    }
  }

  /* ----------------------------------------------------------- layout sync */

  useEffect(() => {
    const toolbar = toolbarRef.current;
    const root = rootRef.current;
    if (!toolbar || !root || typeof ResizeObserver === 'undefined') return;
    const apply = () =>
      root.style.setProperty(
        '--cap-toolbar-h',
        `${Math.round(toolbar.getBoundingClientRect().height)}px`
      );
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(toolbar);
    return () => observer.disconnect();
  }, []);

  // Scrollspy: the layer crossing a thin band at the vertical center is current.
  useEffect(() => {
    const root = chartRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      entries => {
        const hit = entries.filter(entry => entry.isIntersecting);
        if (hit.length) setActiveLayer(hit[0].target.getAttribute('data-layer'));
      },
      { rootMargin: '-49% 0px -49% 0px', threshold: 0 }
    );
    root.querySelectorAll('[data-layer]').forEach(node => observer.observe(node));
    return () => observer.disconnect();
  }, [hideNonMatches, matches]);

  function jumpTo(layerId: string) {
    const section = chartRef.current?.querySelector<HTMLElement>(
      `section[data-layer="${layerId}"]`
    );
    if (!section) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    section.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' });
    section.querySelector<HTMLElement>('[data-layer-label]')?.focus({ preventScroll: true });
  }

  /* ----------------------------------------------------------------- render */

  const matchCount = matches.size;
  const selectedProduct =
    selection?.kind === 'product' ? index.productById.get(selection.id) : null;
  const resultAnnouncement = filtering
    ? matchCount === 0
      ? 'No solutions match.'
      : `${matchCount} of ${totalProducts} solutions match.`
    : '';
  const selectionAnnouncement = selectedProduct
    ? `${selectedProduct.name}. ${statusById[selectedProduct.status].label}. Details are shown in the panel.`
    : '';

  return (
    <div ref={rootRef} className="relative">
      <div
        ref={toolbarRef}
        role="search"
        aria-label="Filter the chart"
        className="top-[var(--app-header-h,6.5rem)] z-30 -mx-4 border-y border-line bg-canvas/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:sticky lg:-mx-8 lg:px-8"
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
          <div className="relative min-w-0 flex-1 basis-64 sm:max-w-xs">
            <MagnifyingGlassIcon
              className="pointer-events-none absolute top-1/2 left-3 h-4.5 w-4.5 -translate-y-1/2 text-ink-subtle"
              aria-hidden="true"
            />
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={event => setQuery(event.target.value)}
              onKeyDown={onSearchKeyDown}
              autoComplete="off"
              spellCheck={false}
              placeholder="Search products, for example MCP"
              aria-label="Search products"
              aria-keyshortcuts="/"
              className="h-11 w-full rounded-lg border border-line-strong bg-surface pr-12 pl-10 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent [&::-webkit-search-cancel-button]:appearance-none"
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  searchRef.current?.focus();
                }}
                aria-label="Clear search"
                className={cn(
                  'absolute top-1/2 right-1.5 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-md text-ink-subtle hover:bg-surface-sunken hover:text-ink',
                  focusRing
                )}
              >
                <XMarkIcon className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : (
              <kbd
                aria-hidden="true"
                className="type-meta absolute top-1/2 right-3 hidden h-6 min-w-6 -translate-y-1/2 place-items-center rounded border border-line-strong bg-surface-sunken px-1.5 font-mono text-ink-subtle sm:grid"
              >
                /
              </kbd>
            )}
          </div>

          <button
            type="button"
            aria-expanded={filtersOpen}
            aria-controls="cap-filter-panel"
            onClick={() => setFiltersOpen(open => !open)}
            className={cn(
              'inline-flex h-11 items-center gap-2 rounded-lg border border-line-strong bg-surface px-3 text-sm font-medium text-ink hover:bg-surface-sunken lg:hidden',
              focusRing
            )}
          >
            <AdjustmentsHorizontalIcon className="h-4.5 w-4.5" aria-hidden="true" />
            Filters
            {statuses.size > 0 ? (
              <span className="type-meta grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-canvas">
                {statuses.size}
              </span>
            ) : null}
          </button>

          <button
            type="button"
            onClick={showGuide}
            className={cn(
              'inline-flex h-11 items-center gap-2 rounded-lg border border-line-strong bg-surface px-3 text-sm font-medium text-ink hover:bg-surface-sunken',
              focusRing
            )}
          >
            <InformationCircleIcon className="h-4.5 w-4.5" aria-hidden="true" />
            How to read
          </button>

          <ResultCount
            filtering={filtering}
            matchCount={matchCount}
            onReset={resetFilters}
            className="order-1 ml-auto flex lg:hidden"
          />

          <nav
            aria-label="Jump to a layer"
            className="scrollbar-hide order-2 -mx-1 flex min-w-0 basis-full items-center gap-1 overflow-x-auto px-1 pb-0.5 xl:order-1 xl:basis-0 xl:flex-1"
          >
            {catalog.layers.map((layer, i) => {
              const prev = catalog.layers[i - 1];
              const isActive = activeLayer === layer.id;
              return (
                <span key={layer.id} className="flex shrink-0 items-center gap-1">
                  {prev && prev.zone !== layer.zone ? (
                    <span aria-hidden="true" className="mx-1 h-4 w-px bg-line-strong" />
                  ) : null}
                  <button
                    type="button"
                    onClick={() => jumpTo(layer.id)}
                    aria-current={isActive ? 'location' : undefined}
                    className={cn(
                      'type-body-sm inline-flex min-h-8 items-center gap-1.5 rounded-full px-2.5 font-medium whitespace-nowrap',
                      focusRing,
                      isActive
                        ? 'bg-accent-soft text-accent-ink ring-1 ring-accent/30'
                        : 'text-ink-muted hover:bg-surface-sunken hover:text-ink'
                    )}
                  >
                    {layer.kind === 'layer' ? (
                      <span aria-hidden="true" className="type-meta font-semibold text-ink-subtle">
                        {layer.id.slice(1)}
                      </span>
                    ) : null}
                    {LAYER_SHORT[layer.id]}
                  </button>
                </span>
              );
            })}
          </nav>
        </div>

        <div
          id="cap-filter-panel"
          className={cn(
            'mt-2.5 flex-wrap items-center gap-1.5 lg:flex',
            filtersOpen ? 'flex' : 'hidden'
          )}
        >
          <div role="group" aria-label="Filter by status" className="contents">
            {STATUS_ORDER.map(id => (
              <StatusChip
                key={id}
                id={id}
                count={index.statusTotals[id] ?? 0}
                pressed={statuses.has(id)}
                onToggle={toggleStatus}
              />
            ))}
          </div>
          <label className="type-body-sm ml-3 inline-flex cursor-pointer items-center gap-2 font-medium text-ink-muted select-none">
            <input
              type="checkbox"
              checked={onlyMatches}
              onChange={event => setOnlyMatches(event.target.checked)}
              className="peer sr-only"
            />
            <span
              aria-hidden="true"
              className="relative h-5 w-9 rounded-full bg-line-strong transition-colors after:absolute after:top-0.5 after:left-0.5 after:h-4 after:w-4 after:rounded-full after:bg-surface after:shadow-sm after:transition-transform peer-checked:bg-accent peer-checked:after:translate-x-4 peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-canvas motion-reduce:transition-none motion-reduce:after:transition-none"
            />
            Only matches
          </label>
          <ResultCount
            filtering={filtering}
            matchCount={matchCount}
            onReset={resetFilters}
            className="ml-auto hidden lg:flex"
          />
        </div>
      </div>

      <div className="mt-6 grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_25rem]">
        <div
          ref={chartRef}
          role="region"
          aria-label="Microsoft Copilot and Agentic Platform chart"
          onKeyDown={onChartKeyDown}
          className="min-w-0 space-y-10"
        >
          {catalog.zones.map(zone => {
            const zoneLayers = zone.layers
              .map(id => index.layerById.get(id))
              .filter((layer): layer is CatalogLayer => Boolean(layer));
            if (hideNonMatches && !zoneLayers.some(layer => layerHits.has(layer.id))) return null;
            const gutter =
              zone.id === 'human'
                ? catalog.meta.gutters.context
                : zone.id === 'intelligence'
                  ? catalog.meta.gutters.platform
                  : null;
            return (
              <section key={zone.id} aria-labelledby={`cap-zone-${zone.id}`}>
                <h2 id={`cap-zone-${zone.id}`} className="type-eyebrow mb-1 text-accent-ink">
                  {zone.name}
                </h2>
                {zone.id === 'trust' ? (
                  <div
                    className="grid gap-x-6 gap-y-2 lg:grid-cols-[var(--cap-rails)]"
                    style={
                      {
                        '--cap-rails': zoneLayers
                          .map(layer => `minmax(0,${layer.count}fr)`)
                          .join(' '),
                      } as CSSProperties
                    }
                  >
                    {zoneLayers.map(layer => (
                      <LayerSection
                        key={layer.id}
                        layer={layer}
                        matches={matches}
                        familyHits={familyHits}
                        layerHits={layerHits}
                        filtering={filtering}
                        hide={hideNonMatches}
                        tokens={tokens}
                        selectedId={selection?.id ?? null}
                        onSelect={select}
                      />
                    ))}
                  </div>
                ) : (
                  <div>
                    {zoneLayers.map(layer => (
                      <LayerSection
                        key={layer.id}
                        layer={layer}
                        matches={matches}
                        familyHits={familyHits}
                        layerHits={layerHits}
                        filtering={filtering}
                        hide={hideNonMatches}
                        tokens={tokens}
                        selectedId={selection?.id ?? null}
                        onSelect={select}
                      />
                    ))}
                  </div>
                )}
                {gutter ? (
                  <p className="type-meta mt-3 flex items-center gap-2 text-ink-subtle">
                    <span aria-hidden="true">↓</span>
                    {gutter}
                  </p>
                ) : null}
              </section>
            );
          })}
          <p className="type-body-sm flex items-center justify-center gap-3 border-t border-line pt-4 text-center font-medium text-ink-muted">
            <span aria-hidden="true">←</span>
            {catalog.meta.banner}
            <span aria-hidden="true">→</span>
          </p>
        </div>

        <aside
          ref={asideRef}
          aria-label="Details"
          className={cn(
            'z-40 overflow-y-auto border-line bg-surface-raised p-5 shadow-2xl',
            'fixed inset-x-0 bottom-0 max-h-[78dvh] rounded-t-2xl border-t',
            'xl:sticky xl:inset-auto xl:top-[calc(var(--app-header-h,6.5rem)+var(--cap-toolbar-h,7rem)+0.75rem)] xl:z-auto xl:max-h-[calc(100dvh-var(--app-header-h,6.5rem)-var(--cap-toolbar-h,7rem)-1.5rem)] xl:rounded-xl xl:border xl:bg-surface xl:shadow-none',
            sheetOpen || selection ? 'block' : 'hidden xl:block'
          )}
        >
          <div className={cn('mb-3 flex justify-end', selection ? '' : 'xl:hidden')}>
            <button
              type="button"
              onClick={() => closeDetails()}
              className={cn(
                'type-body-sm inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line px-3 font-medium text-ink hover:bg-surface-sunken',
                focusRing
              )}
            >
              <XMarkIcon className="h-4 w-4" aria-hidden="true" />
              <span className="xl:hidden">Close details</span>
              <span className="hidden xl:inline">Back to guide</span>
            </button>
          </div>
          <CopilotAgenticPlatformPanel
            selection={selection}
            enrichment={enrichment.items}
            enrichmentState={enrichment.state}
            enrichmentGenerated={enrichment.generated}
            activeStatuses={statuses}
            nowMs={nowMs}
            panelRef={panelRef}
            onSelect={id => select(id, { reveal: true })}
            onToggleStatus={toggleStatus}
            onStep={step}
          />
        </aside>
      </div>

      <div role="status" aria-live="polite" className="sr-only">
        {resultAnnouncement}
      </div>
      <div role="status" aria-live="polite" className="sr-only">
        {selectionAnnouncement}
      </div>
    </div>
  );
}

function ResultCount({
  filtering,
  matchCount,
  onReset,
  className,
}: {
  filtering: boolean;
  matchCount: number;
  onReset: () => void;
  className?: string;
}) {
  return (
    <p className={cn('type-meta items-center gap-3 text-ink-muted', className)}>
      {filtering ? (
        <>
          <span>
            {matchCount === 0 ? 'No matches.' : `${matchCount} of ${totalProducts} match`}
          </span>
          <button
            type="button"
            onClick={onReset}
            className={cn(
              'rounded font-semibold text-accent-ink underline underline-offset-2',
              focusRing
            )}
          >
            Clear filters
          </button>
        </>
      ) : (
        <span>{totalProducts} solutions</span>
      )}
    </p>
  );
}

function verticalNeighbor(
  from: HTMLElement,
  cards: HTMLElement[],
  direction: 1 | -1
): HTMLElement | undefined {
  const a = from.getBoundingClientRect();
  const ax = a.left + a.width / 2;
  const ay = a.top + a.height / 2;
  let best: HTMLElement | undefined;
  let bestScore = Infinity;
  for (const card of cards) {
    if (card === from) continue;
    const b = card.getBoundingClientRect();
    const dy = (b.top + b.height / 2 - ay) * direction;
    if (dy <= 8) continue;
    const score = dy + Math.abs(b.left + b.width / 2 - ax) * 2.2;
    if (score < bestScore) {
      best = card;
      bestScore = score;
    }
  }
  return best;
}

function StatusChip({
  id,
  count,
  pressed,
  onToggle,
}: {
  id: StatusId;
  count: number;
  pressed: boolean;
  onToggle: (id: StatusId) => void;
}) {
  const status = statusById[id];
  return (
    <button
      type="button"
      aria-pressed={pressed}
      title={status.definition}
      onClick={() => onToggle(id)}
      className={cn(
        'type-body-sm inline-flex h-8 items-center gap-2 rounded-full border px-2.5 font-medium whitespace-nowrap transition-colors',
        focusRing,
        pressed
          ? 'border-accent bg-accent-soft text-accent-ink'
          : 'border-line-strong bg-surface text-ink hover:bg-surface-sunken'
      )}
    >
      <StatusMarker status={id} />
      {status.label}
      <span className="type-meta text-ink-subtle">{count}</span>
    </button>
  );
}

interface LayerSectionProps {
  layer: CatalogLayer;
  matches: ReadonlySet<string>;
  familyHits: ReadonlySet<string>;
  layerHits: ReadonlySet<string>;
  filtering: boolean;
  hide: boolean;
  tokens: string[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

function LayerSection({
  layer,
  matches,
  familyHits,
  layerHits,
  filtering,
  hide,
  tokens,
  selectedId,
  onSelect,
}: LayerSectionProps) {
  const isRail = layer.kind === 'rail';
  const isHit = layerHits.has(layer.id);
  if (hide && !isHit) return null;
  const isDim = filtering && !hide && !isHit;

  const label = (
    <h3 id={`cap-${layer.id}-title`} className="min-w-0">
      <button
        type="button"
        data-layer-label={layer.id}
        aria-current={selectedId === layer.id ? 'true' : undefined}
        onClick={() => onSelect(layer.id)}
        className={cn(
          'grid w-full grid-cols-[2.75rem_minmax(0,1fr)] gap-x-3 gap-y-0.5 rounded-lg p-2 text-left transition-colors hover:bg-surface-sunken',
          focusRing,
          !isRail &&
            'lg:sticky lg:top-[calc(var(--app-header-h,6.5rem)+var(--cap-toolbar-h,7rem)+0.75rem)]',
          selectedId === layer.id && 'bg-accent-soft ring-1 ring-accent/40',
          isDim && 'opacity-50'
        )}
      >
        <ChartIcon id={layer.icon} size={44} className="row-span-4 h-11 w-11" />
        <span className="type-eyebrow text-ink-subtle">{layer.kicker}</span>
        <span className="type-h3 text-ink">{layer.name}</span>
        {layer.tagline ? <span className="type-meta text-ink-muted">{layer.tagline}</span> : null}
        <span className="type-meta text-ink-subtle">
          <b className="font-semibold text-ink-muted">{layer.count}</b> solutions
        </span>
      </button>
    </h3>
  );

  const families = (
    <div
      className={cn('flex min-w-0 gap-x-6 gap-y-6', isRail ? 'flex-col' : 'flex-wrap items-start')}
    >
      {layer.id === 'l4' ? (
        <p aria-hidden="true" className="type-meta basis-full text-ink-subtle">
          {catalog.meta.buildStrip.join(' → ')}
        </p>
      ) : null}
      {layer.families.map(family => {
        if (hide && !familyHits.has(family.id)) return null;
        return (
          <FamilySection
            key={family.id}
            family={family}
            isRail={isRail}
            dim={filtering && !hide && !familyHits.has(family.id)}
            matches={matches}
            filtering={filtering}
            hide={hide}
            tokens={tokens}
            selectedId={selectedId}
            onSelect={onSelect}
          />
        );
      })}
    </div>
  );

  return (
    <section
      id={`cap-layer-${layer.id}`}
      data-layer={layer.id}
      aria-labelledby={`cap-${layer.id}-title`}
      className={cn(
        scrollTarget,
        'border-t border-line py-5',
        isRail ? 'space-y-4' : 'grid gap-3 lg:grid-cols-[13.5rem_minmax(0,1fr)] lg:gap-6'
      )}
    >
      {label}
      {families}
    </section>
  );
}

function FamilySection({
  family,
  isRail,
  dim,
  matches,
  filtering,
  hide,
  tokens,
  selectedId,
  onSelect,
}: {
  family: CatalogFamily;
  isRail: boolean;
  dim: boolean;
  matches: ReadonlySet<string>;
  filtering: boolean;
  hide: boolean;
  tokens: string[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const cols = Math.min(Math.max(family.cols, 1), 7);
  const heroes = family.products.filter(product => product.hero);
  const rest = family.products.filter(product => !product.hero);
  const isRoot = Boolean(family.root);
  const titleId = `cap-${family.id}-title`;
  const style: CSSProperties | undefined =
    isRail || isRoot ? undefined : { flex: `${cols} 1 ${cols * 8}rem` };

  const renderCards = (products: CatalogProduct[], variant: 'hero' | 'tile') => {
    const visible = products.filter(product => !hide || matches.has(product.id));
    if (visible.length === 0) return null;
    return (
      <ul
        className={cn(
          'grid gap-2',
          variant === 'hero'
            ? 'grid-cols-1 sm:grid-cols-[repeat(auto-fit,minmax(13rem,1fr))]'
            : isRoot
              ? 'grid-cols-[minmax(10.5rem,14rem)]'
              : 'grid-cols-[repeat(auto-fill,minmax(9.25rem,1fr))]'
        )}
      >
        {visible.map(product => (
          <li key={product.id} className="min-w-0">
            <ProductCard
              product={product}
              variant={variant}
              isDim={filtering && !hide && !matches.has(product.id)}
              isMatch={filtering && matches.has(product.id)}
              tokens={tokens}
              isSelected={selectedId === product.id}
              onSelect={onSelect}
            />
          </li>
        ))}
      </ul>
    );
  };

  return (
    <section
      data-family={family.id}
      aria-labelledby={titleId}
      style={style}
      className={cn(
        'min-w-0 space-y-2.5',
        isRoot && 'flex basis-full flex-wrap items-center justify-between gap-4 space-y-0',
        !isRail && !isRoot && 'min-w-[min(100%,8.25rem)]'
      )}
    >
      <h4 id={titleId} className="min-w-0 flex-1 basis-56">
        <button
          type="button"
          onClick={() => onSelect(family.id)}
          aria-current={selectedId === family.id ? 'true' : undefined}
          className={cn(
            'group flex w-full items-center gap-2.5 rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-surface-sunken',
            focusRing,
            selectedId === family.id && 'bg-accent-soft ring-1 ring-accent/40',
            dim && 'opacity-50'
          )}
        >
          {family.icons.length > 0 ? (
            <span className="flex shrink-0 gap-0.5">
              {family.icons.map(icon => (
                <ChartIcon
                  key={icon}
                  id={icon}
                  size={isRoot ? 32 : 24}
                  className={isRoot ? 'h-8 w-8' : 'h-6 w-6'}
                />
              ))}
            </span>
          ) : null}
          <span className="min-w-0 flex-1">
            <span
              className={cn(
                'block font-semibold text-ink group-hover:text-accent-ink',
                isRoot ? 'type-h3' : 'type-body-sm'
              )}
            >
              {family.name}
            </span>
            {family.subtitle ? (
              <span className="type-meta block text-ink-muted">{family.subtitle}</span>
            ) : null}
          </span>
          {isRoot || cols < 3 ? null : (
            <span
              aria-hidden="true"
              className="type-meta shrink-0 rounded-full bg-surface-sunken px-2 py-0.5 text-ink-subtle"
            >
              {family.products.length}
            </span>
          )}
        </button>
      </h4>
      {heroes.length > 0 ? renderCards(heroes, 'hero') : null}
      {rest.length > 0 ? renderCards(rest, 'tile') : null}
    </section>
  );
}

function ProductCard({
  product,
  variant,
  isDim,
  isMatch,
  tokens,
  isSelected,
  onSelect,
}: {
  product: CatalogProduct;
  variant: 'hero' | 'tile';
  isDim: boolean;
  isMatch: boolean;
  tokens: string[];
  isSelected: boolean;
  onSelect: (id: string) => void;
}) {
  const status = statusById[product.status];
  return (
    <button
      type="button"
      data-card=""
      data-id={product.id}
      data-status={product.status}
      aria-current={isSelected ? 'true' : undefined}
      onClick={() => onSelect(product.id)}
      className={cn(
        'flex h-full w-full items-start gap-2 rounded-lg border text-left transition-colors',
        'type-body-sm text-ink hover:border-accent/50 hover:bg-surface-sunken',
        focusRing,
        variant === 'hero' ? 'min-h-16 items-center gap-3 p-3' : 'min-h-10 px-2.5 py-2',
        isSelected ? 'border-accent bg-accent-soft ring-1 ring-accent' : 'border-line bg-surface',
        isDim && 'opacity-45'
      )}
    >
      {variant === 'hero' ? <ChartIcon id={product.icon} size={36} className="h-9 w-9" /> : null}
      <StatusMarker status={product.status} className={variant === 'hero' ? '' : 'mt-[3px]'} />
      <span className={cn('min-w-0 break-words', variant === 'hero' && 'type-card-title')}>
        <HighlightedText text={product.name} tokens={isMatch ? tokens : []} />
      </span>
      <span className="sr-only">, {status.label}</span>
    </button>
  );
}
