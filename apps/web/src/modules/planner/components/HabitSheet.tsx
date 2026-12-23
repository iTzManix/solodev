'use client';

import { useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import { habitInputSchema } from '@/modules/planner/schemas';
import { createHabit, updateHabit } from '@/modules/planner/services/planner-service';
import type { HabitPolarity, HabitRow, LifeCategoryRow } from '@/modules/planner/types';
import { Button } from '@/shared/ui/Button';
import { Field, Input, Select } from '@/shared/ui/Input';
import { Sheet } from '@/shared/ui/Sheet';
import { useToast } from '@/shared/ui/Toast';
import { cn } from '@/shared/lib/cn';

const WEEKDAYS = [
  { value: 1, label: 'L' },
  { value: 2, label: 'M' },
  { value: 3, label: 'X' },
  { value: 4, label: 'J' },
  { value: 5, label: 'V' },
  { value: 6, label: 'S' },
  { value: 7, label: 'D' },
];

function HabitForm({
  editingHabit,
  defaultDate,
  defaultPolarity,
  categories,
  onSaved,
  onClose,
}: {
  editingHabit: HabitRow | null;
  defaultDate: string;
  defaultPolarity: HabitPolarity;
  categories: LifeCategoryRow[];
  onSaved: () => Promise<void>;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const [name, setName] = useState(editingHabit?.name ?? '');
  const [polarity, setPolarity] = useState<HabitPolarity>(editingHabit?.polarity ?? defaultPolarity);
  const [categoryId, setCategoryId] = useState(editingHabit?.category_id ?? '');
  const [kind, setKind] = useState<'check' | 'count' | 'duration'>(editingHabit?.kind ?? 'check');
  const [targetValue, setTargetValue] = useState(String(editingHabit?.target_value ?? 1));
  const [unit, setUnit] = useState(editingHabit?.unit ?? '');
  const [weekdays, setWeekdays] = useState<number[]>(
    editingHabit?.weekdays ?? [1, 2, 3, 4, 5, 6, 7],
  );
  const [pointsWeight, setPointsWeight] = useState(editingHabit?.points_weight ?? 3);
  const [startDate, setStartDate] = useState(editingHabit?.start_date ?? defaultDate);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleDay = (wd: number) => {
    setWeekdays((prev) =>
      prev.includes(wd) ? prev.filter((d) => d !== wd) : [...prev, wd].sort((a, b) => a - b),
    );
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const parsed = habitInputSchema.safeParse({
      name,
      category_id: categoryId || null,
      polarity,
      kind,
      target_value: Number.parseFloat(targetValue.replace(',', '.')) || 1,
      unit,
      weekdays,
      points_weight: pointsWeight,
      start_date: startDate,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Revisa los datos del hábito.');
      return;
    }

    setSaving(true);
    const res = editingHabit
      ? await updateHabit(editingHabit.id, parsed.data)
      : await createHabit(parsed.data);
    setSaving(false);

    if (res.error) {
      setError(res.error);
      toast(res.error, 'danger');
      return;
    }

    toast(editingHabit ? 'Hábito actualizado' : 'Hábito creado', 'success');
    await onSaved();
    onClose();
  };

  const handleArchive = async () => {
    if (!editingHabit) return;
    setSaving(true);
    const res = await updateHabit(editingHabit.id, { archived_at: new Date().toISOString() });
    setSaving(false);
    if (res.error) {
      toast(res.error, 'danger');
      return;
    }
    toast('Hábito archivado', 'success');
    await onSaved();
    onClose();
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <div className="grid grid-cols-2 rounded-sm border border-border-default bg-surface-2 p-0.5 gap-0.5">
        <button
          type="button"
          onClick={() => setPolarity('build')}
          className={cn(
            'min-h-[38px] rounded-xs text-[13px] font-medium cursor-pointer',
            polarity === 'build'
              ? 'bg-surface-1 text-text-primary border border-border-default'
              : 'text-text-secondary border border-transparent',
          )}
        >
          Construir
        </button>
        <button
          type="button"
          onClick={() => setPolarity('avoid')}
          className={cn(
            'min-h-[38px] rounded-xs text-[13px] font-medium cursor-pointer',
            polarity === 'avoid'
              ? 'bg-surface-1 text-text-primary border border-border-default'
              : 'text-text-secondary border border-transparent',
          )}
        >
          Eliminar (evitar)
        </button>
      </div>

      <Field id="habit-name" label="Nombre">
        <Input
          id="habit-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={polarity === 'build' ? 'Ej. Lectura 45 min' : 'Ej. 0 Shorts / TikTok'}
          maxLength={140}
          required
        />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field id="habit-category" label="Categoría">
          <Select
            id="habit-category"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
          >
            <option value="">Sin categoría</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>

        <Field id="habit-weight" label="Peso en punteo (1–5)">
          <Select
            id="habit-weight"
            value={pointsWeight}
            onChange={(e) => setPointsWeight(Number.parseInt(e.target.value, 10))}
          >
            <option value={1}>1 — Ligero</option>
            <option value={2}>2 — Medio</option>
            <option value={3}>3 — Normal</option>
            <option value={4}>4 — Alto</option>
            <option value={5}>5 — Clave</option>
          </Select>
        </Field>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <Field id="habit-kind" label="Tipo">
          <Select
            id="habit-kind"
            value={kind}
            onChange={(e) => setKind(e.target.value as 'check' | 'count' | 'duration')}
          >
            <option value="check">Check</option>
            <option value="count">Cantidad</option>
            <option value="duration">Duración</option>
          </Select>
        </Field>
        <Field id="habit-target" label="Meta">
          <Input
            id="habit-target"
            type="text"
            inputMode="decimal"
            value={targetValue}
            onChange={(e) => setTargetValue(e.target.value)}
            className="font-mono tabular-nums"
          />
        </Field>
        <Field id="habit-unit" label="Unidad">
          <Input
            id="habit-unit"
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            placeholder="L, min"
            maxLength={32}
          />
        </Field>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-[13px] font-medium text-text-primary">Días activos</span>
        <div className="grid grid-cols-7 gap-1">
          {WEEKDAYS.map((day) => {
            const active = weekdays.includes(day.value);
            return (
              <button
                key={day.value}
                type="button"
                onClick={() => toggleDay(day.value)}
                className={cn(
                  'min-h-[40px] rounded-xs border text-[12px] font-medium cursor-pointer',
                  active
                    ? 'border-accent-focus bg-surface-3 text-text-primary'
                    : 'border-border-default bg-surface-2 text-text-secondary',
                )}
              >
                {day.label}
              </button>
            );
          })}
        </div>
      </div>

      <Field id="habit-start" label="Fecha de inicio">
        <Input
          id="habit-start"
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          className="font-mono tabular-nums"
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

      <Button type="submit" variant="primary" loading={saving} className="w-full">
        {editingHabit ? 'Guardar cambios' : 'Crear hábito'}
      </Button>

      {editingHabit ? (
        <Button
          type="button"
          variant="danger"
          size="sm"
          loading={saving}
          onClick={() => void handleArchive()}
          icon={<Trash2 className="size-3.5" />}
          className="self-start"
        >
          Archivar hábito
        </Button>
      ) : null}
    </form>
  );
}

export function HabitSheet({
  open,
  onClose,
  editingHabit,
  defaultDate,
  defaultPolarity = 'build',
  categories,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  editingHabit: HabitRow | null;
  defaultDate: string;
  defaultPolarity?: HabitPolarity;
  categories: LifeCategoryRow[];
  onSaved: () => Promise<void>;
}) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={editingHabit ? 'Editar hábito' : 'Nuevo hábito'}
      description="Los hábitos de eliminación quedan en curso hasta el check-in nocturno"
    >
      <HabitForm
        key={editingHabit ? editingHabit.id : `new-${defaultPolarity}`}
        editingHabit={editingHabit}
        defaultDate={defaultDate}
        defaultPolarity={defaultPolarity}
        categories={categories}
        onSaved={onSaved}
        onClose={onClose}
      />
    </Sheet>
  );
}
