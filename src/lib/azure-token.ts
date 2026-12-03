/**
 * App-only Azure Resource Manager (ARM) access: auth mode detection and token
 * acquisition for https://management.azure.com/.default.
 *
 * This is the ARM sibling of `graph-token.ts`. It reuses the same
 * AZURE_CLIENT_ID / AZURE_TENANT_ID / AZURE_CLIENT_SECRET app registration,
 * which needs an Azure RBAC Reader role assignment on the subscriptions to
 * show. When deployed on Azure it can use a managed identity instead, so no
 * secret is stored.
 *
 * Free of `server-only` so it can be unit tested in the Playwright Node
 * runner. Only import it from server code: it reads secrets from `process.env`.
 */
import { HealthError } from './health/errors';

export const ARM_RESOURCE = 'https://management.azure.com';
export const ARM_SCOPE = `${ARM_RESOURCE}/.default`;

const TOKEN_REQUEST_TIMEOUT_MS = 10_000;
const DEFAULT_APP_SERVICE_IDENTITY_API_VERSION = '2019-08-01';
const IMDS_URL = 'http://169.254.169.254/metadata/identity/oauth2/token';
const IMDS_API_VERSION = '2018-02-01';

type EnvSource = Record<string, string | undefined>;

/**
 * - managed-identity: App Service / Container Apps / VM identity, no secret.
 * - client-secret: the shared Entra app registration.
 * - none: nothing configured.
 */
export type ArmAuthMode = 'managed-identity' | 'client-secret' | 'none';

export interface ArmAuthConfig {
  mode: ArmAuthMode;
  tenantId?: string;
  clientId?: string;
  clientSecret?: string;
  /** Client ID of a user-assigned managed identity. Omit for the system-assigned identity. */
  managedIdentityClientId?: string;
  /** App Service style identity endpoint, when the platform provides one. */
  identityEndpoint?: string;
  identityHeader?: string;
}

function clean(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export function getArmAuthConfig(env: EnvSource = process.env): ArmAuthConfig {
  const tenantId = clean(env.AZURE_TENANT_ID);
  const clientId = clean(env.AZURE_CLIENT_ID);
  const clientSecret = clean(env.AZURE_CLIENT_SECRET);
  const identityEndpoint = clean(env.IDENTITY_ENDPOINT);
  const identityHeader = clean(env.IDENTITY_HEADER);
  const hasPlatformIdentity = Boolean(identityEndpoint && identityHeader);
  const wantsManagedIdentity = clean(env.AZURE_USE_MANAGED_IDENTITY)?.toLowerCase() === 'true';
  const hasClientSecret = Boolean(tenantId && clientId && clientSecret);

  // An explicit opt-in wins; otherwise a configured secret wins over an ambient identity.
  const mode: ArmAuthMode = wantsManagedIdentity
    ? 'managed-identity'
    : hasClientSecret
      ? 'client-secret'
      : hasPlatformIdentity
        ? 'managed-identity'
        : 'none';

  return {
    mode,
    tenantId,
    clientId,
    clientSecret,
    managedIdentityClientId: clean(env.AZURE_MANAGED_IDENTITY_CLIENT_ID),
    identityEndpoint,
    identityHeader,
  };
}

export function isArmConfigured(env: EnvSource = process.env): boolean {
  return getArmAuthConfig(env).mode !== 'none';
}

interface CachedToken {
  mode: ArmAuthMode;
  value: string;
  expiresAt: number;
}

let cachedToken: CachedToken | null = null;
let inflight: Promise<string> | null = null;

/** Test hook: drop the in-process token cache. */
export function resetArmTokenCache(): void {
  cachedToken = null;
  inflight = null;
}

export interface GetArmTokenOptions {
  env?: EnvSource;
  fetchImpl?: typeof fetch;
  now?: () => number;
}

interface TokenPayload {
  access_token?: unknown;
  expires_in?: unknown;
  expires_on?: unknown;
}

/** Seconds from now until the token expires, from `expires_in` or `expires_on`. */
export function tokenLifetimeSeconds(payload: TokenPayload, nowMs: number): number {
  const expiresIn = Number(payload.expires_in);
  if (Number.isFinite(expiresIn) && expiresIn > 0) return expiresIn;
  const expiresOn = Number(payload.expires_on);
  if (Number.isFinite(expiresOn) && expiresOn > 0) return expiresOn - nowMs / 1000;
  return 3600;
}

async function requestClientSecretToken(
  config: ArmAuthConfig,
  fetchImpl: typeof fetch
): Promise<TokenPayload> {
  const params = new URLSearchParams({
    client_id: config.clientId ?? '',
    client_secret: config.clientSecret ?? '',
    scope: ARM_SCOPE,
    grant_type: 'client_credentials',
  });
  const response = await fetchImpl(
    `https://login.microsoftonline.com/${encodeURIComponent(config.tenantId ?? '')}/oauth2/v2.0/token`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params,
      cache: 'no-store',
      signal: AbortSignal.timeout(TOKEN_REQUEST_TIMEOUT_MS),
    }
  );
  if (!response.ok) {
    // The body can echo configuration details, so only the status is surfaced.
    throw new HealthError(
      'unavailable',
      `Azure Resource Manager token request failed (${response.status}). Verify AZURE_TENANT_ID, AZURE_CLIENT_ID and AZURE_CLIENT_SECRET.`,
      response.status
    );
  }
  return (await response.json()) as TokenPayload;
}

