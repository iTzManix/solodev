import { getIsoWeekday } from '@/shared/lib/date';
import type { ScoreWeights } from '@/shared/types/database';
import type {
  DailyScoreBreakdown,
  HabitLogStatus,
  HabitPolarity,
  ScoreBucket,
} from '@/modules/planner/types';

export type ScoreHabitInput = {
  id: string;
  polarity: HabitPolarity;
  points_weight: number;
  weekdays: number[];
  start_date: string;
};

export type ScoreBlockInput = {
  is_key_block: boolean;
  completed_at: string | null;
};

export type ScoreLifestyleInput = {
  earned: number;
  possible: number;
};

function roundOne(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Pure mirror of SQL RPC public.daily_score_breakdown(p_local_date).
 * Used for 0ms live previews inside the Check-in Sheet and unit testing.
 *
 * Rules:
 * - Only buckets with possible > 0 and weight > 0 participate; weights renormalize to 100.
 * - Habits with status === 'skipped' are excluded from numerator and denominator.
 * - Avoid habits earn points ONLY when explicitly confirmed 'done' (clean day).
 *   Pending (null) or 'relapsed' earn 0.
 */
export function computeDailyScoreBreakdown(input: {
  weights: ScoreWeights;
  habits: ScoreHabitInput[];
  logsByHabitId: Map<string, HabitLogStatus | null | undefined>;
  keyBlocks: ScoreBlockInput[];
  localDate: string;
  lifestyle?: ScoreLifestyleInput;
}): DailyScoreBreakdown {
  const isoDay = getIsoWeekday(input.localDate);
  const wBuild = Math.max(0, input.weights.build);
  const wAvoid = Math.max(0, input.weights.avoid);
  const wBlocks = Math.max(0, input.weights.blocks);
  const wLifestyle = Math.max(0, input.weights.lifestyle);

  let buildEarned = 0;
  let buildPossible = 0;
  let avoidEarned = 0;
  let avoidPossible = 0;

  for (const habit of input.habits) {
    if (habit.start_date > input.localDate) continue;
    if (!habit.weekdays.includes(isoDay)) continue;

    const status = input.logsByHabitId.get(habit.id) ?? null;
    if (status === 'skipped') continue;

    const weight = Math.max(1, Math.min(5, habit.points_weight));
    if (habit.polarity === 'build') {
      buildPossible += weight;
      if (status === 'done') buildEarned += weight;
    } else {
      avoidPossible += weight;
      if (status === 'done') avoidEarned += weight;
    }
  }

  let blocksEarned = 0;
  let blocksPossible = 0;
  for (const block of input.keyBlocks) {
    if (!block.is_key_block) continue;
    blocksPossible += 1;
    if (block.completed_at !== null) blocksEarned += 1;
  }

  const lifestyleEarned = Math.max(0, input.lifestyle?.earned ?? 0);
  const lifestylePossible = Math.max(0, input.lifestyle?.possible ?? 0);

  let activeWeight = 0;
  let weightedSum = 0;

  if (buildPossible > 0 && wBuild > 0) {
    activeWeight += wBuild;
    weightedSum += (buildEarned / buildPossible) * wBuild;
  }
  if (avoidPossible > 0 && wAvoid > 0) {
    activeWeight += wAvoid;
    weightedSum += (avoidEarned / avoidPossible) * wAvoid;
  }
  if (blocksPossible > 0 && wBlocks > 0) {
    activeWeight += wBlocks;
    weightedSum += (blocksEarned / blocksPossible) * wBlocks;
  }
  if (lifestylePossible > 0 && wLifestyle > 0) {
    activeWeight += wLifestyle;
    weightedSum += (lifestyleEarned / lifestylePossible) * wLifestyle;
  }

  const totalConfigured = wBuild + wAvoid + wBlocks + wLifestyle;
  const total =
    activeWeight > 0
      ? Math.min(100, Math.max(0, Math.round((weightedSum / activeWeight) * 100)))
      : 0;

  const makeBucket = (weight: number, earned: number, possible: number): ScoreBucket => {
    const active = possible > 0 && weight > 0 && activeWeight > 0;
    return {
      weight,
      effective_weight: active ? roundOne((weight / activeWeight) * 100) : 0,
      earned,
      possible,
      points: active ? roundOne(((earned / possible) * weight * 100) / activeWeight) : 0,
    };
  };

  return {
    total,
    normalized: activeWeight > 0 && activeWeight < totalConfigured,
    active_weight: activeWeight,
    buckets: {
      build: makeBucket(wBuild, buildEarned, buildPossible),
      avoid: makeBucket(wAvoid, avoidEarned, avoidPossible),
      blocks: makeBucket(wBlocks, blocksEarned, blocksPossible),
      lifestyle: makeBucket(wLifestyle, lifestyleEarned, lifestylePossible),
    },
  };
}
