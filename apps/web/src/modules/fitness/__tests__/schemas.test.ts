import { describe, expect, test } from 'bun:test';
import {
  bodyMetricInputSchema,
  fitnessGoalInputSchema,
  workoutSessionDraftSchema,
} from '@/modules/fitness/schemas';

describe('modules/fitness schemas', () => {
  test('validates workout session draft', () => {
    const ok = workoutSessionDraftSchema.safeParse({
      kind: 'mma',
      title: 'Muay Thai Sparring',
      local_date: '2026-12-23',
      duration_s: 3600,
      feeling: 'good',
      effort_rpe: 8,
      details: { discipline: 'Muay Thai', rounds: 5, sparring: true },
      notes: 'Buen ritmo',
      exercises: [],
    });
    expect(ok.success).toBe(true);
  });

  test('rejects body metric without any measurement', () => {
    const bad = bodyMetricInputSchema.safeParse({
      local_date: '2026-12-23',
      weight_kg: null,
      waist_cm: null,
      body_fat_pct: null,
      note: '',
    });
    expect(bad.success).toBe(false);
  });

  test('validates fitness goal target > 0', () => {
    expect(
      fitnessGoalInputSchema.safeParse({
        metric: 'sessions_per_week',
        target_value: 5,
      }).success,
    ).toBe(true);

    expect(
      fitnessGoalInputSchema.safeParse({
        metric: 'sessions_per_week',
        target_value: 0,
      }).success,
    ).toBe(false);
  });
});
