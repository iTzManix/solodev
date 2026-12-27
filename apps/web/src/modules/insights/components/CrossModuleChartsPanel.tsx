'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CrossModuleOverviewPayload } from '@/modules/insights/types';
import { Card, CardHeader } from '@/shared/ui/Card';

const TOOLTIP_STYLE = {
  backgroundColor: 'var(--surface-1)',
  border: '1px solid var(--border-default)',
  borderRadius: '6px',
  color: 'var(--text-primary)',
  fontSize: '12px',
};

export function CrossModuleChartsPanel({ overview }: { overview: CrossModuleOverviewPayload }) {
  const dailyData = overview.daily_series.map((d) => ({
    label: d.local_date.slice(5),
    punteo: d.score,
    sueno: d.sleep_hours,
    sesiones: d.workout_sessions,
    volumen: Math.round(d.workout_volume_kg),
    limpias: d.clean_meals,
    aguaL: Math.round((d.water_ml / 1000) * 10) / 10,
    energia: d.energy,
    lectura: d.reading_minutes,
    meditacion: d.meditation_minutes,
    habitos: d.habits_done,
  }));

  const weeklyMoney = overview.weekly_series.map((w) => ({
    label: w.week_start.slice(5),
    gasto: Number(w.expense_bob),
    ingreso: Number(w.income_bob),
    ahorro48: Number(w.cooldown_saved_bob),
  }));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* 1. Sueño y Punteo vs. Ejercicio */}
      <Card>
        <CardHeader
          title="Sueño y punteo vs. Ejercicio"
          description="Sesiones/volumen (barras) junto con punteo diario y horas de sueño."
        />
        <div className="h-[250px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={dailyData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: 'var(--chart-axis)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                interval="preserveStartEnd"
              />
              <YAxis
                yAxisId="score"
                domain={[0, 100]}
                tick={{ fill: 'var(--chart-axis)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                yAxisId="hours"
                orientation="right"
                domain={[0, 12]}
                tick={{ fill: 'var(--chart-axis)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Legend wrapperStyle={{ fontSize: '11px', color: 'var(--text-secondary)' }} />
              <Bar
                yAxisId="hours"
                dataKey="sesiones"
                name="Sesiones gym"
                fill="var(--chart-2)"
                radius={[3, 3, 0, 0]}
                barSize={12}
              />
              <Line
                yAxisId="score"
                type="monotone"
                dataKey="punteo"
                name="Punteo (0-100)"
                stroke="var(--chart-1)"
                strokeWidth={2}
                dot={false}
                connectNulls
              />
              <Line
                yAxisId="hours"
                type="monotone"
                dataKey="sueno"
                name="Sueño (h)"
                stroke="var(--cat-sleep-icon)"
                strokeWidth={2}
                strokeDasharray="4 2"
                dot={false}
                connectNulls
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* 2. Nutrición vs. Punteo y Energía */}
      <Card>
        <CardHeader
          title="Nutrición vs. Punteo y energía"
          description="Comidas limpias y litros de agua contrastados con punteo diario."
        />
        <div className="h-[250px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={dailyData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: 'var(--chart-axis)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                interval="preserveStartEnd"
              />
              <YAxis
                yAxisId="count"
                tick={{ fill: 'var(--chart-axis)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                yAxisId="score"
                orientation="right"
                domain={[0, 100]}
                tick={{ fill: 'var(--chart-axis)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Legend wrapperStyle={{ fontSize: '11px', color: 'var(--text-secondary)' }} />
              <Bar
                yAxisId="count"
                dataKey="limpias"
                name="Comidas limpias"
                fill="var(--chart-4)"
                radius={[3, 3, 0, 0]}
                barSize={10}
              />
              <Bar
                yAxisId="count"
                dataKey="aguaL"
                name="Agua (L)"
                fill="var(--chart-6)"
                radius={[3, 3, 0, 0]}
                barSize={10}
              />
              <Line
                yAxisId="score"
                type="monotone"
                dataKey="punteo"
                name="Punteo"
                stroke="var(--chart-1)"
                strokeWidth={2}
                dot={false}
                connectNulls
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* 3. Mente vs. Hábitos */}
      <Card>
        <CardHeader
          title="Mente vs. Hábitos cumplidos"
          description="Minutos apilados de lectura y meditación junto a hábitos completados."
        />
        <div className="h-[250px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={dailyData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: 'var(--chart-axis)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                interval="preserveStartEnd"
              />
              <YAxis
                yAxisId="mins"
                tick={{ fill: 'var(--chart-axis)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                yAxisId="habits"
                orientation="right"
                tick={{ fill: 'var(--chart-axis)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Legend wrapperStyle={{ fontSize: '11px', color: 'var(--text-secondary)' }} />
              <Bar
                yAxisId="mins"
                stackId="mind"
                dataKey="lectura"
                name="Lectura (min)"
                fill="var(--chart-3)"
                barSize={12}
              />
              <Bar
                yAxisId="mins"
                stackId="mind"
                dataKey="meditacion"
                name="Meditación (min)"
                fill="var(--chart-6)"
                radius={[3, 3, 0, 0]}
                barSize={12}
              />
              <Line
                yAxisId="habits"
                type="monotone"
                dataKey="habitos"
                name="Hábitos hechos"
                stroke="var(--chart-2)"
                strokeWidth={2}
                dot={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* 4. Dinero semanal (BOB) y Regla 48 h */}
      <Card>
        <CardHeader
          title="Dinero semanal y Regla 48 h (12 sem)"
          description="Gastos, ingresos y ahorro evitado por semana en bolivianos (BOB)."
        />
        <div className="h-[250px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={weeklyMoney} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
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
                contentStyle={TOOLTIP_STYLE}
                formatter={(value) => `Bs ${Number(value ?? 0).toFixed(2)}`}
              />
              <Legend wrapperStyle={{ fontSize: '11px', color: 'var(--text-secondary)' }} />
              <Bar dataKey="gasto" name="Gasto (BOB)" fill="var(--chart-5)" radius={[3, 3, 0, 0]} />
              <Bar dataKey="ingreso" name="Ingreso (BOB)" fill="var(--cat-money-icon)" radius={[3, 3, 0, 0]} />
              <Bar dataKey="ahorro48" name="Ahorro 48 h" fill="var(--chart-2)" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}
