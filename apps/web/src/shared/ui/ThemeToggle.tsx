'use client';

import { useSyncExternalStore } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import type { ThemePreference } from '@/shared/types/database';
import {
  THEME_CHANGE_EVENT,
  THEME_STORAGE_KEY,
  applyThemeToDocument,
  getResolvedTheme,
  isThemePreference,
} from '@/shared/lib/theme';
import { IconButton } from '@/shared/ui/Button';
import { cn } from '@/shared/lib/cn';

function subscribeTheme(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  window.addEventListener(THEME_CHANGE_EVENT, onStoreChange);
  window.addEventListener('storage', onStoreChange);
  media.addEventListener('change', onStoreChange);
  return () => {
    window.removeEventListener(THEME_CHANGE_EVENT, onStoreChange);
    window.removeEventListener('storage', onStoreChange);
    media.removeEventListener('change', onStoreChange);
  };
}

function getThemeSnapshot(): 'dark' | 'light' {
  if (typeof document !== 'undefined') {
    const attr = document.documentElement.getAttribute('data-theme');
    if (isThemePreference(attr)) return getResolvedTheme(attr);
  }
  if (typeof window !== 'undefined') {
    try {
      const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (isThemePreference(stored)) return getResolvedTheme(stored);
    } catch {
      // ignore
    }
  }
  return 'dark';
}

function getServerThemeSnapshot(): 'dark' | 'light' {
  return 'dark';
}

export function ThemeToggle({
  onThemeChange,
}: {
  onThemeChange?: (next: ThemePreference) => void;
}) {
  const resolved = useSyncExternalStore(subscribeTheme, getThemeSnapshot, getServerThemeSnapshot);

  const handleToggle = () => {
    const next: ThemePreference = resolved === 'dark' ? 'light' : 'dark';
    applyThemeToDocument(next);
    onThemeChange?.(next);
  };

  return (
    <IconButton
      label={resolved === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
      onClick={handleToggle}
    >
      {resolved === 'dark' ? (
        <Sun className="size-4" strokeWidth={1.75} />
      ) : (
        <Moon className="size-4" strokeWidth={1.75} />
      )}
    </IconButton>
  );
}

const OPTIONS: Array<{ value: ThemePreference; label: string; icon: typeof Moon }> = [
  { value: 'dark', label: 'Oscuro', icon: Moon },
  { value: 'light', label: 'Claro', icon: Sun },
  { value: 'system', label: 'Sistema', icon: Monitor },
];

export function ThemeSegmentedControl({
  value,
  onChange,
}: {
  value: ThemePreference;
  onChange: (next: ThemePreference) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Tema de la interfaz"
      className="inline-grid grid-cols-3 rounded-sm border border-border-default bg-surface-2 p-0.5 gap-0.5 w-full sm:w-auto"
    >
      {OPTIONS.map(({ value: opt, label, icon: Icon }) => {
        const active = value === opt;
        return (
          <button
            key={opt}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => {
              applyThemeToDocument(opt);
              onChange(opt);
            }}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 min-h-[38px] md:min-h-[32px] px-3 rounded-xs text-[13px] font-medium transition-colors duration-[var(--duration-fast)] cursor-pointer',
              active
                ? 'bg-surface-1 text-text-primary border border-border-default'
                : 'text-text-secondary hover:text-text-primary border border-transparent',
            )}
          >
            <Icon className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}
