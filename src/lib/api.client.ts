import { XMLParser } from 'fast-xml-parser';
import { ProductNews } from './types';
import { getFeedItemId, getFeedTimestamp, normalizeFeedItems } from './feed/normalize';

interface RssItem {
  guid?: string | { '#text'?: string };
  title: string;
  link: string;
  description: string;
  pubDate: string;
  author?: string;
  'dc:creator'?: string;
  category: string | string[];
}

export interface MicrosoftNewsAuthor {
  name: string;
  title: string;
  slug: string;
}

export async function getMicrosoftNewsAuthors(): Promise<MicrosoftNewsAuthor[]> {
  const response = await fetch('/api/microsoft-news-authors');
  if (!response.ok) {
    throw new Error('Failed to fetch Microsoft News authors');
  }

  const authors: unknown = await response.json();
  if (!Array.isArray(authors)) {
    throw new Error('Microsoft News authors returned an invalid response');
  }

  return authors.filter((author): author is MicrosoftNewsAuthor => {
    if (!author || typeof author !== 'object') return false;
    const candidate = author as Record<string, unknown>;
    return (
      typeof candidate.name === 'string' &&
      typeof candidate.title === 'string' &&
      typeof candidate.slug === 'string'
    );
  });
}

function normalizeFeedDate(value: string): string {
  const timestamp = getFeedTimestamp(value);
  return timestamp ? new Date(timestamp).toISOString() : '';
}

export async function getPowerAppsNews(): Promise<ProductNews[]> {
  try {
    const response = await fetch('/api/power-apps-news', {
      next: { revalidate: 3600 }, // Cache for 1 hour
    });

    if (!response.ok) {
      return [];
    }

    const xmlText = await response.text();
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@_',
    });
    const result = parser.parse(xmlText);
    const items = normalizeFeedItems<RssItem>(result.rss?.channel?.item);

    const news: ProductNews[] = items.map((item: RssItem) => ({
      id: getFeedItemId(item.guid, item.link),
      title: item.title,
      link: item.link,
      description: item.description,
      publishDate: item.pubDate,
      author: item['dc:creator'] || '',
      categories: Array.isArray(item.category) ? item.category : [item.category].filter(Boolean),
    }));

    return news.sort((a, b) => getFeedTimestamp(b.publishDate) - getFeedTimestamp(a.publishDate));
  } catch {
    return [];
  }
}

export async function getPowerPlatformNews(): Promise<ProductNews[]> {
  try {
    const response = await fetch('/api/power-platform-news', {
      next: { revalidate: 3600 }, // Cache for 1 hour
    });

    if (!response.ok) {
      return [];
    }

    const xmlText = await response.text();
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@_',
    });
    const result = parser.parse(xmlText);
    const items = normalizeFeedItems<RssItem>(result.rss?.channel?.item);

    const news: ProductNews[] = items.map((item: RssItem) => ({
      id: getFeedItemId(item.guid, item.link),
      title: item.title,
      link: item.link,
      description: item.description,
      publishDate: item.pubDate,
      author: item['dc:creator'] || '',
      categories: Array.isArray(item.category) ? item.category : [item.category].filter(Boolean),
    }));

    return news.sort((a, b) => getFeedTimestamp(b.publishDate) - getFeedTimestamp(a.publishDate));
  } catch {
    return [];
  }
}

export async function getPowerAutomateNews(): Promise<ProductNews[]> {
  try {
    const response = await fetch('/api/power-automate-news', {
      next: { revalidate: 3600 }, // Cache for 1 hour
    });

    if (!response.ok) {
      return [];
    }

    const xml = await response.text();
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@_',
    });
    const result = parser.parse(xml);

    if (!result.rss?.channel?.item) {
      return [];
    }

    return normalizeFeedItems<RssItem>(result.rss.channel.item)
      .map((item: RssItem) => ({
        id: getFeedItemId(item.guid, item.link),
        title: item.title,
        description: item.description,
        link: item.link,
        publishDate: item.pubDate,
        author: item['dc:creator'] || 'Microsoft Power Automate',
        categories: Array.isArray(item.category) ? item.category : [item.category].filter(Boolean),
      }))
      .sort(
        (a: ProductNews, b: ProductNews) =>
          getFeedTimestamp(b.publishDate) - getFeedTimestamp(a.publishDate)
      );
  } catch {
    return [];
  }
}

