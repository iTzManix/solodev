'use client';

import { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatShortWeekdayDay } from '@/shared/lib/date';
import { getMuscleLabel } from '@/modules/fitness/lib/calculations';
import { fetchExerciseProgression } from '@/modules/fitness/services/fitness-service';
import type {
  ExerciseProgressionPoint,
  ExerciseRow,
  FitnessSummaryPayload,
} from '@/modules/fitness/types';
import { Card, CardHeader } from '@/shared/ui/Card';
import { Select } from '@/shared/ui/Input';
import { Skeleton } from '@/shared/ui/Skeleton';

export function FitnessChartsPanel({
  summary,
  exercises,
}: {
  summary: FitnessSummaryPayload;
  exercises: ExerciseRow[];
}) {
  const [selectedExerciseId, setSelectedExerciseId] = useState<string>(exercises[0]?.id ?? '');
  const [progression, setProgression] = useState<ExerciseProgressionPoint[]>([]);
  const [loadingProg, setLoadingProg] = useState(false);

  const effectiveExerciseId =
    selectedExerciseId && exercises.some((e) => e.id === selectedExerciseId)
      ? selectedExerciseId
      : (exercises[0]?.id ?? '');

  useEffect(() => {
    if (!effectiveExerciseId) return;
    let active = true;
    const load = async () => {
      setLoadingProg(true);
      const res = await fetchExerciseProgression(effectiveExerciseId, 24);
      if (!active) return;
      setProgression(res.ok ? res.data : []);
      setLoadingProg(false);
    };
    void load();
    return () => {
      active = false;
    };
  }, [effectiveExerciseId]);

  const weeklyData = summary.weekly_volume.map((w) => ({
    label: formatShortWeekdayDay(w.week_start).replace(/^\S+\s/, ''),
    volume_kg: Number(w.volume_kg),
    sessions: w.sessions_count,
  }));

  const progData = progression.map((p) => ({
    label: p.local_date.slice(5),
    e1rm: Number(p.best_e1rm_kg),
    maxWeight: Number(p.max_weight_kg),
  }));

  const muscleEntries = Object.entries(summary.muscle_load_30d ?? {})
    .filter(([, pct]) => Number(pct) > 0)
    .sort((a, b) => Number(b[1]) - Number(a[1]));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* Volumen semanal */}
      <Card>
        <CardHeader
          title="Volumen semanal (12 semanas)"
          description="Suma de kg × reps en series efectivas."
        />
        <div className="h-[240px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={weeklyData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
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
              />
              <Area
                type="monotone"
                dataKey="volume_kg"
                name="Volumen (kg)"
                stroke="var(--cat-fitness-icon)"
                fill="var(--cat-fitness-bg)"
                strokeWidth={2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Progresión por ejercicio */}
      <Card>
        <CardHeader
          title="Progresión por ejercicio"
          description="1RM estimado (Epley) y peso máximo."
          action={
            exercises.length > 0 ? (
              <Select
                aria-label="Seleccionar ejercicio"
                value={effectiveExerciseId}
                onChange={(e) => setSelectedExerciseId(e.target.value)}
                className="w-[180px] min-h-[34px]"
              >
                {exercises.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name}
                  </option>
                ))}
              </Select>
            ) : null
          }
        />

        {exercises.length === 0 ? (
          <p className="text-[13px] text-text-secondary py-12 text-center">
            Registra sesiones de fuerza para ver tu progresión de 1RM.
          </p>
        ) : loadingProg ? (
          <Skeleton variant="chart" className="h-[240px]" />
        ) : progData.length === 0 ? (
          <p className="text-[13px] text-text-secondary py-12 text-center">
            Aún no hay series registradas para este ejercicio.
          </p>
        ) : (
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={progData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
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
                />
                <Line
                  type="monotone"
                  dataKey="e1rm"
                  name="1RM est. (kg)"
                  stroke="var(--chart-1)"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="maxWeight"
                  name="Peso máx. (kg)"
                  stroke="var(--chart-2)"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      {/* Mapa de carga muscular (30 días) */}
      <Card className="lg:col-span-2">
        <CardHeader
          title="Mapa de carga muscular (últimos 30 días)"
          description="Distribución porcentual ponderada por volumen de series."
        />
        {muscleEntries.length === 0 ? (
          <p className="text-[13px] text-text-secondary py-4">
            Aún no hay sesiones con mapa de carga muscular en los últimos 30 días.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2.5">
            {muscleEntries.map(([muscle, pct], idx) => {
              const colorVar = `var(--chart-${(idx % 6) + 1})`;
              const value = Number(pct);
              return (
                <div
                  key={muscle}
                  className="grid grid-cols-[130px_1fr_44px] items-center gap-3 text-[13px]"
                >
                  <span className="text-text-primary truncate">{getMuscleLabel(muscle)}</span>
                  <div className="h-2.5 rounded-full bg-surface-2 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(100, Math.max(2, value))}%`,
                        backgroundColor: colorVar,
                      }}
                    />
                  </div>
                  <span className="font-mono tabular-nums text-right text-text-secondary">
                    {value.toFixed(0)}%
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
