import { addDays, diffDays, getIsoWeekday } from '@/shared/lib/date';
import type { HabitLogStatus, HabitStreak } from '@/modules/planner/types';

export type StreakHabitInput = {
  id: string;
  weekdays: number[];
  start_date: string;
};

export type StreakLogEntry = {
  local_date: string;
  status: HabitLogStatus;
};

/**
 * Pure mirror of SQL RPC public.habit_streaks(p_reference_date).
 * - 'done' increments streak and counts toward 30d/60d rates.
 * - 'skipped' preserves streak without incrementing and is excluded from denominators.
 * - Pending on referenceDate keeps yesterday's active streak open.
 * - Missing past day or 'relapsed' breaks streak.
 */
export function computeHabitStreak(
  habit: StreakHabitInput,
  logs: StreakLogEntry[],
  referenceDate: string,
): HabitStreak {
  const statusByDate = new Map<string, HabitLogStatus>();
  for (const log of logs) {
    statusByDate.set(log.local_date, log.status);
  }

  const maxLookbackDate = addDays(referenceDate, -365);
  const scanStart = habit.start_date > maxLookbackDate ? habit.start_date : maxLookbackDate;
  const totalDays = diffDays(scanStart, referenceDate);

  if (totalDays < 0) {
    return {
      habit_id: habit.id,
      current_streak: 0,
      best_streak: 0,
      done_30d: 0,
      scheduled_30d: 0,
      rate_30d: 0,
      done_60d: 0,
      scheduled_60d: 0,
      rate_60d: 0,
    };
  }

  const window30Start = addDays(referenceDate, -29);
  const window60Start = addDays(referenceDate, -59);

  let bestStreak = 0;
  let running = 0;
  let done30 = 0;
  let sched30 = 0;
  let done60 = 0;
  let sched60 = 0;

  for (let i = 0; i <= totalDays; i += 1) {
    const day = addDays(scanStart, i);
    const iso = getIsoWeekday(day);
    if (!habit.weekdays.includes(iso)) continue;

    const status = statusByDate.get(day);
    if (status === 'done') {
      running += 1;
      if (running > bestStreak) bestStreak = running;
      if (day >= window30Start) {
        done30 += 1;
        sched30 += 1;
      }
      if (day >= window60Start) {
        done60 += 1;
        sched60 += 1;
      }
    } else if (status === 'skipped') {
      // Preserves streak & excluded from denominator
    } else if (day < referenceDate || status === 'relapsed') {
      running = 0;
      if (day >= window30Start) sched30 += 1;
      if (day >= window60Start) sched60 += 1;
    }
  }

  let currentStreak = 0;
  for (let i = 0; i <= totalDays; i += 1) {
    const day = addDays(referenceDate, -i);
    const iso = getIsoWeekday(day);
    if (!habit.weekdays.includes(iso)) continue;

    const status = statusByDate.get(day);
    if (status === 'done') {
      currentStreak += 1;
    } else if (status === 'skipped') {
      // Preserves streak
    } else if (day === referenceDate && !status) {
      // Pending today keeps yesterday's streak alive
    } else {
      break;
    }
  }

  return {
    habit_id: habit.id,
    current_streak: currentStreak,
    best_streak: bestStreak,
    done_30d: done30,
    scheduled_30d: sched30,
    rate_30d: sched30 > 0 ? Math.round((done30 / sched30) * 100) : 0,
    done_60d: done60,
    scheduled_60d: sched60,
    rate_60d: sched60 > 0 ? Math.round((done60 / sched60) * 100) : 0,
  };
}
