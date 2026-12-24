'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { CheckSquare, GripVertical, Plus } from 'lucide-react';
import { computeFractionalPosition } from '@/modules/planner/lib/fractional-index';
import { getCachedView, invalidateViewCache, setCachedView } from '@/shared/lib/view-cache';
import {
  createBoard,
  ensureDefaultBoards,
  fetchBoardTasks,
  fetchCyclesWithGoals,
  updateTask,
} from '@/modules/planner/services/planner-service';
import type {
  BoardColumnRow,
  BoardWithColumns,
  CycleGoalRow,
  LifeCategoryRow,
  TaskWithItems,
} from '@/modules/planner/types';
import { Button } from '@/shared/ui/Button';
import { Input, Select } from '@/shared/ui/Input';
import { Skeleton } from '@/shared/ui/Skeleton';
import { useToast } from '@/shared/ui/Toast';
import { cn } from '@/shared/lib/cn';
import { TaskSheet } from '@/modules/planner/components/TaskSheet';

const PRIORITY_META: Record<number, { label: string; colorVar: string }> = {
  1: { label: 'P1', colorVar: '--status-danger' },
  2: { label: 'P2', colorVar: '--status-warning' },
  3: { label: 'P3', colorVar: '--cat-deep_work-icon' },
  4: { label: 'P4', colorVar: '--text-muted' },
};

function TaskCardContent({
  task,
  categoryMap,
  onOpen,
  dragHandleProps,
}: {
  task: TaskWithItems;
  categoryMap: Map<string, LifeCategoryRow>;
  onOpen?: () => void;
  dragHandleProps?: React.HTMLAttributes<HTMLButtonElement>;
}) {
  const cat = task.category_id ? categoryMap.get(task.category_id) : undefined;
  const prio = PRIORITY_META[task.priority] ?? PRIORITY_META[2];
  const doneSub = task.checklist_items.filter((i) => i.done).length;
  const totalSub = task.checklist_items.length;

  return (
    <div className="rounded-sm border border-border-default bg-surface-1 hover:border-border-strong p-3 flex flex-col gap-2">
      <div className="flex items-start gap-1.5">
        {dragHandleProps ? (
          <button
            type="button"
            aria-label={`Arrastrar ${task.title}`}
            className="text-text-muted hover:text-text-primary cursor-grab active:cursor-grabbing mt-0.5 -ml-1 p-0.5 touch-none shrink-0"
            {...dragHandleProps}
          >
            <GripVertical className="size-3.5" />
          </button>
        ) : null}
        <button
          type="button"
          onClick={onOpen}
          className={cn(
            'flex-1 text-left text-[13px] font-medium leading-snug cursor-pointer',
            task.completed_at ? 'text-text-muted line-through' : 'text-text-primary',
          )}
        >
          {task.title}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        <span
          className="font-mono font-medium px-1.5 py-0.5 rounded-xs border border-border-subtle bg-surface-2"
          style={{ color: `var(${prio?.colorVar ?? '--text-muted'})` }}
        >
          {prio?.label ?? 'P2'}
        </span>
        {cat ? (
          <span
            className="px-1.5 py-0.5 rounded-xs border text-[11px]"
            style={{
              color: `var(--cat-${cat.slug}-icon)`,
              backgroundColor: `var(--cat-${cat.slug}-bg)`,
              borderColor: `var(--cat-${cat.slug}-border)`,
            }}
          >
            {cat.name.split('/')[0]?.trim()}
          </span>
        ) : null}
        {task.planned_date ? (
          <span className="font-mono tabular-nums text-text-muted">{task.planned_date}</span>
        ) : null}
        {totalSub > 0 ? (
          <span className="inline-flex items-center gap-1 font-mono tabular-nums text-text-muted">
            <CheckSquare className="size-3" />
            {doneSub}/{totalSub}
          </span>
        ) : null}
      </div>
    </div>
  );
}

function SortableTaskCard({
  task,
  categoryMap,
  onOpen,
}: {
  task: TaskWithItems;
  categoryMap: Map<string, LifeCategoryRow>;
  onOpen: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
  });

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.45 : 1,
      }}
    >
      <TaskCardContent
        task={task}
        categoryMap={categoryMap}
        onOpen={onOpen}
        dragHandleProps={{ ...attributes, ...listeners }}
      />
    </div>
  );
}

