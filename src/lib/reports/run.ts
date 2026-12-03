/**
 * Orchestrates a report: gates tenant sources, runs loaders in parallel with a
 * per-source timeout, then filters, sorts, and caps. Loaders and access gates
 * are injected so this stays free of Next.js and the database and can be unit
 * tested; `sources.server.ts` supplies the real ones.
 */

import type { TenantAccess } from '../tenant-access';
import type { DateWindow } from '../briefing/week';
import { capItems, collectFacets, filterItems, normalizeItem } from './filters';
import { reportWindow } from './params';
import {
  REPORT_LIMITS,
  getReportSource,
  type ReportItem,
  type ReportParams,
  type ReportResult,
  type ReportSection,
  type ReportSectionState,
  type ReportSourceId,
} from './types';

export interface SourceLoadContext {
  window: DateWindow;
  now: Date;
}

export interface SourceLoadOutcome {
  /** Set when the source cannot be used; items are then ignored. */
  state?: Exclude<ReportSectionState, 'ready' | 'sign-in-required'>;
  message?: string;
  warnings?: string[];
  items: ReportItem[];
}

export type SourceLoader = (context: SourceLoadContext) => Promise<SourceLoadOutcome>;

export interface ReportDeps {
  loaders: Record<ReportSourceId, SourceLoader>;
  /** Access gates keyed by source. A source without a gate is public. */
  gates: Partial<Record<ReportSourceId, () => Promise<TenantAccess>>>;
  timeoutMs?: number;
}

function emptySection(
  source: ReportSourceId,
  state: ReportSectionState,
  message: string,
  warnings: string[] = []
): ReportSection {
  return { source, state, message, warnings, items: [], total: 0, isTruncated: false };
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Source timed out')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

interface LoadedSource {
  section: ReportSection;
  inRange: ReportItem[];
}

async function loadSource(
  source: ReportSourceId,
  params: ReportParams,
  deps: ReportDeps,
  context: SourceLoadContext
): Promise<LoadedSource> {
  const label = getReportSource(source).label;
  const fail = (state: ReportSectionState, message: string): LoadedSource => ({
    section: emptySection(source, state, message),
    inRange: [],
  });

  const gate = deps.gates[source];
  if (gate) {
    let access: TenantAccess;
    try {
      access = await gate();
    } catch {
      return fail('unavailable', `${label} access could not be checked.`);
    }
    // The loader is never called for a denied caller.
    if (access === 'authentication-required') {
      return fail('sign-in-required', `${label} is tenant data. Sign in to include it.`);
    }
    if (access === 'unconfigured') {
      return fail('not-configured', `${label} access is not configured on this deployment.`);
    }
  }

  let outcome: SourceLoadOutcome;
  try {
    outcome = await withTimeout(
      deps.loaders[source](context),
      deps.timeoutMs ?? REPORT_LIMITS.sourceTimeoutMs
    );
  } catch {
    return fail('unavailable', `${label} could not be loaded right now. Try again in a few minutes.`);
  }

  if (outcome.state) {
    return {
      section: emptySection(
        source,
        outcome.state,
        outcome.message ?? `${label} is not available.`,
        outcome.warnings
      ),
      inRange: [],
    };
  }

  const items = outcome.items
    .map(item => normalizeItem({ ...item, source }))
    .filter((item): item is ReportItem => item !== null);
  const { inRange, matching } = filterItems(items, params, context.window);
  const capped = capItems(matching);

  return {
    inRange,
    section: {
      source,
      state: 'ready',
      message: '',
      warnings: outcome.warnings ?? [],
      items: capped.items,
      total: matching.length,
      isTruncated: capped.isTruncated,
    },
  };
}

export async function loadReport(
  params: ReportParams,
  deps: ReportDeps,
  now: Date = new Date()
): Promise<ReportResult> {
  const context: SourceLoadContext = { window: reportWindow(params), now };
  const loaded = await Promise.all(
    params.sources.map(source => loadSource(source, params, deps, context))
  );

  return {
    generatedAt: now.toISOString(),
    params,
    sections: loaded.map(entry => entry.section),
    facets: collectFacets(loaded.flatMap(entry => entry.inRange)),
    totalItems: loaded.reduce((sum, entry) => sum + entry.section.items.length, 0),
  };
}