export async function getPowerBINews(): Promise<ProductNews[]> {
  try {
    const response = await fetch('/api/power-bi-news', {
      next: { revalidate: 3600 }, // Cache for 1 hour
    });

    if (!response.ok) {
      return [];
    }

    const xml = await response.text();
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@_',
    });
    const result = parser.parse(xml);

    if (!result.rss?.channel?.item) {
      return [];
    }

    return normalizeFeedItems<RssItem>(result.rss.channel.item)
      .map((item: RssItem) => ({
        id: getFeedItemId(item.guid, item.link),
        title: item.title,
        description: item.description,
        link: item.link,
        publishDate: item.pubDate,
        author: item['dc:creator'] || 'Microsoft Power BI',
        categories: Array.isArray(item.category) ? item.category : [item.category].filter(Boolean),
      }))
      .sort(
        (a: ProductNews, b: ProductNews) =>
          getFeedTimestamp(b.publishDate) - getFeedTimestamp(a.publishDate)
      );
  } catch {
    return [];
  }
}

export async function getCopilotStudioNews(): Promise<ProductNews[]> {
  const response = await fetch('/api/copilot-studio-news', {
    next: { revalidate: 3600 }, // Cache for 1 hour
  });

  if (!response.ok) {
    throw new Error('Copilot Studio roadmap items are temporarily unavailable.');
  }

  return (await response.json()) as ProductNews[];
}

export async function getLearnBlogNews(): Promise<ProductNews[]> {
  try {
    const response = await fetch('/api/learn-blog-news', {
      next: { revalidate: 3600 }, // Cache for 1 hour
    });

    if (!response.ok) {
      return [];
    }

    const xmlText = await response.text();
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@_',
    });
    const result = parser.parse(xmlText);
    const items = normalizeFeedItems<RssItem>(result.rss?.channel?.item);

    const news: ProductNews[] = items.map((item: RssItem) => ({
      id: getFeedItemId(item.guid, item.link),
      title: item.title,
      link: item.link,
      description: item.description,
      publishDate: item.pubDate,
      author: item['dc:creator'] || '',
      categories: Array.isArray(item.category) ? item.category : [item.category].filter(Boolean),
    }));

    return news.sort((a, b) => getFeedTimestamp(b.publishDate) - getFeedTimestamp(a.publishDate));
  } catch {
    return [];
  }
}

export async function getMicrosoftNews(): Promise<ProductNews[]> {
  const response = await fetch('/api/microsoft-news');
  if (!response.ok) {
    throw new Error('Failed to fetch Microsoft Blog news');
  }

  const xml = await response.text();
  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, 'text/xml');
  const items = doc.querySelectorAll('item');

  const news: ProductNews[] = Array.from(items).map(item => {
    const title = item.querySelector('title')?.textContent || '';
    const link = item.querySelector('link')?.textContent || '';
    const description = item.querySelector('description')?.textContent || '';
    const pubDate = item.querySelector('pubDate')?.textContent || '';
    const author = item.getElementsByTagName('dc:creator')[0]?.textContent?.trim() || '';
    const categories = Array.from(item.querySelectorAll('category')).map(
      cat => cat.textContent || ''
    );
    const publishDate = normalizeFeedDate(pubDate);

    return {
      id: `${link}-${publishDate}`,
      title,
      link,
      description,
      publishDate,
      author,
      categories,
    };
  });

  // Filter to only posts from the past 12 months
  const twelveMonthsAgo = new Date();
  twelveMonthsAgo.setMonth(twelveMonthsAgo.getMonth() - 12);
  const filteredNews = news.filter(n => {
    const date = new Date(n.publishDate);
    return date >= twelveMonthsAgo;
  });

  return filteredNews.sort(
    (a, b) => getFeedTimestamp(b.publishDate) - getFeedTimestamp(a.publishDate)
  );
}

