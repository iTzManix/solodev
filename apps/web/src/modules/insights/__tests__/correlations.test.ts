import { describe, expect, test } from 'bun:test';
import {
  buildDeterministicCorrelations,
  buildWeeklyJournalMarkdown,
  computePearsonCorrelation,
} from '@/modules/insights/lib/correlations';
import type { CrossModuleOverviewPayload, DailyCrossPoint } from '@/modules/insights/types';

function makeDay(index: number, overrides: Partial<DailyCrossPoint> = {}): DailyCrossPoint {
  const dayNum = String(index + 1).padStart(2, '0');
  return {
    local_date: `2026-12-${dayNum}`,
    score: 70,
    mood: 4,
    energy: 4,
    sleep_hours: 7.5,
    workout_sessions: 1,
    workout_volume_kg: 5000,
    workout_minutes: 60,
    clean_meals: 3,
    total_meals: 3,
    water_ml: 3000,
    reading_minutes: 30,
    reading_pages: 20,
    meditation_minutes: 10,
    habits_done: 6,
    habits_relapsed: 0,
    expense_bob: 50,
    income_bob: 0,
    cooldown_saved_bob: 0,
    ...overrides,
  };
}

describe('insights/lib/correlations', () => {
  test('computePearsonCorrelation handles positive, negative, constant and small samples', () => {
    expect(computePearsonCorrelation([[1, 2], [2, 4], [3, 6]])).toBeNull();
    expect(computePearsonCorrelation([[1, 1], [1, 2], [1, 3], [1, 4], [1, 5]])).toBeNull();
    expect(
      computePearsonCorrelation([
        [1, 2],
        [2, 4],
        [3, 6],
        [4, 8],
        [5, 10],
      ]),
    ).toBe(1);
    expect(
      computePearsonCorrelation([
        [1, 10],
        [2, 8],
        [3, 6],
        [4, 4],
        [5, 2],
      ]),
    ).toBe(-1);
  });

  test('buildDeterministicCorrelations computes all 4 cross-module insights', () => {
    const daily: DailyCrossPoint[] = [
      makeDay(0, { sleep_hours: 8, score: 88, workout_sessions: 1, clean_meals: 3, water_ml: 3100, energy: 5, reading_minutes: 30, habits_done: 7 }),
      makeDay(1, { sleep_hours: 7.5, score: 84, workout_sessions: 1, clean_meals: 3, water_ml: 2900, energy: 4, meditation_minutes: 15, habits_done: 6 }),
      makeDay(2, { sleep_hours: 5.5, score: 56, workout_sessions: 0, clean_meals: 1, water_ml: 1200, energy: 2, reading_minutes: 0, meditation_minutes: 0, habits_done: 2, habits_relapsed: 1 }),
      makeDay(3, { sleep_hours: 6, score: 60, workout_sessions: 0, clean_meals: 1, water_ml: 1500, energy: 3, reading_minutes: 0, meditation_minutes: 0, habits_done: 3, cooldown_saved_bob: 120 }),
      makeDay(4, { sleep_hours: 8, score: 90, workout_sessions: 1, clean_meals: 3, water_ml: 3200, energy: 5, reading_minutes: 40, habits_done: 8 }),
    ];

    const overview: CrossModuleOverviewPayload = {
      reference_date: '2026-12-05',
      from_date: '2026-12-01',
      days: 14,
      week_start: '2026-11-29',
      week_end: '2026-12-05',
      daily_series: daily,
      weekly_series: [],
      weekly_review: {
        avg_score: 75.6,
        prev_avg_score: 70,
        checkins_count: 5,
        avg_sleep_hours: 7,
        avg_energy: 3.8,
        avg_mood: 4,
        workout_sessions: 3,
        prev_workout_sessions: 2,
        workout_volume_kg: 15000,
        workout_minutes: 180,
        clean_meals_total: 11,
        clean_days_count: 3,
        avg_water_ml: 2380,
        water_target_ml: 3000,
        clean_meals_target: 3,
        reading_minutes: 70,
        reading_pages: 45,
        meditation_minutes: 15,
        expense_bob: 250,
        prev_expense_bob: 300,
        income_bob: 0,
        cooldown_saved_bob: 120,
        cooldown_skipped_count: 1,
        active_cycle: null,
        cycle_goals: [{ id: 'g1', title: 'MVP Go', priority: 1, progress_pct: 55 }],
        wins: [{ local_date: '2026-12-05', wins_note: 'Deploy limpio', improve_note: 'Dormir antes', score: 90 }],
        habits_performance: [
          { id: 'h1', name: 'Agua 3 L', polarity: 'build', done_7d: 6, relapsed_7d: 0, expected_7d: 7, rate_7d: 86, current_streak: 4 },
          { id: 'h2', name: '0 Shorts', polarity: 'avoid', done_7d: 3, relapsed_7d: 1, expected_7d: 7, rate_7d: 43, current_streak: 0 },
        ],
        weekly_journal_exists: false,
        latest_weekly_journal_id: null,
        ai_enabled: true,
      },
    };

    const cards = buildDeterministicCorrelations(overview);
    expect(cards).toHaveLength(4);
    expect(cards[0]?.id).toBe('sleep_fitness');
    expect(cards[0]?.status).toBe('positive');
    expect(cards[1]?.id).toBe('nutrition_score');
    expect(cards[1]?.status).toBe('positive');
    expect(cards[2]?.id).toBe('mind_habits');
    expect(cards[2]?.status).toBe('positive');
    expect(cards[3]?.id).toBe('money_cooldown');
    expect(cards[3]?.status).toBe('positive');
    expect(cards[3]?.headline).toContain('-17%');

    const md = buildWeeklyJournalMarkdown(overview.weekly_review, overview.week_start, overview.week_end);
    expect(md).toContain('## Resumen automático');
    expect(md).toContain('MVP Go');
    expect(md).toContain('Deploy limpio');
    expect(md).toContain('Agua 3 L');
    expect(md).toContain('0 Shorts');
  });
});
