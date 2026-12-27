import { getBackendClient } from '@/shared/lib/backend-client';
import { logger } from '@/shared/lib/logger';
import { addDays } from '@/shared/lib/date';
import type {
  AgendaBlock,
  BoardColumnRow,
  BoardRow,
  BoardWithColumns,
  ChecklistItemRow,
  CycleGoalRow,
  CycleRow,
  HabitLogRow,
  HabitLogStatus,
  HabitRow,
  HabitStreak,
  LifeCategoryRow,
  ScheduleImportPreview,
  TaskRow,
  TaskWithItems,
} from '@/modules/planner/types';
import type { HabitInput, ScheduleBlockInput } from '@/modules/planner/schemas';

export type ApiResult<T> = {
  data: T | null;
  error: string | null;
};

// ---------------------------------------------------------------------------
// Schedule Blocks & Agenda
// ---------------------------------------------------------------------------
export async function fetchAgendaRange(
  fromDate: string,
  toDate: string,
): Promise<ApiResult<AgendaBlock[]>> {
  const client = getBackendClient();
  const { data, error } = await client.rpc('agenda_range', {
    p_from_date: fromDate,
    p_to_date: toDate,
  });

  if (error) {
    logger.error('planner.agenda.fetch_failed', { code: error.code, requestId: error.requestId });
    return { data: null, error: 'No se pudo cargar el horario.' };
  }

  return { data: (Array.isArray(data) ? data : []) as AgendaBlock[], error: null };
}

export async function createScheduleBlock(input: ScheduleBlockInput): Promise<ApiResult<string>> {
  const client = getBackendClient();
  const { data, error } = await client
    .from('schedule_blocks')
    .insert({
      title: input.title,
      category_id: input.category_id,
      weekdays: input.mode === 'recurring' ? input.weekdays : [],
      local_date: input.mode === 'single' ? (input.local_date ?? null) : null,
      task_id: input.task_id,
      start_time: input.start_time,
      end_time: input.end_time,
      crosses_midnight: input.crosses_midnight,
      is_key_block: input.is_key_block,
      notes: input.notes,
      location: input.location,
      remind_min_before: input.remind_min_before ?? null,
      is_flexible: input.is_flexible,
    })
    .select('id')
    .single();

  if (error || !data) {
    logger.error('planner.block.create_failed', { code: error?.code, requestId: error?.requestId });
    return { data: null, error: 'No se pudo crear el bloque.' };
  }
  return { data: data.id, error: null };
}

export async function updateScheduleBlock(
  blockId: string,
  input: ScheduleBlockInput,
): Promise<ApiResult<boolean>> {
  const client = getBackendClient();
  const { error } = await client
    .from('schedule_blocks')
    .update({
      title: input.title,
      category_id: input.category_id,
      weekdays: input.mode === 'recurring' ? input.weekdays : [],
      local_date: input.mode === 'single' ? (input.local_date ?? null) : null,
      task_id: input.task_id,
      start_time: input.start_time,
      end_time: input.end_time,
      crosses_midnight: input.crosses_midnight,
      is_key_block: input.is_key_block,
      notes: input.notes,
      location: input.location,
      remind_min_before: input.remind_min_before ?? null,
      is_flexible: input.is_flexible,
    })
    .eq('id', blockId);

  if (error) {
    logger.error('planner.block.update_failed', { code: error.code, requestId: error.requestId });
    return { data: null, error: 'No se pudo actualizar el bloque.' };
  }
  return { data: true, error: null };
}

export async function archiveScheduleBlock(blockId: string): Promise<ApiResult<boolean>> {
  const client = getBackendClient();
  const { error } = await client
    .from('schedule_blocks')
    .update({ archived_at: new Date().toISOString() })
    .eq('id', blockId);

  if (error) {
    logger.error('planner.block.archive_failed', { code: error.code, requestId: error.requestId });
    return { data: null, error: 'No se pudo eliminar el bloque.' };
  }
  return { data: true, error: null };
}

