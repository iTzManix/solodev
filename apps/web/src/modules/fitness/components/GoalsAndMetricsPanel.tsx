'use client';

import { useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { GOAL_METRIC_LABELS } from '@/modules/fitness/lib/calculations';
import {
  bodyMetricInputSchema,
  FITNESS_GOAL_METRICS,
  fitnessGoalInputSchema,
} from '@/modules/fitness/schemas';
import {
  archiveFitnessGoal,
  deleteBodyMetric,
  upsertBodyMetric,
  upsertFitnessGoal,
} from '@/modules/fitness/services/fitness-service';
import type {
  BodyMetricRow,
  ExerciseRow,
  FitnessGoalMetric,
  FitnessGoalRow,
} from '@/modules/fitness/types';
import { Button, IconButton } from '@/shared/ui/Button';
import { Card, CardHeader } from '@/shared/ui/Card';
import { Field, Input, Select } from '@/shared/ui/Input';
import { useToast } from '@/shared/ui/Toast';

export function GoalsAndMetricsPanel({
  localDate,
  goals,
  metrics,
  exercises,
  onChanged,
}: {
  localDate: string;
  goals: FitnessGoalRow[];
  metrics: BodyMetricRow[];
  exercises: ExerciseRow[];
  onChanged: () => Promise<void>;
}) {
  const { toast } = useToast();

  // Goal form
  const [goalTitle, setGoalTitle] = useState('');
  const [goalMetric, setGoalMetric] = useState<FitnessGoalMetric>('sessions_per_week');
  const [goalTarget, setGoalTarget] = useState('5');
  const [goalExerciseId, setGoalExerciseId] = useState('');
  const [savingGoal, setSavingGoal] = useState(false);

  // Body metric form
  const [metricDate, setMetricDate] = useState(localDate);
  const [weightKg, setWeightKg] = useState('');
  const [waistCm, setWaistCm] = useState('');
  const [bodyFat, setBodyFat] = useState('');
  const [metricNote, setMetricNote] = useState('');
  const [savingMetric, setSavingMetric] = useState(false);

  const handleSaveGoal = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const targetNum = Number.parseFloat(goalTarget.replace(',', '.'));
    const parsed = fitnessGoalInputSchema.safeParse({
      title: goalTitle,
      metric: goalMetric,
      exercise_id: goalMetric === 'exercise_1rm' && goalExerciseId ? goalExerciseId : null,
      target_value: targetNum,
      is_active: true,
    });
    if (!parsed.success) {
      toast(parsed.error.issues[0]?.message ?? 'Revisa los datos de la meta.', 'danger');
      return;
    }

    setSavingGoal(true);
    const res = await upsertFitnessGoal(parsed.data);
    setSavingGoal(false);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    setGoalTitle('');
    toast('Meta guardada', 'success');
    await onChanged();
  };

  const handleDeleteGoal = async (id: string) => {
    const res = await archiveFitnessGoal(id);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    toast('Meta eliminada', 'success');
    await onChanged();
  };

  const handleSaveMetric = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parseOpt = (raw: string) => {
      const clean = raw.trim().replace(',', '.');
      return clean === '' ? null : Number.parseFloat(clean);
    };

    const parsed = bodyMetricInputSchema.safeParse({
      local_date: metricDate,
      weight_kg: parseOpt(weightKg),
      waist_cm: parseOpt(waistCm),
      body_fat_pct: parseOpt(bodyFat),
      note: metricNote,
    });

    if (!parsed.success) {
      toast(parsed.error.issues[0]?.message ?? 'Revisa las medidas ingresadas.', 'danger');
      return;
    }

    setSavingMetric(true);
    const res = await upsertBodyMetric({
      local_date: parsed.data.local_date,
      weight_kg: parsed.data.weight_kg ?? null,
      waist_cm: parsed.data.waist_cm ?? null,
      body_fat_pct: parsed.data.body_fat_pct ?? null,
      note: parsed.data.note,
    });
    setSavingMetric(false);

    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }

    setWeightKg('');
    setWaistCm('');
    setBodyFat('');
    setMetricNote('');
    toast('Medida corporal guardada', 'success');
    await onChanged();
  };

  const handleDeleteMetric = async (id: string) => {
    const res = await deleteBodyMetric(id);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    toast('Medida eliminada', 'success');
    await onChanged();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* Metas fitness */}
      <Card>
        <CardHeader
          title="Metas de entrenamiento"
          description="La meta de sesiones por semana alimenta tu racha semanal."
        />

        <form onSubmit={handleSaveGoal} className="flex flex-col gap-3 mb-4 pb-4 border-b border-border-subtle">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field id="goal-metric" label="Métrica">
              <Select
                id="goal-metric"
                value={goalMetric}
                onChange={(e) => setGoalMetric(e.target.value as FitnessGoalMetric)}
              >
                {FITNESS_GOAL_METRICS.map((m) => (
                  <option key={m} value={m}>
                    {GOAL_METRIC_LABELS[m]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field id="goal-target" label="Objetivo">
              <Input
                id="goal-target"
                type="number"
                step="0.5"
                min={0.5}
                value={goalTarget}
                onChange={(e) => setGoalTarget(e.target.value)}
                className="font-mono tabular-nums"
                required
              />
            </Field>
          </div>

          {goalMetric === 'exercise_1rm' && exercises.length > 0 ? (
            <Field id="goal-exercise" label="Ejercicio">
              <Select
                id="goal-exercise"
                value={goalExerciseId}
                onChange={(e) => setGoalExerciseId(e.target.value)}
              >
                <option value="">Selecciona ejercicio…</option>
                {exercises.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}

          <div className="flex flex-col sm:flex-row gap-2">
            <Input
              value={goalTitle}
              onChange={(e) => setGoalTitle(e.target.value)}
              placeholder="Etiqueta opcional (ej. Constancia 60d)"
              maxLength={140}
              className="flex-1"
            />
            <Button
              type="submit"
              variant="secondary"
              loading={savingGoal}
              icon={<Plus className="size-3.5" />}
            >
              Guardar meta
            </Button>
          </div>
        </form>

        {goals.length === 0 ? (
          <p className="text-[13px] text-text-secondary">
            Sin metas personalizadas. Se usa 5 sesiones/semana por defecto.
          </p>
        ) : (
          <ul className="divide-y divide-border-subtle">
            {goals.map((g) => (
              <li key={g.id} className="flex items-center justify-between gap-2 py-2">
                <button
                  type="button"
                  onClick={() => {
                    setGoalTitle(g.title || '');
                    setGoalMetric(g.metric);
                    setGoalTarget(String(Number(g.target_value)));
                    setGoalExerciseId(g.exercise_id ?? '');
                    toast('Meta cargada para editar', 'neutral');
                  }}
                  className="min-w-0 flex-1 text-left px-2 -mx-2 py-1 rounded-sm hover:bg-surface-2 cursor-pointer"
                >
                  <p className="text-[13px] font-medium text-text-primary truncate">
                    {g.title || GOAL_METRIC_LABELS[g.metric]}
                  </p>
                  <p className="text-[12px] text-text-muted font-mono tabular-nums">
                    {GOAL_METRIC_LABELS[g.metric]}: {Number(g.target_value)}
                  </p>
                </button>
                <IconButton label="Eliminar meta" onClick={() => void handleDeleteGoal(g.id)}>
                  <Trash2 className="size-3.5" />
                </IconButton>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Medidas corporales */}
      <Card>
        <CardHeader
          title="Medidas corporales"
          description="Compartidas con Nutrición (F6) para seguimiento de composición."
        />

        <form onSubmit={handleSaveMetric} className="flex flex-col gap-3 mb-4 pb-4 border-b border-border-subtle">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <Field id="bm-date" label="Fecha" className="col-span-2 sm:col-span-2">
              <Input
                id="bm-date"
                type="date"
                value={metricDate}
                onChange={(e) => setMetricDate(e.target.value)}
                className="font-mono tabular-nums"
                required
              />
            </Field>
            <Field id="bm-weight" label="Peso (kg)">
              <Input
                id="bm-weight"
                type="number"
                step="0.1"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                placeholder="72.5"
                className="font-mono tabular-nums"
              />
            </Field>
            <Field id="bm-waist" label="Cintura (cm)">
              <Input
                id="bm-waist"
                type="number"
                step="0.1"
                value={waistCm}
                onChange={(e) => setWaistCm(e.target.value)}
                placeholder="80"
                className="font-mono tabular-nums"
              />
            </Field>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <Input
              type="number"
              step="0.1"
              value={bodyFat}
              onChange={(e) => setBodyFat(e.target.value)}
              placeholder="% grasa (opc.)"
              className="sm:w-[130px] font-mono tabular-nums"
            />
            <Input
              value={metricNote}
              onChange={(e) => setMetricNote(e.target.value)}
              placeholder="Nota opcional (ayunas, post-entreno)"
              className="flex-1"
            />
            <Button
              type="submit"
              variant="secondary"
              loading={savingMetric}
              icon={<Plus className="size-3.5" />}
            >
              Guardar
            </Button>
          </div>
        </form>

        {metrics.length === 0 ? (
          <p className="text-[13px] text-text-secondary">
            Aún no registraste peso ni medidas corporales.
          </p>
        ) : (
          <ul className="divide-y divide-border-subtle">
            {metrics.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-2 py-2 text-[13px]">
                <button
                  type="button"
                  onClick={() => {
                    setMetricDate(m.local_date);
                    setWeightKg(m.weight_kg != null ? String(Number(m.weight_kg)) : '');
                    setWaistCm(m.waist_cm != null ? String(Number(m.waist_cm)) : '');
                    setBodyFat(m.body_fat_pct != null ? String(Number(m.body_fat_pct)) : '');
                    setMetricNote(m.note || '');
                    toast(`Editando medida del ${m.local_date}`, 'neutral');
                  }}
                  className="min-w-0 flex-1 text-left px-2 -mx-2 py-1 rounded-sm hover:bg-surface-2 cursor-pointer"
                >
                  <p className="font-mono tabular-nums text-text-primary">
                    {m.local_date}
                    {m.weight_kg != null ? ` · ${Number(m.weight_kg)} kg` : ''}
                    {m.waist_cm != null ? ` · ${Number(m.waist_cm)} cm` : ''}
                    {m.body_fat_pct != null ? ` · ${Number(m.body_fat_pct)}%` : ''}
                  </p>
                  {m.note ? <p className="text-[12px] text-text-muted truncate">{m.note}</p> : null}
                </button>
                <IconButton label="Eliminar medida" onClick={() => void handleDeleteMetric(m.id)}>
                  <Trash2 className="size-3.5" />
                </IconButton>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
