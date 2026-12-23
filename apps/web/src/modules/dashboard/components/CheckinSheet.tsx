'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check, CheckCheck, Minus, RotateCcw, ShieldAlert } from 'lucide-react';
import { addDays, formatLongLocalDate, getIsoWeekday } from '@/shared/lib/date';
import { computeDailyScoreBreakdown } from '@/modules/planner/lib/score';
import {
  batchUpsertHabitLogs,
  fetchHabitLogsForDate,
  saveDailyCheckin,
} from '@/modules/planner/services/planner-service';
import type {
  AgendaBlock,
  DailyCheckinRow,
  HabitLogRow,
  HabitLogStatus,
  HabitWithMeta,
} from '@/modules/planner/types';
import type { ScoreWeights } from '@/shared/types/database';
import { Button } from '@/shared/ui/Button';
import { Field, Input } from '@/shared/ui/Input';
import { Sheet } from '@/shared/ui/Sheet';
import { useToast } from '@/shared/ui/Toast';
import { cn } from '@/shared/lib/cn';

function CheckinFormBody({
  targetDate,
  habits,
  initialLogs,
  keyBlocks,
  weights,
  lifestyle,
  existingCheckin,
  onSaved,
}: {
  targetDate: string;
  habits: HabitWithMeta[];
  initialLogs: HabitLogRow[];
  keyBlocks: AgendaBlock[];
  weights: ScoreWeights;
  lifestyle?: { earned: number; possible: number };
  existingCheckin: DailyCheckinRow | null;
  onSaved: () => Promise<void>;
}) {
  const { toast } = useToast();
  const isoDay = getIsoWeekday(targetDate);

  const scheduledHabits = useMemo(
    () => habits.filter((h) => h.start_date <= targetDate && h.weekdays.includes(isoDay)),
    [habits, isoDay, targetDate],
  );
  const buildHabits = useMemo(
    () => scheduledHabits.filter((h) => h.polarity === 'build'),
    [scheduledHabits],
  );
  const avoidHabits = useMemo(
    () => scheduledHabits.filter((h) => h.polarity === 'avoid'),
    [scheduledHabits],
  );

  const [draftStatuses, setDraftStatuses] = useState<Map<string, HabitLogStatus | null>>(() => {
    const map = new Map<string, HabitLogStatus | null>();
    for (const log of initialLogs) {
      map.set(log.habit_id, log.status);
    }
    return map;
  });

  const [mood, setMood] = useState<number | null>(existingCheckin?.mood ?? null);
  const [energy, setEnergy] = useState<number | null>(existingCheckin?.energy ?? null);
  const [sleepHours, setSleepHours] = useState<string>(
    existingCheckin?.sleep_hours !== null && existingCheckin?.sleep_hours !== undefined
      ? String(existingCheckin.sleep_hours)
      : '',
  );
  const [winsNote, setWinsNote] = useState(existingCheckin?.wins_note ?? '');
  const [improveNote, setImproveNote] = useState(existingCheckin?.improve_note ?? '');
  const [saving, setSaving] = useState(false);

  const liveScore = useMemo(
    () =>
      computeDailyScoreBreakdown({
        weights,
        habits: scheduledHabits,
        logsByHabitId: draftStatuses,
        keyBlocks,
        localDate: targetDate,
        lifestyle,
      }),
    [keyBlocks, draftStatuses, scheduledHabits, targetDate, weights, lifestyle],
  );

  const setStatus = (habitId: string, next: HabitLogStatus | null) => {
    setDraftStatuses((prev) => {
      const copy = new Map(prev);
      copy.set(habitId, next);
      return copy;
    });
  };

  const confirmAllAvoidClean = () => {
    setDraftStatuses((prev) => {
      const copy = new Map(prev);
      for (const h of avoidHabits) {
        if (!copy.get(h.id)) {
          copy.set(h.id, 'done');
        }
      }
      return copy;
    });
  };

  const handleSave = async () => {
    setSaving(true);
    const entries: Array<{ habit_id: string; local_date: string; status: HabitLogStatus }> = [];
    for (const habit of scheduledHabits) {
      const status = draftStatuses.get(habit.id);
      if (status) {
        entries.push({ habit_id: habit.id, local_date: targetDate, status });
      }
    }

    const batchRes = await batchUpsertHabitLogs(entries);
    if (batchRes.error) {
      setSaving(false);
      toast(batchRes.error, 'danger');
      return;
    }

    const parsedSleep = sleepHours.trim() ? Number.parseFloat(sleepHours.replace(',', '.')) : null;
    const sleepValue =
      parsedSleep !== null && Number.isFinite(parsedSleep) && parsedSleep >= 0 && parsedSleep <= 24
        ? parsedSleep
        : null;

    const checkinRes = await saveDailyCheckin({
      local_date: targetDate,
      score: liveScore.total,
      score_breakdown: liveScore as unknown as Record<string, unknown>,
      mood,
      energy,
      sleep_hours: sleepValue,
      wins_note: winsNote.trim(),
      improve_note: improveNote.trim(),
    });

    setSaving(false);
    if (checkinRes.error) {
      toast(checkinRes.error, 'danger');
      return;
    }

    toast(`Check-in guardado (${liveScore.total}/100)`, 'success');
    await onSaved();
  };

  const pendingAvoidCount = avoidHabits.filter((h) => !draftStatuses.get(h.id)).length;

  return (
    <div className="flex flex-col gap-5">
      <div className="rounded-md border border-border-default bg-surface-2 p-3.5 flex items-center justify-between gap-3">
        <div>
          <p className="text-[12px] text-text-secondary">Punteo estimado</p>
          <p className="text-[22px] font-semibold font-mono tabular-nums text-text-primary leading-tight">
            {liveScore.total}{' '}
            <span className="text-[13px] text-text-muted font-normal">/ 100</span>
          </p>
        </div>
        <div className="h-2 flex-1 max-w-[160px] rounded-full bg-surface-1 border border-border-subtle overflow-hidden">
          <div
            className="h-full rounded-full transition-[width] duration-[var(--duration-fast)]"
            style={{
              width: `${liveScore.total}%`,
              backgroundColor:
                liveScore.total >= 80
                  ? 'var(--status-success)'
                  : liveScore.total >= 50
                    ? 'var(--cat-deep_work-icon)'
                    : 'var(--status-warning)',
            }}
          />
        </div>
      </div>

      {/* Build Habits */}
      {buildHabits.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h3 className="text-[13px] font-semibold text-text-primary">
            Hábitos a construir ({buildHabits.filter((h) => draftStatuses.get(h.id) === 'done').length}/{buildHabits.length})
          </h3>
          <div className="flex flex-col gap-1.5">
            {buildHabits.map((habit) => {
              const status = draftStatuses.get(habit.id) ?? null;
              return (
                <div
                  key={habit.id}
                  className="flex items-center justify-between gap-2 rounded-sm border border-border-subtle bg-surface-1 px-3 min-h-[48px]"
                >
                  <button
                    type="button"
                    onClick={() => setStatus(habit.id, status === 'done' ? null : 'done')}
                    className="flex items-center gap-2.5 flex-1 text-left py-2 cursor-pointer"
                  >
                    <span
                      className={cn(
                        'size-5 rounded-xs border flex items-center justify-center shrink-0',
                        status === 'done'
                          ? 'border-status-success bg-status-success-bg text-status-success'
                          : 'border-border-strong bg-surface-2',
                      )}
                    >
                      {status === 'done' ? <Check className="size-3.5" strokeWidth={2.5} /> : null}
                    </span>
                    <span
                      className={cn(
                        'text-[13px] leading-snug',
                        status === 'done' ? 'text-text-secondary line-through' : 'text-text-primary',
                      )}
                    >
                      {habit.name}
                    </span>
                  </button>
                  <button
                    type="button"
                    title="Omitir por hoy (no rompe racha)"
                    aria-label={`Omitir ${habit.name}`}
                    onClick={() => setStatus(habit.id, status === 'skipped' ? null : 'skipped')}
                    className={cn(
                      'inline-flex items-center justify-center min-w-[36px] min-h-[36px] rounded-xs text-[11px] border cursor-pointer',
                      status === 'skipped'
                        ? 'border-border-strong bg-surface-3 text-text-primary'
                        : 'border-transparent text-text-muted hover:bg-surface-2',
                    )}
                  >
                    <Minus className="size-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Avoid Habits */}
      {avoidHabits.length > 0 ? (
        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[13px] font-semibold text-text-primary">
              Anti-hábitos ({avoidHabits.filter((h) => draftStatuses.get(h.id) === 'done').length}/{avoidHabits.length})
            </h3>
            {pendingAvoidCount > 0 ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={confirmAllAvoidClean}
                icon={<CheckCheck className="size-3.5" strokeWidth={1.75} />}
              >
                Confirmar todos limpios
              </Button>
            ) : null}
          </div>
          <div className="flex flex-col gap-1.5">
            {avoidHabits.map((habit) => {
              const status = draftStatuses.get(habit.id) ?? null;
              return (
                <div
                  key={habit.id}
                  className="flex items-center justify-between gap-2 rounded-sm border border-border-subtle bg-surface-1 px-3 py-2 min-h-[48px]"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] text-text-primary truncate">{habit.name}</p>
                    <p className="text-[11px] text-text-muted">
                      {status === 'done'
                        ? 'Día limpio'
                        : status === 'relapsed'
                          ? 'Recaída registrada'
                          : 'En curso'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setStatus(habit.id, status === 'done' ? null : 'done')}
                      className={cn(
                        'px-2.5 min-h-[36px] rounded-xs border text-[12px] font-medium cursor-pointer',
                        status === 'done'
                          ? 'border-status-success bg-status-success-bg text-status-success'
                          : 'border-border-default bg-surface-2 text-text-secondary hover:text-text-primary',
                      )}
                    >
                      Limpio
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatus(habit.id, status === 'relapsed' ? null : 'relapsed')}
                      className={cn(
                        'px-2.5 min-h-[36px] rounded-xs border text-[12px] font-medium cursor-pointer',
                        status === 'relapsed'
                          ? 'border-status-danger bg-status-danger-bg text-status-danger'
                          : 'border-border-default bg-surface-2 text-text-secondary hover:text-status-danger',
                      )}
                    >
                      Recaída
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {scheduledHabits.length === 0 ? (
        <div className="rounded-sm border border-border-subtle bg-surface-2 p-3 text-[13px] text-text-secondary flex items-center gap-2">
          <ShieldAlert className="size-4 shrink-0 text-text-muted" />
          <span>No tienes hábitos activos para esta fecha todavía.</span>
        </div>
      ) : null}

      {/* Mood, Energy & Sleep */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border-subtle">
        <div className="flex flex-col gap-1.5">
          <span className="text-[12px] font-medium text-text-secondary">Ánimo (1–5)</span>
          <div className="grid grid-cols-5 gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setMood(mood === n ? null : n)}
                className={cn(
                  'min-h-[40px] rounded-xs border font-mono text-[13px] cursor-pointer',
                  mood === n
                    ? 'border-accent-focus bg-surface-3 text-text-primary'
                    : 'border-border-default bg-surface-2 text-text-secondary',
                )}
              >
                {n}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-[12px] font-medium text-text-secondary">Energía (1–5)</span>
          <div className="grid grid-cols-5 gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setEnergy(energy === n ? null : n)}
                className={cn(
                  'min-h-[40px] rounded-xs border font-mono text-[13px] cursor-pointer',
                  energy === n
                    ? 'border-accent-focus bg-surface-3 text-text-primary'
                    : 'border-border-default bg-surface-2 text-text-secondary',
                )}
              >
                {n}
              </button>
            ))}
          </div>
        </div>

        <Field id="checkin-sleep" label="Horas de sueño" className="sm:col-span-2">
          <Input
            id="checkin-sleep"
            type="text"
            inputMode="decimal"
            placeholder="7.5"
            value={sleepHours}
            onChange={(e) => setSleepHours(e.target.value)}
            className="font-mono tabular-nums max-w-[140px]"
          />
        </Field>
      </section>

      <Field id="checkin-wins" label="¿Qué salió bien?">
        <textarea
          id="checkin-wins"
          rows={2}
          maxLength={4000}
          value={winsNote}
          onChange={(e) => setWinsNote(e.target.value)}
          placeholder="Logros concretos del día"
          className="w-full rounded-sm bg-surface-2 border border-border-default px-3 py-2 text-text-primary placeholder:text-text-muted focus:border-accent-focus focus:bg-surface-1 resize-none"
        />
      </Field>

      <Field id="checkin-improve" label="¿Qué ajustar mañana?">
        <textarea
          id="checkin-improve"
          rows={2}
          maxLength={4000}
          value={improveNote}
          onChange={(e) => setImproveNote(e.target.value)}
          placeholder="Una sola mejora clara"
          className="w-full rounded-sm bg-surface-2 border border-border-default px-3 py-2 text-text-primary placeholder:text-text-muted focus:border-accent-focus focus:bg-surface-1 resize-none"
        />
      </Field>

      <Button variant="primary" loading={saving} onClick={() => void handleSave()} className="w-full">
        Guardar check-in
      </Button>
    </div>
  );
}

export function CheckinSheet({
  open,
  onClose,
  todayLocalDate,
  checkinTime,
  habits,
  todayLogs,
  todayKeyBlocks,
  weights,
  todayLifestyle,
  todayCheckin,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  todayLocalDate: string;
  checkinTime: string;
  habits: HabitWithMeta[];
  todayLogs: HabitLogRow[];
  todayKeyBlocks: AgendaBlock[];
  weights: ScoreWeights;
  todayLifestyle?: { earned: number; possible: number };
  todayCheckin: DailyCheckinRow | null;
  onSaved: () => Promise<void>;
}) {
  const [dayMode, setDayMode] = useState<'today' | 'yesterday'>('today');
  const yesterdayDate = useMemo(() => addDays(todayLocalDate, -1), [todayLocalDate]);
  const targetDate = dayMode === 'today' ? todayLocalDate : yesterdayDate;

  const [yesterdayLogs, setYesterdayLogs] = useState<HabitLogRow[] | null>(null);

  useEffect(() => {
    if (!open || dayMode !== 'yesterday') return;
    let active = true;
    void fetchHabitLogsForDate(yesterdayDate).then((res) => {
      if (active) setYesterdayLogs(res.data ?? []);
    });
    return () => {
      active = false;
    };
  }, [dayMode, open, yesterdayDate]);

  const activeLogs = dayMode === 'today' ? todayLogs : yesterdayLogs;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={`Check-in nocturno · ${checkinTime}`}
      description={formatLongLocalDate(targetDate)}
    >
      <div className="mb-4 grid grid-cols-2 rounded-sm border border-border-default bg-surface-2 p-0.5 gap-0.5">
        <button
          type="button"
          onClick={() => setDayMode('today')}
          className={cn(
            'min-h-[38px] rounded-xs text-[13px] font-medium cursor-pointer',
            dayMode === 'today'
              ? 'bg-surface-1 text-text-primary border border-border-default'
              : 'text-text-secondary border border-transparent',
          )}
        >
          Hoy
        </button>
        <button
          type="button"
          onClick={() => {
            setYesterdayLogs(null);
            setDayMode('yesterday');
          }}
          className={cn(
            'min-h-[38px] rounded-xs text-[13px] font-medium cursor-pointer inline-flex items-center justify-center gap-1.5',
            dayMode === 'yesterday'
              ? 'bg-surface-1 text-text-primary border border-border-default'
              : 'text-text-secondary border border-transparent',
          )}
        >
          <RotateCcw className="size-3.5" strokeWidth={1.75} />
          <span>Ayer</span>
        </button>
      </div>

      {activeLogs === null ? (
        <p className="text-[13px] text-text-secondary py-4">Cargando registros de ayer...</p>
      ) : (
        <CheckinFormBody
          key={targetDate}
          targetDate={targetDate}
          habits={habits}
          initialLogs={activeLogs}
          keyBlocks={dayMode === 'today' ? todayKeyBlocks : []}
          weights={weights}
          lifestyle={dayMode === 'today' ? todayLifestyle : undefined}
          existingCheckin={dayMode === 'today' ? todayCheckin : null}
          onSaved={async () => {
            await onSaved();
            onClose();
          }}
        />
      )}
    </Sheet>
  );
}