export async function moveScheduleBlockRpc(params: {
  block_id: string;
  scope: 'day' | 'series';
  local_date: string;
  new_weekday: number;
  new_start: string;
  new_end: string;
  new_date?: string | null;
}): Promise<ApiResult<boolean>> {
  const client = getBackendClient();
  const { error } = await client.rpc('move_schedule_block', {
    p_block_id: params.block_id,
    p_scope: params.scope,
    p_local_date: params.local_date,
    p_new_weekday: params.new_weekday,
    p_new_start: params.new_start,
    p_new_end: params.new_end,
    p_new_date: params.new_date ?? null,
  });

  if (error) {
    logger.error('planner.block.move_failed', { code: error.code, requestId: error.requestId });
    return { data: null, error: 'No se pudo mover el bloque.' };
  }
  return { data: true, error: null };
}

export async function skipBlockForDay(
  blockId: string,
  originalDate: string,
): Promise<ApiResult<boolean>> {
  const client = getBackendClient();
  const { error } = await client.from('schedule_exceptions').upsert(
    {
      block_id: blockId,
      local_date: originalDate,
      kind: 'skip',
      override_start: null,
      override_end: null,
      override_date: null,
    },
    { onConflict: 'block_id,local_date' },
  );

  if (error) {
    logger.error('planner.block.skip_failed', { code: error.code, requestId: error.requestId });
    return { data: null, error: 'No se pudo omitir el bloque por hoy.' };
  }
  return { data: true, error: null };
}

export async function toggleAgendaBlockCompletion(
  block: Pick<AgendaBlock, 'block_id' | 'original_date' | 'is_recurring' | 'completed_at'>,
  completed: boolean,
): Promise<ApiResult<string | null>> {
  const client = getBackendClient();
  const nextValue = completed ? new Date().toISOString() : null;

  if (!block.is_recurring) {
    const { error } = await client
      .from('schedule_blocks')
      .update({ completed_at: nextValue })
      .eq('id', block.block_id);
    if (error) {
      logger.error('planner.block.toggle_failed', { code: error.code, requestId: error.requestId });
      return { data: null, error: 'No se pudo actualizar el estado del bloque.' };
    }
    return { data: nextValue, error: null };
  }

  const { error } = await client.from('schedule_exceptions').upsert(
    {
      block_id: block.block_id,
      local_date: block.original_date,
      kind: 'override',
      completed_at: nextValue,
    },
    { onConflict: 'block_id,local_date' },
  );

  if (error) {
    logger.error('planner.block.toggle_exception_failed', {
      code: error.code,
      requestId: error.requestId,
    });
    return { data: null, error: 'No se pudo actualizar el estado del bloque.' };
  }
  return { data: nextValue, error: null };
}

// ---------------------------------------------------------------------------
// Kanban Boards, Columns, Tasks & Checklist Items
// ---------------------------------------------------------------------------
export async function ensureDefaultBoards(): Promise<ApiResult<BoardWithColumns[]>> {
  const client = getBackendClient();
  const { data, error } = await client.rpc('ensure_default_board', {});
  if (error) {
    logger.error('planner.boards.ensure_failed', { code: error.code, requestId: error.requestId });
    return { data: null, error: 'No se pudieron cargar los tableros.' };
  }
  return { data: (Array.isArray(data) ? data : []) as BoardWithColumns[], error: null };
}

export async function createBoard(
  name: string,
  categoryId: string | null,
  position: number,
): Promise<ApiResult<BoardWithColumns>> {
  const client = getBackendClient();
  const { data: board, error } = await client
    .from('boards')
    .insert({ name, category_id: categoryId, position })
    .select('*')
    .single();

  if (error || !board) {
    logger.error('planner.board.create_failed', { code: error?.code, requestId: error?.requestId });
    return { data: null, error: 'No se pudo crear el tablero.' };
  }

  const { data: cols, error: colErr } = await client
    .from('board_columns')
    .insert([
      { board_id: board.id, name: 'Por hacer', position: 1, is_done: false },
      { board_id: board.id, name: 'En progreso', position: 2, is_done: false },
      { board_id: board.id, name: 'Hecho', position: 3, is_done: true },
    ])
    .select('id, board_id, name, position, is_done');

  if (colErr || !cols) {
    logger.error('planner.board_cols.create_failed', {
      code: colErr?.code,
      requestId: colErr?.requestId,
    });
    return { data: null, error: 'Tablero creado sin columnas.' };
  }

  const sortedCols = ([...cols] as BoardColumnRow[]).sort((a, b) => a.position - b.position);
  return { data: { ...(board as BoardRow), columns: sortedCols }, error: null };
}

