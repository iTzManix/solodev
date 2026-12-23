'use client';

import { useMemo } from 'react';
import { addDays, formatShortWeekdayDay } from '@/shared/lib/date';
import type { HeatmapEntry } from '@/modules/planner/types';

function cellColorForScore(score: number | undefined): string {
  if (score === undefined) return 'var(--surface-2)';
  if (score === 0) return 'var(--surface-3)';
  if (score < 40) return 'color-mix(in oklab, var(--status-success) 24%, var(--surface-1))';
  if (score < 70) return 'color-mix(in oklab, var(--status-success) 48%, var(--surface-1))';
  if (score < 90) return 'color-mix(in oklab, var(--status-success) 72%, var(--surface-1))';
  return 'var(--status-success)';
}

export function Heatmap60Days({
  entries,
  todayLocalDate,
}: {
  entries: HeatmapEntry[];
  todayLocalDate: string;
}) {
  const days = useMemo(() => {
    const scoreByDate = new Map<string, number>();
    for (const entry of entries) {
      scoreByDate.set(entry.local_date, entry.score);
    }

    const list: Array<{ date: string; score: number | undefined }> = [];
    for (let offset = -59; offset <= 0; offset += 1) {
      const date = addDays(todayLocalDate, offset);
      list.push({ date, score: scoreByDate.get(date) });
    }
    return list;
  }, [entries, todayLocalDate]);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between text-[12px] text-text-secondary">
        <span>Últimos 60 días</span>
        <div className="flex items-center gap-1 text-[11px] text-text-muted">
          <span>Menos</span>
          {[undefined, 25, 55, 80, 95].map((sample, idx) => (
            <span
              key={idx}
              className="size-2.5 rounded-[2px] border border-border-subtle"
              style={{ backgroundColor: cellColorForScore(sample) }}
              aria-hidden="true"
            />
          ))}
          <span>Más</span>
        </div>
      </div>

      <div
        className="grid gap-1"
        style={{ gridTemplateColumns: 'repeat(15, minmax(0, 1fr))' }}
        role="img"
        aria-label="Mapa de constancia de los últimos 60 días"
      >
        {days.map(({ date, score }) => {
          const isToday = date === todayLocalDate;
          const title =
            score === undefined
              ? `${formatShortWeekdayDay(date)} (${date}): sin check-in`
              : `${formatShortWeekdayDay(date)} (${date}): ${score}/100`;
          return (
            <div
              key={date}
              title={title}
              className="aspect-square rounded-[3px] border"
              style={{
                backgroundColor: cellColorForScore(score),
                borderColor: isToday ? 'var(--accent-focus)' : 'var(--border-subtle)',
              }}
            />
          );
        })}
      </div>
    </div>
  );
}
