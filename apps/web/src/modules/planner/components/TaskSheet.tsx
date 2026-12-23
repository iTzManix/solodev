'use client';

import { useState, type FormEvent } from 'react';
import { CalendarPlus, Check, Plus, Trash2 } from 'lucide-react';
import {
  addChecklistItem,
  archiveTask,
  createTask,
  deleteChecklistItem,
  scheduleTaskAsBlock,
  toggleChecklistItem,
  updateTask,
} from '@/modules/planner/services/planner-service';
import type {
  BoardColumnRow,
  ChecklistItemRow,
  CycleGoalRow,
  LifeCategoryRow,
  TaskWithItems,
} from '@/modules/planner/types';
import { Button } from '@/shared/ui/Button';
import { Field, Input, Select } from '@/shared/ui/Input';
import { Sheet } from '@/shared/ui/Sheet';
import { useToast } from '@/shared/ui/Toast';
import { cn } from '@/shared/lib/cn';

function TaskForm({
  task,
  boardId,
  columns,
  defaultColumnId,
  defaultPosition,
  todayLocalDate,
  categories,
  cycleGoals,
  onSaved,
  onClose,
}: {
  task: TaskWithItems | null;
  boardId: string;
  columns: Array<Pick<BoardColumnRow, 'id' | 'name' | 'position' | 'is_done'>>;
  defaultColumnId: string;
  defaultPosition: number;
  todayLocalDate: string;
  categories: LifeCategoryRow[];
  cycleGoals: CycleGoalRow[];
  onSaved: () => Promise<void>;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const [title, setTitle] = useState(task?.title ?? '');
  const [columnId, setColumnId] = useState(task?.column_id ?? defaultColumnId);
  const [notesMd, setNotesMd] = useState(task?.notes_md ?? '');
  const [priority, setPriority] = useState(task?.priority ?? 2);
  const [categoryId, setCategoryId] = useState(task?.category_id ?? '');
  const [cycleGoalId, setCycleGoalId] = useState(task?.cycle_goal_id ?? '');
  const [plannedDate, setPlannedDate] = useState(task?.planned_date ?? '');
  const [estimateMin, setEstimateMin] = useState(task?.estimate_min ? String(task.estimate_min) : '');

  const [items, setItems] = useState<ChecklistItemRow[]>(task?.checklist_items ?? []);
  const [newItemText, setNewItemText] = useState('');

  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [schedDate, setSchedDate] = useState(task?.planned_date || todayLocalDate);
  const [schedStart, setSchedStart] = useState('09:00');
  const [schedEnd, setSchedEnd] = useState('10:00');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const trimmed = title.trim();
    if (!trimmed) {
      setError('El título es obligatorio.');
      return;
    }

    const parsedEstimate = estimateMin.trim() ? Number.parseInt(estimateMin, 10) : null;
    const targetCol = columns.find((c) => c.id === columnId);

    setSaving(true);
    const res = task
      ? await updateTask(task.id, {
          title: trimmed,
          column_id: columnId,
          notes_md: notesMd,
          priority,
          category_id: categoryId || null,
          cycle_goal_id: cycleGoalId || null,
          planned_date: plannedDate || null,
          estimate_min:
            parsedEstimate && parsedEstimate > 0 && parsedEstimate <= 1440 ? parsedEstimate : null,
          completed_at: targetCol?.is_done
            ? (task.completed_at ?? new Date().toISOString())
            : null,
        })
      : await createTask({
          board_id: boardId,
          column_id: columnId,
          title: trimmed,
          notes_md: notesMd,
          priority,
          category_id: categoryId || null,
          cycle_goal_id: cycleGoalId || null,
          planned_date: plannedDate || null,
          estimate_min:
            parsedEstimate && parsedEstimate > 0 && parsedEstimate <= 1440 ? parsedEstimate : null,
          position: defaultPosition,
          is_done: Boolean(targetCol?.is_done),
        });
    setSaving(false);

    if (res.error) {
      setError(res.error);
      toast(res.error, 'danger');
      return;
    }

    toast(task ? 'Tarea actualizada' : 'Tarea creada', 'success');
    await onSaved();
    onClose();
  };

  const handleAddChecklist = async () => {
    if (!task) return;
    const text = newItemText.trim();
    if (!text) return;
    const res = await addChecklistItem(task.id, text, items.length);
    if (res.data) {
      setItems((prev) => [...prev, res.data!]);
      setNewItemText('');
    }
  };

  const handleToggleChecklist = async (item: ChecklistItemRow) => {
    const nextDone = !item.done;
    setItems((prev) => prev.map((it) => (it.id === item.id ? { ...it, done: nextDone } : it)));
    const res = await toggleChecklistItem(item.id, nextDone);
    if (res.error) {
      setItems((prev) => prev.map((it) => (it.id === item.id ? { ...it, done: item.done } : it)));
    }
  };

  const handleDeleteChecklist = async (itemId: string) => {
    setItems((prev) => prev.filter((it) => it.id !== itemId));
    await deleteChecklistItem(itemId);
  };

  const handleScheduleTask = async () => {
    if (!task) return;
    setSaving(true);
    const res = await scheduleTaskAsBlock({
      taskId: task.id,
      title: title.trim() || task.title,
      categoryId: categoryId || null,
      localDate: schedDate,
      startTime: schedStart,
      endTime: schedEnd,
    });
    setSaving(false);
    if (res.error) {
      toast(res.error, 'danger');
      return;
    }
    toast('Tarea agendada en el horario', 'success');
    setScheduleOpen(false);
  };

  const handleDelete = async () => {
    if (!task) return;
    setSaving(true);
    const res = await archiveTask(task.id);
    setSaving(false);
    if (res.error) {
      toast(res.error, 'danger');
      return;
    }
    toast('Tarea archivada', 'success');
    await onSaved();
    onClose();
  };

  return (
    <div className="flex flex-col gap-5">
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <Field id="task-title" label="Título">
          <Input
            id="task-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ej. Terminar endpoint auth en Go"
            maxLength={200}
            required
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field id="task-col" label="Columna">
            <Select id="task-col" value={columnId} onChange={(e) => setColumnId(e.target.value)}>
              {columns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field id="task-priority" label="Prioridad">
            <Select
              id="task-priority"
              value={priority}
              onChange={(e) => setPriority(Number.parseInt(e.target.value, 10))}
            >
              <option value={1}>P1 — Crítica</option>
              <option value={2}>P2 — Alta</option>
              <option value={3}>P3 — Normal</option>
              <option value={4}>P4 — Baja</option>
            </Select>
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field id="task-planned" label="Fecha planificada">
            <div className="flex gap-1.5">
              <Input
                id="task-planned"
                type="date"
                value={plannedDate}
                onChange={(e) => setPlannedDate(e.target.value)}
                className="font-mono tabular-nums"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setPlannedDate(todayLocalDate)}
              >
                Hoy
              </Button>
            </div>
          </Field>

          <Field id="task-estimate" label="Estimado (min)">
            <Input
              id="task-estimate"
              type="number"
              min={1}
              max={1440}
              value={estimateMin}
              onChange={(e) => setEstimateMin(e.target.value)}
              placeholder="45"
              className="font-mono tabular-nums"
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field id="task-category" label="Categoría">
            <Select
              id="task-category"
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

          <Field id="task-goal" label="Meta de ciclo (opcional)">
            <Select
              id="task-goal"
              value={cycleGoalId}
              onChange={(e) => setCycleGoalId(e.target.value)}
            >
              <option value="">Ninguna</option>
              {cycleGoals.map((goal) => (
                <option key={goal.id} value={goal.id}>
                  {goal.title}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <Field id="task-notes" label="Notas">
          <textarea
            id="task-notes"
            rows={3}
            maxLength={10000}
            value={notesMd}
            onChange={(e) => setNotesMd(e.target.value)}
            className="w-full rounded-sm bg-surface-2 border border-border-default px-3 py-2 text-text-primary placeholder:text-text-muted focus:border-accent-focus focus:bg-surface-1 resize-none"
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
          {task ? 'Guardar tarea' : 'Crear tarea'}
        </Button>
      </form>

      {task ? (
        <>
          {/* Checklist */}
          <section className="pt-4 border-t border-border-subtle flex flex-col gap-2">
            <h3 className="text-[13px] font-semibold text-text-primary">
              Subtareas ({items.filter((i) => i.done).length}/{items.length})
            </h3>
            <div className="flex gap-2">
              <Input
                value={newItemText}
                onChange={(e) => setNewItemText(e.target.value)}
                placeholder="Añadir subtarea..."
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleAddChecklist();
                  }
                }}
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void handleAddChecklist()}
                icon={<Plus className="size-3.5" />}
              >
                Añadir
              </Button>
            </div>
            <ul className="flex flex-col gap-1">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center gap-2 rounded-xs bg-surface-2 px-2.5 py-1.5"
                >
                  <button
                    type="button"
                    onClick={() => void handleToggleChecklist(item)}
                    className={cn(
                      'size-4 rounded-xs border flex items-center justify-center cursor-pointer shrink-0',
                      item.done
                        ? 'border-status-success text-status-success'
                        : 'border-border-strong',
                    )}
                  >
                    {item.done ? <Check className="size-3" strokeWidth={2.5} /> : null}
                  </button>
                  <span
                    className={cn(
                      'flex-1 text-[13px]',
                      item.done ? 'text-text-muted line-through' : 'text-text-primary',
                    )}
                  >
                    {item.text}
                  </span>
                  <button
                    type="button"
                    aria-label="Eliminar subtarea"
                    onClick={() => void handleDeleteChecklist(item.id)}
                    className="text-text-muted hover:text-status-danger p-1 cursor-pointer"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          </section>

          {/* Time-blocking opcional */}
          <section className="pt-4 border-t border-border-subtle flex flex-col gap-2">
            {!scheduleOpen ? (
              <div className="flex flex-wrap gap-2 justify-between">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setScheduleOpen(true)}
                  icon={<CalendarPlus className="size-3.5" />}
                >
                  Agendar en horario
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  loading={saving}
                  onClick={() => void handleDelete()}
                  icon={<Trash2 className="size-3.5" />}
                >
                  Archivar
                </Button>
              </div>
            ) : (
              <div className="rounded-sm border border-border-default bg-surface-2 p-3 flex flex-col gap-3">
                <p className="text-[12px] font-medium text-text-primary">
                  Crear bloque vinculado (time-blocking opcional)
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <Input
                    type="date"
                    value={schedDate}
                    onChange={(e) => setSchedDate(e.target.value)}
                    className="font-mono text-[12px] col-span-3 sm:col-span-1"
                  />
                  <Input
                    type="time"
                    value={schedStart}
                    onChange={(e) => setSchedStart(e.target.value)}
                    className="font-mono text-[12px]"
                  />
                  <Input
                    type="time"
                    value={schedEnd}
                    onChange={(e) => setSchedEnd(e.target.value)}
                    className="font-mono text-[12px]"
                  />
                </div>
                <div className="flex gap-2 justify-end">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setScheduleOpen(false)}
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    loading={saving}
                    onClick={() => void handleScheduleTask()}
                  >
                    Agendar
                  </Button>
                </div>
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}

export function TaskSheet({
  open,
  onClose,
  task,
  boardId,
  columns,
  defaultColumnId,
  defaultPosition,
  todayLocalDate,
  categories,
  cycleGoals,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  task: TaskWithItems | null;
  boardId: string;
  columns: Array<Pick<BoardColumnRow, 'id' | 'name' | 'position' | 'is_done'>>;
  defaultColumnId: string;
  defaultPosition: number;
  todayLocalDate: string;
  categories: LifeCategoryRow[];
  cycleGoals: CycleGoalRow[];
  onSaved: () => Promise<void>;
}) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={task ? 'Editar tarea' : 'Nueva tarea'}
      description="Organiza tus tareas y agéndalas cuando necesites hora exacta"
    >
      <TaskForm
        key={task ? task.id : `new-${defaultColumnId}`}
        task={task}
        boardId={boardId}
        columns={columns}
        defaultColumnId={defaultColumnId}
        defaultPosition={defaultPosition}
        todayLocalDate={todayLocalDate}
        categories={categories}
        cycleGoals={cycleGoals}
        onSaved={onSaved}
        onClose={onClose}
      />
    </Sheet>
  );
}
