import { NextResponse, type NextRequest } from 'next/server';
import type { SessionCookie } from '@aws-amplifygen3/auth-js/server';
import { getBackendOrigin } from '@/shared/config/env';
import {
  buildSecurityHeaders,
  isPublicRoute,
  sanitizeRedirectPath,
} from '@/shared/lib/security';
import { verifyServerSession } from '@/shared/lib/server-auth';

function applyResponseHeaders(
  response: NextResponse,
  headers: Record<string, string>,
  sessionCookies: SessionCookie[],
): NextResponse {
  for (const [key, value] of Object.entries(headers)) {
    response.headers.set(key, value);
  }
  for (const cookie of sessionCookies) {
    response.cookies.set(cookie.name, cookie.value, cookie.options);
  }
  return response;
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const isDev = process.env.NODE_ENV !== 'production';
  const backendOrigin = getBackendOrigin();

  const securityHeaders = buildSecurityHeaders({
    nonce,
    pathname,
    backendOrigin,
    isDev,
  });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  const cspHeader = securityHeaders['Content-Security-Policy'];
  if (cspHeader) {
    requestHeaders.set('Content-Security-Policy', cspHeader);
  }

  const pendingCookies: SessionCookie[] = [];
  const secureCookies =
    request.nextUrl.protocol === 'https:' || request.nextUrl.hostname === 'localhost';

  if (isPublicRoute(pathname)) {
    if (pathname === '/login') {
      const auth = await verifyServerSession({
        cookies: request.cookies,
        secureCookies,
        setCookies: (items) => pendingCookies.push(...items),
      });
      if (auth.user) {
        const nextParam = sanitizeRedirectPath(request.nextUrl.searchParams.get('next'), '/hoy');
        const redirectRes = NextResponse.redirect(new URL(nextParam, request.url));
        return applyResponseHeaders(redirectRes, securityHeaders, pendingCookies);
      }
    }

    const res = NextResponse.next({ request: { headers: requestHeaders } });
    return applyResponseHeaders(res, securityHeaders, pendingCookies);
  }

  const auth = await verifyServerSession({
    cookies: request.cookies,
    secureCookies,
    setCookies: (items) => pendingCookies.push(...items),
  });

  if (!auth.user) {
    if (pathname.startsWith('/api/')) {
      const jsonRes = NextResponse.json(
        { error: { code: 'UNAUTHORIZED', message: 'Sesión requerida.' } },
        { status: 401 },
      );
      return applyResponseHeaders(jsonRes, securityHeaders, pendingCookies);
    }

    const loginUrl = new URL('/login', request.url);
    if (pathname !== '/' && pathname !== '/hoy') {
      loginUrl.searchParams.set('next', `${pathname}${search}`);
    }
    const redirectRes = NextResponse.redirect(loginUrl);
    return applyResponseHeaders(redirectRes, securityHeaders, pendingCookies);
  }

  if (pathname === '/') {
    const redirectRes = NextResponse.redirect(new URL('/hoy', request.url));
    return applyResponseHeaders(redirectRes, securityHeaders, pendingCookies);
  }

  const res = NextResponse.next({ request: { headers: requestHeaders } });
  return applyResponseHeaders(res, securityHeaders, pendingCookies);
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon\\.ico|manifest\\.webmanifest|sw\\.js|icons/).*)',
  ],
};
