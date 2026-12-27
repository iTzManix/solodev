import { addDays } from '@/shared/lib/date';
import type { CycleGoalRow, CycleRow } from '@/modules/planner/types';

export type NextCycleSuggestion = {
  name: string;
  startsOn: string;
  endsOn: string;
  completedGoalsCount: number;
  avgProgressPct: number;
  cloneableGoals: Array<{
    id: string;
    title: string;
    category_id: string | null;
    priority: number;
    previousProgress: number;
  }>;
};

export function computeNextCycleSuggestion(
  currentCycle: CycleRow,
  currentGoals: CycleGoalRow[],
  existingCycleCount: number,
  todayLocalDate: string,
): NextCycleSuggestion {
  const avgProgressPct =
    currentGoals.length > 0
      ? Math.round(
          currentGoals.reduce((acc, g) => acc + g.progress_pct, 0) / currentGoals.length,
        )
      : 0;
  const completedGoalsCount = currentGoals.filter((g) => g.progress_pct >= 100).length;

  const baseName = currentCycle.name.replace(/\s+#\d+$/, '').trim() || 'Plan 60 Días';
  const nextNumber = Math.max(2, existingCycleCount + 1);
  const startsOn = todayLocalDate;
  const endsOn = addDays(todayLocalDate, 59);

  return {
    name: `${baseName} #${nextNumber}`,
    startsOn,
    endsOn,
    completedGoalsCount,
    avgProgressPct,
    cloneableGoals: currentGoals
      .slice()
      .sort((a, b) => a.priority - b.priority)
      .map((g) => ({
        id: g.id,
        title: g.title,
        category_id: g.category_id,
        priority: g.priority,
        previousProgress: g.progress_pct,
      })),
  };
}
