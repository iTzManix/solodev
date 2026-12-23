'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, Plus, Save, Trash2, Trophy } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import {
  computeWorkoutTotals,
  FEELING_LABELS,
  formatVolumeKg,
  MUSCLE_LABELS,
  WORKOUT_KIND_LABELS,
} from '@/modules/fitness/lib/calculations';
import { MUSCLE_GROUPS, WORKOUT_FEELINGS, WORKOUT_KINDS, workoutSessionDraftSchema } from '@/modules/fitness/schemas';
import { crossValidateWorkoutDraft } from '@/modules/fitness/lib/tile-merger';
import type {
  CrossValidationWarning,
  ExerciseRow,
  MuscleGroup,
  WorkoutExerciseDraft,
  WorkoutFeeling,
  WorkoutKind,
  WorkoutSessionDraft,
  WorkoutSetDraft,
  WorkoutSetType,
} from '@/modules/fitness/types';
import { Button, IconButton } from '@/shared/ui/Button';
import { Field, Input, Select, Textarea } from '@/shared/ui/Input';
import { Sheet } from '@/shared/ui/Sheet';

function nextSetType(current: WorkoutSetType): WorkoutSetType {
  const order: WorkoutSetType[] = ['normal', 'failure', 'warmup', 'dropset'];
  const idx = order.indexOf(current);
  return order[(idx + 1) % order.length] ?? 'normal';
}

function setTypeBadge(type: WorkoutSetType, setNumber: number): string {
  if (type === 'failure') return 'F';
  if (type === 'warmup') return 'W';
  if (type === 'dropset') return 'D';
  return String(setNumber);
}

