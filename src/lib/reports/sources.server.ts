import 'server-only';

import { getAzureUpdateSummaries, getM365UpdateSummaries } from '@/lib/update-summaries';
import { ROADMAP_UNAVAILABLE_MESSAGE, roadmapItemUrl } from '@/lib/roadmap-source';
import { fetchBriefingSources } from '@/lib/briefing/data.server';
import { getMessageCenterAccess } from '@/lib/message-center-auth';
import { getServiceHealthAccess } from '@/lib/health/access';
import { describeHealthError, toHealthError } from '@/lib/health/errors';
import { getM365Health, isM365HealthConfigured } from '@/lib/health/m365';
import { incidentReportHref } from '@/lib/health/pir';
import { fetchMicrosoftFeed, readMicrosoftFeedBody } from '@/lib/feed/upstream';
import { normalizeFeedText } from '@/lib/feed/text';
import { isInWindow } from '@/lib/briefing/week';
import { cleanText, normalizeDate, pickDateInWindow } from './filters';
import { parseFeedItems } from './feed-parse';
import { loadReport, type ReportDeps, type SourceLoader } from './run';
import { REPORT_LIMITS, type ReportItem, type ReportParams, type ReportResult } from './types';

const DAY_MS = 24 * 60 * 60 * 1000;

interface DatedLabel {
  date: string;
  label: string;
}
const MSRC_UPDATES_URL = 'https://api.msrc.microsoft.com/cvrf/v3.0/updates';
const MSRC_MONTH_ID = /^\d{4}-(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)$/;

/** Product news blogs. Keep in sync with the matching /api/*-news routes. */
const PRODUCT_NEWS_FEEDS: { product: string; url: string }[] = [
  { product: 'Power Apps', url: 'https://powerapps.microsoft.com/en-us/blog/feed' },
  { product: 'Power Automate', url: 'https://flow.microsoft.com/en-us/blog/feed' },
  { product: 'Power Platform', url: 'https://www.microsoft.com/en-us/power-platform/blog/feed' },
  {
    product: 'Power BI',
    url: 'https://community.fabric.microsoft.com/oxcrx34285/rss/board?board.id=fbc_pbiupdatesblog',
  },
  {
    product: 'Microsoft Fabric',
    url: 'https://community.fabric.microsoft.com/oxcrx34285/rss/board?board.id=fbc_fabricupdatesblogs',
  },
  { product: 'Microsoft Copilot', url: 'https://www.microsoft.com/en-us/microsoft-copilot/blog/feed/' },
  {
    product: 'Azure AI and machine learning',
    url: 'https://azure.microsoft.com/en-us/blog/category/ai-machine-learning/feed/',
  },
  { product: 'Azure AI Foundry', url: 'https://devblogs.microsoft.com/foundry/feed/' },
  { product: 'Semantic Kernel', url: 'https://devblogs.microsoft.com/semantic-kernel/feed/' },
  {
    product: 'Microsoft Learn',
    url: 'https://techcommunity.microsoft.com/t5/s/gxcuf89792/rss/board?board.id=MicrosoftLearnBlog',
  },
  {
    product: 'Microsoft Tech Community',
    url: 'https://techcommunity.microsoft.com/t5/s/gxcuf89792/rss/Community',
  },
  { product: 'Microsoft Blog', url: 'https://blogs.microsoft.com/feed/' },
];

