import { NextResponse } from 'next/server';
import { checkAzureSubscription } from '@/lib/health/azure';
import {
  AZURE_SERVICE_HEALTH_PATH,
  AZURE_SUBSCRIPTION_COOKIE,
  guardAzureHealthRequest,
} from '@/lib/health/azure-route';

export const dynamic = 'force-dynamic';

const COOKIE_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

function redirectToPage(search = '') {
  return new NextResponse(null, {
    status: 303,
    headers: { Location: `${AZURE_SERVICE_HEALTH_PATH}${search}`, 'Cache-Control': 'no-store' },
  });
}

/** A same-site form post, so a page on another origin cannot change the viewer's selection. */
function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  try {
    return new URL(origin).host === request.headers.get('host');
  } catch {
    return false;
  }
}

/**
 * Remember the viewer's subscription in an HttpOnly cookie. The ID is checked
 * against the allowlist and the readable subscriptions before it is stored,
 * and checked again every time the cookie is read.
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: { message: 'Cross-origin request refused' } }, { status: 403 });
  }
  const blocked = await guardAzureHealthRequest();
  if (blocked) return blocked;

  let subscription: unknown;
  try {
    subscription = (await request.formData()).get('subscription');
  } catch {
    return redirectToPage('?notice=subscription-unavailable');
  }

  const decision = await checkAzureSubscription(subscription);
  if (!decision.allowed) return redirectToPage('?notice=subscription-unavailable');

  const response = redirectToPage();
  response.cookies.set(AZURE_SUBSCRIPTION_COOKIE, decision.id, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: COOKIE_MAX_AGE_SECONDS,
  });
  return response;
}