export async function fetchBoardTasks(boardId: string): Promise<ApiResult<TaskWithItems[]>> {
  const client = getBackendClient();
  const { data: tasks, error } = await client
    .from('tasks')
    .select('*')
    .eq('board_id', boardId)
    .is('archived_at', null)
    .order('position', { ascending: true });

  if (error) {
    logger.error('planner.tasks.fetch_failed', { code: error.code, requestId: error.requestId });
    return { data: null, error: 'No se pudieron cargar las tareas.' };
  }

  const typedTasks = (tasks ?? []) as TaskRow[];
  if (typedTasks.length === 0) {
    return { data: [], error: null };
  }

  const taskIds = typedTasks.map((t) => t.id);
  const { data: items, error: itemsErr } = await client
    .from('checklist_items')
    .select('*')
    .in('task_id', taskIds)
    .order('position', { ascending: true });

  if (itemsErr) {
    logger.warn('planner.checklist.fetch_failed', { code: itemsErr.code });
  }

  const itemsByTask = new Map<string, ChecklistItemRow[]>();
  for (const item of (items ?? []) as ChecklistItemRow[]) {
    const list = itemsByTask.get(item.task_id) ?? [];
    list.push(item);
    itemsByTask.set(item.task_id, list);
  }

  return {
    data: typedTasks.map((task) => ({
      ...task,
      checklist_items: itemsByTask.get(task.id) ?? [],
    })),
    error: null,
  };
}

export async function fetchOpenTasksSummary(): Promise<ApiResult<Array<Pick<TaskRow, 'id' | 'title' | 'completed_at'>>>> {
  const client = getBackendClient();
  const { data, error } = await client
    .from('tasks')
    .select('id, title, completed_at')
    .is('archived_at', null)
    .is('completed_at', null)
    .order('updated_at', { ascending: false })
    .limit(100);

  if (error) {
    logger.warn('planner.tasks_summary.fetch_failed', { code: error.code });
    return { data: [], error: null };
  }
  return { data: (data ?? []) as Array<Pick<TaskRow, 'id' | 'title' | 'completed_at'>>, error: null };
}

export async function createTask(payload: {
  board_id: string;
  column_id: string;
  title: string;
  notes_md?: string;
  priority?: number;
  category_id?: string | null;
  cycle_goal_id?: string | null;
  planned_date?: string | null;
  estimate_min?: number | null;
  position: number;
  is_done?: boolean;
}): Promise<ApiResult<TaskWithItems>> {
  const client = getBackendClient();
  const { data, error } = await client
    .from('tasks')
    .insert({
      board_id: payload.board_id,
      column_id: payload.column_id,
      title: payload.title,
      notes_md: payload.notes_md ?? '',
      priority: payload.priority ?? 2,
      category_id: payload.category_id ?? null,
      cycle_goal_id: payload.cycle_goal_id ?? null,
      planned_date: payload.planned_date ?? null,
      estimate_min: payload.estimate_min ?? null,
      position: payload.position,
      completed_at: payload.is_done ? new Date().toISOString() : null,
    })
    .select('*')
    .single();

  if (error || !data) {
    logger.error('planner.task.create_failed', { code: error?.code, requestId: error?.requestId });
    return { data: null, error: 'No se pudo crear la tarea.' };
  }

  return { data: { ...(data as TaskRow), checklist_items: [] }, error: null };
}

export async function quickAddTodayTask(
  title: string,
  localDate: string,
): Promise<ApiResult<TaskWithItems>> {
  const boardsRes = await ensureDefaultBoards();
  const firstBoard = boardsRes.data?.[0];
  const firstCol = firstBoard?.columns.find((c) => !c.is_done) ?? firstBoard?.columns[0];
  if (!firstBoard || !firstCol) {
    return { data: null, error: 'No se encontró un tablero para guardar la tarea.' };
  }
  return createTask({
    board_id: firstBoard.id,
    column_id: firstCol.id,
    title,
    planned_date: localDate,
    priority: 2,
    position: Date.now(),
  });
}

