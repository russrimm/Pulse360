import { getTenantAccess, type TenantAccess } from '../tenant-access';

/**
 * Access for AI routes follows the data being summarized: tenant Message
 * Center and Service Health use their own gates (and public overrides); public
 * sources use AI_INSIGHTS_PUBLIC. Every gate has the same semantics as
 * tenant-access.ts, so a deployment that signs users in requires sign-in for AI
 * too, which keeps unauthenticated visitors from spending model credits.
 */
export function aiAccessEnvVar(source: string): string {
  switch (source) {
    case 'messagecenter':
      return 'MESSAGE_CENTER_PUBLIC';
    case 'servicehealth':
      return 'SERVICE_HEALTH_PUBLIC';
    default:
      return 'AI_INSIGHTS_PUBLIC';
  }
}

export type AiGate =
  | { allowed: true }
  | { allowed: false; status: 401 | 403; message: string };

export async function gateAiAccess(
  source: string,
  getAccess: (options: { publicEnvVar: string }) => Promise<TenantAccess> = getTenantAccess
): Promise<AiGate> {
  const access = await getAccess({ publicEnvVar: aiAccessEnvVar(source) });
  if (access === 'allowed') return { allowed: true };
  if (access === 'authentication-required') {
    return { allowed: false, status: 401, message: 'Authentication required' };
  }
  return { allowed: false, status: 403, message: 'Access disabled' };
}
