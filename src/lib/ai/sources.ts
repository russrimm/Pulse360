import 'server-only';

import {
  getAzureUpdates,
  getM365Update,
  getMessage,
  getMessages,
} from '@/lib/api.server';
import { getM365HealthIssue, isM365HealthConfigured } from '@/lib/health/m365';
import { isValidHealthIssueId } from '@/lib/health/status';
import { getAzureUpdateSummaries, getM365UpdateSummaries } from '@/lib/update-summaries';
import { normalizeAiItem } from './prompts';
import {
  AI_LIMITS,
  type AiClientItem,
  type AiDigestSource,
  type AiItem,
  type AiItemSource,
} from './types';

const AZURE_OR_M365_ID = /^[A-Za-z0-9_-]{1,64}$/;
const MESSAGE_CENTER_ID = /^MC\d+$/i;

/** True when the ID has the shape the source's own lookup accepts. */
export function isValidAiItemId(source: AiItemSource, id: string): boolean {
  switch (source) {
    case 'messagecenter':
      return MESSAGE_CENTER_ID.test(id);
    case 'servicehealth':
      return isValidHealthIssueId(id);
    case 'azure':
    case 'm365':
      return AZURE_OR_M365_ID.test(id);
    default:
      return id.length > 0 && id.length <= AI_LIMITS.maxIdLength;
  }
}

async function resolveOne(source: AiItemSource, id: string): Promise<AiItem | null> {
  const text = AI_LIMITS.maxSummarizeTextLength;

  switch (source) {
    case 'messagecenter': {
      const message = await getMessage(id);
      if (!message) return null;
      return normalizeAiItem(
        {
          id: message.id,
          source,
          title: message.title,
          text: message.content || message.summary,
          published: message.lastUpdated,
          tags: [...message.service, ...message.tags],
          href: `/message/${message.id}`,
        },
        text
      );
    }
    case 'servicehealth': {
      if (!isM365HealthConfigured()) return null;
      const event = await getM365HealthIssue(id);
      if (!event) return null;
      const latestPosts = event.posts.slice(-3).map(post => post.content);
      return normalizeAiItem(
        {
          id: event.id,
          source,
          title: event.title,
          text: [event.impact, ...latestPosts].filter(Boolean).join(' '),
          published: event.lastModifiedAt,
          tags: [event.service, event.statusLabel, event.classification],
          href: `/service-health/${event.id}`,
        },
        text
      );
    }
    case 'azure': {
      const update = (await getAzureUpdates()).find(candidate => String(candidate.id) === id);
      if (!update) return null;
      return normalizeAiItem(
        {
          id: String(update.id),
          source,
          title: update.title,
          text: update.description,
          published: update.modified,
          tags: [...update.products, ...update.tags, update.status],
          href: `/azure-update/${update.id}`,
        },
        text
      );
    }
    case 'm365': {
      const update = await getM365Update(id);
      if (!update) return null;
      return normalizeAiItem(
        {
          id: update.id,
          source,
          title: update.title,
          text: update.content,
          published: update.lastUpdated,
          tags: [...update.service, ...update.tags, update.status],
          href: `/m365-update/${update.id}`,
        },
        text
      );
    }
    default:
      return null;
  }
}

/** Items the server resolves from IDs. Unknown or unavailable IDs are skipped. */
export async function resolveServerItems(source: AiItemSource, ids: string[]): Promise<AiItem[]> {
  const results = await Promise.all(
    ids.map(id =>
      resolveOne(source, id).catch(error => {
        console.error(`AI Insights could not load ${source} item:`, error instanceof Error ? error.name : '');
        return null;
      })
    )
  );
  return results.filter((item): item is AiItem => item !== null);
}

/** Items a client supplied for sources the server cannot look up; reduced to capped plain text. */
export function normalizeClientItems(source: AiItemSource, items: AiClientItem[]): AiItem[] {
  return items.map(item =>
    normalizeAiItem(
      { id: item.id, source, title: item.title, text: item.text, published: item.published },
      AI_LIMITS.maxSummarizeTextLength
    )
  );
}

function isWithinWindow(timestamp: string, cutoff: number): boolean {
  const time = Date.parse(timestamp);
  // Items with no usable date are kept; the model sees an empty date and the cap bounds the cost.
  return Number.isNaN(time) ? true : time >= cutoff;
}

/** Recent items for a digest, newest data first within the window. Throws when the source cannot be loaded. */
export async function loadDigestItems(
  source: AiDigestSource,
  windowDays: number,
  now: Date = new Date()
): Promise<AiItem[]> {
  const cutoff = now.getTime() - windowDays * 24 * 60 * 60 * 1000;
  const text = AI_LIMITS.maxDigestTextLength;

  if (source === 'messagecenter') {
    const messages = await getMessages();
    return messages
      .filter(message => message.status === 'active' && isWithinWindow(message.lastUpdated, cutoff))
      .map(message =>
        normalizeAiItem(
          {
            id: message.id,
            source,
            title: message.title,
            text: message.summary || message.content,
            published: message.lastUpdated,
            tags: [...message.service, ...message.tags, message.isMajorChange ? 'Major change' : ''],
            href: `/message/${message.id}`,
          },
          text
        )
      );
  }

  const [azure, m365] = await Promise.all([getAzureUpdateSummaries(), getM365UpdateSummaries()]);
  return [
    ...azure
      .filter(update => isWithinWindow(update.modified, cutoff))
      .map(update =>
        normalizeAiItem(
          {
            id: `azure:${update.id}`,
            source: 'azure',
            title: update.title,
            text: update.description,
            published: update.modified,
            tags: [...update.products, ...update.tags, update.status],
            href: `/azure-update/${update.id}`,
          },
          text
        )
      ),
    ...m365
      .filter(update => isWithinWindow(update.lastUpdated, cutoff))
      .map(update =>
        normalizeAiItem(
          {
            id: `m365:${update.id}`,
            source: 'm365',
            title: update.title,
            text: update.content,
            published: update.lastUpdated,
            tags: [...update.service, ...update.tags, update.status],
            href: `/m365-update/${update.id}`,
          },
          text
        )
      ),
  ];
}
