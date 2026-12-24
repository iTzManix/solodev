import { describe, expect, test } from 'bun:test';
import {
  formatMinutesCompact,
  resolveCurrentActivity,
} from '@/modules/dashboard/lib/current-activity';
import type { AgendaBlock } from '@/modules/planner/types';

function makeBlock(overrides: Partial<AgendaBlock>): AgendaBlock {
  return {
    block_id: overrides.block_id ?? 'b-1',
    local_date: overrides.local_date ?? '2026-12-23',
    original_date: overrides.original_date ?? '2026-12-23',
    is_recurring: true,
    title: overrides.title ?? 'Bloque',
    category_id: null,
    category_slug: overrides.category_slug ?? 'deep_work',
    category_name: null,
    category_icon: null,
    category_color_token: null,
    weekdays: [3],
    task_id: null,
    task_title: null,
    task_completed_at: null,
    start_time: overrides.start_time ?? '10:00',
    end_time: overrides.end_time ?? '11:00',
    crosses_midnight: overrides.crosses_midnight ?? false,
    is_key_block: false,
    notes: '',
    location: '',
    is_flexible: true,
    remind_min_before: null,
    completed_at: overrides.completed_at ?? null,
    is_override: false,
  };
}

describe('dashboard/lib/current-activity', () => {
  test('detects active daytime block with progress and next block', () => {
    const blocks = [
      makeBlock({ block_id: '1', title: 'Deep Work', start_time: '10:00', end_time: '12:00' }),
      makeBlock({ block_id: '2', title: 'Almuerzo', start_time: '13:00', end_time: '13:30', category_slug: 'nutrition' }),
    ];
    const state = resolveCurrentActivity(blocks, 10 * 60 + 30);
    expect(state.activeBlock?.title).toBe('Deep Work');
    expect(state.elapsedMin).toBe(30);
    expect(state.remainingMin).toBe(90);
    expect(state.progressPct).toBe(25);
    expect(state.nextBlock?.title).toBe('Almuerzo');
    expect(state.minutesUntilNext).toBe(150);
  });

  test('detects cross-midnight sleep block accurately at 22:53 and 00:15', () => {
    const sleep = makeBlock({
      block_id: 'sleep-1',
      title: 'Sueño',
      category_slug: 'sleep',
      start_time: '22:30',
      end_time: '00:30',
      crosses_midnight: true,
    });

    const lateNight = resolveCurrentActivity([sleep], 22 * 60 + 53);
    expect(lateNight.activeBlock?.title).toBe('Sueño');
    expect(lateNight.durationMin).toBe(120);
    expect(lateNight.elapsedMin).toBe(23);
    expect(lateNight.remainingMin).toBe(97);
    expect(lateNight.progressPct).toBe(19);

    const afterMidnight = resolveCurrentActivity([sleep], 15);
    expect(afterMidnight.activeBlock?.title).toBe('Sueño');
    expect(afterMidnight.elapsedMin).toBe(105);
    expect(afterMidnight.remainingMin).toBe(15);
  });

  test('prefers non-sleep block when overlapping with sleep window', () => {
    const sleep = makeBlock({
      block_id: 'sleep-1',
      title: 'Sueño',
      category_slug: 'sleep',
      start_time: '22:00',
      end_time: '23:30',
    });
    const reading = makeBlock({
      block_id: 'read-1',
      title: 'Lectura nocturna',
      category_slug: 'study',
      start_time: '22:00',
      end_time: '22:30',
    });
    const state = resolveCurrentActivity([sleep, reading], 22 * 60 + 10);
    expect(state.activeBlock?.title).toBe('Lectura nocturna');
    expect(state.concurrentCount).toBe(1);
  });

  test('returns next upcoming block when currently in free gap', () => {
    const blocks = [
      makeBlock({ block_id: '1', title: 'Gym', start_time: '07:00', end_time: '08:30', completed_at: '2026-12-23T12:30:00Z' }),
      makeBlock({ block_id: '2', title: 'Deep Work', start_time: '10:00', end_time: '12:00' }),
    ];
    const state = resolveCurrentActivity(blocks, 9 * 60 + 15);
    expect(state.activeBlock).toBeNull();
    expect(state.nextBlock?.title).toBe('Deep Work');
    expect(state.minutesUntilNext).toBe(45);
    expect(state.completedBlocksCount).toBe(1);
    expect(state.totalDayBlocksCount).toBe(2);
  });

  test('formats minutes compactly', () => {
    expect(formatMinutesCompact(42)).toBe('42 min');
    expect(formatMinutesCompact(60)).toBe('1 h');
    expect(formatMinutesCompact(97)).toBe('1 h 37 min');
  });
});
