import { describe, expect, test } from 'bun:test';
import {
  buildContentSecurityPolicy,
  buildPermissionsPolicy,
  isPublicRoute,
  sanitizeRedirectPath,
  sanitizeSafeUrl,
} from '@/shared/lib/security';

describe('shared/lib/security', () => {
  test('builds strict production CSP with nonce and backend origin', () => {
    const csp = buildContentSecurityPolicy({
      nonce: 'abc123',
      backendOrigin: 'https://backend.example.amplify.aws',
      isDev: false,
    });
    expect(csp).toContain("script-src 'self' 'nonce-abc123'");
    expect(csp).not.toContain('unsafe-eval');
    expect(csp).toContain("connect-src 'self' https://backend.example.amplify.aws");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
  });

  test('allows camera only on /nutricion and microphone on authenticated routes', () => {
    expect(buildPermissionsPolicy('/nutricion')).toContain('camera=(self)');
    expect(buildPermissionsPolicy('/nutricion')).toContain('microphone=(self)');
    expect(buildPermissionsPolicy('/hoy')).toContain('camera=()');
    expect(buildPermissionsPolicy('/hoy')).toContain('microphone=(self)');
    expect(buildPermissionsPolicy('/mente')).toContain('microphone=(self)');
    expect(buildPermissionsPolicy('/login')).toContain('camera=()');
    expect(buildPermissionsPolicy('/login')).toContain('microphone=()');
    expect(buildPermissionsPolicy('/offline')).toContain('microphone=()');
  });

  test('blocks open redirects in next param', () => {
    expect(sanitizeRedirectPath('/ajustes')).toBe('/ajustes');
    expect(sanitizeRedirectPath('https://evil.com')).toBe('/hoy');
    expect(sanitizeRedirectPath('//evil.com')).toBe('/hoy');
    expect(sanitizeRedirectPath('/login')).toBe('/hoy');
  });

  test('recognizes only documented public routes', () => {
    expect(isPublicRoute('/login')).toBe(true);
    expect(isPublicRoute('/offline')).toBe(true);
    expect(isPublicRoute('/manifest.webmanifest')).toBe(true);
    expect(isPublicRoute('/sw.js')).toBe(true);
    expect(isPublicRoute('/hoy')).toBe(false);
    expect(isPublicRoute('/ajustes')).toBe(false);
    expect(isPublicRoute('/api/session')).toBe(false);
  });

  test('allows only https and mailto URLs in sanitizeSafeUrl', () => {
    expect(sanitizeSafeUrl('https://solodev.example/doc')).toBe('https://solodev.example/doc');
    expect(sanitizeSafeUrl('mailto:test@example.com')).toBe('mailto:test@example.com');
    expect(sanitizeSafeUrl('  HTTPS://example.com/a  ')).toBe('https://example.com/a');
    expect(sanitizeSafeUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeSafeUrl('JAVASCRIPT:alert(1)')).toBeNull();
    expect(sanitizeSafeUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(sanitizeSafeUrl('http://insecure.example.com')).toBeNull();
    expect(sanitizeSafeUrl('/relative')).toBeNull();
    expect(sanitizeSafeUrl('')).toBeNull();
    expect(sanitizeSafeUrl(null)).toBeNull();
  });
});