function DroppableColumn({
  column,
  tasks,
  categoryMap,
  onNewTask,
  onEditTask,
}: {
  column: Pick<BoardColumnRow, 'id' | 'name' | 'position' | 'is_done'>;
  tasks: TaskWithItems[];
  categoryMap: Map<string, LifeCategoryRow>;
  onNewTask: () => void;
  onEditTask: (task: TaskWithItems) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: column.id });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'flex flex-col rounded-md border bg-subtle p-3 min-h-[260px]',
        isOver ? 'border-accent-focus' : 'border-border-subtle',
      )}
    >
      <div className="flex items-center justify-between gap-2 mb-3 px-0.5">
        <div className="flex items-center gap-2 min-w-0">
          <h3 className="text-[13px] font-semibold text-text-primary truncate">{column.name}</h3>
          <span className="text-[11px] font-mono tabular-nums text-text-muted">{tasks.length}</span>
        </div>
        <button
          type="button"
          onClick={onNewTask}
          aria-label={`Nueva tarea en ${column.name}`}
          className="text-text-muted hover:text-text-primary p-1 rounded-xs hover:bg-surface-2 cursor-pointer"
        >
          <Plus className="size-4" />
        </button>
      </div>

      <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <div className="flex flex-col gap-2 flex-1">
          {tasks.map((task) => (
            <SortableTaskCard
              key={task.id}
              task={task}
              categoryMap={categoryMap}
              onOpen={() => onEditTask(task)}
            />
          ))}
        </div>
      </SortableContext>
    </div>
  );
}

