import { describe, expect, test } from 'bun:test';
import {
  computeWeeklyGoalStreak,
  computeWorkoutTotals,
  estimateEpley1RM,
  formatDurationSeconds,
  normalizeMuscleKey,
} from '@/modules/fitness/lib/calculations';

describe('modules/fitness calculations', () => {
  test('estimates 1RM using Epley formula', () => {
    expect(estimateEpley1RM(100, 1)).toBe(100);
    expect(estimateEpley1RM(100, 10)).toBe(133.3);
    expect(estimateEpley1RM(0, 10)).toBe(0);
  });

  test('computes totals excluding warmups from volume while counting all sets', () => {
    const totals = computeWorkoutTotals([
      {
        name: 'Incline Bench Press',
        muscle_primary: 'chest',
        sets: [
          { set_number: 1, set_type: 'warmup', weight_kg: 20, reps: 10, duration_s: null, distance_m: null, is_pr: false },
          { set_number: 2, set_type: 'normal', weight_kg: 30, reps: 10, duration_s: null, distance_m: null, is_pr: false },
          { set_number: 3, set_type: 'failure', weight_kg: 30, reps: 8, duration_s: null, distance_m: null, is_pr: true },
        ],
      },
    ]);

    expect(totals.totalSets).toBe(3);
    expect(totals.workingSets).toBe(2);
    expect(totals.failureSets).toBe(1);
    expect(totals.totalVolumeKg).toBe(540);
    expect(totals.recordsCount).toBe(1);
  });

  test('normalizes Spanish and English muscle names', () => {
    expect(normalizeMuscleKey('Pecho')).toBe('chest');
    expect(normalizeMuscleKey('Side Delts')).toBe('side_delts');
    expect(normalizeMuscleKey('cuádriceps')).toBe('quads');
    expect(normalizeMuscleKey('unknown_xyz')).toBe('other');
  });

  test('formats durations concisely', () => {
    expect(formatDurationSeconds(0)).toBe('0 m');
    expect(formatDurationSeconds(1800)).toBe('30 m');
    expect(formatDurationSeconds(3600)).toBe('1 h');
    expect(formatDurationSeconds(4500)).toBe('1 h 15 m');
  });

  test('computes weekly goal streak keeping current week in progress open', () => {
    const streak = computeWeeklyGoalStreak(
      {
        '2026-12-21': 2, // current week (in progress)
        '2026-12-14': 5,
        '2026-12-07': 6,
        '2026-11-30': 4, // miss
        '2026-11-23': 5,
        '2026-11-16': 5,
        '2026-11-09': 5,
      },
      5,
      '2026-12-21',
    );
    expect(streak.currentWeeks).toBe(2);
    expect(streak.bestWeeks).toBe(3);
  });
});
