export const DEFAULT_TIMEZONE = 'America/La_Paz';
export const DEFAULT_LOCALE = 'es-BO';

/**
 * Returns YYYY-MM-DD in the user's configured IANA timezone (default America/La_Paz).
 * Never uses UTC toISOString().slice(0, 10).
 */
export function getLocalDateString(date: Date = new Date(), timeZone: string = DEFAULT_TIMEZONE): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function getLocalTimeString(date: Date = new Date(), timeZone: string = DEFAULT_TIMEZONE): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);

  const hour = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${hour}:${minute}`;
}

export function formatLocalDateHeader(
  date: Date = new Date(),
  timeZone: string = DEFAULT_TIMEZONE,
  locale: string = DEFAULT_LOCALE,
): string {
  const formatted = new Intl.DateTimeFormat(locale, {
    timeZone,
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  }).format(date);

  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function getLaPazGreeting(date: Date = new Date(), timeZone: string = DEFAULT_TIMEZONE): string {
  const hourStr = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    hourCycle: 'h23',
  }).format(date);
  const hour = Number.parseInt(hourStr, 10);

  if (hour >= 5 && hour < 12) return 'Buenos días';
  if (hour >= 12 && hour < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/;

export function normalizeTimeHHMM(value: string): string {
  const match = TIME_PATTERN.exec(value.trim());
  if (!match) {
    throw new Error(`Hora inválida: "${value}". Usa formato HH:MM.`);
  }
  return `${match[1]}:${match[2]}`;
}

export function timeToMinutes(value: string): number {
  const match = TIME_PATTERN.exec(value.trim());
  if (!match || !match[1] || !match[2]) {
    throw new Error(`Hora inválida: "${value}".`);
  }
  return Number.parseInt(match[1], 10) * 60 + Number.parseInt(match[2], 10);
}

export function minutesToTime(totalMinutes: number): string {
  if (!Number.isInteger(totalMinutes) || totalMinutes < 0 || totalMinutes >= 1440) {
    throw new Error(`Minutos fuera de rango (0–1439): ${totalMinutes}`);
  }
  const h = Math.floor(totalMinutes / 60)
    .toString()
    .padStart(2, '0');
  const m = (totalMinutes % 60).toString().padStart(2, '0');
  return `${h}:${m}`;
}

export function isValidDayWindow(startTime: string, endTime: string): boolean {
  try {
    return timeToMinutes(endTime) > timeToMinutes(startTime);
  } catch {
    return false;
  }
}

const LOCAL_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseLocalDateParts(localDate: string): { year: number; month: number; day: number } {
  const match = LOCAL_DATE_PATTERN.exec(localDate.trim());
  if (!match || !match[1] || !match[2] || !match[3]) {
    throw new Error(`Fecha local inválida: "${localDate}". Usa formato YYYY-MM-DD.`);
  }
  return {
    year: Number.parseInt(match[1], 10),
    month: Number.parseInt(match[2], 10),
    day: Number.parseInt(match[3], 10),
  };
}

/**
 * Pure calendar arithmetic on YYYY-MM-DD strings (no local-TZ or DST drift).
 */
export function addDays(localDate: string, delta: number): string {
  const { year, month, day } = parseLocalDateParts(localDate);
  const utc = new Date(Date.UTC(year, month - 1, day + delta));
  const y = utc.getUTCFullYear().toString().padStart(4, '0');
  const m = (utc.getUTCMonth() + 1).toString().padStart(2, '0');
  const d = utc.getUTCDate().toString().padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * ISO weekday for a YYYY-MM-DD calendar date: 1 = Monday ... 7 = Sunday.
 */
export function getIsoWeekday(localDate: string): number {
  const { year, month, day } = parseLocalDateParts(localDate);
  const utcDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return utcDay === 0 ? 7 : utcDay;
}

export function diffDays(fromLocalDate: string, toLocalDate: string): number {
  const a = parseLocalDateParts(fromLocalDate);
  const b = parseLocalDateParts(toLocalDate);
  const msA = Date.UTC(a.year, a.month - 1, a.day);
  const msB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((msB - msA) / 86_400_000);
}

export function getWeekRange(
  localDate: string,
  weekStartsOn = 1,
): { start: string; end: string; days: string[] } {
  const currentIso = getIsoWeekday(localDate);
  const normalizedStart = weekStartsOn >= 1 && weekStartsOn <= 7 ? weekStartsOn : 1;
  const offset = (currentIso - normalizedStart + 7) % 7;
  const start = addDays(localDate, -offset);
  const days: string[] = [];
  for (let i = 0; i < 7; i += 1) {
    days.push(addDays(start, i));
  }
  return { start, end: days[6] ?? start, days };
}

export function formatShortWeekdayDay(
  localDate: string,
  locale: string = DEFAULT_LOCALE,
): string {
  const { year, month, day } = parseLocalDateParts(localDate);
  const utcNoon = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  const label = new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
  }).format(utcNoon);
  return label.replace('.', '').replace(/^\w/, (ch) => ch.toUpperCase());
}

export function formatLongLocalDate(
  localDate: string,
  locale: string = DEFAULT_LOCALE,
): string {
  const { year, month, day } = parseLocalDateParts(localDate);
  const utcNoon = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  const label = new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  }).format(utcNoon);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function formatDurationMinutes(minutes: number): string {
  if (minutes <= 0) return '0 m';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} m`;
  if (m === 0) return `${h} h`;
  return `${h} h ${m} m`;
}

