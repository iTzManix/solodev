import { describe, expect, test } from 'bun:test';
import {
  JOURNAL_TEMPLATES,
  computeBookProgressPct,
  computeConsecutiveDayStreak,
  computeElapsedSeconds,
  computePagesPerMinute,
  computeRemainingSeconds,
  formatDurationClock,
  parseTagsInput,
} from '@/modules/mind/lib/calculations';

describe('mind/lib/calculations', () => {
  test('computePagesPerMinute calculates rounded pace and rejects invalid inputs', () => {
    expect(computePagesPerMinute(30, 60)).toBe(0.5);
    expect(computePagesPerMinute(25, 30)).toBe(0.83);
    expect(computePagesPerMinute(0, 20)).toBe(0);
    expect(computePagesPerMinute(10, 0)).toBeNull();
    expect(computePagesPerMinute(-5, 10)).toBeNull();
  });

  test('computeBookProgressPct clamps bounds and handles unknown total', () => {
    expect(computeBookProgressPct(50, 200)).toBe(25);
    expect(computeBookProgressPct(250, 200)).toBe(100);
    expect(computeBookProgressPct(-5, 200)).toBe(0);
    expect(computeBookProgressPct(40, null)).toBeNull();
    expect(computeBookProgressPct(40, 0)).toBeNull();
  });

  test('computeElapsedSeconds survives pauses and device sleep jumps', () => {
    const base = 1_700_000_000_000;
    expect(
      computeElapsedSeconds(
        {
          bookId: 'b1',
          startedAtMs: base,
          accumulatedMs: 30_000,
          running: true,
          startPage: 10,
        },
        base + 125_000,
      ),
    ).toBe(155);

    expect(
      computeElapsedSeconds(
        {
          bookId: 'b1',
          startedAtMs: base,
          accumulatedMs: 60_000,
          running: false,
          startPage: 10,
        },
        base + 300_000,
      ),
    ).toBe(60);
  });

  test('computeRemainingSeconds counts down and clamps at zero', () => {
    const base = 1_700_000_000_000;
    expect(
      computeRemainingSeconds(
        {
          targetSeconds: 600,
          startedAtMs: base,
          accumulatedMs: 60_000,
          running: true,
          technique: 'Respiración',
          completedNotified: false,
        },
        base + 120_000,
      ),
    ).toBe(420);

    expect(
      computeRemainingSeconds(
        {
          targetSeconds: 60,
          startedAtMs: base,
          accumulatedMs: 0,
          running: true,
          technique: 'Silencio',
          completedNotified: false,
        },
        base + 90_000,
      ),
    ).toBe(0);
  });

  test('formatDurationClock formats MM:SS and H:MM:SS', () => {
    expect(formatDurationClock(0)).toBe('00:00');
    expect(formatDurationClock(75)).toBe('01:15');
    expect(formatDurationClock(3661)).toBe('1:01:01');
  });

  test('computeConsecutiveDayStreak calculates current and best streaks', () => {
    expect(computeConsecutiveDayStreak([], '2026-12-23')).toEqual({ current: 0, best: 0 });
    expect(
      computeConsecutiveDayStreak(
        ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-21', '2026-12-22'],
        '2026-12-23',
      ),
    ).toEqual({ current: 2, best: 4 });
    expect(
      computeConsecutiveDayStreak(['2026-12-20', '2026-12-21'], '2026-12-23'),
    ).toEqual({ current: 0, best: 2 });
  });

  test('parseTagsInput trims, lowercases, deduplicates, and caps at 12', () => {
    expect(parseTagsInput(' Enfoque, startup , ENFOQUE, , calma ')).toEqual([
      'enfoque',
      'startup',
      'calma',
    ]);
    const many = Array.from({ length: 20 }, (_, i) => `tag${i}`).join(',');
    expect(parseTagsInput(many).length).toBe(12);
  });

  test('JOURNAL_TEMPLATES exposes all 4 agreed templates', () => {
    expect(Object.keys(JOURNAL_TEMPLATES).sort()).toEqual([
      'daily_review',
      'free',
      'reflection',
      'weekly_review',
    ]);
  });
});
