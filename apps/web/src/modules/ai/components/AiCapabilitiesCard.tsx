'use client';

import { useEffect, useState } from 'react';
import { Check, Lock, ShieldAlert, Sparkles } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { getCachedView, setCachedView } from '@/shared/lib/view-cache';
import type { AiStatusPayload } from '@/modules/ai/types';
import { Card, CardHeader } from '@/shared/ui/Card';

const STATUS_CACHE_KEY = 'ai:status';

export function AiCapabilitiesCard({ aiEnabledProp }: { aiEnabledProp?: boolean }) {
  const [status, setStatus] = useState<AiStatusPayload | null>(
    () => getCachedView<AiStatusPayload>(STATUS_CACHE_KEY) ?? null,
  );
  const [loading, setLoading] = useState(() => !getCachedView<AiStatusPayload>(STATUS_CACHE_KEY));

  useEffect(() => {
    let active = true;
    void fetch('/api/ai/status', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as AiStatusPayload;
        if (!active) return;
        setCachedView(STATUS_CACHE_KEY, data);
        setStatus(data);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [aiEnabledProp]);

  const effectiveEnabled = aiEnabledProp ?? status?.aiEnabled ?? false;
  const badge = !effectiveEnabled
    ? { label: 'Apagada', cls: 'bg-surface-2 text-text-muted border-border-subtle' }
    : status && !status.configured
      ? { label: 'Sin clave', cls: 'bg-status-warning-bg text-status-warning border-status-warning' }
      : { label: 'Activa', cls: 'bg-status-success-bg text-status-success border-status-success' };

  return (
    <Card id="ia">
      <CardHeader
        title="Asistente de IA: capacidades, límites y privacidad"
        description="Enrutamiento híbrido según cuotas reales de Google AI Studio. Toda la app funciona en modo manual si la apagas."
        action={
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-xs border px-2 py-0.5 text-[11px] font-medium shrink-0',
              badge.cls,
            )}
          >
            <Sparkles className="size-3" strokeWidth={1.75} />
            {loading && !status ? 'Verificando…' : badge.label}
          </span>
        }
      />

      {status ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mb-4">
          <div className="rounded-sm border border-border-subtle bg-surface-2 px-3 py-2">
            <p className="text-[11px] text-text-muted">Rápido / Multimodal</p>
            <p className="text-[12px] font-mono text-text-primary truncate">
              {status.fastModel ?? '—'}
            </p>
            <p className="text-[11px] text-text-muted">Visión, voz y captura rápida</p>
          </div>
          <div className="rounded-sm border border-border-subtle bg-surface-2 px-3 py-2">
            <p className="text-[11px] text-text-muted">Razonamiento</p>
            <p className="text-[12px] font-mono text-text-primary truncate">
              {status.reasoningModel ?? '—'}
            </p>
            <p className="text-[11px] text-text-muted">Sugerencias (respaldo → rápido)</p>
          </div>
          <div className="rounded-sm border border-border-subtle bg-surface-2 px-3 py-2">
            <p className="text-[11px] text-text-muted">Cuota interna (1 h)</p>
            <p className="text-[13px] font-mono tabular-nums text-text-primary">
              {status.remainingLastHour} / {status.hourlyLimit} disp.
            </p>
            <p className="text-[11px] text-text-muted">Proveedor: {status.provider}</p>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[12px]">
        <div className="rounded-sm border border-border-subtle bg-subtle p-3 flex flex-col gap-1.5">
          <p className="font-semibold text-text-primary inline-flex items-center gap-1.5">
            <Check className="size-3.5 text-status-success" strokeWidth={2} />
            Qué puede hacer
          </p>
          <ul className="text-text-secondary space-y-1 leading-snug">
            <li>• Leer capturas desplazadas de gym y fotos de platos.</li>
            <li>• Captura universal por voz o texto en [+] / Ctrl+K (gasto, comida, tarea, bloque, nota).</li>
            <li>• Dictado largo por voz en Diario y Notas de libros.</li>
            <li>• Sugerencias IA en Hoy y Nutrición.</li>
          </ul>
        </div>

        <div className="rounded-sm border border-border-subtle bg-subtle p-3 flex flex-col gap-1.5">
          <p className="font-semibold text-text-primary inline-flex items-center gap-1.5">
            <ShieldAlert className="size-3.5 text-status-warning" strokeWidth={1.75} />
            Límites honestos
          </p>
          <ul className="text-text-secondary space-y-1 leading-snug">
            <li>• Límite interno de 60 solicitudes/hora (compartido).</li>
            <li>• Audio máx. 60 s / 4 MB por toma; fotos estiman macros aproximados.</li>
            <li>• Siempre genera borradores editables: nunca guarda sin tu confirmación.</li>
          </ul>
        </div>

        <div className="rounded-sm border border-border-subtle bg-subtle p-3 flex flex-col gap-1.5">
          <p className="font-semibold text-text-primary inline-flex items-center gap-1.5">
            <Lock className="size-3.5" style={{ color: 'var(--cat-deep_work-icon)' }} strokeWidth={1.75} />
            Privacidad estricta
          </p>
          <ul className="text-text-secondary space-y-1 leading-snug">
            <li>• Imágenes y audios se procesan 100 % en memoria y se descartan al instante.</li>
            <li>• En captura rápida solo se envía la frase o audio puntual que tú dictas.</li>
            <li>• Nunca se envía historial financiero ni entradas pasadas del diario.</li>
          </ul>
        </div>
      </div>
    </Card>
  );
}