async function requestManagedIdentityToken(
  config: ArmAuthConfig,
  fetchImpl: typeof fetch,
  env: EnvSource
): Promise<TokenPayload> {
  let url: URL;
  let headers: Record<string, string>;
  if (config.identityEndpoint && config.identityHeader) {
    url = new URL(config.identityEndpoint);
    url.searchParams.set('resource', ARM_RESOURCE);
    url.searchParams.set(
      'api-version',
      clean(env.IDENTITY_API_VERSION) ?? DEFAULT_APP_SERVICE_IDENTITY_API_VERSION
    );
    headers = { 'X-IDENTITY-HEADER': config.identityHeader };
  } else {
    url = new URL(IMDS_URL);
    url.searchParams.set('resource', ARM_RESOURCE);
    url.searchParams.set('api-version', IMDS_API_VERSION);
    headers = { Metadata: 'true' };
  }
  if (config.managedIdentityClientId) {
    url.searchParams.set('client_id', config.managedIdentityClientId);
  }

  const response = await fetchImpl(url, {
    headers,
    cache: 'no-store',
    signal: AbortSignal.timeout(TOKEN_REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new HealthError(
      'unavailable',
      `Managed identity token request failed (${response.status}). Check that the identity is enabled for this app.`,
      response.status
    );
  }
  return (await response.json()) as TokenPayload;
}

async function acquireToken(
  config: ArmAuthConfig,
  fetchImpl: typeof fetch,
  env: EnvSource,
  now: () => number
): Promise<CachedToken> {
  let payload: TokenPayload;
  try {
    payload =
      config.mode === 'managed-identity'
        ? await requestManagedIdentityToken(config, fetchImpl, env)
        : await requestClientSecretToken(config, fetchImpl);
  } catch (error) {
    if (error instanceof HealthError) throw error;
    throw new HealthError('unavailable', 'Could not reach the Azure token endpoint');
  }

  const accessToken = typeof payload.access_token === 'string' ? payload.access_token.trim() : '';
  if (!accessToken) {
    throw new HealthError('unavailable', 'Azure returned no access token');
  }

  return {
    mode: config.mode,
    value: accessToken,
    // Refresh a minute early so a token never expires mid-request.
    expiresAt: now() + Math.max(60, tokenLifetimeSeconds(payload, now()) - 60) * 1000,
  };
}

/** Acquire (and cache in-process) an app-only ARM token. Throws HealthError. */
export async function getArmToken(options: GetArmTokenOptions = {}): Promise<string> {
  const { env = process.env, fetchImpl = fetch, now = Date.now } = options;
  const config = getArmAuthConfig(env);

  if (config.mode === 'none') {
    throw new HealthError(
      'not-configured',
      'Azure Resource Manager is not configured. Set AZURE_CLIENT_ID, AZURE_TENANT_ID and AZURE_CLIENT_SECRET, or enable a managed identity.'
    );
  }

  if (cachedToken && cachedToken.mode === config.mode && cachedToken.expiresAt > now()) {
    return cachedToken.value;
  }

  // Share one token request between concurrent callers.
  inflight ??= acquireToken(config, fetchImpl, env, now)
    .then(token => {
      cachedToken = token;
      return token.value;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}