export async function updateTask(
  taskId: string,
  patch: Partial<
    Pick<
      TaskRow,
      | 'title'
      | 'notes_md'
      | 'priority'
      | 'category_id'
      | 'cycle_goal_id'
      | 'planned_date'
      | 'estimate_min'
      | 'column_id'
      | 'position'
      | 'completed_at'
      | 'archived_at'
    >
  >,
): Promise<ApiResult<TaskRow>> {
  const client = getBackendClient();
  const { data, error } = await client
    .from('tasks')
    .update(patch)
    .eq('id', taskId)
    .select('*')
    .single();

  if (error || !data) {
    logger.error('planner.task.update_failed', { code: error?.code, requestId: error?.requestId });
    return { data: null, error: 'No se pudo actualizar la tarea.' };
  }
  return { data: data as TaskRow, error: null };
}

export async function toggleTaskDoneInBoard(params: {
  taskId: string;
  boardId: string;
  completed: boolean;
}): Promise<ApiResult<string | null>> {
  const client = getBackendClient();
  const { data: cols, error: colErr } = await client
    .from('board_columns')
    .select('id, position, is_done')
    .eq('board_id', params.boardId)
    .order('position', { ascending: true });

  if (colErr || !cols || cols.length === 0) {
    return { data: null, error: 'No se pudieron consultar las columnas del tablero.' };
  }

  const targetCol = params.completed
    ? (cols.find((c) => c.is_done) ?? cols[cols.length - 1])
    : (cols.find((c) => !c.is_done) ?? cols[0]);

  const completedAt = params.completed ? new Date().toISOString() : null;
  const { error } = await client
    .from('tasks')
    .update({
      completed_at: completedAt,
      ...(targetCol ? { column_id: targetCol.id } : {}),
    })
    .eq('id', params.taskId);

  if (error) {
    logger.error('planner.task.toggle_failed', { code: error.code, requestId: error.requestId });
    return { data: null, error: 'No se pudo actualizar la tarea.' };
  }
  return { data: completedAt, error: null };
}

export async function archiveTask(taskId: string): Promise<ApiResult<boolean>> {
  const res = await updateTask(taskId, { archived_at: new Date().toISOString() });
  return { data: res.data ? true : null, error: res.error };
}

export async function addChecklistItem(
  taskId: string,
  text: string,
  position: number,
): Promise<ApiResult<ChecklistItemRow>> {
  const client = getBackendClient();
  const { data, error } = await client
    .from('checklist_items')
    .insert({ task_id: taskId, text, done: false, position })
    .select('*')
    .single();

  if (error || !data) {
    logger.error('planner.checklist.create_failed', { code: error?.code });
    return { data: null, error: 'No se pudo agregar la subtarea.' };
  }
  return { data: data as ChecklistItemRow, error: null };
}

export async function toggleChecklistItem(
  itemId: string,
  done: boolean,
): Promise<ApiResult<boolean>> {
  const client = getBackendClient();
  const { error } = await client.from('checklist_items').update({ done }).eq('id', itemId);
  if (error) {
    logger.error('planner.checklist.toggle_failed', { code: error.code });
    return { data: null, error: 'No se pudo actualizar la subtarea.' };
  }
  return { data: true, error: null };
}

export async function deleteChecklistItem(itemId: string): Promise<ApiResult<boolean>> {
  const client = getBackendClient();
  const { error } = await client.from('checklist_items').delete().eq('id', itemId);
  if (error) {
    logger.error('planner.checklist.delete_failed', { code: error.code });
    return { data: null, error: 'No se pudo eliminar la subtarea.' };
  }
  return { data: true, error: null };
}

export async function scheduleTaskAsBlock(params: {
  taskId: string;
  title: string;
  categoryId: string | null;
  localDate: string;
  startTime: string;
  endTime: string;
}): Promise<ApiResult<string>> {
  return createScheduleBlock({
    title: params.title,
    category_id: params.categoryId,
    mode: 'single',
    weekdays: [],
    local_date: params.localDate,
    task_id: params.taskId,
    start_time: params.startTime,
    end_time: params.endTime,
    crosses_midnight: false,
    is_key_block: false,
    notes: '',
    location: '',
    remind_min_before: null,
    is_flexible: true,
  });
}

