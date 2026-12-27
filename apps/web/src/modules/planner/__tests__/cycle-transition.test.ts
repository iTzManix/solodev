import { describe, expect, test } from 'bun:test';
import { computeNextCycleSuggestion } from '@/modules/planner/lib/cycle-transition';
import type { CycleGoalRow, CycleRow } from '@/modules/planner/types';

describe('planner/lib/cycle-transition', () => {
  test('computes next 60-day cycle summary and cloneable goals', () => {
    const cycle: CycleRow = {
      id: 'c1',
      owner_id: 'u1',
      name: 'Plan 60 Días',
      starts_on: '2026-10-28',
      ends_on: '2026-12-26',
      status: 'active',
      created_at: '',
      updated_at: '',
      archived_at: null,
    };
    const goals: CycleGoalRow[] = [
      { id: 'g1', owner_id: 'u1', cycle_id: 'c1', title: 'MVP Go', category_id: null, priority: 1, progress_pct: 100, notes: '', created_at: '', updated_at: '' },
      { id: 'g2', owner_id: 'u1', cycle_id: 'c1', title: 'Inglés C1', category_id: null, priority: 2, progress_pct: 50, notes: '', created_at: '', updated_at: '' },
    ];
    const next = computeNextCycleSuggestion(cycle, goals, 1, '2026-12-27');
    expect(next.name).toBe('Plan 60 Días #2');
    expect(next.startsOn).toBe('2026-12-27');
    expect(next.endsOn).toBe('2027-02-24');
    expect(next.completedGoalsCount).toBe(1);
    expect(next.avgProgressPct).toBe(75);
    expect(next.cloneableGoals).toHaveLength(2);
  });
});
