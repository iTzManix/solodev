'use client';

import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { cn } from '@/shared/lib/cn';
import type { MindOverviewPayload } from '@/modules/mind/types';
import { Card, CardHeader } from '@/shared/ui/Card';

type PaceMode = 'book' | 'week';

export function MindChartsPanel({ overview }: { overview: MindOverviewPayload }) {
  const [paceMode, setPaceMode] = useState<PaceMode>('book');

  const dailyData = overview.daily_series_30d.map((d) => ({
    label: d.local_date.slice(5),
    lectura: d.reading_minutes,
    meditacion: d.meditation_minutes,
  }));

  const weeklyData = overview.pace_by_week.map((w) => ({
    label: w.week_start.slice(5),
    ritmo: Number(w.pages_per_min),
    minutos: w.reading_minutes,
  }));

  const maxBookPace = Math.max(
    0.5,
    ...overview.pace_by_book.map((b) => Number(b.pages_per_min)),
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <Card>
        <CardHeader
          title="Minutos por día (30 días)"
          description="Lectura y meditación registradas en hora de La Paz."
        />
        <div className="h-[230px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={dailyData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: 'var(--chart-axis)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                interval="preserveStartEnd"
              />
              <YAxis
                tick={{ fill: 'var(--chart-axis)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--surface-1)',
                  border: '1px solid var(--border-default)',
                  borderRadius: '6px',
                  color: 'var(--text-primary)',
                  fontSize: '12px',
                }}
                formatter={(value) => `${Number(value ?? 0)} min`}
              />
              <Bar dataKey="lectura" name="Lectura" fill="var(--chart-3)" radius={[3, 3, 0, 0]} />
              <Bar dataKey="meditacion" name="Meditación" fill="var(--chart-6)" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Ritmo de lectura (págs/min)"
          action={
            <div className="inline-flex rounded-sm border border-border-default bg-surface-2 p-0.5 gap-0.5">
              {(
                [
                  { id: 'book', label: 'Por libro' },
                  { id: 'week', label: '12 sem' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPaceMode(opt.id)}
                  className={cn(
                    'px-2.5 h-7 rounded-xs text-[12px] font-medium cursor-pointer',
                    paceMode === opt.id
                      ? 'bg-surface-1 text-text-primary'
                      : 'text-text-secondary hover:text-text-primary',
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          }
        />

        {paceMode === 'book' ? (
          overview.pace_by_book.length === 0 ? (
            <p className="text-[13px] text-text-secondary py-16 text-center">
              Registra al menos una sesión de lectura para ver tu ritmo por libro.
            </p>
          ) : (
            <div className="flex flex-col gap-3 max-h-[230px] overflow-y-auto pr-1">
              {overview.pace_by_book.map((item) => {
                const pace = Number(item.pages_per_min);
                const pct = Math.min(100, Math.max(4, (pace / maxBookPace) * 100));
                return (
                  <div key={item.book_id} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-2 text-[13px]">
                      <span className="text-text-primary truncate">{item.title}</span>
                      <span className="font-mono tabular-nums text-text-secondary shrink-0 text-[12px]">
                        {pace.toFixed(2)} p/m · {item.total_pages}p/{item.total_minutes}m
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-surface-2 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${pct}%`, backgroundColor: 'var(--chart-3)' }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : (
          <div className="h-[230px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={weeklyData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: 'var(--chart-axis)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: 'var(--chart-axis)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--surface-1)',
                    border: '1px solid var(--border-default)',
                    borderRadius: '6px',
                    color: 'var(--text-primary)',
                    fontSize: '12px',
                  }}
                  formatter={(value) => `${Number(value ?? 0).toFixed(2)} págs/min`}
                />
                <Line
                  type="monotone"
                  dataKey="ritmo"
                  name="Ritmo"
                  stroke="var(--chart-3)"
                  strokeWidth={2}
                  dot={{ r: 3, fill: 'var(--chart-3)' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>
    </div>
  );
}