// ---------------------------------------------------------------------------
// Habits, Habit Logs & Streaks
// ---------------------------------------------------------------------------
export async function fetchHabitsWithLogs(localDate: string): Promise<
  ApiResult<{
    habits: HabitRow[];
    logs: HabitLogRow[];
    streaks: HabitStreak[];
  }>
> {
  const client = getBackendClient();
  const [habitsRes, logsRes, streaksRes] = await Promise.all([
    client
      .from('habits')
      .select('*')
      .is('archived_at', null)
      .order('position', { ascending: true }),
    client.from('habit_logs').select('*').eq('local_date', localDate),
    client.rpc('habit_streaks', { p_reference_date: localDate }),
  ]);

  if (habitsRes.error) {
    logger.error('planner.habits.fetch_failed', { code: habitsRes.error.code });
    return { data: null, error: 'No se pudieron cargar los hábitos.' };
  }

  return {
    data: {
      habits: (habitsRes.data ?? []) as HabitRow[],
      logs: (logsRes.data ?? []) as HabitLogRow[],
      streaks: (Array.isArray(streaksRes.data) ? streaksRes.data : []) as HabitStreak[],
    },
    error: null,
  };
}

export async function fetchHabitLogsForDate(localDate: string): Promise<ApiResult<HabitLogRow[]>> {
  const client = getBackendClient();
  const { data, error } = await client.from('habit_logs').select('*').eq('local_date', localDate);
  if (error) {
    logger.error('planner.habit_logs.fetch_failed', { code: error.code });
    return { data: null, error: 'No se pudieron cargar los registros de esa fecha.' };
  }
  return { data: (data ?? []) as HabitLogRow[], error: null };
}

export async function createHabit(input: HabitInput, position = 0): Promise<ApiResult<HabitRow>> {
  const client = getBackendClient();
  const { data, error } = await client
    .from('habits')
    .insert({
      name: input.name,
      category_id: input.category_id,
      polarity: input.polarity,
      kind: input.kind,
      target_value: input.target_value,
      unit: input.unit,
      weekdays: input.weekdays,
      points_weight: input.points_weight,
      start_date: input.start_date,
      position,
    })
    .select('*')
    .single();

  if (error || !data) {
    logger.error('planner.habit.create_failed', { code: error?.code, requestId: error?.requestId });
    return { data: null, error: 'No se pudo crear el hábito.' };
  }
  return { data: data as HabitRow, error: null };
}

export async function updateHabit(
  habitId: string,
  input: Partial<HabitInput> & { archived_at?: string | null },
): Promise<ApiResult<HabitRow>> {
  const client = getBackendClient();
  const { data, error } = await client
    .from('habits')
    .update(input)
    .eq('id', habitId)
    .select('*')
    .single();

  if (error || !data) {
    logger.error('planner.habit.update_failed', { code: error?.code });
    return { data: null, error: 'No se pudo actualizar el hábito.' };
  }
  return { data: data as HabitRow, error: null };
}

export async function upsertHabitLog(params: {
  habit_id: string;
  local_date: string;
  status: HabitLogStatus;
  value?: number | null;
  note?: string;
}): Promise<ApiResult<HabitLogRow>> {
  const client = getBackendClient();
  const { data, error } = await client
    .from('habit_logs')
    .upsert(
      {
        habit_id: params.habit_id,
        local_date: params.local_date,
        status: params.status,
        value: params.value ?? null,
        note: params.note ?? '',
      },
      { onConflict: 'habit_id,local_date' },
    )
    .select('*')
    .single();

  if (error || !data) {
    logger.error('planner.habit_log.upsert_failed', {
      code: error?.code,
      requestId: error?.requestId,
    });
    return { data: null, error: 'No se pudo registrar el hábito.' };
  }
  return { data: data as HabitLogRow, error: null };
}