const messageCenterLoader: SourceLoader = async ({ window }) => {
  if (!process.env.DATABASE_URL) {
    return {
      state: 'not-configured',
      message:
        'Message Center reads synced posts from Postgres. Set DATABASE_URL (see .env.example) and run the Message Center sync.',
      items: [],
    };
  }

  const rows = await fetchBriefingSources(window);
  const items: ReportItem[] = rows.flatMap((row): ReportItem[] => {
    const picked = pickDateInWindow<DatedLabel>(
      [
        row.published ? { date: row.published, label: 'Published' } : null,
        row.lastUpdated ? { date: row.lastUpdated, label: 'Updated' } : null,
      ],
      window
    );
    if (!picked) return [];
    const status = [
      row.severity,
      row.isMajorChange ? 'Major change' : '',
      row.actionRequiredByDateTime
        ? `Action required by ${row.actionRequiredByDateTime.slice(0, 10)}`
        : '',
    ]
      .filter(Boolean)
      .join(' · ');
    return [
      {
        source: 'message-center',
        id: row.id,
        title: row.title,
        products: row.service,
        date: picked.date,
        dateLabel: picked.label,
        status,
        summary: normalizeFeedText(row.summary || row.content),
        url: /^MC\d+$/i.test(row.id) ? `/message/${encodeURIComponent(row.id)}` : '',
      },
    ];
  });
  return { items };
};

const m365UpdatesLoader: SourceLoader = async () => {
  const updates = await getM365UpdateSummaries();
  if (updates.length === 0) return { state: 'unavailable', message: ROADMAP_UNAVAILABLE_MESSAGE, items: [] };

  return {
    items: updates.map(update => ({
      source: 'm365-updates',
      id: update.id,
      title: update.title,
      products: update.service.length ? update.service : [update.product],
      date: update.lastUpdated || update.published,
      dateLabel: 'Modified',
      status: update.status,
      summary: update.content,
      url: roadmapItemUrl(update.id),
    })),
  };
};

const releasePlansLoader: SourceLoader = async ({ window }) => {
  const updates = await getM365UpdateSummaries();
  if (updates.length === 0) return { state: 'unavailable', message: ROADMAP_UNAVAILABLE_MESSAGE, items: [] };

  const items: ReportItem[] = [];
  for (const update of updates) {
    const milestones = [
      { label: 'Public preview', date: normalizeDate(update.previewAvailabilityDate) },
      { label: 'General availability', date: normalizeDate(update.generalAvailabilityDate) },
    ];
    for (const milestone of milestones) {
      if (!milestone.date || !isInWindow(milestone.date, window)) continue;
      items.push({
        source: 'release-plans',
        id: `${update.id}-${milestone.label}`,
        title: update.title,
        products: update.service.length ? update.service : [update.product],
        date: milestone.date,
        dateLabel: milestone.label,
        status: update.status,
        summary: update.content,
        url: roadmapItemUrl(update.id),
      });
    }
  }
  return { items };
};

const azureUpdatesLoader: SourceLoader = async () => {
  const updates = await getAzureUpdateSummaries();
  if (updates.length === 0) {
    return {
      state: 'unavailable',
      message: 'The Azure updates feed returned no data. Try again in a few minutes.',
      items: [],
    };
  }

  return {
    items: updates.map(update => ({
      source: 'azure-updates',
      id: String(update.id),
      title: update.title,
      products: update.products?.length ? update.products : (update.productCategories ?? []),
      date: update.modified || update.created,
      dateLabel: 'Modified',
      status: update.status,
      summary: update.description,
      url: `https://azure.microsoft.com/en-us/updates?id=${encodeURIComponent(String(update.id))}`,
    })),
  };
};

