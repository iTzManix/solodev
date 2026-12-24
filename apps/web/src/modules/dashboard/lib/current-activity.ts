import { timeToMinutes } from '@/shared/lib/date';
import type { AgendaBlock } from '@/modules/planner/types';

export type CurrentActivityState = {
  activeBlock: AgendaBlock | null;
  concurrentCount: number;
  elapsedMin: number;
  remainingMin: number;
  durationMin: number;
  progressPct: number;
  nextBlock: AgendaBlock | null;
  minutesUntilNext: number | null;
  completedBlocksCount: number;
  totalDayBlocksCount: number;
};

function getBlockBounds(block: AgendaBlock): { start: number; end: number; crosses: boolean } {
  const start = timeToMinutes(block.start_time);
  const rawEnd = timeToMinutes(block.end_time);
  const crosses = Boolean(block.crosses_midnight) || rawEnd <= start;
  return { start, end: rawEnd, crosses };
}

function isBlockActiveAt(block: AgendaBlock, currentMin: number): boolean {
  const { start, end, crosses } = getBlockBounds(block);
  if (crosses) {
    return currentMin >= start || currentMin < end;
  }
  return currentMin >= start && currentMin < end;
}

function computeBlockTiming(block: AgendaBlock, currentMin: number): {
  durationMin: number;
  elapsedMin: number;
  remainingMin: number;
  progressPct: number;
} {
  const { start, end, crosses } = getBlockBounds(block);
  const durationMin = crosses ? Math.max(1, 1440 - start + end) : Math.max(1, end - start);
  let elapsedMin = 0;
  if (crosses) {
    elapsedMin = currentMin >= start ? currentMin - start : 1440 - start + currentMin;
  } else {
    elapsedMin = currentMin - start;
  }
  elapsedMin = Math.max(0, Math.min(durationMin, elapsedMin));
  const remainingMin = Math.max(0, durationMin - elapsedMin);
  const progressPct = Math.round((elapsedMin / durationMin) * 100);
  return { durationMin, elapsedMin, remainingMin, progressPct };
}

export function resolveCurrentActivity(
  blocks: AgendaBlock[],
  currentMin: number,
): CurrentActivityState {
  const safeMin = ((Math.floor(currentMin) % 1440) + 1440) % 1440;
  const nonSleepBlocks = blocks.filter((b) => b.category_slug !== 'sleep');
  const completedBlocksCount = nonSleepBlocks.filter((b) => Boolean(b.completed_at)).length;
  const totalDayBlocksCount = nonSleepBlocks.length;

  const activeCandidates = blocks.filter((b) => isBlockActiveAt(b, safeMin));
  // Prefer non-sleep blocks if overlapping with sleep window
  activeCandidates.sort((a, b) => {
    const aSleep = a.category_slug === 'sleep' ? 1 : 0;
    const bSleep = b.category_slug === 'sleep' ? 1 : 0;
    if (aSleep !== bSleep) return aSleep - bSleep;
    return timeToMinutes(a.start_time) - timeToMinutes(b.start_time);
  });

  const activeBlock = activeCandidates[0] ?? null;
  const concurrentCount = Math.max(0, activeCandidates.length - 1);

  const timing = activeBlock
    ? computeBlockTiming(activeBlock, safeMin)
    : { durationMin: 0, elapsedMin: 0, remainingMin: 0, progressPct: 0 };

  const upcoming = blocks
    .filter((b) => {
      if (activeBlock && b.block_id === activeBlock.block_id && b.original_date === activeBlock.original_date) {
        return false;
      }
      const { start } = getBlockBounds(b);
      return start > safeMin;
    })
    .sort((a, b) => timeToMinutes(a.start_time) - timeToMinutes(b.start_time));

  const nextBlock = upcoming[0] ?? null;
  const minutesUntilNext = nextBlock ? Math.max(0, timeToMinutes(nextBlock.start_time) - safeMin) : null;

  return {
    activeBlock,
    concurrentCount,
    elapsedMin: timing.elapsedMin,
    remainingMin: timing.remainingMin,
    durationMin: timing.durationMin,
    progressPct: timing.progressPct,
    nextBlock,
    minutesUntilNext,
    completedBlocksCount,
    totalDayBlocksCount,
  };
}

export function formatMinutesCompact(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  if (safe < 60) return `${safe} min`;
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return m > 0 ? `${h} h ${m} min` : `${h} h`;
}