export function WorkoutDraftSheet({
  open,
  onClose,
  initialDraft,
  initialWarnings = [],
  exercisesCatalog,
  saving,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  initialDraft: WorkoutSessionDraft | null;
  initialWarnings?: CrossValidationWarning[];
  exercisesCatalog: ExerciseRow[];
  saving: boolean;
  onSave: (draft: WorkoutSessionDraft) => Promise<void>;
}) {
  const [draft, setDraft] = useState<WorkoutSessionDraft | null>(initialDraft);
  const [durationMin, setDurationMin] = useState(
    initialDraft && initialDraft.duration_s > 0
      ? String(Math.round(initialDraft.duration_s / 60))
      : '',
  );
  const [newExerciseName, setNewExerciseName] = useState('');
  const [newExerciseMuscle, setNewExerciseMuscle] = useState<MuscleGroup>('chest');
  const [error, setError] = useState<string | null>(null);

  const computedTotals = useMemo(
    () => computeWorkoutTotals(draft?.exercises ?? []),
    [draft?.exercises],
  );

  const liveWarnings = useMemo(() => {
    if (!draft) return initialWarnings;
    if (draft.source === 'manual') return [];
    return crossValidateWorkoutDraft(draft);
  }, [draft, initialWarnings]);

  if (!open || !draft) return null;

  const isStrengthLike = draft.kind === 'strength_app' || draft.kind === 'calisthenics';

  const updateField = <K extends keyof WorkoutSessionDraft>(
    key: K,
    value: WorkoutSessionDraft[K],
  ) => {
    setDraft((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  const updateDetail = (key: string, value: unknown) => {
    setDraft((prev) =>
      prev ? { ...prev, details: { ...prev.details, [key]: value } } : prev,
    );
  };

  const addExercise = (nameRaw?: string, muscleRaw?: MuscleGroup) => {
    const cleanName = (nameRaw ?? newExerciseName).trim();
    if (!cleanName) return;
    const match = exercisesCatalog.find(
      (ex) => ex.name.toLowerCase() === cleanName.toLowerCase(),
    );
    const nextEx: WorkoutExerciseDraft = {
      exercise_id: match?.id ?? null,
      name: match?.name ?? cleanName,
      name_es: match?.name_es ?? '',
      muscle_primary: match?.muscle_primary ?? muscleRaw ?? newExerciseMuscle,
      equipment: match?.equipment ?? '',
      sets: [
        {
          set_number: 1,
          set_type: 'normal',
          weight_kg: 0,
          reps: 10,
          duration_s: null,
          distance_m: null,
          is_pr: false,
        },
      ],
    };
    setDraft((prev) => (prev ? { ...prev, exercises: [...prev.exercises, nextEx] } : prev));
    setNewExerciseName('');
  };

  const removeExercise = (exIdx: number) => {
    setDraft((prev) =>
      prev
        ? { ...prev, exercises: prev.exercises.filter((_, idx) => idx !== exIdx) }
        : prev,
    );
  };

  const addSet = (exIdx: number) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const exercises = prev.exercises.map((ex, idx) => {
        if (idx !== exIdx) return ex;
        const last = ex.sets[ex.sets.length - 1];
        const nextSet: WorkoutSetDraft = {
          set_number: ex.sets.length + 1,
          set_type: 'normal',
          weight_kg: last?.weight_kg ?? 0,
          reps: last?.reps ?? 10,
          duration_s: last?.duration_s ?? null,
          distance_m: last?.distance_m ?? null,
          is_pr: false,
        };
        return { ...ex, sets: [...ex.sets, nextSet] };
      });
      return { ...prev, exercises };
    });
  };

  const updateSet = (exIdx: number, setIdx: number, patch: Partial<WorkoutSetDraft>) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const exercises = prev.exercises.map((ex, i) => {
        if (i !== exIdx) return ex;
        const sets = ex.sets.map((s, j) => (j === setIdx ? { ...s, ...patch } : s));
        return { ...ex, sets };
      });
      return { ...prev, exercises };
    });
  };

  const removeSet = (exIdx: number, setIdx: number) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const exercises = prev.exercises.map((ex, i) => {
        if (i !== exIdx) return ex;
        const sets = ex.sets
          .filter((_, j) => j !== setIdx)
          .map((s, idx) => ({ ...s, set_number: idx + 1 }));
        return { ...ex, sets };
      });
      return { ...prev, exercises };
    });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const mins = durationMin.trim() ? Number.parseInt(durationMin, 10) : 0;
    const durationS = Number.isFinite(mins) && mins >= 0 ? mins * 60 : draft.duration_s;

    const payload: WorkoutSessionDraft = {
      ...draft,
      title: draft.title.trim(),
      duration_s: durationS,
      total_sets: draft.exercises.length > 0 ? computedTotals.totalSets : draft.total_sets ?? 0,
      total_volume_kg:
        draft.exercises.length > 0 ? computedTotals.totalVolumeKg : draft.total_volume_kg ?? 0,
      records_count:
        draft.exercises.length > 0 ? computedTotals.recordsCount : draft.records_count ?? 0,
    };

    const parsed = workoutSessionDraftSchema.safeParse(payload);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Revisa los datos de la sesión.');
      return;
    }

    await onSave(parsed.data);
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      size="lg"
      title={draft.id ? 'Editar sesión' : 'Registrar entrenamiento'}
      description={
        draft.source === 'screenshot_ai'
          ? 'Borrador extraído en memoria (imagen descartada). Revisa antes de guardar.'
          : draft.source === 'text_parse'
            ? 'Borrador interpretado desde texto. Revisa y ajusta si hace falta.'
            : 'Registro rápido con series individuales (1, 2, 3, F).'
      }
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {liveWarnings.length > 0 ? (
          <div className="rounded-sm border border-status-warning bg-status-warning-bg p-3 flex flex-col gap-1.5">
            {liveWarnings.map((w) => (
              <p key={w.code} className="text-[12px] text-status-warning flex items-start gap-2">
                <AlertTriangle className="size-4 shrink-0 mt-0.5" strokeWidth={1.75} />
                <span>{w.message}</span>
              </p>
            ))}
          </div>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field id="wk-kind" label="Tipo">
            <Select
              id="wk-kind"
              value={draft.kind}
              onChange={(e) => updateField('kind', e.target.value as WorkoutKind)}
            >
              {WORKOUT_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {WORKOUT_KIND_LABELS[kind]}
                </option>
              ))}
            </Select>
          </Field>

          <Field id="wk-date" label="Fecha local">
            <Input
              id="wk-date"
              type="date"
              value={draft.local_date}
              onChange={(e) => updateField('local_date', e.target.value)}
              className="font-mono tabular-nums"
              required
            />
          </Field>
        </div>

        <Field id="wk-title" label="Título">
          <Input
            id="wk-title"
            value={draft.title}
            onChange={(e) => updateField('title', e.target.value)}
            placeholder="Ej: Push, Torso A, Clase de Salsa, Sparring"
            maxLength={200}
            required
          />
        </Field>

        <div className="grid grid-cols-3 gap-3">
          <Field id="wk-dur" label="Minutos">
            <Input
              id="wk-dur"
              type="number"
              min={0}
              max={600}
              inputMode="numeric"
              value={durationMin}
              onChange={(e) => setDurationMin(e.target.value)}
              placeholder="60"
              className="font-mono tabular-nums"
            />
          </Field>

          <Field id="wk-rpe" label="RPE (1–10)">
            <Input
              id="wk-rpe"
              type="number"
              min={1}
              max={10}
              inputMode="numeric"
              value={draft.effort_rpe ?? ''}
              onChange={(e) => {
                const raw = e.target.value.trim();
                updateField('effort_rpe', raw === '' ? null : Math.max(1, Math.min(10, Number.parseInt(raw, 10) || 1)));
              }}
              placeholder="8"
              className="font-mono tabular-nums"
            />
          </Field>

          <Field id="wk-kcal" label="Kcal est.">
            <Input
              id="wk-kcal"
              type="number"
              min={0}
              max={10000}
              inputMode="numeric"
              value={draft.calories ?? ''}
              onChange={(e) => {
                const raw = e.target.value.trim();
                updateField('calories', raw === '' ? null : Math.max(0, Number.parseInt(raw, 10) || 0));
              }}
              placeholder="350"
              className="font-mono tabular-nums"
            />
          </Field>
        </div>

        {/* Feeling selector */}
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-text-primary">Sensación</span>
          <div className="grid grid-cols-5 gap-1.5">
            {WORKOUT_FEELINGS.map((feeling) => {
              const active = draft.feeling === feeling;
              return (
                <button
                  key={feeling}
                  type="button"
                  onClick={() => updateField('feeling', active ? null : (feeling as WorkoutFeeling))}
                  className={cn(
                    'min-h-[38px] rounded-sm border text-[12px] font-medium cursor-pointer transition-colors',
                    active
                      ? 'border-accent-focus bg-surface-3 text-text-primary'
                      : 'border-border-default bg-surface-2 text-text-secondary hover:text-text-primary',
                  )}
                >
                  {FEELING_LABELS[feeling]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Specific details for non-strength kinds */}
        {draft.kind === 'dance' ? (
          <div className="rounded-md border border-border-subtle bg-surface-2 p-3 flex flex-col gap-3">
            <p className="text-[12px] font-medium text-text-secondary">Detalles de baile</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field id="dance-style" label="Estilo">
                <Input
                  id="dance-style"
                  value={String(draft.details.style ?? '')}
                  onChange={(e) => updateDetail('style', e.target.value)}
                  placeholder="Salsa, Bachata, Hip Hop..."
                />
              </Field>
              <Field id="dance-academy" label="Academia / Lugar">
                <Input
                  id="dance-academy"
                  value={String(draft.details.academy ?? '')}
                  onChange={(e) => updateDetail('academy', e.target.value)}
                  placeholder="Nombre"
                />
              </Field>
            </div>
            <Field id="dance-focus" label="Pasos o enfoque">
              <Input
                id="dance-focus"
                value={String(draft.details.focus ?? '')}
                onChange={(e) => updateDetail('focus', e.target.value)}
                placeholder="Ej: Giros dobles y musicalidad"
              />
            </Field>
          </div>
        ) : null}

        {draft.kind === 'mma' ? (
          <div className="rounded-md border border-border-subtle bg-surface-2 p-3 flex flex-col gap-3">
            <p className="text-[12px] font-medium text-text-secondary">Detalles de MMA / combate</p>
            <div className="grid grid-cols-3 gap-2.5">
              <Field id="mma-disc" label="Disciplina" className="col-span-3 sm:col-span-1">
                <Input
                  id="mma-disc"
                  value={String(draft.details.discipline ?? '')}
                  onChange={(e) => updateDetail('discipline', e.target.value)}
                  placeholder="Muay Thai, BJJ..."
                />
              </Field>
              <Field id="mma-rounds" label="Rounds">
                <Input
                  id="mma-rounds"
                  type="number"
                  min={1}
                  max={50}
                  value={draft.details.rounds != null ? String(draft.details.rounds) : ''}
                  onChange={(e) =>
                    updateDetail(
                      'rounds',
                      e.target.value.trim() ? Number.parseInt(e.target.value, 10) : null,
                    )
                  }
                  className="font-mono tabular-nums"
                />
              </Field>
              <Field id="mma-min" label="Min/round">
                <Input
                  id="mma-min"
                  type="number"
                  step="0.5"
                  min={0.5}
                  max={30}
                  value={draft.details.round_min != null ? String(draft.details.round_min) : ''}
                  onChange={(e) =>
                    updateDetail(
                      'round_min',
                      e.target.value.trim() ? Number.parseFloat(e.target.value) : null,
                    )
                  }
                  className="font-mono tabular-nums"
                />
              </Field>
            </div>
            <label className="inline-flex items-center gap-2 text-[13px] text-text-primary cursor-pointer min-h-[36px]">
              <input
                type="checkbox"
                checked={Boolean(draft.details.sparring)}
                onChange={(e) => updateDetail('sparring', e.target.checked)}
                className="size-4 accent-[var(--accent-focus)]"
              />
              <span>Incluyó sparring</span>
            </label>
          </div>
        ) : null}

        {draft.kind === 'cardio' || draft.kind === 'walk' ? (
          <div className="rounded-md border border-border-subtle bg-surface-2 p-3 flex flex-col gap-3">
            <p className="text-[12px] font-medium text-text-secondary">Métricas de cardio / ruta</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <Field id="cardio-km" label="Distancia (km)">
                <Input
                  id="cardio-km"
                  type="number"
                  step="0.1"
                  min={0}
                  value={draft.details.distance_km != null ? String(draft.details.distance_km) : ''}
                  onChange={(e) =>
                    updateDetail(
                      'distance_km',
                      e.target.value.trim() ? Number.parseFloat(e.target.value) : null,
                    )
                  }
                  className="font-mono tabular-nums"
                />
              </Field>
              <Field id="cardio-hr" label="FC prom.">
                <Input
                  id="cardio-hr"
                  type="number"
                  min={30}
                  max={240}
                  value={draft.details.avg_hr != null ? String(draft.details.avg_hr) : ''}
                  onChange={(e) =>
                    updateDetail(
                      'avg_hr',
                      e.target.value.trim() ? Number.parseInt(e.target.value, 10) : null,
                    )
                  }
                  className="font-mono tabular-nums"
                />
              </Field>
              <Field id="cardio-route" label="Ruta" className="col-span-2 sm:col-span-1">
                <Input
                  id="cardio-route"
                  value={String(draft.details.route ?? '')}
                  onChange={(e) => updateDetail('route', e.target.value)}
                  placeholder="Opcional"
                />
              </Field>
            </div>
          </div>
        ) : null}

        {/* Exercises & Sets editor */}
        {isStrengthLike || draft.exercises.length > 0 ? (
          <div className="flex flex-col gap-3 pt-2 border-t border-border-subtle">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[13px] font-semibold text-text-primary">
                Ejercicios y series
              </h3>
              <span className="text-[12px] font-mono tabular-nums text-text-secondary">
                {computedTotals.totalSets} ser · {formatVolumeKg(computedTotals.totalVolumeKg)}
              </span>
            </div>

            {draft.exercises.map((ex, exIdx) => (
              <div
                key={`${ex.name}-${exIdx}`}
                className="rounded-md border border-border-default bg-surface-1 p-3 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <input
                      value={ex.name}
                      onChange={(e) => {
                        const value = e.target.value;
                        setDraft((prev) => {
                          if (!prev) return prev;
                          const exercises = prev.exercises.map((item, idx) =>
                            idx === exIdx ? { ...item, name: value } : item,
                          );
                          return { ...prev, exercises };
                        });
                      }}
                      aria-label="Nombre del ejercicio"
                      className="w-full bg-transparent text-[14px] font-medium text-text-primary focus:outline-none"
                    />
                    <span className="text-[11px] text-text-muted">
                      {MUSCLE_LABELS[ex.muscle_primary] ?? 'Otro'}
                    </span>
                  </div>
                  <IconButton
                    label="Quitar ejercicio"
                    onClick={() => removeExercise(exIdx)}
                  >
                    <Trash2 className="size-3.5" />
                  </IconButton>
                </div>

                <div className="grid grid-cols-[44px_1fr_1fr_36px_32px] gap-1.5 text-[11px] text-text-muted px-0.5">
                  <span>Set</span>
                  <span>kg</span>
                  <span>Reps</span>
                  <span className="text-center">PR</span>
                  <span />
                </div>

                {ex.sets.map((set, setIdx) => (
                  <div
                    key={setIdx}
                    className="grid grid-cols-[44px_1fr_1fr_36px_32px] gap-1.5 items-center"
                  >
                    <button
                      type="button"
                      title="Toca para alternar: normal → F (fallo) → W (calent.) → D (drop)"
                      onClick={() =>
                        updateSet(exIdx, setIdx, { set_type: nextSetType(set.set_type) })
                      }
                      className={cn(
                        'h-9 rounded-xs border text-[12px] font-mono font-semibold cursor-pointer',
                        set.set_type === 'failure'
                          ? 'border-status-failure-set text-status-failure-set bg-surface-2'
                          : set.set_type === 'warmup'
                            ? 'border-status-warning text-status-warning bg-surface-2'
                            : set.set_type === 'dropset'
                              ? 'border-accent-focus text-accent-focus bg-surface-2'
                              : 'border-border-default text-text-secondary bg-surface-2',
                      )}
                    >
                      {setTypeBadge(set.set_type, set.set_number)}
                    </button>

                    <Input
                      type="number"
                      step="0.5"
                      min={0}
                      max={2000}
                      inputMode="decimal"
                      aria-label="Peso en kg"
                      value={set.weight_kg ?? ''}
                      onChange={(e) =>
                        updateSet(exIdx, setIdx, {
                          weight_kg:
                            e.target.value.trim() === ''
                              ? null
                              : Number.parseFloat(e.target.value) || 0,
                        })
                      }
                      className="h-9 min-h-[36px] px-2 font-mono tabular-nums"
                    />

                    <Input
                      type="number"
                      min={0}
                      max={1000}
                      inputMode="numeric"
                      aria-label="Repeticiones"
                      value={set.reps ?? ''}
                      onChange={(e) =>
                        updateSet(exIdx, setIdx, {
                          reps:
                            e.target.value.trim() === ''
                              ? null
                              : Number.parseInt(e.target.value, 10) || 0,
                        })
                      }
                      className="h-9 min-h-[36px] px-2 font-mono tabular-nums"
                    />

                    <button
                      type="button"
                      aria-label="Marcar récord personal"
                      onClick={() => updateSet(exIdx, setIdx, { is_pr: !set.is_pr })}
                      className={cn(
                        'h-9 rounded-xs border inline-flex items-center justify-center cursor-pointer',
                        set.is_pr
                          ? 'border-status-warning text-status-warning bg-status-warning-bg'
                          : 'border-border-subtle text-text-muted hover:text-text-secondary',
                      )}
                    >
                      <Trophy className="size-3.5" strokeWidth={1.75} />
                    </button>

                    <button
                      type="button"
                      aria-label="Quitar serie"
                      onClick={() => removeSet(exIdx, setIdx)}
                      className="h-9 rounded-xs inline-flex items-center justify-center text-text-muted hover:text-status-danger cursor-pointer"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                ))}

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => addSet(exIdx)}
                  icon={<Plus className="size-3.5" />}
                  className="self-start"
                >
                  Añadir serie
                </Button>
              </div>
            ))}

            {/* Quick add exercise */}
            <div className="rounded-md border border-border-subtle bg-surface-2 p-3 flex flex-col gap-2">
              <div className="flex flex-col sm:flex-row gap-2">
                <Input
                  value={newExerciseName}
                  onChange={(e) => setNewExerciseName(e.target.value)}
                  list="solodev-exercises-catalog"
                  placeholder="Añadir ejercicio (ej. Incline Bench Press)..."
                  className="flex-1"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addExercise();
                    }
                  }}
                />
                <datalist id="solodev-exercises-catalog">
                  {exercisesCatalog.map((ex) => (
                    <option key={ex.id} value={ex.name} />
                  ))}
                </datalist>
                <Select
                  value={newExerciseMuscle}
                  onChange={(e) => setNewExerciseMuscle(e.target.value as MuscleGroup)}
                  className="sm:w-[160px]"
                  aria-label="Músculo principal"
                >
                  {MUSCLE_GROUPS.map((m) => (
                    <option key={m} value={m}>
                      {MUSCLE_LABELS[m]}
                    </option>
                  ))}
                </Select>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => addExercise()}
                disabled={!newExerciseName.trim()}
                icon={<Plus className="size-3.5" />}
                className="self-start"
              >
                Agregar ejercicio
              </Button>
            </div>
          </div>
        ) : null}

        <Field id="wk-notes" label="Notas">
          <Textarea
            id="wk-notes"
            value={draft.notes}
            onChange={(e) => updateField('notes', e.target.value)}
            placeholder="Sensaciones, molestias, ajustes para la próxima..."
            maxLength={10000}
          />
        </Field>

        {error ? (
          <p
            role="alert"
            className="rounded-sm border border-status-danger bg-status-danger-bg px-3 py-2 text-[13px] text-status-danger"
          >
            {error}
          </p>
        ) : null}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-border-subtle">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={saving}
            icon={<Save className="size-4" strokeWidth={1.75} />}
          >
            Guardar sesión
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
