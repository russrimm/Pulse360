/**
 * Shared AI Insights types. Safe to import from client and server code: this
 * module holds no secrets and no logic beyond constants.
 */

/** Sources whose items the server resolves itself from an ID. */
export const SERVER_RESOLVED_SOURCES = ['messagecenter', 'servicehealth', 'azure', 'm365'] as const;
/** Sources whose (capped) item text arrives in the request body. */
export const CLIENT_SUPPLIED_SOURCES = ['fabric', 'productnews'] as const;

export const AI_ITEM_SOURCES = [...SERVER_RESOLVED_SOURCES, ...CLIENT_SUPPLIED_SOURCES] as const;
export type AiItemSource = (typeof AI_ITEM_SOURCES)[number];

/** Sources the "top 5 this week" digest can read. `releaseplans` merges Azure and the AI at Work roadmap. */
export const AI_DIGEST_SOURCES = ['messagecenter', 'releaseplans'] as const;
export type AiDigestSource = (typeof AI_DIGEST_SOURCES)[number];

export type AiImpact = 'high' | 'medium' | 'low';

export interface AiSummary {
  id: string;
  summary: string;
  impact: AiImpact;
  impactReason: string;
  audience: string[];
  actionRequired: boolean;
}

export interface AiDigestEntry {
  id: string;
  title: string;
  /** Internal link built by the server, never taken from model output. */
  href: string;
  source: string;
  summary: string;
  impact: AiImpact;
  impactReason: string;
  actionRequired: boolean;
}

export interface AiDigest {
  source: AiDigestSource;
  headline: string;
  themes: string[];
  topItems: AiDigestEntry[];
  windowDays: number;
  generatedAt: string;
}

export type AiProviderName = 'azure-openai' | 'openai' | 'github-models';

export interface AiStatus {
  enabled: boolean;
  /** Provider family only; never keys, endpoints, or deployment names. */
  provider: AiProviderName | null;
}

/** Compact item shape sent to the model. */
export interface AiItem {
  id: string;
  source: string;
  title: string;
  text: string;
  published: string;
  tags: string[];
  href: string;
}

/** Item fields a client may supply for sources the server cannot resolve by ID. */
export interface AiClientItem {
  id: string;
  title: string;
  text: string;
  published?: string;
}

export const AI_LIMITS = {
  maxIdLength: 200,
  maxTitleLength: 300,
  maxSummarizeTextLength: 1500,
  maxDigestTextLength: 600,
  maxTags: 8,
  maxTagLength: 60,
  maxSummarizeItems: 10,
  maxDigestCandidates: 40,
  maxDigestItems: 10,
  defaultDigestItems: 5,
  /** Hard ceiling on the user message, characters. */
  maxPromptLength: 60_000,
  /** Hard ceiling on a request body, bytes. */
  maxRequestBodyBytes: 64 * 1024,
  /** Hard ceiling on a provider response, characters. */
  maxResponseLength: 256 * 1024,
  digestWindowDays: 7,
} as const;
