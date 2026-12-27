import { describe, expect, test } from 'bun:test';
import {
  DEFAULT_NOTIFICATION_PREFS,
  buildDayCountdownEvents,
  getNextUpcomingAction,
  resolveNotificationSection,
} from '@/modules/notifications/lib/day-countdown';

describe('day-countdown notifications', () => {
  test('generates 15, 5 and 0 minute alerts for active blocks and only 15 min for sleep', () => {
    const events = buildDayCountdownEvents({
      localDate: '2026-12-24',
      prefs: DEFAULT_NOTIFICATION_PREFS,
      blocks: [
        {
          block_id: 'blk-deep',
          title: 'Deep Work',
          category_slug: 'deep_work',
          start_time: '09:00',
          end_time: '11:00',
        },
        {
          block_id: 'blk-gym',
          title: 'Entrenamiento',
          category_slug: 'fitness',
          start_time: '18:30',
          end_time: '20:00',
        },
        {
          block_id: 'blk-sleep',
          title: 'Sueño',
          category_slug: 'sleep',
          start_time: '22:00',
          end_time: '05:30',
        },
      ],
      checkinTime: '20:45',
      checkinDone: false,
      habits: [
        {
          id: 'hab-water',
          name: 'Agua 1L',
          category_slug: 'nutrition',
          remind_at: '10:00',
          completed: false,
        },
      ],
    });

    const deep = events.filter((e) => e.sourceId === 'blk-deep');
    expect(deep.map((e) => e.offsetMin)).toEqual([15, 5, 0]);
    expect(deep[0]?.title).toBe('Deep Work en 15 min');
    expect(deep[1]?.title).toBe('Deep Work en 5 min');
    expect(deep[2]?.title).toBe('Ahora · Deep Work');
    expect(deep[0]?.targetUrl).toBe('/planner');

    const gym = events.filter((e) => e.sourceId === 'blk-gym');
    expect(gym.length).toBe(3);
    expect(gym[0]?.section.label).toBe('Ejercicio');
    expect(gym[0]?.targetUrl).toBe('/ejercicio');

    const sleep = events.filter((e) => e.sourceId === 'blk-sleep');
    expect(sleep.map((e) => e.offsetMin)).toEqual([15]);
    expect(sleep[0]?.title).toBe('Sueño en 15 min');

    const checkin = events.filter((e) => e.sourceKind === 'checkin');
    expect(checkin.map((e) => e.offsetMin)).toEqual([15, 0]);
    expect(checkin[0]?.targetUrl).toBe('/hoy?checkin=1');

    const habit = events.filter((e) => e.sourceKind === 'habit');
    expect(habit.map((e) => e.offsetMin)).toEqual([5, 0]);
  });

  test('respects master switch and muted sections', () => {
    const disabled = buildDayCountdownEvents({
      localDate: '2026-12-24',
      prefs: { ...DEFAULT_NOTIFICATION_PREFS, enabled: false },
      blocks: [
        {
          block_id: 'b1',
          title: 'Deep Work',
          category_slug: 'deep_work',
          start_time: '09:00',
          end_time: '11:00',
        },
      ],
    });
    expect(disabled).toEqual([]);

    const mutedFitness = buildDayCountdownEvents({
      localDate: '2026-12-24',
      prefs: {
        ...DEFAULT_NOTIFICATION_PREFS,
        sections: { ...DEFAULT_NOTIFICATION_PREFS.sections, fitness: false },
      },
      blocks: [
        {
          block_id: 'b2',
          title: 'Gym',
          category_slug: 'fitness',
          start_time: '18:00',
          end_time: '19:00',
        },
      ],
    });
    expect(mutedFitness).toEqual([]);
  });

  test('resolves section from title hint when category_slug is missing', () => {
    expect(resolveNotificationSection(null, 'Clase de MMA').slug).toBe('fitness');
    expect(resolveNotificationSection(null, 'Almuerzo casero').slug).toBe('nutrition');
    expect(resolveNotificationSection(null, 'Lectura 45 min').slug).toBe('study');
    expect(resolveNotificationSection(null, 'Pago alquiler').slug).toBe('money');
  });

  test('returns next upcoming action within window', () => {
    const events = buildDayCountdownEvents({
      localDate: '2026-12-24',
      prefs: DEFAULT_NOTIFICATION_PREFS,
      blocks: [
        {
          block_id: 'b1',
          title: 'Deep Work',
          category_slug: 'deep_work',
          start_time: '09:00',
          end_time: '10:30',
        },
      ],
    });

    const next = getNextUpcomingAction(events, 8 * 60 + 48, 60);
    expect(next?.minutesLeft).toBe(12);
    expect(next?.event.section.label).toBe('Deep Work');
    expect(getNextUpcomingAction(events, 7 * 60, 60)).toBeNull();
  });
});
