/**
 * Provider-neutral chat-completions client for AI Insights.
 *
 * Azure OpenAI, OpenAI, and GitHub Models all speak the OpenAI chat-completions
 * wire format, so a plain `fetch` is enough. Provider choice is a pure function
 * of the environment (Azure OpenAI, then OpenAI, then GitHub Models). With
 * nothing configured `resolveAiProvider` returns null and the feature is off.
 *
 * Secrets stay on the server: this module is never imported by client code, and
 * `AiStatus` (the only thing the client sees) carries the provider family only.
 */
import type { AiProviderName } from './types';
import { AI_LIMITS } from './types';

export interface AiProvider {
  name: AiProviderName;
  model: string;
  url: string;
  headers: Record<string, string>;
}

/** Environment subset the provider resolver reads. */
export interface AiProviderEnv {
  AZURE_OPENAI_ENDPOINT?: string;
  AZURE_OPENAI_API_KEY?: string;
  AZURE_OPENAI_DEPLOYMENT?: string;
  AZURE_OPENAI_API_VERSION?: string;
  OPENAI_API_KEY?: string;
  OPENAI_MODEL?: string;
  OPENAI_BASE_URL?: string;
  GITHUB_MODELS_TOKEN?: string;
  GITHUB_TOKEN?: string;
  GITHUB_MODEL?: string;
}

export const DEFAULT_AZURE_API_VERSION = '2024-10-21';
export const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';
export const DEFAULT_GITHUB_MODEL = 'openai/gpt-4o-mini';
export const GITHUB_MODELS_URL = 'https://models.github.ai/inference/chat/completions';

/** Hosts an Azure OpenAI resource can live on. Anything else could be an SSRF or key-exfiltration target. */
const AZURE_HOST_SUFFIXES = [
  '.openai.azure.com',
  '.cognitiveservices.azure.com',
  '.services.ai.azure.com',
  '.openai.azure.us',
  '.openai.azure.cn',
];

const API_VERSION_PATTERN = /^\d{4}-\d{2}-\d{2}(-preview)?$/;
const REQUEST_TIMEOUT_MS = 30_000;

export function isAllowedAzureOpenAiHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return AZURE_HOST_SUFFIXES.some(suffix => host.endsWith(suffix) && host.length > suffix.length);
}

function parseHttpsUrl(value: string): URL | null {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    return url;
  } catch {
    return null;
  }
}

function resolveAzure(env: AiProviderEnv): AiProvider | null {
  const { AZURE_OPENAI_ENDPOINT: endpoint, AZURE_OPENAI_API_KEY: key, AZURE_OPENAI_DEPLOYMENT: deployment } = env;
  if (!endpoint || !key || !deployment) return null;

  const url = parseHttpsUrl(endpoint);
  if (!url || !isAllowedAzureOpenAiHost(url.hostname)) {
    console.warn('AI Insights: AZURE_OPENAI_ENDPOINT is not a valid Azure OpenAI https endpoint; ignoring Azure OpenAI.');
    return null;
  }

  const apiVersion = env.AZURE_OPENAI_API_VERSION ?? DEFAULT_AZURE_API_VERSION;
  if (!API_VERSION_PATTERN.test(apiVersion)) {
    console.warn('AI Insights: AZURE_OPENAI_API_VERSION is malformed; ignoring Azure OpenAI.');
    return null;
  }

  return {
    name: 'azure-openai',
    model: deployment,
    // Only the origin is trusted; the path is rebuilt so an endpoint cannot smuggle one in.
    url: `${url.origin}/openai/deployments/${encodeURIComponent(deployment)}/chat/completions?api-version=${encodeURIComponent(apiVersion)}`,
    headers: { 'api-key': key },
  };
}

function resolveOpenAi(env: AiProviderEnv): AiProvider | null {
  const key = env.OPENAI_API_KEY;
  if (!key) return null;

  const base = parseHttpsUrl(env.OPENAI_BASE_URL ?? 'https://api.openai.com');
  if (!base) {
    console.warn('AI Insights: OPENAI_BASE_URL must be an https URL without credentials; ignoring OpenAI.');
    return null;
  }

  const basePath = base.pathname.replace(/\/+$/, '');
  const path = basePath.endsWith('/v1') ? `${basePath}/chat/completions` : `${basePath}/v1/chat/completions`;
  return {
    name: 'openai',
    model: env.OPENAI_MODEL ?? DEFAULT_OPENAI_MODEL,
    url: `${base.origin}${path}`,
    headers: { Authorization: `Bearer ${key}` },
  };
}

function resolveGitHubModels(env: AiProviderEnv): AiProvider | null {
  const token = env.GITHUB_MODELS_TOKEN ?? env.GITHUB_TOKEN;
  if (!token) return null;

  return {
    name: 'github-models',
    model: env.GITHUB_MODEL ?? DEFAULT_GITHUB_MODEL,
    url: GITHUB_MODELS_URL,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  };
}

/** Azure OpenAI, then OpenAI, then GitHub Models; null when none is configured. */
export function resolveAiProvider(env: AiProviderEnv): AiProvider | null {
  return resolveAzure(env) ?? resolveOpenAi(env) ?? resolveGitHubModels(env);
}

export type AiProviderErrorKind = 'upstream' | 'timeout' | 'invalid-response';

/** Messages are safe to log: they never contain keys or upstream response bodies. */
export class AiProviderError extends Error {
  readonly kind: AiProviderErrorKind;
  readonly status?: number;

  constructor(kind: AiProviderErrorKind, message: string, status?: number) {
    super(message);
    this.name = 'AiProviderError';
    this.kind = kind;
    this.status = status;
  }
}

export interface ChatRequest {
  system: string;
  user: string;
  maxTokens: number;
}

export interface ChatDeps {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export function buildChatBody(provider: AiProvider, { system, user, maxTokens }: ChatRequest): string {
  return JSON.stringify({
    model: provider.model,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    max_tokens: maxTokens,
    response_format: { type: 'json_object' },
  });
}

/** Call the provider and return the assistant message text. Throws AiProviderError. */
export async function callChatCompletion(
  provider: AiProvider,
  request: ChatRequest,
  { fetchImpl = fetch, timeoutMs = REQUEST_TIMEOUT_MS }: ChatDeps = {}
): Promise<string> {
  let response: Response;
  try {
    response = await fetchImpl(provider.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...provider.headers,
      },
      body: buildChatBody(provider, request),
      // Never follow redirects: the request carries the provider key.
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const isTimeout = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
    throw new AiProviderError(isTimeout ? 'timeout' : 'upstream', `${provider.name} request failed`);
  }

  if (!response.ok) {
    throw new AiProviderError('upstream', `${provider.name} responded with HTTP ${response.status}`, response.status);
  }

  const raw = await response.text();
  if (raw.length > AI_LIMITS.maxResponseLength) {
    throw new AiProviderError('invalid-response', `${provider.name} response exceeded the size limit`);
  }

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    throw new AiProviderError('invalid-response', `${provider.name} response was not JSON`);
  }

  const content = (payload as { choices?: { message?: { content?: unknown } }[] })?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || content.trim() === '') {
    throw new AiProviderError('invalid-response', `${provider.name} response had no message content`);
  }
  return content;
}
