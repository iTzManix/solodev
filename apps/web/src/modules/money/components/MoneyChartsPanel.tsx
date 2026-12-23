'use client';

import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { cn } from '@/shared/lib/cn';
import { formatAmountBob } from '@/modules/money/lib/calculations';
import type { MoneyOverviewPayload } from '@/modules/money/types';
import { Card, CardHeader } from '@/shared/ui/Card';

type TrendMode = 'daily' | 'weekly' | 'monthly';

export function MoneyChartsPanel({ overview }: { overview: MoneyOverviewPayload }) {
  const [trendMode, setTrendMode] = useState<TrendMode>('daily');

  const chartData =
    trendMode === 'daily'
      ? overview.daily_trend.map((d) => ({
          label: d.local_date.slice(5),
          gasto: Number(d.expense_bob),
          ingreso: Number(d.income_bob),
        }))
      : trendMode === 'weekly'
        ? overview.weekly_trend.map((w) => ({
            label: w.week_start.slice(5),
            gasto: Number(w.expense_bob),
            ingreso: Number(w.income_bob),
          }))
        : overview.monthly_trend.map((m) => ({
            label: m.month_key,
            gasto: Number(m.expense_bob),
            ingreso: Number(m.income_bob),
          }));

  const maxCatAmount = Math.max(
    1,
    ...overview.by_category_month.map((c) => Number(c.amount_bob)),
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <Card>
        <CardHeader
          title="Tendencia de ingresos y gastos (BOB)"
          action={
            <div className="inline-flex rounded-sm border border-border-default bg-surface-2 p-0.5 gap-0.5">
              {(
                [
                  { id: 'daily', label: '30d' },
                  { id: 'weekly', label: '12s' },
                  { id: 'monthly', label: '6m' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTrendMode(opt.id)}
                  className={cn(
                    'px-2.5 h-7 rounded-xs text-[12px] font-medium cursor-pointer',
                    trendMode === opt.id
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

        <div className="h-[250px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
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
                formatter={(value) => formatAmountBob(Number(value ?? 0))}
              />
              <Bar dataKey="ingreso" name="Ingresos" fill="var(--status-success)" radius={[3, 3, 0, 0]} />
              <Bar dataKey="gasto" name="Gastos" fill="var(--chart-4)" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Gasto por categoría (este mes)"
          description="Calculado en BOB usando la tasa registrada en cada movimiento."
        />
        {overview.by_category_month.length === 0 ? (
          <p className="text-[13px] text-text-secondary py-12 text-center">
            Sin gastos registrados este mes.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {overview.by_category_month.map((cat, idx) => {
              const amount = Number(cat.amount_bob);
              const pct = Math.min(100, Math.max(2, (amount / maxCatAmount) * 100));
              const colorVar = `var(--chart-${(idx % 6) + 1})`;
              return (
                <div key={cat.category_id ?? `none-${idx}`} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2 text-[13px]">
                    <span className="text-text-primary truncate">{cat.name}</span>
                    <span className="font-mono tabular-nums text-text-secondary shrink-0">
                      {formatAmountBob(amount)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-surface-2 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${pct}%`, backgroundColor: colorVar }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