export async function getTechCommunityNews(): Promise<ProductNews[]> {
  const response = await fetch('/api/tech-community-news');
  if (!response.ok) {
    throw new Error('Failed to fetch Tech Community news');
  }
  const xmlText = await response.text();
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlText, 'text/xml');
  const items = xmlDoc.getElementsByTagName('item');

  const news: ProductNews[] = Array.from(items).map(item => {
    const title = item.getElementsByTagName('title')[0]?.textContent || '';
    const link = item.getElementsByTagName('link')[0]?.textContent || '';
    const description = item.getElementsByTagName('description')[0]?.textContent || '';
    const pubDate = item.getElementsByTagName('pubDate')[0]?.textContent || '';
    const author = item.getElementsByTagName('dc:creator')[0]?.textContent || '';
    const categories = Array.from(item.getElementsByTagName('category')).map(
      cat => cat.textContent || ''
    );

    return {
      id: `${link}-${pubDate}`,
      title,
      link,
      description,
      publishDate: normalizeFeedDate(pubDate),
      author,
      categories,
    };
  });

  return news.sort((a, b) => getFeedTimestamp(b.publishDate) - getFeedTimestamp(a.publishDate));
}

export async function getCopilotNews(): Promise<ProductNews[]> {
  try {
    const response = await fetch('/api/copilot-news', {
      next: { revalidate: 3600 }, // Cache for 1 hour
    });

    if (!response.ok) {
      return [];
    }

    const xmlText = await response.text();
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@_',
    });
    const result = parser.parse(xmlText);
    const items = normalizeFeedItems<RssItem>(result.rss?.channel?.item);

    const news: ProductNews[] = items.map((item: RssItem) => ({
      id: getFeedItemId(item.guid, item.link),
      title: item.title,
      link: item.link,
      description: item.description,
      publishDate: item.pubDate,
      author: item['dc:creator'] || 'Microsoft',
      categories: Array.isArray(item.category) ? item.category : [item.category].filter(Boolean),
    }));

    return news.sort((a, b) => getFeedTimestamp(b.publishDate) - getFeedTimestamp(a.publishDate));
  } catch {
    return [];
  }
}

export async function getFabricBlogNews(): Promise<ProductNews[]> {
  const res = await fetch('/api/fabric-blog-news');
  if (!res.ok) throw new Error('Failed to fetch Fabric Blog news');
  return res.json();
}

export async function getSemanticKernelNews(): Promise<ProductNews[]> {
  try {
    const response = await fetch('/api/semantic-kernel-news', {
      next: { revalidate: 3600 },
    });
    if (!response.ok) {
      return [];
    }
    const xmlText = await response.text();
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@_',
    });
    const result = parser.parse(xmlText);
    const items = normalizeFeedItems<RssItem>(result.rss?.channel?.item);
    const news: ProductNews[] = items.map((item: RssItem) => ({
      id: getFeedItemId(item.guid, item.link),
      title: item.title,
      link: item.link,
      description: item.description,
      publishDate: item.pubDate,
      author: item['dc:creator'] || '',
      categories: Array.isArray(item.category) ? item.category : [item.category].filter(Boolean),
    }));
    return news.sort((a, b) => getFeedTimestamp(b.publishDate) - getFeedTimestamp(a.publishDate));
  } catch {
    return [];
  }
}

export async function getAzureAIFoundryNews(): Promise<ProductNews[]> {
  try {
    const response = await fetch('/api/azure-ai-foundry-news', {
      next: { revalidate: 3600 },
    });
    if (!response.ok) {
      return [];
    }
    const xmlText = await response.text();
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@_',
    });
    const result = parser.parse(xmlText);
    const items = normalizeFeedItems<RssItem>(result.rss?.channel?.item);
    const news: ProductNews[] = items.map((item: RssItem) => ({
      id: getFeedItemId(item.guid, item.link),
      title: item.title,
      link: item.link,
      description: item.description,
      publishDate: item.pubDate,
      author: item['dc:creator'] || '',
      categories: Array.isArray(item.category) ? item.category : [item.category].filter(Boolean),
    }));
    return news.sort((a, b) => getFeedTimestamp(b.publishDate) - getFeedTimestamp(a.publishDate));
  } catch {
    return [];
  }
}
