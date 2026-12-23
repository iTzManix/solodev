'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { computeMacroProgress } from '@/modules/nutrition/lib/calculations';
import type { NutritionOverviewPayload } from '@/modules/nutrition/types';
import { Card, CardHeader } from '@/shared/ui/Card';

export function NutritionChartsPanel({ overview }: { overview: NutritionOverviewPayload }) {
  const plan = overview.diet_plan;
  const totals = overview.today_totals;

  const macroRows = [
    {
      label: 'Calorías',
      actual: Number(totals.kcal),
      target: plan?.kcal_target ?? 2200,
      unit: 'kcal',
      color: 'var(--chart-4)',
    },
    {
      label: 'Proteína',
      actual: Number(totals.protein_g),
      target: Number(plan?.protein_g ?? 150),
      unit: 'g',
      color: 'var(--chart-2)',
    },
    {
      label: 'Carbohidratos',
      actual: Number(totals.carbs_g),
      target: Number(plan?.carbs_g ?? 230),
      unit: 'g',
      color: 'var(--chart-1)',
    },
    {
      label: 'Grasas',
      actual: Number(totals.fat_g),
      target: Number(plan?.fat_g ?? 70),
      unit: 'g',
      color: 'var(--chart-3)',
    },
  ];

  const dailyData = overview.daily_series_14d.map((d) => ({
    label: d.local_date.slice(5),
    kcal: Number(d.kcal),
    limpias: d.clean_meals,
  }));

  const weeklyData = overview.weekly_clean_days.map((w) => ({
    label: w.week_start.slice(5),
    dias: w.clean_days,
  }));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      <Card>
        <CardHeader title="Macros de hoy" description="Estimados o exactos según tus registros." />
        <div className="flex flex-col gap-3.5">
          {macroRows.map((row) => {
            const prog = computeMacroProgress(row.actual, row.target);
            return (
              <div key={row.label} className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-text-primary">{row.label}</span>
                  <span className="font-mono tabular-nums text-[12px] text-text-secondary">
                    {Math.round(row.actual)} / {Math.round(row.target)} {row.unit}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-surface-2 overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${prog.pct}%`,
                      backgroundColor: prog.status === 'over' ? 'var(--status-danger)' : row.color,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <Card>
        <CardHeader title="Calorías (14 días)" description="Evolución diaria en hora de La Paz." />
        <div className="h-[220px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={dailyData} margin={{ top: 8, right: 6, left: -16, bottom: 0 }}>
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
                formatter={(value) => `${Math.round(Number(value ?? 0))} kcal`}
              />
              <Bar dataKey="kcal" name="Kcal" fill="var(--chart-4)" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Días limpios por semana"
          description="Semanas con meta de comidas limpias cumplida."
        />
        <div className="h-[220px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={weeklyData} margin={{ top: 8, right: 6, left: -20, bottom: 0 }}>
              <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: 'var(--chart-axis)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                domain={[0, 7]}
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
                formatter={(value) => `${Number(value ?? 0)} / 7 días`}
              />
              <Bar dataKey="dias" name="Días limpios" fill="var(--status-success)" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}
