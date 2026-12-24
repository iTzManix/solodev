import { describe, expect, test } from 'bun:test';
import { computeRemainingSeconds } from '@/modules/mind/lib/calculations';
import {
  DEFAULT_MEDITATION_TIMER,
  getMeditationTimerServerSnapshot,
  getReadingTimerServerSnapshot,
} from '@/modules/mind/lib/timer-store';

describe('mind/lib/timer-store', () => {
  test('server snapshots are safe idle defaults', () => {
    expect(getMeditationTimerServerSnapshot()).toEqual(DEFAULT_MEDITATION_TIMER);
    expect(getMeditationTimerServerSnapshot().running).toBe(false);
    expect(getReadingTimerServerSnapshot().running).toBe(false);
  });

  test('computes remaining seconds accurately for custom duration after route switch', () => {
    const start = 1_700_000_000_000;
    const customTimer = {
      targetSeconds: 25 * 60,
      startedAtMs: start,
      accumulatedMs: 0,
      running: true,
      technique: 'Respiración',
      completedNotified: false,
    };

    expect(computeRemainingSeconds(customTimer, start + 5 * 60 * 1000)).toBe(20 * 60);
    expect(computeRemainingSeconds(customTimer, start + 26 * 60 * 1000)).toBe(0);
  });
});
