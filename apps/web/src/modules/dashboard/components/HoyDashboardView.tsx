'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Dumbbell,
  Flame,
  Plus,
  Sparkles,
  Square,
  Target,
  Utensils,
  Wallet,
} from 'lucide-react';
import { formatMoneyFromCents } from '@/shared/lib/money';
import {
  DEFAULT_LOCALE,
  DEFAULT_TIMEZONE,
  diffDays,
  formatLongLocalDate,
  getLaPazGreeting,
  getLocalDateString,
  getLocalTimeString,
  normalizeTimeHHMM,
  timeToMinutes,
} from '@/shared/lib/date';
import { fetchTodayOverview } from '@/modules/dashboard/services/dashboard-service';
import { computeDailyScoreBreakdown } from '@/modules/planner/lib/score';
import {
  deleteHabitLog,
  quickAddTodayTask,
  toggleAgendaBlockCompletion,
  toggleTaskDoneInBoard,
  upsertHabitLog,
} from '@/modules/planner/services/planner-service';
import type { HabitLogStatus, TodayOverviewPayload } from '@/modules/planner/types';
import { Button } from '@/shared/ui/Button';
import { Card, CardHeader } from '@/shared/ui/Card';
import { CategoryIcon } from '@/shared/ui/CategoryIcon';
import { Input } from '@/shared/ui/Input';
import { Skeleton } from '@/shared/ui/Skeleton';
import { useToast } from '@/shared/ui/Toast';
import { cn } from '@/shared/lib/cn';
import { ScoreBar } from '@/modules/dashboard/components/ScoreBar';
import { Heatmap60Days } from '@/modules/dashboard/components/Heatmap60Days';
import { CheckinSheet } from '@/modules/dashboard/components/CheckinSheet';