export async function deleteHabitLog(
  habitId: string,
  localDate: string,
): Promise<ApiResult<boolean>> {
  const client = getBackendClient();
  const { error } = await client
    .from('habit_logs')
    .delete()
    .eq('habit_id', habitId)
    .eq('local_date', localDate);
  if (error) {
    logger.error('planner.habit_log.delete_failed', { code: error.code });
    return { data: null, error: 'No se pudo desmarcar el hábito.' };
  }
  return { data: true, error: null };
}

export async function batchUpsertHabitLogs(
  entries: Array<{ habit_id: string; local_date: string; status: HabitLogStatus; value?: number | null }>,
): Promise<ApiResult<boolean>> {
  if (entries.length === 0) return { data: true, error: null };
  const client = getBackendClient();
  const { error } = await client
    .from('habit_logs')
    .upsert(entries, { onConflict: 'habit_id,local_date' });

  if (error) {
    logger.error('planner.habit_log.batch_failed', { code: error.code, requestId: error.requestId });
    return { data: null, error: 'No se pudieron guardar los hábitos.' };
  }
  return { data: true, error: null };
}

// ---------------------------------------------------------------------------
// Cycles & Top 3 Goals
// ---------------------------------------------------------------------------
export async function fetchCyclesWithGoals(): Promise<
  ApiResult<{ cycles: CycleRow[]; goals: CycleGoalRow[] }>
> {
  const client = getBackendClient();
  const [cyclesRes, goalsRes] = await Promise.all([
    client
      .from('cycles')
      .select('*')
      .is('archived_at', null)
      .order('starts_on', { ascending: false }),
    client.from('cycle_goals').select('*').order('priority', { ascending: true }),
  ]);

  if (cyclesRes.error) {
    logger.error('planner.cycles.fetch_failed', { code: cyclesRes.error.code });
    return { data: null, error: 'No se pudieron cargar los ciclos.' };
  }

  return {
    data: {
      cycles: (cyclesRes.data ?? []) as CycleRow[],
      goals: (goalsRes.data ?? []) as CycleGoalRow[],
    },
    error: null,
  };
}

export async function createCycle(payload: {
  name: string;
  starts_on: string;
  ends_on: string;
  status?: 'active' | 'completed' | 'archived';
}): Promise<ApiResult<CycleRow>> {
  const client = getBackendClient();
  const { data, error } = await client
    .from('cycles')
    .insert({
      name: payload.name,
      starts_on: payload.starts_on,
      ends_on: payload.ends_on,
      status: payload.status ?? 'active',
    })
    .select('*')
    .single();

  if (error || !data) {
    logger.error('planner.cycle.create_failed', { code: error?.code });
    return { data: null, error: 'No se pudo crear el ciclo.' };
  }
  return { data: data as CycleRow, error: null };
}

export async function createCycleGoal(payload: {
  cycle_id: string;
  title: string;
  category_id: string | null;
  priority: number;
  progress_pct?: number;
  notes?: string;
}): Promise<ApiResult<CycleGoalRow>> {
  const client = getBackendClient();
  const { data, error } = await client
    .from('cycle_goals')
    .insert({
      cycle_id: payload.cycle_id,
      title: payload.title,
      category_id: payload.category_id,
      priority: payload.priority,
      progress_pct: payload.progress_pct ?? 0,
      notes: payload.notes ?? '',
    })
    .select('*')
    .single();

  if (error || !data) {
    logger.error('planner.cycle_goal.create_failed', { code: error?.code });
    return { data: null, error: 'No se pudo crear la meta.' };
  }
  return { data: data as CycleGoalRow, error: null };
}

export async function updateCycleGoal(
  goalId: string,
  patch: Partial<Pick<CycleGoalRow, 'title' | 'category_id' | 'priority' | 'progress_pct' | 'notes'>>,
): Promise<ApiResult<CycleGoalRow>> {
  const client = getBackendClient();
  const { data, error } = await client
    .from('cycle_goals')
    .update(patch)
    .eq('id', goalId)
    .select('*')
    .single();

  if (error || !data) {
    logger.error('planner.cycle_goal.update_failed', { code: error?.code });
    return { data: null, error: 'No se pudo actualizar la meta.' };
  }
  return { data: data as CycleGoalRow, error: null };
}

