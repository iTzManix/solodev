import { describe, expect, test } from 'bun:test';
import {
  DEFAULT_TIMEZONE,
  getLaPazGreeting,
  getLocalDateString,
  isValidDayWindow,
  minutesToTime,
  normalizeTimeHHMM,
  timeToMinutes,
} from '@/shared/lib/date';

describe('shared/lib/date (America/La_Paz)', () => {
  test('uses America/La_Paz date rather than UTC after 20:00 La Paz', () => {
    // 2026-12-23T01:30:00Z is 2026-12-22 21:30 in America/La_Paz (UTC-4)
    const lateEveningLaPaz = new Date('2026-12-23T01:30:00Z');
    expect(getLocalDateString(lateEveningLaPaz, DEFAULT_TIMEZONE)).toBe('2026-12-22');
  });

  test('computes greetings based on America/La_Paz local hour', () => {
    expect(getLaPazGreeting(new Date('2026-12-22T11:00:00Z'))).toBe('Buenos días'); // 07:00
    expect(getLaPazGreeting(new Date('2026-12-22T18:00:00Z'))).toBe('Buenas tardes'); // 14:00
    expect(getLaPazGreeting(new Date('2026-12-23T00:45:00Z'))).toBe('Buenas noches'); // 20:45
  });

  test('normalizes Postgres HH:MM:SS time strings and converts minutes', () => {
    expect(normalizeTimeHHMM('05:30:00')).toBe('05:30');
    expect(timeToMinutes('05:30')).toBe(330);
    expect(minutesToTime(330)).toBe('05:30');
    expect(isValidDayWindow('05:00', '23:30')).toBe(true);
    expect(isValidDayWindow('23:30', '05:00')).toBe(false);
    expect(isValidDayWindow('08:00', '08:00')).toBe(false);
  });
});
