import { describe, expect, test } from 'bun:test';
import { computeHabitStreak } from '@/modules/planner/lib/streaks';

describe('planner/lib/streaks', () => {
  test('counts consecutive done days and keeps streak open when today is pending', () => {
    const streak = computeHabitStreak(
      { id: 'h1', weekdays: [1, 2, 3, 4, 5, 6, 7], start_date: '2026-12-18' },
      [
        { local_date: '2026-12-18', status: 'done' },
        { local_date: '2026-12-19', status: 'done' },
        { local_date: '2026-12-20', status: 'skipped' }, // preserves streak
        { local_date: '2026-12-21', status: 'done' },
      ],
      '2026-12-22',
    );
    expect(streak.current_streak).toBe(3);
    expect(streak.best_streak).toBe(3);
    expect(streak.rate_30d).toBe(100);
  });

  test('resets current streak on relapse', () => {
    const streak = computeHabitStreak(
      { id: 'h2', weekdays: [1, 2, 3, 4, 5, 6, 7], start_date: '2026-12-18' },
      [
        { local_date: '2026-12-18', status: 'done' },
        { local_date: '2026-12-19', status: 'done' },
        { local_date: '2026-12-20', status: 'relapsed' },
        { local_date: '2026-12-21', status: 'done' },
      ],
      '2026-12-22',
    );
    expect(streak.current_streak).toBe(1);
    expect(streak.best_streak).toBe(2);
    expect(streak.rate_30d).toBe(75);
  });
});