export function KanbanBoard({
  categories,
  todayLocalDate,
  autoOpenNew = false,
}: {
  categories: LifeCategoryRow[];
  todayLocalDate: string;
  autoOpenNew?: boolean;
}) {
  const { toast } = useToast();
  const cachedBoards = getCachedView<{ boards: BoardWithColumns[]; goals: CycleGoalRow[] }>('planner:boards');
  const firstCachedBoard = cachedBoards?.boards[0];
  const cachedTasks = firstCachedBoard
    ? getCachedView<TaskWithItems[]>(`planner:tasks:${firstCachedBoard.id}`)
    : undefined;

  const [boards, setBoards] = useState<BoardWithColumns[]>(() => cachedBoards?.boards ?? []);
  const [activeBoardId, setActiveBoardId] = useState<string>(() => firstCachedBoard?.id ?? '');
  const [tasks, setTasks] = useState<TaskWithItems[]>(() => cachedTasks ?? []);
  const [cycleGoals, setCycleGoals] = useState<CycleGoalRow[]>(() => cachedBoards?.goals ?? []);
  const [loading, setLoading] = useState(() => !cachedBoards);

  const [newBoardOpen, setNewBoardOpen] = useState(false);
  const [newBoardName, setNewBoardName] = useState('');
  const [creatingBoard, setCreatingBoard] = useState(false);

  const [mobileColId, setMobileColId] = useState<string>('');
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const [taskSheetOpen, setTaskSheetOpen] = useState(autoOpenNew);
  const [editingTask, setEditingTask] = useState<TaskWithItems | null>(null);
  const [targetColId, setTargetColId] = useState<string>('');

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories],
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const loadBoards = useCallback(async () => {
    const [boardsRes, cyclesRes] = await Promise.all([
      ensureDefaultBoards(),
      fetchCyclesWithGoals(),
    ]);
    if (boardsRes.error || !boardsRes.data) {
      toast(boardsRes.error ?? 'Error al cargar tableros', 'danger');
      setLoading(false);
      return;
    }
    const goals = cyclesRes.data?.goals ?? [];
    setCachedView('planner:boards', { boards: boardsRes.data, goals });
    setBoards(boardsRes.data);
    setCycleGoals(goals);
    const first = boardsRes.data[0];
    if (first) {
      setActiveBoardId((curr) => (curr && boardsRes.data!.some((b) => b.id === curr) ? curr : first.id));
      setMobileColId((curr) => curr || first.columns[0]?.id || '');
      setTargetColId((curr) => curr || first.columns[0]?.id || '');
    }
    setLoading(false);
  }, [toast]);

  const reloadTasks = useCallback(async (boardId: string) => {
    if (!boardId) return;
    const res = await fetchBoardTasks(boardId);
    if (res.error) {
      toast(res.error, 'danger');
      return;
    }
    const nextTasks = res.data ?? [];
    setCachedView(`planner:tasks:${boardId}`, nextTasks);
    invalidateViewCache('hoy:');
    setTasks(nextTasks);
  }, [toast]);

  useEffect(() => {
    let active = true;
    void Promise.all([ensureDefaultBoards(), fetchCyclesWithGoals()]).then(
      ([boardsRes, cyclesRes]) => {
        if (!active) return;
        const list = boardsRes.data ?? [];
        const goals = cyclesRes.data?.goals ?? [];
        if (list.length > 0) {
          setCachedView('planner:boards', { boards: list, goals });
        }
        setBoards(list);
        setCycleGoals(goals);
        const first = list[0];
        if (first) {
          setActiveBoardId((curr) => (curr && list.some((b) => b.id === curr) ? curr : first.id));
          setMobileColId((curr) => curr || first.columns[0]?.id || '');
          setTargetColId((curr) => curr || first.columns[0]?.id || '');
        }
        setLoading(false);
      },
    );
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!activeBoardId) return;
    let active = true;
    const key = `planner:tasks:${activeBoardId}`;
    const cached = getCachedView<TaskWithItems[]>(key);
    void fetchBoardTasks(activeBoardId).then((res) => {
      if (!active) return;
      if (res.data) {
        setCachedView(key, res.data);
        setTasks(res.data);
      }
    });
    if (cached) {
      const raf = window.requestAnimationFrame(() => {
        if (active) setTasks(cached);
      });
      return () => {
        active = false;
        window.cancelAnimationFrame(raf);
      };
    }
    return () => {
      active = false;
    };
  }, [activeBoardId]);

  const activeBoard = boards.find((b) => b.id === activeBoardId) ?? boards[0] ?? null;
  const columns = useMemo(() => activeBoard?.columns ?? [], [activeBoard]);

  const tasksByColumn = useMemo(() => {
    const map = new Map<string, TaskWithItems[]>();
    for (const col of columns) map.set(col.id, []);
    for (const task of tasks) {
      const list = map.get(task.column_id);
      if (list) list.push(task);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.position - b.position);
    }
    return map;
  }, [columns, tasks]);

  const handleCreateBoard = async () => {
    const name = newBoardName.trim();
    if (!name) return;
    setCreatingBoard(true);
    const res = await createBoard(name, null, boards.length);
    setCreatingBoard(false);
    if (res.error || !res.data) {
      toast(res.error ?? 'Error al crear tablero', 'danger');
      return;
    }
    setBoards((prev) => [...prev, res.data!]);
    setActiveBoardId(res.data.id);
    setMobileColId(res.data.columns[0]?.id ?? '');
    setNewBoardName('');
    setNewBoardOpen(false);
    toast('Tablero creado', 'success');
  };

  const handleDragStart = (event: DragStartEvent) => {
    setDraggingId(String(event.active.id));
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    setDraggingId(null);
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const activeTask = tasks.find((t) => t.id === String(active.id));
    if (!activeTask) return;

    const overId = String(over.id);
    const overIsColumn = columns.some((c) => c.id === overId);
    const overTask = overIsColumn ? undefined : tasks.find((t) => t.id === overId);

    const destColumnId = overIsColumn ? overId : (overTask?.column_id ?? activeTask.column_id);
    const destCol = columns.find((c) => c.id === destColumnId);
    const destList = (tasksByColumn.get(destColumnId) ?? []).filter((t) => t.id !== activeTask.id);

    let insertIndex = destList.length;
    if (overTask) {
      const idx = destList.findIndex((t) => t.id === overTask.id);
      if (idx !== -1) insertIndex = idx;
    }

    const prevPos = insertIndex > 0 ? (destList[insertIndex - 1]?.position ?? null) : null;
    const nextPos = insertIndex < destList.length ? (destList[insertIndex]?.position ?? null) : null;
    const newPosition = computeFractionalPosition(prevPos, nextPos);
    const completedAt = destCol?.is_done
      ? (activeTask.completed_at ?? new Date().toISOString())
      : null;

    const previousTasks = tasks;
    setTasks((curr) =>
      curr.map((t) =>
        t.id === activeTask.id
          ? { ...t, column_id: destColumnId, position: newPosition, completed_at: completedAt }
          : t,
      ),
    );

    const res = await updateTask(activeTask.id, {
      column_id: destColumnId,
      position: newPosition,
      completed_at: completedAt,
    });
    if (res.error) {
      setTasks(previousTasks);
      toast(res.error, 'danger');
    } else {
      invalidateViewCache('planner:tasks:');
      invalidateViewCache('hoy:');
    }
  };

  const draggingTask = draggingId ? tasks.find((t) => t.id === draggingId) : null;

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Skeleton variant="card" className="h-64" />
        <Skeleton variant="card" className="h-64" />
        <Skeleton variant="card" className="h-64" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Select
            aria-label="Seleccionar tablero"
            value={activeBoardId}
            onChange={(e) => {
              const id = e.target.value;
              setActiveBoardId(id);
              const board = boards.find((b) => b.id === id);
              setMobileColId(board?.columns[0]?.id ?? '');
              setTargetColId(board?.columns[0]?.id ?? '');
            }}
            className="w-auto min-w-[180px]"
          >
            {boards.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => setNewBoardOpen((v) => !v)}
          >
            Nuevo tablero
          </Button>
        </div>

        <Button
          variant="primary"
          size="sm"
          onClick={() => {
            setEditingTask(null);
            setTargetColId(columns[0]?.id ?? '');
            setTaskSheetOpen(true);
          }}
          icon={<Plus className="size-3.5" />}
        >
          Nueva tarea
        </Button>
      </div>

      {newBoardOpen ? (
        <div className="flex items-center gap-2 rounded-md border border-border-default bg-surface-1 p-3 max-w-[440px]">
          <Input
            value={newBoardName}
            onChange={(e) => setNewBoardName(e.target.value)}
            placeholder="Nombre del tablero (ej. Startup MVP)"
            maxLength={100}
          />
          <Button
            variant="primary"
            size="sm"
            loading={creatingBoard}
            onClick={() => void handleCreateBoard()}
          >
            Crear
          </Button>
        </div>
      ) : null}

      {/* Mobile column tabs */}
      <div className="md:hidden grid grid-cols-3 rounded-sm border border-border-default bg-surface-2 p-0.5 gap-0.5">
        {columns.map((col) => {
          const active = (mobileColId || columns[0]?.id) === col.id;
          const count = tasksByColumn.get(col.id)?.length ?? 0;
          return (
            <button
              key={col.id}
              type="button"
              onClick={() => setMobileColId(col.id)}
              className={cn(
                'min-h-[38px] px-2 rounded-xs text-[12px] font-medium truncate cursor-pointer',
                active
                  ? 'bg-surface-1 text-text-primary border border-border-default'
                  : 'text-text-secondary border border-transparent',
              )}
            >
              {col.name} ({count})
            </button>
          );
        })}
      </div>

      {/* Desktop DnD columns */}
      <div className="hidden md:block">
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragEnd={(e) => void handleDragEnd(e)}
        >
          <div className="grid grid-cols-3 gap-4">
            {columns.map((col) => (
              <DroppableColumn
                key={col.id}
                column={col}
                tasks={tasksByColumn.get(col.id) ?? []}
                categoryMap={categoryMap}
                onNewTask={() => {
                  setEditingTask(null);
                  setTargetColId(col.id);
                  setTaskSheetOpen(true);
                }}
                onEditTask={(task) => {
                  setEditingTask(task);
                  setTargetColId(task.column_id);
                  setTaskSheetOpen(true);
                }}
              />
            ))}
          </div>

          <DragOverlay>
            {draggingTask ? (
              <div className="w-[300px] opacity-95">
                <TaskCardContent task={draggingTask} categoryMap={categoryMap} />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      </div>

      {/* Mobile single column view */}
      <div className="md:hidden flex flex-col gap-2">
        {(tasksByColumn.get(mobileColId || columns[0]?.id || '') ?? []).map((task) => (
          <TaskCardContent
            key={task.id}
            task={task}
            categoryMap={categoryMap}
            onOpen={() => {
              setEditingTask(task);
              setTargetColId(task.column_id);
              setTaskSheetOpen(true);
            }}
          />
        ))}
        {(tasksByColumn.get(mobileColId || columns[0]?.id || '') ?? []).length === 0 ? (
          <p className="text-[13px] text-text-secondary py-6 text-center">
            No hay tareas en esta columna.
          </p>
        ) : null}
      </div>

      {activeBoard && columns.length > 0 ? (
        <TaskSheet
          open={taskSheetOpen}
          onClose={() => setTaskSheetOpen(false)}
          task={editingTask}
          boardId={activeBoard.id}
          columns={columns}
          defaultColumnId={targetColId || columns[0]?.id || ''}
          defaultPosition={
            computeFractionalPosition(
              (tasksByColumn.get(targetColId || columns[0]?.id || '') ?? []).at(-1)?.position ?? null,
              null,
            )
          }
          todayLocalDate={todayLocalDate}
          categories={categories}
          cycleGoals={cycleGoals}
          onSaved={async () => {
            await reloadTasks(activeBoard.id);
            await loadBoards();
          }}
        />
      ) : null}
    </div>
  );
}
