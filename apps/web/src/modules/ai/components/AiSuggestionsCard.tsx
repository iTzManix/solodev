'use client';

import { useState } from 'react';
import Link from 'next/link';
import { RefreshCw, Sparkles } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { getCachedView, invalidateViewCache, setCachedView } from '@/shared/lib/view-cache';
import type { AiSuggestionMode, AiSuggestionsPayload } from '@/modules/ai/types';
import { Button } from '@/shared/ui/Button';
import { Card, CardHeader } from '@/shared/ui/Card';
import { useToast } from '@/shared/ui/Toast';

export type SuggestionModeOption = {
  id: AiSuggestionMode;
  label: string;
};

export function AiSuggestionsCard({
  title,
  description,
  modes,
  localDate,
  aiEnabled = true,
}: {
  title: string;
  description: string;
  modes: SuggestionModeOption[];
  localDate: string;
  aiEnabled?: boolean;
}) {
  const { toast } = useToast();
  const [activeMode, setActiveMode] = useState<AiSuggestionMode>(modes[0]?.id ?? 'daily_focus');
  const cacheKey = `ai:suggestions:${activeMode}:${localDate}`;

  const [payloadByKey, setPayloadByKey] = useState<Record<string, AiSuggestionsPayload>>(() => {
    const map: Record<string, AiSuggestionsPayload> = {};
    for (const m of modes) {
      const k = `ai:suggestions:${m.id}:${localDate}`;
      const cached = getCachedView<AiSuggestionsPayload>(k);
      if (cached) map[k] = cached;
    }
    return map;
  });
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const current = payloadByKey[cacheKey] ?? getCachedView<AiSuggestionsPayload>(cacheKey) ?? null;
  const isLoading = loadingKey === cacheKey;

  const handleGenerate = async () => {
    setError(null);
    setLoadingKey(cacheKey);
    try {
      const res = await fetch('/api/ai/suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: activeMode, localDate }),
      });
      const body = (await res.json().catch(() => null)) as
        | AiSuggestionsPayload
        | { error?: { message?: string } }
        | null;

      if (!res.ok || !body || !('items' in body)) {
        const msg =
          body && 'error' in body && body.error?.message
            ? body.error.message
            : 'No se pudieron generar sugerencias ahora.';
        setError(msg);
        toast(msg, 'warning');
        return;
      }

      setCachedView(cacheKey, body);
      invalidateViewCache('ai:status');
      setPayloadByKey((prev) => ({ ...prev, [cacheKey]: body }));
    } catch {
      const msg = 'Error de conexión al generar sugerencias.';
      setError(msg);
      toast(msg, 'danger');
    } finally {
      setLoadingKey(null);
    }
  };

  return (
    <Card>
      <CardHeader
        title={title}
        description={description}
        action={
          <Link
            href="/ajustes#ia"
            className="text-[12px] text-text-muted hover:text-text-primary whitespace-nowrap"
          >
            Límites y privacidad →
          </Link>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="inline-flex rounded-sm border border-border-default bg-surface-2 p-0.5 gap-0.5 overflow-x-auto">
          {modes.map((m) => {
            const active = activeMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setActiveMode(m.id);
                  setError(null);
                }}
                className={cn(
                  'px-3 min-h-[34px] rounded-xs text-[12px] font-medium whitespace-nowrap cursor-pointer transition-colors',
                  active
                    ? 'bg-surface-1 text-text-primary border border-border-default'
                    : 'text-text-secondary border border-transparent hover:text-text-primary',
                )}
              >
                {m.label}
              </button>
            );
          })}
        </div>

        <Button
          variant="accent"
          tone="deep_work"
          size="sm"
          disabled={!aiEnabled}
          loading={isLoading}
          onClick={() => void handleGenerate()}
          icon={current ? <RefreshCw className="size-3.5" /> : <Sparkles className="size-3.5" />}
        >
          {current ? 'Regenerar' : 'Generar sugerencias'}
        </Button>
      </div>

      {!aiEnabled ? (
        <div className="rounded-sm border border-border-subtle bg-surface-2 px-3.5 py-3 text-[13px] text-text-secondary flex flex-wrap items-center justify-between gap-2">
          <span>Las funciones de IA están apagadas en Ajustes.</span>
          <Link href="/ajustes#ia" className="text-text-primary font-medium hover:underline">
            Activar IA →
          </Link>
        </div>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="rounded-sm border border-status-danger bg-status-danger-bg px-3 py-2 text-[13px] text-status-danger mb-3"
        >
          {error}
        </p>
      ) : null}

      {!current && aiEnabled && !isLoading ? (
        <p className="text-[13px] text-text-muted py-2">
          Pulsa <strong className="text-text-secondary font-medium">Generar sugerencias</strong>{' '}
          para obtener ideas bajo demanda usando solo métricas agregadas (sin finanzas ni diario).
        </p>
      ) : null}

      {current ? (
        <div className="flex flex-col gap-3">
          <p className="text-[13px] text-text-primary leading-relaxed">{current.summary}</p>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {current.items.map((item, idx) => (
              <div
                key={`${idx}-${item.title}`}
                className="rounded-sm border border-border-subtle bg-subtle p-3 flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono text-text-muted px-1.5 py-0.5 rounded-xs border border-border-subtle bg-surface-2">
                    {item.tag}
                  </span>
                  {item.meta ? (
                    <span className="text-[11px] font-mono tabular-nums text-text-secondary truncate">
                      {item.meta}
                    </span>
                  ) : null}
                </div>
                <p className="text-[13px] font-medium text-text-primary">{item.title}</p>
                <p className="text-[12px] text-text-secondary leading-snug">{item.detail}</p>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border-subtle text-[11px] text-text-muted">
            <span>
              {current.caution || 'Borrador orientativo de IA · No modifica tus registros.'}
            </span>
            <span className="font-mono tabular-nums">
              {current.meta.model}
              {current.meta.remainingLastHour !== undefined
                ? ` · ${current.meta.remainingLastHour}/60 disp.`
                : ''}
            </span>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