export function HoyDashboardView({
  initialOpenCheckin = false,
}: {
  initialOpenCheckin?: boolean;
}) {
  const { toast } = useToast();
  const [data, setData] = useState<TodayOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [checkinOpen, setCheckinOpen] = useState(initialOpenCheckin);
  const [quickTaskTitle, setQuickTaskTitle] = useState('');
  const [addingTask, setAddingTask] = useState(false);

  const load = useCallback(async (tz = DEFAULT_TIMEZONE) => {
    const todayLocal = getLocalDateString(new Date(), tz);
    const res = await fetchTodayOverview(todayLocal);
    if (res.error || !res.data) {
      setError(res.error ?? 'Error al cargar el resumen.');
      setLoading(false);
      return;
    }
    setData(res.data);
    setError(null);
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    const todayLocal = getLocalDateString(new Date(), DEFAULT_TIMEZONE);
    void fetchTodayOverview(todayLocal).then((res) => {
      if (!active) return;
      if (res.error || !res.data) {
        setError(res.error ?? 'Error al cargar el resumen.');
      } else {
        setData(res.data);
        setError(null);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const logsByHabitId = useMemo(() => {
    const map = new Map<string, HabitLogStatus>();
    for (const log of data?.habit_logs_today ?? []) {
      map.set(log.habit_id, log.status);
    }
    return map;
  }, [data?.habit_logs_today]);

  const streaksByHabitId = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of data?.habit_streaks ?? []) {
      map.set(s.habit_id, s.current_streak);
    }
    return map;
  }, [data?.habit_streaks]);

  const liveScore = useMemo(() => {
    if (!data) return null;
    return computeDailyScoreBreakdown({
      weights: data.profile.score_weights,
      habits: data.habits,
      logsByHabitId,
      keyBlocks: data.agenda_blocks,
      localDate: data.local_date,
      lifestyle: {
        earned: data.score.buckets.lifestyle.earned,
        possible: data.score.buckets.lifestyle.possible,
      },
    });
  }, [data, logsByHabitId]);

  const handleToggleBuildHabit = async (habitId: string) => {
    if (!data) return;
    const current = logsByHabitId.get(habitId);
    const nextDone = current !== 'done';

    // Optimistic update
    const prevLogs = data.habit_logs_today;
    const nextLogs = nextDone
      ? [
          ...prevLogs.filter((l) => l.habit_id !== habitId),
          {
            id: `temp-${habitId}`,
            owner_id: data.profile.owner_id,
            habit_id: habitId,
            local_date: data.local_date,
            status: 'done' as const,
            value: null,
            note: '',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
        ]
      : prevLogs.filter((l) => l.habit_id !== habitId);

    setData({ ...data, habit_logs_today: nextLogs });

    const res = nextDone
      ? await upsertHabitLog({ habit_id: habitId, local_date: data.local_date, status: 'done' })
      : await deleteHabitLog(habitId, data.local_date);

    if (res.error) {
      setData((curr) => (curr ? { ...curr, habit_logs_today: prevLogs } : curr));
      toast(res.error, 'danger');
    }
  };

  const handleToggleTask = async (taskId: string) => {
    if (!data) return;
    const task = data.tasks_today.find((t) => t.id === taskId);
    if (!task) return;

    const nextDone = !task.completed_at;
    const prevTasks = data.tasks_today;
    setData({
      ...data,
      tasks_today: prevTasks.map((t) =>
        t.id === taskId ? { ...t, completed_at: nextDone ? new Date().toISOString() : null } : t,
      ),
    });

    const res = await toggleTaskDoneInBoard({
      taskId,
      boardId: task.board_id,
      completed: nextDone,
    });
    if (res.error) {
      setData((curr) => (curr ? { ...curr, tasks_today: prevTasks } : curr));
      toast(res.error, 'danger');
    }
  };

  const handleToggleBlock = async (blockId: string, originalDate: string) => {
    if (!data) return;
    const block = data.agenda_blocks.find(
      (b) => b.block_id === blockId && b.original_date === originalDate,
    );
    if (!block) return;
    const nextDone = !block.completed_at;
    const prevBlocks = data.agenda_blocks;

    setData({
      ...data,
      agenda_blocks: prevBlocks.map((b) =>
        b.block_id === blockId && b.original_date === originalDate
          ? { ...b, completed_at: nextDone ? new Date().toISOString() : null }
          : b,
      ),
    });

    const res = await toggleAgendaBlockCompletion(block, nextDone);
    if (res.error) {
      setData((curr) => (curr ? { ...curr, agenda_blocks: prevBlocks } : curr));
      toast(res.error, 'danger');
    }
  };

  const handleQuickAddTask = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = quickTaskTitle.trim();
    if (!title || !data) return;
    setAddingTask(true);
    const res = await quickAddTodayTask(title, data.local_date);
    setAddingTask(false);
    if (res.error) {
      toast(res.error, 'danger');
      return;
    }
    setQuickTaskTitle('');
    toast('Tarea agregada para hoy', 'success');
    await load(data.profile.timezone);
  };

  if (loading) {
    return (
      <div className="flex flex-col gap-5">
        <Skeleton className="h-7 w-60" />
        <Skeleton variant="card" className="h-24" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Skeleton variant="card" className="h-64 lg:col-span-2" />
          <Skeleton variant="card" className="h-64" />
        </div>
      </div>
    );
  }

  if (error || !data || !liveScore) {
    return (
      <Card>
        <CardHeader
          title="No se pudo cargar Hoy"
          description={error ?? 'Intenta recargar la vista.'}
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setLoading(true);
                void load();
              }}
            >
              Reintentar
            </Button>
          }
        />
      </Card>
    );
  }

  const timeZone = data.profile.timezone || DEFAULT_TIMEZONE;
  const locale = data.profile.locale || DEFAULT_LOCALE;
  const now = new Date();
  const currentTime = getLocalTimeString(now, timeZone);
  const currentMin = timeToMinutes(currentTime);
  const checkinTime = normalizeTimeHHMM(data.profile.checkin_time);
  const greeting = getLaPazGreeting(now, timeZone);

  const cycleDay = data.active_cycle
    ? Math.max(1, diffDays(data.active_cycle.starts_on, data.local_date) + 1)
    : null;
  const cycleTotal = data.active_cycle
    ? Math.max(1, diffDays(data.active_cycle.starts_on, data.active_cycle.ends_on) + 1)
    : null;

  const buildHabits = data.habits.filter((h) => h.polarity === 'build');
  const avoidHabits = data.habits.filter((h) => h.polarity === 'avoid');
  const doneHabitsCount = data.habits.filter((h) => logsByHabitId.get(h.id) === 'done').length;

  const nonSleepBlocks = data.agenda_blocks.filter((b) => b.category_slug !== 'sleep');
  const currentBlock = nonSleepBlocks.find((b) => {
    const start = timeToMinutes(b.start_time);
    const end = b.crosses_midnight ? 1440 : timeToMinutes(b.end_time);
    return currentMin >= start && currentMin < end;
  });

  const displayName = data.profile.display_name || 'Edwin';

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-border-subtle pb-4">
        <div>
          <p className="text-[13px] text-text-secondary tabular-nums">
            {formatLongLocalDate(data.local_date, locale)} · {currentTime}
            {cycleDay && cycleTotal ? ` · Día ${cycleDay}/${cycleTotal}` : ''}
          </p>
          <h1 className="text-[24px] font-semibold tracking-tight text-text-primary mt-0.5">
            {greeting}, {displayName}
          </h1>
        </div>

        <Button
          variant="primary"
          size="sm"
          onClick={() => setCheckinOpen(true)}
          icon={<Sparkles className="size-3.5" strokeWidth={1.75} />}
        >
          {data.checkin ? `Check-in (${data.checkin.score}/100)` : `Check-in ${checkinTime}`}
        </Button>
      </header>

      {/* Score Strip */}
      <Card>
        <ScoreBar score={liveScore} />
      </Card>

      {/* Current Block Highlight (especially helpful on Android) */}
      {currentBlock ? (
        <div className="rounded-md border border-border-default bg-surface-1 px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <CategoryIcon
              icon={currentBlock.category_icon ?? 'Clock'}
              slug={currentBlock.category_slug ?? undefined}
              colorToken={currentBlock.category_color_token ?? undefined}
              size="sm"
            />
            <div className="min-w-0">
              <p className="text-[11px] text-text-secondary font-mono tabular-nums">
                Ahora · {currentBlock.start_time} – {currentBlock.end_time}
              </p>
              <p className="text-[14px] font-medium text-text-primary truncate">
                {currentBlock.title}
              </p>
            </div>
          </div>
          <Button
            variant={currentBlock.completed_at ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => void handleToggleBlock(currentBlock.block_id, currentBlock.original_date)}
            icon={<Check className="size-3.5" />}
          >
            {currentBlock.completed_at ? 'Hecho' : 'Marcar'}
          </Button>
        </div>
      ) : null}

      {/* Main 2-column grid (PC) / stacked (Android) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Left: Habits + Tasks + 60d Heatmap */}
        <div className="lg:col-span-2 flex flex-col gap-5">
          {/* Habits */}
          <Card>
            <CardHeader
              title={`Hábitos (${doneHabitsCount}/${data.habits.length})`}
              description="Los anti-hábitos quedan en curso hasta confirmarlos en el check-in."
              action={
                <Link
                  href="/planner?tab=habitos"
                  className="text-[12px] text-text-secondary hover:text-text-primary inline-flex items-center gap-1"
                >
                  <span>Gestionar</span>
                  <ArrowRight className="size-3" />
                </Link>
              }
            />

            {data.habits.length === 0 ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-sm border border-border-subtle bg-surface-2 p-3.5">
                <p className="text-[13px] text-text-secondary">
                  Aún no tienes hábitos. Crea los tuyos o importa tu plantilla de 60 días.
                </p>
                <Link href="/planner?tab=horario&import=1" className="shrink-0">
                  <Button variant="secondary" size="sm">
                    Importar .xlsx
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {buildHabits.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {buildHabits.map((habit) => {
                      const done = logsByHabitId.get(habit.id) === 'done';
                      const streak = streaksByHabitId.get(habit.id) ?? 0;
                      return (
                        <button
                          key={habit.id}
                          type="button"
                          onClick={() => void handleToggleBuildHabit(habit.id)}
                          className={cn(
                            'inline-flex items-center gap-2 rounded-sm border px-3 min-h-[44px] md:min-h-[36px] text-[13px] transition-colors duration-[var(--duration-fast)] cursor-pointer',
                            done
                              ? 'border-status-success bg-status-success-bg text-text-primary'
                              : 'border-border-default bg-surface-2 text-text-primary hover:border-border-strong',
                          )}
                        >
                          <span
                            className={cn(
                              'size-4 rounded-xs border flex items-center justify-center shrink-0',
                              done
                                ? 'border-status-success text-status-success'
                                : 'border-border-strong',
                            )}
                          >
                            {done ? <Check className="size-3" strokeWidth={2.5} /> : null}
                          </span>
                          <span className={cn(done && 'text-text-secondary')}>{habit.name}</span>
                          {streak > 0 ? (
                            <span className="inline-flex items-center gap-0.5 text-[11px] font-mono tabular-nums text-text-muted">
                              <Flame className="size-3" />
                              {streak}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                ) : null}

                {avoidHabits.length > 0 ? (
                  <div className="pt-2 border-t border-border-subtle flex flex-wrap gap-2">
                    {avoidHabits.map((habit) => {
                      const status = logsByHabitId.get(habit.id);
                      return (
                        <button
                          key={habit.id}
                          type="button"
                          onClick={() => setCheckinOpen(true)}
                          className={cn(
                            'inline-flex items-center gap-2 rounded-sm border px-3 min-h-[40px] md:min-h-[32px] text-[12px] cursor-pointer',
                            status === 'done'
                              ? 'border-status-success bg-status-success-bg text-status-success'
                              : status === 'relapsed'
                                ? 'border-status-danger bg-status-danger-bg text-status-danger'
                                : 'border-border-subtle bg-surface-2 text-text-secondary hover:border-border-default',
                          )}
                        >
                          <span>{habit.name}</span>
                          <span className="font-mono text-[11px]">
                            {status === 'done'
                              ? 'Limpio'
                              : status === 'relapsed'
                                ? 'Recaída'
                                : 'En curso'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            )}
          </Card>

          {/* Tasks Today */}
          <Card>
            <CardHeader
              title={`Tareas de hoy (${data.tasks_today.filter((t) => !t.completed_at).length} pendientes)`}
              action={
                <Link
                  href="/planner?tab=kanban"
                  className="text-[12px] text-text-secondary hover:text-text-primary inline-flex items-center gap-1"
                >
                  <span>Kanban</span>
                  <ArrowRight className="size-3" />
                </Link>
              }
            />

            <form onSubmit={handleQuickAddTask} className="flex gap-2 mb-3">
              <Input
                value={quickTaskTitle}
                onChange={(e) => setQuickTaskTitle(e.target.value)}
                placeholder="Agregar tarea rápida para hoy..."
                maxLength={200}
              />
              <Button
                type="submit"
                variant="secondary"
                loading={addingTask}
                icon={<Plus className="size-4" />}
              >
                Añadir
              </Button>
            </form>

            {data.tasks_today.length === 0 ? (
              <p className="text-[13px] text-text-secondary py-2">
                Sin tareas planificadas para hoy.
              </p>
            ) : (
              <ul className="flex flex-col divide-y divide-border-subtle">
                {data.tasks_today.map((task) => {
                  const done = Boolean(task.completed_at);
                  const isOverdue = !done && Boolean(task.planned_date && task.planned_date < data.local_date);
                  return (
                    <li key={task.id} className="flex items-center gap-2.5 py-2.5">
                      <button
                        type="button"
                        onClick={() => void handleToggleTask(task.id)}
                        className="text-text-secondary hover:text-text-primary cursor-pointer p-1 -ml-1"
                        aria-label={done ? `Desmarcar ${task.title}` : `Completar ${task.title}`}
                      >
                        {done ? (
                          <CheckCircle2 className="size-4 text-status-success" strokeWidth={1.75} />
                        ) : (
                          <Square className="size-4 text-text-muted" strokeWidth={1.75} />
                        )}
                      </button>
                      <span
                        className={cn(
                          'flex-1 text-[13px] min-w-0 truncate',
                          done ? 'text-text-muted line-through' : 'text-text-primary',
                        )}
                      >
                        {task.title}
                      </span>
                      {isOverdue ? (
                        <span className="text-[11px] font-mono text-status-warning shrink-0">
                          Atrasada
                        </span>
                      ) : null}
                      {task.estimate_min ? (
                        <span className="text-[11px] font-mono tabular-nums text-text-muted shrink-0">
                          {task.estimate_min}m
                        </span>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {/* 60-Day Heatmap */}
          <Card>
            <Heatmap60Days entries={data.heatmap} todayLocalDate={data.local_date} />
          </Card>
        </div>

        {/* Right: Today's Schedule + Top 3 Cycle Goals */}
        <div className="flex flex-col gap-5">
          <Card>
            <CardHeader
              title="Horario de hoy"
              action={
                <Link
                  href="/planner?tab=horario"
                  className="text-[12px] text-text-secondary hover:text-text-primary inline-flex items-center gap-1"
                >
                  <span>Abrir</span>
                  <ArrowRight className="size-3" />
                </Link>
              }
            />

            {nonSleepBlocks.length === 0 ? (
              <div className="flex flex-col gap-2.5 text-[13px] text-text-secondary">
                <p>No tienes bloques programados para hoy.</p>
                <div className="flex flex-wrap gap-2">
                  <Link href="/planner?tab=horario&new=block">
                    <Button variant="secondary" size="sm">
                      Crear bloque
                    </Button>
                  </Link>
                  <Link href="/planner?tab=horario&import=1">
                    <Button variant="ghost" size="sm">
                      Importar Excel
                    </Button>
                  </Link>
                </div>
              </div>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {nonSleepBlocks.map((block) => {
                  const done = Boolean(block.completed_at);
                  const bStart = timeToMinutes(block.start_time);
                  const bEnd = block.crosses_midnight ? 1440 : timeToMinutes(block.end_time);
                  const isNow = currentMin >= bStart && currentMin < bEnd;
                  return (
                    <li key={`${block.block_id}-${block.original_date}`}>
                      <button
                        type="button"
                        onClick={() => void handleToggleBlock(block.block_id, block.original_date)}
                        className={cn(
                          'w-full flex items-center gap-2.5 rounded-sm border px-2.5 py-2 text-left transition-colors cursor-pointer',
                          isNow
                            ? 'border-accent-focus bg-surface-2'
                            : 'border-border-subtle bg-surface-1 hover:bg-surface-2',
                        )}
                      >
                        <span className="text-[11px] font-mono tabular-nums text-text-muted w-[40px] shrink-0">
                          {block.start_time}
                        </span>
                        <span
                          className="w-0.5 h-6 rounded-full shrink-0"
                          style={{
                            backgroundColor: `var(--cat-${block.category_slug ?? 'routine'}-icon)`,
                          }}
                          aria-hidden="true"
                        />
                        <span
                          className={cn(
                            'flex-1 text-[13px] truncate',
                            done ? 'text-text-muted line-through' : 'text-text-primary',
                          )}
                        >
                          {block.title}
                        </span>
                        {done ? (
                          <Check className="size-3.5 text-status-success shrink-0" strokeWidth={2.2} />
                        ) : block.is_key_block ? (
                          <Clock className="size-3.5 text-text-muted shrink-0" />
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {data.fitness_today && data.fitness_week ? (
            <Card>
              <CardHeader
                title="Ejercicio"
                action={
                  <Link
                    href="/ejercicio"
                    className="text-[12px] text-text-secondary hover:text-text-primary inline-flex items-center gap-1"
                  >
                    <span>Abrir</span>
                    <ArrowRight className="size-3" />
                  </Link>
                }
              />
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Dumbbell
                    className="size-4 shrink-0"
                    style={{ color: 'var(--cat-fitness-icon)' }}
                    strokeWidth={1.75}
                  />
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-text-primary truncate">
                      {data.fitness_today.sessions_count > 0
                        ? `${data.fitness_today.sessions_count} ses · ${data.fitness_today.total_sets} ser${Number(data.fitness_today.total_volume_kg) > 0 ? ` · ${Math.round(Number(data.fitness_today.total_volume_kg))} kg` : ''}`
                        : 'Sin sesión registrada hoy'}
                    </p>
                    <p className="text-[12px] font-mono tabular-nums text-text-muted">
                      Semana {data.fitness_week.week_sessions}/{data.fitness_week.weekly_target} ·
                      Racha {data.fitness_week.weekly_streak} sem
                    </p>
                  </div>
                </div>
                <Link href="/ejercicio?new=manual" className="shrink-0">
                  <Button variant="secondary" size="sm">
                    Registrar
                  </Button>
                </Link>
              </div>
            </Card>
          ) : null}

          {data.money_today ? (
            <Card>
              <CardHeader
                title="Dinero"
                action={
                  <Link
                    href="/dinero"
                    className="text-[12px] text-text-secondary hover:text-text-primary inline-flex items-center gap-1"
                  >
                    <span>Abrir</span>
                    <ArrowRight className="size-3" />
                  </Link>
                }
              />
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Wallet
                    className="size-4 shrink-0"
                    style={{ color: 'var(--cat-money-icon)' }}
                    strokeWidth={1.75}
                  />
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium font-mono tabular-nums text-text-primary truncate">
                      Hoy: {formatMoneyFromCents(Math.round(Number(data.money_today.expense_bob) * 100), 'BOB')}
                    </p>
                    <p className="text-[12px] font-mono tabular-nums text-text-muted">
                      Mes: {formatMoneyFromCents(Math.round(Number(data.money_today.month_expense_bob) * 100), 'BOB')}
                      {data.money_today.cooldowns_ready_count > 0
                        ? ` · ${data.money_today.cooldowns_ready_count} en Regla 48 h`
                        : ''}
                    </p>
                  </div>
                </div>
                <Link href="/dinero?new=expense" className="shrink-0">
                  <Button variant="secondary" size="sm">
                    Gasto
                  </Button>
                </Link>
              </div>
            </Card>
          ) : null}

          {data.mind_today ? (
            <Card>
              <CardHeader
                title="Mente"
                action={
                  <Link
                    href="/mente"
                    className="text-[12px] text-text-secondary hover:text-text-primary inline-flex items-center gap-1"
                  >
                    <span>Abrir</span>
                    <ArrowRight className="size-3" />
                  </Link>
                }
              />
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <BookOpen
                    className="size-4 shrink-0"
                    style={{ color: 'var(--cat-study-icon)' }}
                    strokeWidth={1.75}
                  />
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-text-primary truncate">
                      {data.mind_today.reading_minutes > 0
                        ? `${data.mind_today.reading_minutes} min · ${data.mind_today.pages_read} págs`
                        : data.mind_today.active_book
                          ? data.mind_today.active_book.title
                          : 'Sin lectura registrada hoy'}
                    </p>
                    <p className="text-[12px] font-mono tabular-nums text-text-muted">
                      Racha {data.mind_today.reading_streak} d
                      {data.mind_today.meditation_minutes > 0
                        ? ` · Meditación ${data.mind_today.meditation_minutes}m`
                        : ''}
                    </p>
                  </div>
                </div>
                <Link href="/mente?tab=libros&new=reading" className="shrink-0">
                  <Button variant="secondary" size="sm">
                    Leer
                  </Button>
                </Link>
              </div>
            </Card>
          ) : null}

          {data.nutrition_today ? (
            <Card>
              <CardHeader
                title="Nutrición"
                action={
                  <Link
                    href="/nutricion"
                    className="text-[12px] text-text-secondary hover:text-text-primary inline-flex items-center gap-1"
                  >
                    <span>Abrir</span>
                    <ArrowRight className="size-3" />
                  </Link>
                }
              />
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Utensils
                    className="size-4 shrink-0"
                    style={{ color: 'var(--cat-nutrition-icon)' }}
                    strokeWidth={1.75}
                  />
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-text-primary truncate">
                      {data.nutrition_today.clean_meals_count}/{data.nutrition_today.clean_meals_target}{' '}
                      limpias · {Math.round(Number(data.nutrition_today.kcal))} kcal
                    </p>
                    <p className="text-[12px] font-mono tabular-nums text-text-muted">
                      P {Math.round(Number(data.nutrition_today.protein_g))}g · Agua{' '}
                      {data.nutrition_today.water_ml} ml
                    </p>
                  </div>
                </div>
                <Link href="/nutricion?new=quick" className="shrink-0">
                  <Button variant="secondary" size="sm">
                    Comida
                  </Button>
                </Link>
              </div>
            </Card>
          ) : null}

          {data.active_cycle ? (
            <Card>
              <CardHeader
                title={data.active_cycle.name}
                description={
                  cycleDay && cycleTotal ? `Día ${cycleDay} de ${cycleTotal}` : undefined
                }
                action={
                  <Link
                    href="/planner?tab=ciclo"
                    className="text-[12px] text-text-secondary hover:text-text-primary"
                  >
                    Ver
                  </Link>
                }
              />
              {data.cycle_goals.length === 0 ? (
                <p className="text-[13px] text-text-secondary">
                  Agrega tus 3 metas prioritarias del ciclo.
                </p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {data.cycle_goals.map((goal) => (
                    <li key={goal.id} className="flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-2 text-[13px]">
                        <span className="flex items-center gap-1.5 min-w-0">
                          <Target
                            className="size-3.5 shrink-0"
                            style={{ color: `var(--cat-${goal.category_slug ?? 'deep_work'}-icon)` }}
                          />
                          <span className="text-text-primary truncate">{goal.title}</span>
                        </span>
                        <span className="font-mono text-[11px] tabular-nums text-text-muted shrink-0">
                          {goal.progress_pct}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-surface-2 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${goal.progress_pct}%`,
                            backgroundColor: `var(--cat-${goal.category_slug ?? 'deep_work'}-icon)`,
                          }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          ) : null}
        </div>
      </div>

      <CheckinSheet
        open={checkinOpen}
        onClose={() => setCheckinOpen(false)}
        todayLocalDate={data.local_date}
        checkinTime={checkinTime}
        habits={data.habits}
        todayLogs={data.habit_logs_today}
        todayKeyBlocks={data.agenda_blocks.filter((b) => b.is_key_block)}
        weights={data.profile.score_weights}
        todayLifestyle={{
          earned: data.score.buckets.lifestyle.earned,
          possible: data.score.buckets.lifestyle.possible,
        }}
        todayCheckin={data.checkin}
        onSaved={() => load(data.profile.timezone)}
      />
    </div>
  );
}
