import { describe, expect, test } from 'bun:test';
import {
  buildMonthCalendarGrid,
  formatDateTriggerLabel,
  formatMonthYearLabel,
  isDateWithinBounds,
  normalizeSearchText,
  normalizeTimeValue,
  parseManualTimeInput,
  shiftMonth,
} from '@/shared/ui/picker-utils';

describe('picker-utils', () => {
  test('normalizeSearchText strips Spanish diacritics and lowercases', () => {
    expect(normalizeSearchText('Nutrición')).toBe('nutricion');
    expect(normalizeSearchText('  Año Nuevo · Sábado ')).toBe('ano nuevo · sabado');
  });

  test('buildMonthCalendarGrid is Monday-first and handles leap vs non-leap February', () => {
    // Feb 2024 starts Thursday (index 3 from Monday) and has 29 days -> 35 cells
    const feb2024 = buildMonthCalendarGrid(2024, 1);
    expect(feb2024.length).toBe(35);
    expect(feb2024[0]).toEqual({ isoDate: '2024-01-29', day: 29, inCurrentMonth: false });
    expect(feb2024[3]).toEqual({ isoDate: '2024-02-01', day: 1, inCurrentMonth: true });
    expect(feb2024.some((c) => c.isoDate === '2024-02-29' && c.inCurrentMonth)).toBe(true);

    // Feb 2026 starts Sunday (index 6 from Monday) and has 28 days -> 35 cells
    const feb2026 = buildMonthCalendarGrid(2026, 1);
    expect(feb2026.length).toBe(35);
    expect(feb2026[6]).toEqual({ isoDate: '2026-02-01', day: 1, inCurrentMonth: true });
    expect(feb2026.some((c) => c.isoDate === '2026-02-29')).toBe(false);

    // Aug 2026 starts Saturday (index 5 from Monday) and has 31 days -> 5+31=36 -> 42 cells
    const aug2026 = buildMonthCalendarGrid(2026, 7);
    expect(aug2026.length).toBe(42);
    expect(aug2026[5]).toEqual({ isoDate: '2026-08-01', day: 1, inCurrentMonth: true });
    expect(aug2026[35]).toEqual({ isoDate: '2026-08-31', day: 31, inCurrentMonth: true });
  });

  test('shiftMonth wraps across year boundaries cleanly', () => {
    expect(shiftMonth(2026, 0, -1)).toEqual({ year: 2025, monthIndex0: 11 });
    expect(shiftMonth(2026, 11, 1)).toEqual({ year: 2027, monthIndex0: 0 });
  });

  test('formatDateTriggerLabel and formatMonthYearLabel format in es-BO without UTC drift', () => {
    expect(formatDateTriggerLabel('2026-12-24', 'es-BO').toLowerCase()).toContain('24');
    expect(formatDateTriggerLabel('2026-12-24', 'es-BO').toLowerCase()).toContain('dic');
    expect(formatDateTriggerLabel('2026-12-24', 'es-BO')).toContain('2026');
    expect(formatMonthYearLabel(2026, 11, 'es-BO').toLowerCase()).toContain('diciembre');
    expect(formatMonthYearLabel(2026, 11, 'es-BO')).toContain('2026');
  });

  test('parseManualTimeInput handles minute-level shorthand and rejects invalid times', () => {
    expect(parseManualTimeInput('06:12')).toBe('06:12');
    expect(parseManualTimeInput('6:5')).toBe('06:05');
    expect(parseManualTimeInput('612')).toBe('06:12');
    expect(parseManualTimeInput('1430')).toBe('14:30');
    expect(parseManualTimeInput('9')).toBe('09:00');
    expect(parseManualTimeInput('23:59')).toBe('23:59');
    expect(parseManualTimeInput('00:00')).toBe('00:00');
    expect(parseManualTimeInput('25:00')).toBeNull();
    expect(parseManualTimeInput('12:60')).toBeNull();
    expect(parseManualTimeInput('abc')).toBeNull();
    expect(parseManualTimeInput('')).toBeNull();
  });

  test('normalizeTimeValue handles HH:MM:SS and empty strings', () => {
    expect(normalizeTimeValue('07:30:00')).toBe('07:30');
    expect(normalizeTimeValue('6:5')).toBe('06:05');
    expect(normalizeTimeValue('')).toBe('');
    expect(normalizeTimeValue(undefined)).toBe('');
  });

  test('isDateWithinBounds checks inclusive min/max bounds', () => {
    expect(isDateWithinBounds('2026-12-24', '2026-12-20', '2026-12-30')).toBe(true);
    expect(isDateWithinBounds('2026-12-19', '2026-12-20', '2026-12-30')).toBe(false);
    expect(isDateWithinBounds('2026-12-31', '2026-12-20', '2026-12-30')).toBe(false);
    expect(isDateWithinBounds('2026-12-24')).toBe(true);
  });
});
