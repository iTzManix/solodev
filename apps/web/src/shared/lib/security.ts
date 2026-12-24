export const PUBLIC_PATHS = ['/login', '/offline'] as const;

export function isPublicRoute(pathname: string): boolean {
  if (
    pathname === '/manifest.webmanifest' ||
    pathname === '/sw.js' ||
    pathname === '/favicon.ico' ||
    pathname.startsWith('/icons/') ||
    pathname.startsWith('/_next/')
  ) {
    return true;
  }
  return PUBLIC_PATHS.some((pub) => pathname === pub || pathname.startsWith(`${pub}/`));
}

export function sanitizeRedirectPath(raw: string | null | undefined, fallback = '/hoy'): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback;
  }
  if (trimmed === '/login' || trimmed.startsWith('/login?')) {
    return fallback;
  }
  return trimmed;
}

/**
 * Validates external URLs for rendered Markdown links or user-provided hrefs.
 * Allows only https: and mailto: schemes to block javascript:/data:/http: injection.
 */
export function sanitizeSafeUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'mailto:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function buildContentSecurityPolicy(options: {
  nonce: string;
  backendOrigin: string | null;
  isDev: boolean;
}): string {
  const scriptSrc = options.isDev
    ? `'self' 'nonce-${options.nonce}' 'unsafe-eval'`
    : `'self' 'nonce-${options.nonce}'`;

  const connectSources = ["'self'"];
  if (options.backendOrigin) {
    connectSources.push(options.backendOrigin);
  }
  if (options.isDev) {
    connectSources.push('ws:', 'wss:');
  }

  const directives = [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    `connect-src ${connectSources.join(' ')}`,
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "manifest-src 'self'",
    "worker-src 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ];

  return directives.join('; ');
}

export function buildPermissionsPolicy(pathname: string): string {
  const allowCamera = pathname === '/nutricion' || pathname.startsWith('/nutricion/');
  const allowMic = !isPublicRoute(pathname);
  const cameraValue = allowCamera ? '(self)' : '()';
  const micValue = allowMic ? '(self)' : '()';
  return `camera=${cameraValue}, microphone=${micValue}, geolocation=(), payment=(), usb=()`;
}

export function buildSecurityHeaders(options: {
  nonce: string;
  pathname: string;
  backendOrigin: string | null;
  isDev: boolean;
}): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Security-Policy': buildContentSecurityPolicy({
      nonce: options.nonce,
      backendOrigin: options.backendOrigin,
      isDev: options.isDev,
    }),
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': buildPermissionsPolicy(options.pathname),
    'X-Frame-Options': 'DENY',
  };

  if (!options.isDev) {
    headers['Strict-Transport-Security'] = 'max-age=63072000; includeSubDomains; preload';
  }

  return headers;
}
