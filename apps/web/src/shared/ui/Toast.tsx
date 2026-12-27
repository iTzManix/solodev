'use client';

import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { CheckCircle2, AlertTriangle, XCircle, X, ArrowRight } from 'lucide-react';
import { cn } from '@/shared/lib/cn';

type ToastTone = 'neutral' | 'success' | 'warning' | 'danger';

export type ToastOptions = {
  title?: string;
  href?: string;
  hrefLabel?: string;
  colorVar?: string;
  badgeLabel?: string;
  durationMs?: number;
};

type ToastItem = {
  id: string;
  message: string;
  tone: ToastTone;
  options?: ToastOptions;
};

type ToastContextValue = {
  toast: (message: string, tone?: ToastTone, options?: ToastOptions) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    (message: string, tone: ToastTone = 'neutral', options?: ToastOptions) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const ttl = options?.durationMs ?? (options?.title || options?.href ? 6500 : 3600);
      setItems((prev) => [...prev.slice(-2), { id, message, tone, options }]);
      window.setTimeout(() => dismiss(id), ttl);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-20 md:bottom-5 right-4 left-4 md:left-auto z-[var(--z-toast)] flex flex-col gap-2 md:w-[360px] pointer-events-none"
      >
        {items.map((item) => {
          const opts = item.options;
          const isRich = Boolean(opts?.title || opts?.badgeLabel || opts?.colorVar || opts?.href);
          const accent = opts?.colorVar ? `var(${opts.colorVar})` : undefined;

          return (
            <div
              key={item.id}
              role="status"
              style={accent ? { borderLeftColor: accent, borderLeftWidth: 3 } : undefined}
              className={cn(
                'pointer-events-auto flex items-start gap-2.5 rounded-md border border-border-default bg-surface-3 px-3.5 py-2.5 text-[13px] text-text-primary shadow-sm',
              )}
            >
              {!isRich && item.tone === 'success' ? (
                <CheckCircle2 className="size-4 text-status-success shrink-0 mt-0.5" strokeWidth={1.75} />
              ) : !isRich && item.tone === 'warning' ? (
                <AlertTriangle className="size-4 text-status-warning shrink-0 mt-0.5" strokeWidth={1.75} />
              ) : !isRich && item.tone === 'danger' ? (
                <XCircle className="size-4 text-status-danger shrink-0 mt-0.5" strokeWidth={1.75} />
              ) : accent ? (
                <span
                  className="size-2.5 rounded-full shrink-0 mt-1.5"
                  style={{ backgroundColor: accent }}
                  aria-hidden="true"
                />
              ) : null}

              <div className="flex-1 min-w-0 flex flex-col gap-1">
                {opts?.badgeLabel ? (
                  <span
                    className="inline-flex w-fit items-center rounded-xs px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide border"
                    style={
                      accent
                        ? {
                            color: accent,
                            borderColor: `color-mix(in oklab, ${accent} 38%, transparent)`,
                            backgroundColor: `color-mix(in oklab, ${accent} 14%, transparent)`,
                          }
                        : undefined
                    }
                  >
                    {opts.badgeLabel}
                  </span>
                ) : null}
                {opts?.title ? (
                  <p className="text-[13px] font-semibold text-text-primary leading-snug">
                    {opts.title}
                  </p>
                ) : null}
                <span className="leading-snug text-text-secondary">{item.message}</span>
                {opts?.href ? (
                  <Link
                    href={opts.href}
                    onClick={() => dismiss(item.id)}
                    className="mt-0.5 inline-flex w-fit items-center gap-1 text-[12px] font-medium text-text-primary hover:underline"
                    style={accent ? { color: accent } : undefined}
                  >
                    <span>{opts.hrefLabel ?? 'Abrir'}</span>
                    <ArrowRight className="size-3" strokeWidth={2} />
                  </Link>
                ) : null}
              </div>

              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Cerrar notificación"
                className="text-text-muted hover:text-text-primary p-1 cursor-pointer shrink-0"
              >
                <X className="size-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast debe usarse dentro de ToastProvider.');
  }
  return ctx;
}
