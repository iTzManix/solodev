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