export async function deleteCycleGoal(goalId: string): Promise<ApiResult<boolean>> {
  const client = getBackendClient();
  const { error } = await client.from('cycle_goals').delete().eq('id', goalId);
  if (error) {
    logger.error('planner.cycle_goal.delete_failed', { code: error.code });
    return { data: null, error: 'No se pudo eliminar la meta.' };
  }
  return { data: true, error: null };
}

// ---------------------------------------------------------------------------
// Daily Check-in (frozen snapshot)
// ---------------------------------------------------------------------------
export async function saveDailyCheckin(payload: {
  local_date: string;
  score: number;
  score_breakdown: Record<string, unknown>;
  mood: number | null;
  energy: number | null;
  sleep_hours: number | null;
  wins_note: string;
  improve_note: string;
}): Promise<ApiResult<boolean>> {
  const client = getBackendClient();
  const { error } = await client.from('daily_checkins').upsert(
    {
      local_date: payload.local_date,
      score: payload.score,
      score_breakdown: payload.score_breakdown,
      mood: payload.mood,
      energy: payload.energy,
      sleep_hours: payload.sleep_hours,
      wins_note: payload.wins_note,
      improve_note: payload.improve_note,
      checked_in_at: new Date().toISOString(),
    },
    { onConflict: 'owner_id,local_date' },
  );

  if (error) {
    logger.error('planner.checkin.save_failed', { code: error.code, requestId: error.requestId });
    return { data: null, error: 'No se pudo guardar el check-in.' };
  }
  return { data: true, error: null };
}

// ---------------------------------------------------------------------------
// Schedule Import Commit
// ---------------------------------------------------------------------------
export async function commitScheduleImport(params: {
  preview: ScheduleImportPreview;
  categories: LifeCategoryRow[];
  includeBlocks: boolean;
  includeBuildHabits: boolean;
  includeAvoidHabits: boolean;
  includeCycleGoals: boolean;
  includeReadingQueue: boolean;
  cycleName: string;
  cycleStartsOn: string;
}): Promise<ApiResult<{
  blocks: number;
  habits: number;
  goals: number;
  books: number;
}>> {
  const client = getBackendClient();
  const categoryBySlug = new Map<string, string>();
  for (const cat of params.categories) {
    categoryBySlug.set(cat.slug, cat.id);
  }

  const resolveCategoryId = (slug: string): string | null =>
    categoryBySlug.get(slug) ?? categoryBySlug.get('routine') ?? null;

  let blocksCount = 0;
  let habitsCount = 0;
  let goalsCount = 0;
  let booksCount = 0;
  let createdCycleId: string | null = null;
  let createdReadingHabitId: string | null = null;

  if (params.includeBlocks && params.preview.blocks.length > 0) {
    const rows = params.preview.blocks.map((block, index) => ({
      title: block.title,
      category_id: resolveCategoryId(block.category_slug),
      weekdays: block.weekdays,
      local_date: null,
      start_time: block.start_time,
      end_time: block.end_time,
      crosses_midnight: block.crosses_midnight,
      is_key_block: block.is_key_block,
      position: index,
      is_flexible: block.category_slug !== 'sleep',
    }));

    const { error } = await client.from('schedule_blocks').insert(rows);
    if (error) {
      logger.error('planner.import.blocks_failed', { code: error.code, requestId: error.requestId });
      return { data: null, error: 'Error al importar los bloques horarios.' };
    }
    blocksCount = rows.length;
  }

  const habitsToImport = [
    ...(params.includeBuildHabits ? params.preview.build_habits : []),
    ...(params.includeAvoidHabits ? params.preview.avoid_habits : []),
  ];

  if (habitsToImport.length > 0) {
    const rows = habitsToImport.map((h, index) => ({
      name: h.name,
      category_id: resolveCategoryId(h.category_slug),
      polarity: h.polarity,
      kind: h.kind,
      target_value: h.target_value,
      unit: h.unit,
      weekdays: [1, 2, 3, 4, 5, 6, 7],
      points_weight: h.points_weight,
      start_date: params.cycleStartsOn,
      position: index,
    }));

    const { data: insertedHabits, error } = await client
      .from('habits')
      .insert(rows)
      .select('id, name, polarity');
    if (error) {
      logger.error('planner.import.habits_failed', { code: error.code });
      return { data: null, error: 'Error al importar los hábitos.' };
    }
    habitsCount = rows.length;
    const readHabit = (insertedHabits ?? []).find(
      (h) => h.polarity === 'build' && h.name.toLowerCase().includes('lectura'),
    );
    if (readHabit) {
      createdReadingHabitId = readHabit.id;
    }
  }

  if (params.includeCycleGoals && params.preview.cycle_goals.length > 0) {
    const cycleRes = await createCycle({
      name: params.cycleName,
      starts_on: params.cycleStartsOn,
      ends_on: addDays(params.cycleStartsOn, 59),
      status: 'active',
    });
    if (cycleRes.error || !cycleRes.data) {
      return { data: null, error: 'Error al crear el ciclo de 60 días.' };
    }
    createdCycleId = cycleRes.data.id;
    const goalRows = params.preview.cycle_goals.map((g) => ({
      cycle_id: cycleRes.data!.id,
      title: g.title,
      category_id: resolveCategoryId(g.category_slug),
      priority: g.priority,
      progress_pct: 0,
      notes: '',
    }));
    const { error } = await client.from('cycle_goals').insert(goalRows);
    if (error) {
      logger.error('planner.import.goals_failed', { code: error.code });
      return { data: null, error: 'Error al importar las metas Top 3.' };
    }
    goalsCount = goalRows.length;
  }

  if (params.includeReadingQueue && params.preview.reading_queue.length > 0) {
    const bookRows = params.preview.reading_queue.map((title, idx) => ({
      title,
      author: '',
      status: 'to_read' as const,
      position: (idx + 1) * 1000,
      reading_order: idx + 1,
      cycle_id: createdCycleId,
    }));
    const { error } = await client.from('books').insert(bookRows);
    if (error) {
      logger.error('planner.import.reading_failed', { code: error.code });
      return { data: null, error: 'Error al importar la cola de lectura en Mente.' };
    }
    booksCount = bookRows.length;
  }

  if (createdReadingHabitId) {
    const prof = await client.from('profiles').select('owner_id, reading_habit_id').maybeSingle();
    if (prof.data && !prof.data.reading_habit_id) {
      await client
        .from('profiles')
        .update({ reading_habit_id: createdReadingHabitId })
        .eq('owner_id', prof.data.owner_id);
    }
  }

  return {
    data: {
      blocks: blocksCount,
      habits: habitsCount,
      goals: goalsCount,
      books: booksCount,
    },
    error: null,
  };
}

