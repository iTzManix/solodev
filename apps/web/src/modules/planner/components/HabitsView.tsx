'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Check, CheckCheck, Flame, Pencil, Plus, ShieldBan } from 'lucide-react';
import { getCachedView, invalidateViewCache, setCachedView } from '@/shared/lib/view-cache';
import {
  batchUpsertHabitLogs,
  deleteHabitLog,
  fetchHabitsWithLogs,
  upsertHabitLog,
} from '@/modules/planner/services/planner-service';
import type {
  HabitLogRow,
  HabitPolarity,
  HabitRow,
  HabitStreak,
  LifeCategoryRow,
} from '@/modules/planner/types';
import { Button } from '@/shared/ui/Button';
import { Card, CardHeader } from '@/shared/ui/Card';
import { Skeleton } from '@/shared/ui/Skeleton';
import { useToast } from '@/shared/ui/Toast';
import { cn } from '@/shared/lib/cn';
import { HabitSheet } from '@/modules/planner/components/HabitSheet';

export function HabitsView({
  categories,
  todayLocalDate,
  autoOpenNew = false,
}: {
  categories: LifeCategoryRow[];
  todayLocalDate: string;
  autoOpenNew?: boolean;
}) {
  const { toast } = useToast();
  const cacheKey = `planner:habits:${todayLocalDate}`;
  const cached = getCachedView<{ habits: HabitRow[]; logs: HabitLogRow[]; streaks: HabitStreak[] }>(cacheKey);
  const [habits, setHabits] = useState<HabitRow[]>(() => cached?.habits ?? []);
  const [logs, setLogs] = useState<HabitLogRow[]>(() => cached?.logs ?? []);
  const [streaks, setStreaks] = useState<HabitStreak[]>(() => cached?.streaks ?? []);
  const [loading, setLoading] = useState(() => !cached);

  const [sheetOpen, setSheetOpen] = useState(autoOpenNew);
  const [editingHabit, setEditingHabit] = useState<HabitRow | null>(null);
  const [defaultPolarity, setDefaultPolarity] = useState<HabitPolarity>('build');

  const reload = useCallback(async () => {
    const res = await fetchHabitsWithLogs(todayLocalDate);
    if (res.error || !res.data) {
      toast(res.error ?? 'Error al cargar hábitos', 'danger');
      setLoading(false);
      return;
    }
    setCachedView(cacheKey, res.data);
    invalidateViewCache('hoy:');
    setHabits(res.data.habits);
    setLogs(res.data.logs);
    setStreaks(res.data.streaks);
    setLoading(false);
  }, [cacheKey, todayLocalDate, toast]);

  useEffect(() => {
    let active = true;
    void fetchHabitsWithLogs(todayLocalDate).then((res) => {
      if (!active) return;
      if (res.data) {
        setCachedView(cacheKey, res.data);
        setHabits(res.data.habits);
        setLogs(res.data.logs);
        setStreaks(res.data.streaks);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [cacheKey, todayLocalDate]);

  const logByHabitId = useMemo(
    () => new Map(logs.map((l) => [l.habit_id, l])),
    [logs],
  );
  const streakByHabitId = useMemo(
    () => new Map(streaks.map((s) => [s.habit_id, s])),
    [streaks],
  );

  const buildHabits = habits.filter((h) => h.polarity === 'build');
  const avoidHabits = habits.filter((h) => h.polarity === 'avoid');
  const pendingAvoid = avoidHabits.filter((h) => !logByHabitId.has(h.id));

  const setStatus = async (habitId: string, status: 'done' | 'relapsed' | null) => {
    if (status === null) {
      const res = await deleteHabitLog(habitId, todayLocalDate);
      if (res.error) {
        toast(res.error, 'danger');
        return;
      }
    } else {
      const res = await upsertHabitLog({
        habit_id: habitId,
        local_date: todayLocalDate,
        status,
      });
      if (res.error) {
        toast(res.error, 'danger');
        return;
      }
    }
    await reload();
  };

  const confirmAllClean = async () => {
    if (pendingAvoid.length === 0) return;
    const res = await batchUpsertHabitLogs(
      pendingAvoid.map((h) => ({
        habit_id: h.id,
        local_date: todayLocalDate,
        status: 'done' as const,
      })),
    );
    if (res.error) {
      toast(res.error, 'danger');
      return;
    }
    toast('Anti-hábitos confirmados como limpios', 'success');
    await reload();
  };

  if (loading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton variant="card" className="h-48" />
        <Skeleton variant="card" className="h-48" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-text-secondary">
          Fecha local: <span className="font-mono tabular-nums text-text-primary">{todayLocalDate}</span>
        </p>
        <div className="flex items-center gap-2">
          <Link href="/hoy?checkin=1">
            <Button variant="secondary" size="sm">
              Abrir check-in 20:45
            </Button>
          </Link>
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setEditingHabit(null);
              setDefaultPolarity('build');
              setSheetOpen(true);
            }}
            icon={<Plus className="size-3.5" />}
          >
            Nuevo hábito
          </Button>
        </div>
      </div>

      {/* Build Habits */}
      <Card>
        <CardHeader
          title={`Hábitos a construir (${buildHabits.length})`}
          description="Suman al bloque de hábitos (40 pts base) según su peso."
          action={
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setEditingHabit(null);
                setDefaultPolarity('build');
                setSheetOpen(true);
              }}
              icon={<Plus className="size-3.5" />}
            >
              Añadir
            </Button>
          }
        />

        {buildHabits.length === 0 ? (
          <p className="text-[13px] text-text-secondary">Sin hábitos creados todavía.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border-subtle">
            {buildHabits.map((habit) => {
              const log = logByHabitId.get(habit.id);
              const done = log?.status === 'done';
              const st = streakByHabitId.get(habit.id);
              return (
                <li key={habit.id} className="flex items-center justify-between gap-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => void setStatus(habit.id, done ? null : 'done')}
                    className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <span
                      className={cn(
                        'size-5 rounded-xs border flex items-center justify-center shrink-0',
                        done
                          ? 'border-status-success bg-status-success-bg text-status-success'
                          : 'border-border-strong bg-surface-2',
                      )}
                    >
                      {done ? <Check className="size-3.5" strokeWidth={2.5} /> : null}
                    </span>
                    <div className="min-w-0">
                      <p
                        className={cn(
                          'text-[13px] font-medium truncate',
                          done ? 'text-text-secondary line-through' : 'text-text-primary',
                        )}
                      >
                        {habit.name}
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-text-muted flex items-center gap-2">
                        <span className="inline-flex items-center gap-0.5">
                          <Flame className="size-3" /> {st?.current_streak ?? 0}d
                        </span>
                        <span>30d: {st?.rate_30d ?? 0}%</span>
                        <span>peso {habit.points_weight}</span>
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    aria-label={`Editar ${habit.name}`}
                    onClick={() => {
                      setEditingHabit(habit);
                      setSheetOpen(true);
                    }}
                    className="text-text-muted hover:text-text-primary p-2 cursor-pointer"
                  >
                    <Pencil className="size-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {/* Avoid Habits */}
      <Card>
        <CardHeader
          title={`Hábitos a eliminar (${avoidHabits.length})`}
          description="Quedan en curso durante el día y se confirman limpios en el check-in nocturno."
          action={
            pendingAvoid.length > 0 ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void confirmAllClean()}
                icon={<CheckCheck className="size-3.5" />}
              >
                Confirmar todos limpios
              </Button>
            ) : null
          }
        />

        {avoidHabits.length === 0 ? (
          <p className="text-[13px] text-text-secondary">
            Sin anti-hábitos registrados todavía.
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-border-subtle">
            {avoidHabits.map((habit) => {
              const log = logByHabitId.get(habit.id);
              const status = log?.status ?? null;
              const st = streakByHabitId.get(habit.id);
              return (
                <li
                  key={habit.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 py-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ShieldBan
                      className="size-4 shrink-0"
                      style={{
                        color:
                          status === 'done'
                            ? 'var(--status-success)'
                            : status === 'relapsed'
                              ? 'var(--status-danger)'
                              : 'var(--text-muted)',
                      }}
                    />
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium text-text-primary truncate">
                        {habit.name}
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-text-muted">
                        Racha limpia: {st?.current_streak ?? 0}d · 30d: {st?.rate_30d ?? 0}% · peso{' '}
                        {habit.points_weight}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      size="sm"
                      variant={status === 'done' ? 'secondary' : 'ghost'}
                      onClick={() => void setStatus(habit.id, status === 'done' ? null : 'done')}
                      className={status === 'done' ? 'border-status-success text-status-success' : ''}
                    >
                      Limpio
                    </Button>
                    <Button
                      size="sm"
                      variant={status === 'relapsed' ? 'danger' : 'ghost'}
                      onClick={() =>
                        void setStatus(habit.id, status === 'relapsed' ? null : 'relapsed')
                      }
                    >
                      Recaída
                    </Button>
                    <button
                      type="button"
                      aria-label={`Editar ${habit.name}`}
                      onClick={() => {
                        setEditingHabit(habit);
                        setSheetOpen(true);
                      }}
                      className="text-text-muted hover:text-text-primary p-2 cursor-pointer"
                    >
                      <Pencil className="size-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <HabitSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        editingHabit={editingHabit}
        defaultDate={todayLocalDate}
        defaultPolarity={defaultPolarity}
        categories={categories}
        onSaved={reload}
      />
    </div>
  );
}