const serviceHealthLoader: SourceLoader = async ({ window, now }) => {
  if (!isM365HealthConfigured()) {
    return {
      state: 'not-configured',
      message: describeHealthError('not-configured').body,
      items: [],
    };
  }

  let snapshot;
  try {
    snapshot = await getM365Health();
  } catch (error) {
    const kind = toHealthError(error).kind;
    const copy = describeHealthError(kind);
    return {
      state: kind === 'not-configured' ? 'not-configured' : 'unavailable',
      message: `${copy.title}. ${copy.body}`,
      items: [],
    };
  }

  const warnings: string[] = [];
  if (window.start.getTime() < now.getTime() - snapshot.windowDays * DAY_MS) {
    warnings.push(`Service Health covers the last ${snapshot.windowDays} days only.`);
  }
  if (snapshot.sections.events !== 'ok') {
    warnings.push('Service Health incidents may be incomplete.');
  }

  const items = snapshot.events.flatMap((event): ReportItem[] => {
    const picked = pickDateInWindow<DatedLabel>(
      [
        { date: event.startedAt, label: 'Started' },
        { date: event.lastModifiedAt, label: 'Updated' },
      ],
      window
    );
    if (!picked) return [];
    const reviewHref = event.hasPostIncidentReview ? incidentReportHref(event.id) : null;
    return [
      {
        source: 'service-health',
        id: event.id,
        title: event.title,
        products: [event.service],
        date: picked.date,
        dateLabel: picked.label,
        status: [event.statusLabel, reviewHref ? 'Post-incident review published' : '']
          .filter(Boolean)
          .join(' · '),
        summary: event.impact,
        url: reviewHref ?? `/service-health/${encodeURIComponent(event.id)}`,
      },
    ];
  });
  return { items, warnings };
};

interface MsrcUpdate {
  ID?: unknown;
  DocumentTitle?: unknown;
  Severity?: unknown;
  InitialReleaseDate?: unknown;
}

const msrcLoader: SourceLoader = async () => {
  const response = await fetch(MSRC_UPDATES_URL, {
    headers: { Accept: 'application/json' },
    next: { revalidate: 3600 },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    return {
      state: 'unavailable',
      message: 'The Microsoft Security Response Center API is not responding. Try again later.',
      items: [],
    };
  }

  const payload = (await response.json()) as { value?: MsrcUpdate[] };
  const items: ReportItem[] = [];
  for (const update of payload.value ?? []) {
    const id = typeof update.ID === 'string' ? update.ID : '';
    if (!MSRC_MONTH_ID.test(id)) continue;
    items.push({
      source: 'msrc',
      id,
      title: typeof update.DocumentTitle === 'string' ? update.DocumentTitle : `${id} security updates`,
      products: ['Security updates'],
      date: typeof update.InitialReleaseDate === 'string' ? update.InitialReleaseDate : '',
      dateLabel: 'Released',
      status: typeof update.Severity === 'string' ? update.Severity : '',
      summary: `Microsoft security updates released in ${id}. See the Security Update Guide for CVE details.`,
      url: `https://msrc.microsoft.com/update-guide/releaseNote/${id}`,
    });
  }
  return { items };
};

const productNewsLoader: SourceLoader = async ({ now }) => {
  const settled = await Promise.allSettled(
    PRODUCT_NEWS_FEEDS.map(async ({ product, url }) => {
      const response = await fetchMicrosoftFeed(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return parseFeedItems(await readMicrosoftFeedBody(response), product, now);
    })
  );

  const failed = settled.flatMap((result, index) =>
    result.status === 'rejected' ? [PRODUCT_NEWS_FEEDS[index].product] : []
  );
  if (failed.length === settled.length) {
    return {
      state: 'unavailable',
      message: 'No product news feed could be loaded. Try again in a few minutes.',
      items: [],
    };
  }

  const items = settled.flatMap(result => (result.status === 'fulfilled' ? result.value : []));
  const warnings = failed.length
    ? [cleanText(`These feeds could not be loaded: ${failed.join(', ')}.`, 300)]
    : [];
  return { items, warnings };
};

export const reportDeps: ReportDeps = {
  loaders: {
    'message-center': messageCenterLoader,
    'm365-updates': m365UpdatesLoader,
    'release-plans': releasePlansLoader,
    'azure-updates': azureUpdatesLoader,
    'service-health': serviceHealthLoader,
    msrc: msrcLoader,
    'product-news': productNewsLoader,
  },
  gates: {
    'message-center': getMessageCenterAccess,
    'service-health': getServiceHealthAccess,
  },
  timeoutMs: REPORT_LIMITS.sourceTimeoutMs,
};

export function loadReportFromSources(params: ReportParams): Promise<ReportResult> {
  return loadReport(params, reportDeps);
}
