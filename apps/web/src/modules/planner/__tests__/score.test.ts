import { describe, expect, test } from 'bun:test';
import { computeDailyScoreBreakdown } from '@/modules/planner/lib/score';
import type { HabitLogStatus } from '@/modules/planner/types';

const DEFAULT_WEIGHTS = { build: 40, avoid: 25, blocks: 25, lifestyle: 10 };

describe('planner/lib/score (dynamic normalization)', () => {
  test('normalizes to 100/100 in F1 when lifestyle bucket has 0 items', () => {
    const logs = new Map<string, HabitLogStatus>([
      ['b1', 'done'],
      ['a1', 'done'],
    ]);
    const res = computeDailyScoreBreakdown({
      weights: DEFAULT_WEIGHTS,
      habits: [
        { id: 'b1', polarity: 'build', points_weight: 4, weekdays: [1, 2, 3, 4, 5, 6, 7], start_date: '2026-12-01' },
        { id: 'a1', polarity: 'avoid', points_weight: 5, weekdays: [1, 2, 3, 4, 5, 6, 7], start_date: '2026-12-01' },
      ],
      logsByHabitId: logs,
      keyBlocks: [{ is_key_block: true, completed_at: '2026-12-22T15:00:00Z' }],
      localDate: '2026-12-22',
    });

    expect(res.total).toBe(100);
    expect(res.normalized).toBe(true);
    expect(res.active_weight).toBe(90);
  });

  test('keeps avoid habits at 0 points while pending or relapsed', () => {
    const pendingLogs = new Map<string, HabitLogStatus>([['b1', 'done']]);
    const pending = computeDailyScoreBreakdown({
      weights: DEFAULT_WEIGHTS,
      habits: [
        { id: 'b1', polarity: 'build', points_weight: 3, weekdays: [1, 2, 3, 4, 5, 6, 7], start_date: '2026-12-01' },
        { id: 'a1', polarity: 'avoid', points_weight: 4, weekdays: [1, 2, 3, 4, 5, 6, 7], start_date: '2026-12-01' },
      ],
      logsByHabitId: pendingLogs,
      keyBlocks: [],
      localDate: '2026-12-22',
    });
    // build = 40/65 => 62 pts
    expect(pending.total).toBe(62);
    expect(pending.buckets.avoid.earned).toBe(0);

    const relapsedLogs = new Map<string, HabitLogStatus>([
      ['b1', 'done'],
      ['a1', 'relapsed'],
    ]);
    const relapsed = computeDailyScoreBreakdown({
      weights: DEFAULT_WEIGHTS,
      habits: [
        { id: 'b1', polarity: 'build', points_weight: 3, weekdays: [1, 2, 3, 4, 5, 6, 7], start_date: '2026-12-01' },
        { id: 'a1', polarity: 'avoid', points_weight: 4, weekdays: [1, 2, 3, 4, 5, 6, 7], start_date: '2026-12-01' },
      ],
      logsByHabitId: relapsedLogs,
      keyBlocks: [],
      localDate: '2026-12-22',
    });
    expect(relapsed.total).toBe(62);
  });

  test('excludes skipped habits from denominator and weights by points_weight', () => {
    const logs = new Map<string, HabitLogStatus>([
      ['b1', 'done'], // weight 5
      ['b2', 'skipped'], // excluded
    ]);
    const res = computeDailyScoreBreakdown({
      weights: { build: 100, avoid: 0, blocks: 0, lifestyle: 0 },
      habits: [
        { id: 'b1', polarity: 'build', points_weight: 5, weekdays: [1, 2, 3, 4, 5, 6, 7], start_date: '2026-12-01' },
        { id: 'b2', polarity: 'build', points_weight: 3, weekdays: [1, 2, 3, 4, 5, 6, 7], start_date: '2026-12-01' },
      ],
      logsByHabitId: logs,
      keyBlocks: [],
      localDate: '2026-12-22',
    });
    expect(res.total).toBe(100);
    expect(res.buckets.build.possible).toBe(5);
  });
});
