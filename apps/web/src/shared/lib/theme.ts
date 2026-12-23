import type { ThemePreference } from '@/shared/types/database';

export const THEME_STORAGE_KEY = 'solodev.theme';
export const THEME_COOKIE_NAME = 'solodev_theme';
export const THEME_CHANGE_EVENT = 'solodev-theme-change';

export const THEME_COLOR_DARK = '#0A0A0A';
export const THEME_COLOR_LIGHT = '#FFFFFF';

export function isThemePreference(value: string | null | undefined): value is ThemePreference {
  return value === 'dark' || value === 'light' || value === 'system';
}

export function getResolvedTheme(preference: ThemePreference): 'dark' | 'light' {
  if (preference === 'dark' || preference === 'light') return preference;
  if (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

export function applyThemeToDocument(preference: ThemePreference): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', preference);

  const resolved = getResolvedTheme(preference);
  const themeColor = resolved === 'dark' ? THEME_COLOR_DARK : THEME_COLOR_LIGHT;
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.appendChild(meta);
  }
  meta.content = themeColor;

  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, preference);
  } catch {
    // Ignorar en modos privados restrictivos
  }

  document.cookie = `${THEME_COOKIE_NAME}=${preference}; Path=/; Max-Age=31536000; SameSite=Lax`;
  window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
}

/**
 * Minimal anti-flicker head script executed with CSP nonce before first paint.
 * Reads saved preference (default: dark), applies data-theme and syncs Android Chrome theme-color.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var k='${THEME_STORAGE_KEY}';var t=localStorage.getItem(k);if(t!=='dark'&&t!=='light'&&t!=='system'){t='dark';}document.documentElement.setAttribute('data-theme',t);var isDark=t==='dark'||(t==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);var m=document.querySelector('meta[name="theme-color"]');if(m){m.setAttribute('content',isDark?'${THEME_COLOR_DARK}':'${THEME_COLOR_LIGHT}');}}catch(e){document.documentElement.setAttribute('data-theme','dark');}})();`;
