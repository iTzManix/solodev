'use client';

import { useState, type FormEvent } from 'react';
import { Check, SkipForward, Trash2 } from 'lucide-react';
import { getIsoWeekday } from '@/shared/lib/date';
import { scheduleBlockInputSchema } from '@/modules/planner/schemas';
import {
  archiveScheduleBlock,
  createScheduleBlock,
  moveScheduleBlockRpc,
  skipBlockForDay,
  toggleAgendaBlockCompletion,
  updateScheduleBlock,
} from '@/modules/planner/services/planner-service';
import { invalidateViewCache } from '@/shared/lib/view-cache';
import type { AgendaBlock, LifeCategoryRow, TaskRow } from '@/modules/planner/types';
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

function ScheduleBlockForm({
  editingBlock,
  defaultDate,
  defaultStart,
  defaultEnd,
  categories,
  openTasks,
  onSaved,
  onClose,
}: {
  editingBlock: AgendaBlock | null;
  defaultDate: string;
  defaultStart: string;
  defaultEnd: string;
  categories: LifeCategoryRow[];
  openTasks: Array<Pick<TaskRow, 'id' | 'title' | 'completed_at'>>;
  onSaved: () => Promise<void>;
  onClose: () => void;
}) {
  const { toast } = useToast();

  const [title, setTitle] = useState(editingBlock?.title ?? '');
  const [categoryId, setCategoryId] = useState<string>(
    editingBlock?.category_id ?? categories[0]?.id ?? '',
  );
  const [mode, setMode] = useState<'recurring' | 'single'>(
    editingBlock ? (editingBlock.is_recurring ? 'recurring' : 'single') : 'single',
  );
  const [weekdays, setWeekdays] = useState<number[]>(
    editingBlock?.weekdays && editingBlock.weekdays.length > 0
      ? editingBlock.weekdays
      : [1, 2, 3, 4, 5],
  );
  const [localDate, setLocalDate] = useState(editingBlock?.local_date ?? defaultDate);
  const [startTime, setStartTime] = useState(editingBlock?.start_time ?? defaultStart);
  const [endTime, setEndTime] = useState(editingBlock?.end_time ?? defaultEnd);
  const [crossesMidnight, setCrossesMidnight] = useState(editingBlock?.crosses_midnight ?? false);
  const [isKeyBlock, setIsKeyBlock] = useState(editingBlock?.is_key_block ?? false);
  const [taskId, setTaskId] = useState(editingBlock?.task_id ?? '');
  const [location, setLocation] = useState(editingBlock?.location ?? '');
  const [notes, setNotes] = useState(editingBlock?.notes ?? '');
  const [moveOnlyDate, setMoveOnlyDate] = useState(editingBlock?.local_date ?? defaultDate);

  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const toggleWeekday = (wd: number) => {
    setWeekdays((prev) =>
      prev.includes(wd) ? prev.filter((d) => d !== wd) : [...prev, wd].sort((a, b) => a - b),
    );
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const parsed = scheduleBlockInputSchema.safeParse({
      title,
      category_id: categoryId || null,
      mode,
      weekdays: mode === 'recurring' ? weekdays : [],
      local_date: mode === 'single' ? localDate : null,
      task_id: taskId || null,
      start_time: startTime,
      end_time: endTime,
      crosses_midnight: crossesMidnight,
      is_key_block: isKeyBlock,
      notes,
      location,
      is_flexible: true,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Revisa los datos del bloque.');
      return;
    }

    setSaving(true);
    const res = editingBlock
      ? await updateScheduleBlock(editingBlock.block_id, parsed.data)
      : await createScheduleBlock(parsed.data);
    setSaving(false);

    if (res.error) {
      setFormError(res.error);
      toast(res.error, 'danger');
      return;
    }

    invalidateViewCache('planner:agenda:');
    invalidateViewCache('hoy:');
    toast(editingBlock ? 'Bloque actualizado' : 'Bloque creado', 'success');
    await onSaved();
    onClose();
  };

  const handleMoveOccurrence = async () => {
    if (!editingBlock || !moveOnlyDate) return;
    if (!crossesMidnight && endTime <= startTime) {
      setFormError('La hora de fin debe ser posterior a la de inicio para mover solo esta vez.');
      return;
    }
    setFormError(null);
    setSaving(true);
    const res = await moveScheduleBlockRpc({
      block_id: editingBlock.block_id,
      scope: 'day',
      local_date: editingBlock.original_date,
      new_weekday: getIsoWeekday(moveOnlyDate),
      new_start: startTime,
      new_end: endTime,
      new_date: moveOnlyDate,
    });
    setSaving(false);
    if (res.error) {
      setFormError(res.error);
      toast(res.error, 'danger');
      return;
    }
    invalidateViewCache('planner:agenda:');
    invalidateViewCache('hoy:');
    toast('Ocurrencia movida solo para ese día', 'success');
    await onSaved();
    onClose();
  };

  const handleSkipToday = async () => {
    if (!editingBlock) return;
    setSaving(true);
    const res = await skipBlockForDay(editingBlock.block_id, editingBlock.original_date);
    setSaving(false);
    if (res.error) {
      toast(res.error, 'danger');
      return;
    }
    toast('Bloque omitido para este día', 'success');
    await onSaved();
    onClose();
  };

  const handleToggleDone = async () => {
    if (!editingBlock) return;
    setSaving(true);
    const res = await toggleAgendaBlockCompletion(editingBlock, !editingBlock.completed_at);
    setSaving(false);
    if (res.error) {
      toast(res.error, 'danger');
      return;
    }
    toast(!editingBlock.completed_at ? 'Bloque completado' : 'Bloque reabierto', 'success');
    await onSaved();
    onClose();
  };

  const handleDelete = async () => {
    if (!editingBlock) return;
    setSaving(true);
    const res = await archiveScheduleBlock(editingBlock.block_id);
    setSaving(false);
    if (res.error) {
      toast(res.error, 'danger');
      return;
    }
    toast('Bloque eliminado', 'success');
    await onSaved();
    onClose();
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <Field id="block-title" label="Título">
        <Input
          id="block-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ej. Deep Work #1: Go + Startup"
          maxLength={200}
          required
        />
      </Field>

      <Field id="block-category" label="Categoría">
        <Select
          id="block-category"
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
        >
          <option value="">Sin categoría</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.name}
            </option>
          ))}
        </Select>
      </Field>

      <div className="grid grid-cols-2 rounded-sm border border-border-default bg-surface-2 p-0.5 gap-0.5">
        <button
          type="button"
          onClick={() => setMode('single')}
          className={cn(
            'min-h-[36px] rounded-xs text-[13px] font-medium cursor-pointer',
            mode === 'single'
              ? 'bg-surface-1 text-text-primary border border-border-default'
              : 'text-text-secondary border border-transparent',
          )}
        >
          Solo una fecha
        </button>
        <button
          type="button"
          onClick={() => setMode('recurring')}
          className={cn(
            'min-h-[36px] rounded-xs text-[13px] font-medium cursor-pointer',
            mode === 'recurring'
              ? 'bg-surface-1 text-text-primary border border-border-default'
              : 'text-text-secondary border border-transparent',
          )}
        >
          Rutina semanal
        </button>
      </div>

      {mode === 'single' ? (
        <Field id="block-date" label="Fecha">
          <Input
            id="block-date"
            type="date"
            value={localDate}
            onChange={(e) => setLocalDate(e.target.value)}
            className="font-mono tabular-nums"
          />
        </Field>
      ) : (
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-text-primary">Días de la semana</span>
          <div className="grid grid-cols-7 gap-1">
            {WEEKDAYS.map((day) => {
              const active = weekdays.includes(day.value);
              return (
                <button
                  key={day.value}
                  type="button"
                  onClick={() => toggleWeekday(day.value)}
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
      )}

      <div className="grid grid-cols-2 gap-3">
        <Field id="block-start" label="Inicio (exacto)">
          <Input
            id="block-start"
            type="time"
            step={60}
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            className="font-mono tabular-nums"
          />
        </Field>
        <Field id="block-end" label="Fin (exacto)">
          <Input
            id="block-end"
            type="time"
            step={60}
            value={endTime}
            onChange={(e) => setEndTime(e.target.value)}
            className="font-mono tabular-nums"
          />
        </Field>
      </div>

      <div className="flex flex-col gap-2">
        <label className="inline-flex items-center gap-2 text-[13px] text-text-primary cursor-pointer">
          <input
            type="checkbox"
            checked={isKeyBlock}
            onChange={(e) => setIsKeyBlock(e.target.checked)}
            className="size-4 accent-[var(--accent-focus)]"
          />
          <span>Bloque clave (suma al punteo diario 0–100)</span>
        </label>
        <label className="inline-flex items-center gap-2 text-[13px] text-text-secondary cursor-pointer">
          <input
            type="checkbox"
            checked={crossesMidnight}
            onChange={(e) => setCrossesMidnight(e.target.checked)}
            className="size-4 accent-[var(--accent-focus)]"
          />
          <span>Cruza medianoche (ej. Sueño 22:00 – 05:30)</span>
        </label>
      </div>

      <Field id="block-task" label="Tarea vinculada (opcional)">
        <Select id="block-task" value={taskId} onChange={(e) => setTaskId(e.target.value)}>
          <option value="">Ninguna</option>
          {openTasks.map((task) => (
            <option key={task.id} value={task.id}>
              {task.title}
            </option>
          ))}
        </Select>
      </Field>

      <Field id="block-location" label="Lugar (opcional)">
        <Input
          id="block-location"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          placeholder="Casa, Gym, Academia..."
          maxLength={200}
        />
      </Field>

      <Field id="block-notes" label="Notas (opcional)">
        <textarea
          id="block-notes"
          rows={2}
          maxLength={10000}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="w-full rounded-sm bg-surface-2 border border-border-default px-3 py-2 text-text-primary placeholder:text-text-muted focus:border-accent-focus focus:bg-surface-1 resize-none"
        />
      </Field>

      {formError ? (
        <p
          role="alert"
          className="rounded-sm border border-status-danger bg-status-danger-bg px-3 py-2 text-[13px] text-status-danger"
        >
          {formError}
        </p>
      ) : null}

      <Button type="submit" variant="primary" loading={saving} className="w-full">
        {editingBlock ? 'Guardar cambios' : 'Crear bloque'}
      </Button>

      {editingBlock ? (
        <div className="pt-3 border-t border-border-subtle flex flex-col gap-3">
          {editingBlock.is_recurring ? (
            <div className="rounded-sm border border-border-subtle bg-surface-2 p-3 flex flex-col gap-2">
              <span className="text-[12px] font-medium text-text-primary">
                Mover solo esta ocurrencia a otro día
              </span>
              <div className="flex items-center gap-2">
                <Input
                  aria-label="Nueva fecha para esta ocurrencia"
                  type="date"
                  value={moveOnlyDate}
                  onChange={(e) => setMoveOnlyDate(e.target.value)}
                  className="font-mono tabular-nums flex-1"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={saving}
                  onClick={() => void handleMoveOccurrence()}
                >
                  Mover solo esta vez
                </Button>
              </div>
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={saving}
              onClick={() => void handleToggleDone()}
              icon={<Check className="size-3.5" />}
            >
              {editingBlock.completed_at ? 'Reabrir' : 'Marcar hecho'}
            </Button>
            {editingBlock.is_recurring ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={saving}
                onClick={() => void handleSkipToday()}
                icon={<SkipForward className="size-3.5" />}
              >
                Omitir este día
              </Button>
            ) : null}
            <Button
              type="button"
              variant="danger"
              size="sm"
              loading={saving}
              onClick={() => void handleDelete()}
              icon={<Trash2 className="size-3.5" />}
            >
              Eliminar {editingBlock.is_recurring ? 'serie' : ''}
            </Button>
          </div>
        </div>
      ) : null}
    </form>
  );
}

export function ScheduleBlockSheet({
  open,
  onClose,
  editingBlock,
  defaultDate,
  defaultStart = '09:00',
  defaultEnd = '10:00',
  categories,
  openTasks,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  editingBlock: AgendaBlock | null;
  defaultDate: string;
  defaultStart?: string;
  defaultEnd?: string;
  categories: LifeCategoryRow[];
  openTasks: Array<Pick<TaskRow, 'id' | 'title' | 'completed_at'>>;
  onSaved: () => Promise<void>;
}) {
  const formKey = editingBlock
    ? `${editingBlock.block_id}-${editingBlock.original_date}-${editingBlock.start_time}-${editingBlock.end_time}`
    : `new-${defaultDate}-${defaultStart}-${defaultEnd}`;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={editingBlock ? 'Editar bloque' : 'Nuevo bloque horario'}
      description="Precisión al minuto (cualquier hora y duración)"
    >
      <ScheduleBlockForm
        key={formKey}
        editingBlock={editingBlock}
        defaultDate={defaultDate}
        defaultStart={defaultStart}
        defaultEnd={defaultEnd}
        categories={categories}
        openTasks={openTasks}
        onSaved={onSaved}
        onClose={onClose}
      />
    </Sheet>
  );
}
