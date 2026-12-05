import roadmapJson from '@/data/copilot-agentic-platform/roadmap.json';
import type { RoadmapMapping, RoadmapRecord } from '@/lib/copilot-agentic-platform-types';

/**
 * Microsoft 365 Roadmap evidence. Timing is a roadmap forecast, not an observed rollout or
 * completion date. The data lives in src/data/copilot-agentic-platform/roadmap.json and is
 * refreshed by scripts/update-copilot-agentic-platform-data.mjs.
 */
export const roadmap = roadmapJson as unknown as {
  checked: string;
  source: string;
  records: Record<string, RoadmapRecord>;
  items: Record<string, RoadmapMapping>;
};

export function roadmapUrl(id: string): string {
  if (!/^\d+$/.test(id)) throw new Error('Invalid roadmap ID');
  return `https://www.microsoft.com/microsoft-365/roadmap?id=${id}`;
}

export function formatRoadmapMonth(month: string): string {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    throw new Error('Roadmap timing must use YYYY-MM precision');
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${month}-01T00:00:00Z`));
}
