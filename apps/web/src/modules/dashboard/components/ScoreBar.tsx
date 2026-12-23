'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { DailyScoreBreakdown } from '@/modules/planner/types';
import { cn } from '@/shared/lib/cn';

const BUCKET_META = [
  { key: 'build', label: 'Hábitos a construir', colorVar: '--cat-routine-icon' },
  { key: 'avoid', label: 'Anti-hábitos limpios', colorVar: '--status-success' },
  { key: 'blocks', label: 'Bloques clave', colorVar: '--cat-deep_work-icon' },
  { key: 'lifestyle', label: 'Comidas / Gastos', colorVar: '--cat-nutrition-icon' },
] as const;

export function ScoreBar({
  score,
  compact = false,
}: {
  score: DailyScoreBreakdown;
  compact?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const pct = Math.min(100, Math.max(0, score.total));

  const barColor =
    pct >= 80
      ? 'var(--status-success)'
      : pct >= 50
        ? 'var(--cat-deep_work-icon)'
        : pct >= 25
          ? 'var(--status-warning)'
          : 'var(--border-strong)';

  return (
    <div className="w-full">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="w-full text-left flex flex-col gap-2 cursor-pointer group"
      >
        <div className="flex items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <span className={cn('font-semibold font-mono tabular-nums text-text-primary', compact ? 'text-[18px]' : 'text-[24px]')}>
              {pct}
            </span>
            <span className="text-[13px] text-text-muted font-mono tabular-nums">/ 100</span>
            {score.normalized ? (
              <span className="text-[11px] text-text-muted">normalizado</span>
            ) : null}
          </div>
          <span className="inline-flex items-center gap-1 text-[12px] text-text-secondary group-hover:text-text-primary">
            <span>Desglose</span>
            {expanded ? (
              <ChevronUp className="size-3.5" strokeWidth={1.75} />
            ) : (
              <ChevronDown className="size-3.5" strokeWidth={1.75} />
            )}
          </span>
        </div>

        <div className="h-2 w-full rounded-full bg-surface-2 border border-border-subtle overflow-hidden">
          <div
            className="h-full rounded-full transition-[width] duration-[var(--duration-base)] ease-[var(--ease-standard)]"
            style={{ width: `${pct}%`, backgroundColor: barColor }}
          />
        </div>
      </button>

      {expanded ? (
        <div className="mt-3 pt-3 border-t border-border-subtle grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {BUCKET_META.map(({ key, label, colorVar }) => {
            const bucket = score.buckets[key];
            const active = bucket.possible > 0 && bucket.effective_weight > 0;
            return (
              <div
                key={key}
                className="flex items-center justify-between gap-2 rounded-sm border border-border-subtle bg-surface-2 px-2.5 py-2 text-[12px]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="size-2 rounded-full shrink-0"
                    style={{ backgroundColor: active ? `var(${colorVar})` : 'var(--border-strong)' }}
                  />
                  <span className={cn('truncate', active ? 'text-text-primary' : 'text-text-muted')}>
                    {label}
                  </span>
                </div>
                <span className="font-mono tabular-nums text-text-secondary shrink-0">
                  {active ? `${bucket.points} / ${bucket.effective_weight}` : 'N/A'}
                </span>
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