export async function closeCycleAndStartNext(params: {
  currentCycleId: string;
  nextName: string;
  nextStartsOn: string;
  nextEndsOn: string;
  goalsToClone: Array<{
    title: string;
    category_id: string | null;
    priority: number;
  }>;
}): Promise<ApiResult<{ newCycleId: string; clonedCount: number }>> {
  const client = getBackendClient();

  const closeRes = await client
    .from('cycles')
    .update({ status: 'completed' })
    .eq('id', params.currentCycleId);

  if (closeRes.error) {
    logger.error('planner.cycle.close_failed', { code: closeRes.error.code });
    return { data: null, error: 'No se pudo cerrar el ciclo actual.' };
  }

  const nextRes = await createCycle({
    name: params.nextName,
    starts_on: params.nextStartsOn,
    ends_on: params.nextEndsOn,
    status: 'active',
  });

  if (nextRes.error || !nextRes.data) {
    return { data: null, error: nextRes.error ?? 'No se pudo crear el nuevo ciclo.' };
  }

  let clonedCount = 0;
  if (params.goalsToClone.length > 0) {
    const rows = params.goalsToClone.map((g) => ({
      cycle_id: nextRes.data!.id,
      title: g.title,
      category_id: g.category_id,
      priority: g.priority,
      progress_pct: 0,
      notes: '',
    }));
    const goalsRes = await client.from('cycle_goals').insert(rows);
    if (goalsRes.error) {
      logger.error('planner.cycle.clone_goals_failed', { code: goalsRes.error.code });
      return { data: null, error: 'Ciclo creado, pero no se pudieron clonar las metas.' };
    }
    clonedCount = rows.length;
  }

  return { data: { newCycleId: nextRes.data.id, clonedCount }, error: null };
}
