/**
 * Server-side RSS and Atom parsing for the product news source. Output is
 * plain text only: markup in titles and descriptions is stripped, not passed
 * through, so nothing downstream has to trust feed HTML.
 */

import { XMLParser } from 'fast-xml-parser';
import { getFeedTimestamp, normalizeFeedItems } from '../feed/normalize';
import { normalizeFeedText } from '../feed/text';
import { cleanText } from './filters';
import { REPORT_LIMITS, type ReportItem } from './types';

const MAX_ITEMS_PER_FEED = 50;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  processEntities: true,
});

type XmlNode = Record<string, unknown>;

function textOf(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (Array.isArray(value)) return textOf(value[0]);
  if (typeof value === 'object') return textOf((value as XmlNode)['#text']);
  return '';
}

function linkOf(value: unknown): string {
  const links = Array.isArray(value) ? value : [value];
  for (const link of links) {
    if (typeof link === 'string') return link.trim();
    if (link && typeof link === 'object') {
      const node = link as XmlNode;
      const href = node['@_href'];
      if (typeof href === 'string' && node['@_rel'] !== 'self') return href.trim();
      const text = textOf(node);
      if (text) return text.trim();
    }
  }
  return '';
}

export function parseFeedItems(xml: string, product: string, now: Date = new Date()): ReportItem[] {
  let document: XmlNode;
  try {
    document = parser.parse(xml) as XmlNode;
  } catch {
    return [];
  }

  const channel = (document.rss as XmlNode | undefined)?.channel as XmlNode | undefined;
  const feed = document.feed as XmlNode | undefined;
  const rawItems = channel ? channel.item : feed?.entry;

  const items: ReportItem[] = [];
  for (const raw of normalizeFeedItems(rawItems as XmlNode | XmlNode[] | undefined)) {
    const node = raw as XmlNode;
    const title = cleanText(normalizeFeedText(textOf(node.title)), REPORT_LIMITS.maxTitleLength);
    const url = linkOf(node.link);
    const published = textOf(node.pubDate) || textOf(node.published) || textOf(node.updated);
    const timestamp = getFeedTimestamp(published);
    if (!title || !Number.isFinite(timestamp) || timestamp <= 0) continue;
    // A feed date in the future is most likely a parse error; ignore it rather than misfile it.
    if (timestamp > now.getTime() + 24 * 60 * 60 * 1000) continue;

    const body =
      textOf(node['content:encoded']) ||
      textOf(node.description) ||
      textOf(node.summary) ||
      textOf(node.content);
    const categories = normalizeFeedItems(node.category as unknown as XmlNode | XmlNode[] | undefined)
      .map(category => textOf(category))
      .filter(Boolean);

    items.push({
      source: 'product-news',
      id: textOf(node.guid) || textOf(node.id) || url || title,
      title,
      products: [product],
      date: new Date(timestamp).toISOString(),
      dateLabel: 'Published',
      status: cleanText(categories.slice(0, 3).join(', '), 120),
      summary: cleanText(normalizeFeedText(body), REPORT_LIMITS.maxSummaryLength),
      url,
    });
    if (items.length >= MAX_ITEMS_PER_FEED) break;
  }
  return items;
}
