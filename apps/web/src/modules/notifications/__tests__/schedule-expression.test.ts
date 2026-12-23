import { describe, expect, it } from 'bun:test';
import {
  buildEventBridgeExpression,
  buildRRuleFromMode,
  buildSchedulerName,
  formatReminderScheduleLabel,
  parseRRule,
  sanitizeInternalTargetUrl,
} from '@/modules/notifications/lib/schedule-expression';

describe('schedule-expression', () => {
  it('builds one-shot at() expression in local time', () => {
    expect(
      buildEventBridgeExpression({
        mode: 'once',
        localDate: '2026-12-25',
        localTime: '09:30',
      }),
    ).toBe('at(2026-12-25T09:30:00)');
  });

  it('builds daily cron() expression', () => {
    expect(
      buildEventBridgeExpression({
        mode: 'daily',
        localTime: '20:45',
      }),
    ).toBe('cron(45 20 * * ? *)');
  });

  it('builds sorted unique weekly cron() expression', () => {
    expect(
      buildEventBridgeExpression({
        mode: 'weekly',
        localTime: '07:05',
        weekdays: [5, 1, 3, 1],
      }),
    ).toBe('cron(5 7 ? * MON,WED,FRI *)');
  });

  it('rejects weekly without weekdays and once without date', () => {
    expect(() =>
      buildEventBridgeExpression({ mode: 'weekly', localTime: '08:00', weekdays: [] }),
    ).toThrow();
    expect(() =>
      buildEventBridgeExpression({ mode: 'once', localDate: '', localTime: '08:00' }),
    ).toThrow();
  });

  it('round-trips rrule and formats labels', () => {
    const rrule = buildRRuleFromMode('weekly', [3, 1, 5]);
    expect(rrule).toBe('FREQ=WEEKLY;BYDAY=MO,WE,FR');
    expect(parseRRule(rrule)).toEqual({ mode: 'weekly', weekdays: [1, 3, 5] });
    expect(
      formatReminderScheduleLabel({ rrule, local_date: null, local_time: '07:00:00' }),
    ).toBe('Lun, Mié, Vie · 07:00');
    expect(
      formatReminderScheduleLabel({ rrule: 'FREQ=DAILY', local_date: null, local_time: '20:45' }),
    ).toBe('Todos los días · 20:45');
    expect(
      formatReminderScheduleLabel({ rrule: '', local_date: '2026-12-30', local_time: '15:10' }),
    ).toBe('2026-12-30 · 15:10');
  });

  it('sanitizes internal URLs and scheduler names', () => {
    expect(sanitizeInternalTargetUrl('/hoy?checkin=1')).toBe('/hoy?checkin=1');
    expect(sanitizeInternalTargetUrl('https://evil.example')).toBe('/hoy');
    expect(sanitizeInternalTargetUrl('//evil.example')).toBe('/hoy');
    expect(buildSchedulerName('abc 123!@#def')).toBe('rem-abc123def');
    expect(/^[a-zA-Z0-9._-]{4,64}$/.test(buildSchedulerName())).toBe(true);
  });
});
