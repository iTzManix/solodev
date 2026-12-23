import type { ReminderRecurrenceMode } from '@/modules/notifications/types';
import { normalizeTimeHHMM } from '@/shared/lib/date';

const ISO_DAY_TO_AWS: Record<number, string> = {
  1: 'MON',
  2: 'TUE',
  3: 'WED',
  4: 'THU',
  5: 'FRI',
  6: 'SAT',
  7: 'SUN',
};

const ISO_DAY_TO_RRULE: Record<number, string> = {
  1: 'MO',
  2: 'TU',
  3: 'WE',
  4: 'TH',
  5: 'FR',
  6: 'SA',
  7: 'SU',
};

const RRULE_TO_ISO_DAY: Record<string, number> = {
  MO: 1,
  TU: 2,
  WE: 3,
  TH: 4,
  FR: 5,
  SA: 6,
  SU: 7,
};

const ISO_DAY_LABELS: Record<number, string> = {
  1: 'Lun',
  2: 'Mar',
  3: 'Mié',
  4: 'Jue',
  5: 'Vie',
  6: 'Sáb',
  7: 'Dom',
};

export function sanitizeInternalTargetUrl(raw: string | null | undefined, fallback = '/hoy'): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback;
  }
  return /^\/[a-zA-Z0-9/_?=&-]*$/.test(trimmed) ? trimmed : fallback;
}

export function buildSchedulerName(seed?: string): string {
  const cleaned = (seed ?? crypto.randomUUID().replaceAll('-', '').slice(0, 16))
    .replaceAll(/[^a-zA-Z0-9._-]/g, '')
    .slice(0, 48);
  const suffix = cleaned.length >= 4 ? cleaned : `${cleaned}${Date.now().toString(36)}`.slice(0, 12);
  return `rem-${suffix}`;
}

export function buildEventBridgeExpression(input: {
  mode: ReminderRecurrenceMode;
  localDate?: string | null;
  localTime: string;
  weekdays?: number[];
}): string {
  const time = normalizeTimeHHMM(input.localTime);
  const [hh, mm] = time.split(':');
  const hour = Number.parseInt(hh ?? '0', 10);
  const minute = Number.parseInt(mm ?? '0', 10);

  if (input.mode === 'once') {
    const date = (input.localDate ?? '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new Error('Fecha local inválida para recordatorio único.');
    }
    return `at(${date}T${time}:00)`;
  }

  if (input.mode === 'daily') {
    return `cron(${minute} ${hour} * * ? *)`;
  }

  const uniqueDays = Array.from(new Set((input.weekdays ?? []).filter((d) => d >= 1 && d <= 7))).sort(
    (a, b) => a - b,
  );
  if (uniqueDays.length === 0) {
    throw new Error('Selecciona al menos un día para el recordatorio semanal.');
  }
  const awsDays = uniqueDays.map((d) => ISO_DAY_TO_AWS[d]).join(',');
  return `cron(${minute} ${hour} ? * ${awsDays} *)`;
}

export function buildRRuleFromMode(mode: ReminderRecurrenceMode, weekdays: number[] = []): string {
  if (mode === 'once') return '';
  if (mode === 'daily') return 'FREQ=DAILY';
  const uniqueDays = Array.from(new Set(weekdays.filter((d) => d >= 1 && d <= 7))).sort((a, b) => a - b);
  if (uniqueDays.length === 0) return 'FREQ=DAILY';
  return `FREQ=WEEKLY;BYDAY=${uniqueDays.map((d) => ISO_DAY_TO_RRULE[d]).join(',')}`;
}

export function parseRRule(rrule: string): { mode: ReminderRecurrenceMode; weekdays: number[] } {
  const upper = rrule.trim().toUpperCase();
  if (!upper) return { mode: 'once', weekdays: [] };
  if (upper.includes('FREQ=DAILY')) return { mode: 'daily', weekdays: [1, 2, 3, 4, 5, 6, 7] };

  const byDayMatch = /BYDAY=([A-Z,]+)/.exec(upper);
  if (upper.includes('FREQ=WEEKLY') && byDayMatch?.[1]) {
    const days = byDayMatch[1]
      .split(',')
      .map((code) => RRULE_TO_ISO_DAY[code.trim()])
      .filter((n): n is number => typeof n === 'number')
      .sort((a, b) => a - b);
    if (days.length > 0) return { mode: 'weekly', weekdays: days };
  }

  return { mode: 'daily', weekdays: [1, 2, 3, 4, 5, 6, 7] };
}

export function formatReminderScheduleLabel(reminder: {
  rrule: string;
  local_date: string | null;
  local_time: string | null;
}): string {
  const time = reminder.local_time ? normalizeTimeHHMM(reminder.local_time) : '00:00';
  const parsed = parseRRule(reminder.rrule);

  if (parsed.mode === 'daily') {
    return `Todos los días · ${time}`;
  }
  if (parsed.mode === 'weekly') {
    const labels = parsed.weekdays.map((d) => ISO_DAY_LABELS[d] ?? '').filter(Boolean);
    return `${labels.join(', ')} · ${time}`;
  }
  return reminder.local_date ? `${reminder.local_date} · ${time}` : time;
}
