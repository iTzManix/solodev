import { describe, expect, test } from 'bun:test';
import { parseWorkoutSummaryText } from '@/modules/fitness/lib/text-parser';

describe('modules/fitness text-parser', () => {
  test('parses workout title, duration, exercises, F sets and PR badges', () => {
    const sample = `
Push
Duración: 1h 15m
Volumen: 1200 kg

Incline Bench Press
1. 30 kg x 10
2. 30 kg x 9
F. 25 kg x 12 PR

Cable Lateral Raise
W. 5 kg x 15
1. 7.5 kg x 12
`;

    const draft = parseWorkoutSummaryText(sample, '2026-12-23');
    expect(draft.title).toBe('Push');
    expect(draft.duration_s).toBe(4500);
    expect(draft.source).toBe('text_parse');
    expect(draft.exercises.length).toBe(2);

    expect(draft.exercises[0]?.name).toBe('Incline Bench Press');
    expect(draft.exercises[0]?.muscle_primary).toBe('chest');
    expect(draft.exercises[0]?.sets.length).toBe(3);
    expect(draft.exercises[0]?.sets[2]?.set_type).toBe('failure');
    expect(draft.exercises[0]?.sets[2]?.is_pr).toBe(true);

    expect(draft.exercises[1]?.sets[0]?.set_type).toBe('warmup');
  });

  test('converts lb weights to kg', () => {
    const draft = parseWorkoutSummaryText('Curl\n1. 100 lb x 8', '2026-12-23');
    expect(draft.exercises.length).toBe(1);
    const weight = draft.exercises[0]?.sets[0]?.weight_kg ?? 0;
    expect(Math.abs(weight - 45.36) < 0.05).toBe(true);
  });
});
