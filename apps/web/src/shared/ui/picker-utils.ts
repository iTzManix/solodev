import { DEFAULT_LOCALE } from '@/shared/lib/date';

export type CalendarCell = {
  isoDate: string;
  day: number;
  inCurrentMonth: boolean;
};

export const WEEKDAY_SHORT_LABELS = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'] as const;

export function normalizeSearchText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseIsoDateParts(
  isoDate: string | undefined,
): { year: number; monthIndex0: number; day: number } | null {
  if (!isoDate) return null;
  const match = ISO_DATE_RE.exec(isoDate.trim());
  if (!match || !match[1] || !match[2] || !match[3]) return null;
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, monthIndex0: month - 1, day };
}

function toIsoDate(year: number, monthIndex0: number, day: number): string {
  const utc = new Date(Date.UTC(year, monthIndex0, day));
  const y = utc.getUTCFullYear().toString().padStart(4, '0');
  const m = (utc.getUTCMonth() + 1).toString().padStart(2, '0');
  const d = utc.getUTCDate().toString().padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Generates a Monday-first calendar grid (35 or 42 cells) for the given month using pure UTC math.
 */
export function buildMonthCalendarGrid(year: number, monthIndex0: number): CalendarCell[] {
  const firstUtc = new Date(Date.UTC(year, monthIndex0, 1));
  const firstWeekdayMon0 = (firstUtc.getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate();
  const totalCells = firstWeekdayMon0 + daysInMonth > 35 ? 42 : 35;

  const cells: CalendarCell[] = [];
  for (let i = 0; i < totalCells; i += 1) {
    const dayOffset = i - firstWeekdayMon0 + 1;
    const cellDate = new Date(Date.UTC(year, monthIndex0, dayOffset));
    const cellYear = cellDate.getUTCFullYear();
    const cellMonth0 = cellDate.getUTCMonth();
    const cellDay = cellDate.getUTCDate();
    cells.push({
      isoDate: toIsoDate(cellYear, cellMonth0, cellDay),
      day: cellDay,
      inCurrentMonth: cellYear === year && cellMonth0 === monthIndex0,
    });
  }
  return cells;
}

export function shiftMonth(
  year: number,
  monthIndex0: number,
  delta: number,
): { year: number; monthIndex0: number } {
  const utc = new Date(Date.UTC(year, monthIndex0 + delta, 1));
  return { year: utc.getUTCFullYear(), monthIndex0: utc.getUTCMonth() };
}

export function formatDateTriggerLabel(isoDate: string, locale: string = DEFAULT_LOCALE): string {
  const parts = parseIsoDateParts(isoDate);
  if (!parts) return isoDate;
  const utcNoon = new Date(Date.UTC(parts.year, parts.monthIndex0, parts.day, 12, 0, 0));
  const formatted = new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(utcNoon);
  return formatted.replace(/\./g, '');
}

export function formatMonthYearLabel(
  year: number,
  monthIndex0: number,
  locale: string = DEFAULT_LOCALE,
): string {
  const utcNoon = new Date(Date.UTC(year, monthIndex0, 15, 12, 0, 0));
  const formatted = new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  }).format(utcNoon);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

const TIME_STRICT_RE = /^([01]?\d|2[0-3]):([0-5]?\d)(?::([0-5]\d))?$/;

export function normalizeTimeValue(value: string | undefined): string {
  if (!value) return '';
  const match = TIME_STRICT_RE.exec(value.trim());
  if (!match || !match[1] || !match[2]) return '';
  return `${match[1].padStart(2, '0')}:${match[2].padStart(2, '0')}`;
}

/**
 * Parses flexible manual time inputs into strict HH:MM (24h, minute-level precision).
 * Examples: "6:5" -> "06:05", "06:12" -> "06:12", "612" -> "06:12", "1430" -> "14:30", "9" -> "09:00".
 */
export function parseManualTimeInput(raw: string): string | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;

  if (cleaned.includes(':')) {
    const match = /^(\d{1,2}):(\d{1,2})(?::\d{1,2})?$/.exec(cleaned);
    if (!match || !match[1] || !match[2]) return null;
    const h = Number.parseInt(match[1], 10);
    const m = Number.parseInt(match[2], 10);
    if (h < 0 || h > 23 || m < 0 || m > 59) return null;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  if (/^\d{1,2}$/.test(cleaned)) {
    const h = Number.parseInt(cleaned, 10);
    if (h < 0 || h > 23) return null;
    return `${String(h).padStart(2, '0')}:00`;
  }

  if (/^\d{3,4}$/.test(cleaned)) {
    const padded = cleaned.padStart(4, '0');
    const h = Number.parseInt(padded.slice(0, 2), 10);
    const m = Number.parseInt(padded.slice(2, 4), 10);
    if (h < 0 || h > 23 || m < 0 || m > 59) return null;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  return null;
}

export function isDateWithinBounds(isoDate: string, min?: string, max?: string): boolean {
  if (min && isoDate < min) return false;
  if (max && isoDate > max) return false;
  return true;
}
