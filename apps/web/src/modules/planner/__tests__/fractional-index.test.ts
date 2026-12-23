import { describe, expect, test } from 'bun:test';
import { computeFractionalPosition } from '@/modules/planner/lib/fractional-index';

describe('planner/lib/fractional-index', () => {
  test('computes clean positions for empty, top, middle and bottom inserts', () => {
    expect(computeFractionalPosition(null, null)).toBe(1000);
    expect(computeFractionalPosition(null, 1000)).toBe(500);
    expect(computeFractionalPosition(1000, null)).toBe(2000);
    expect(computeFractionalPosition(1000, 2000)).toBe(1500);
  });
});
