import type { NotificationPrefs, NotificationSectionSlug } from '@/shared/types/database';

export type NotificationSectionMeta = {
  slug: NotificationSectionSlug;
  label: string;
  targetUrl: string;
  colorVar: string;
};

export const NOTIFICATION_SECTION_ORDER: NotificationSectionSlug[] = [
  'deep_work',
  'fitness',
  'nutrition',
  'study',
  'routine',
  'money',
  'sleep',
  'leisure',
];

export const NOTIFICATION_SECTIONS: Record<NotificationSectionSlug, NotificationSectionMeta> = {
  deep_work: {
    slug: 'deep_work',
    label: 'Deep Work',
    targetUrl: '/planner',
    colorVar: '--cat-deep_work-icon',
  },
  fitness: {
    slug: 'fitness',
    label: 'Ejercicio',
    targetUrl: '/ejercicio',
    colorVar: '--cat-fitness-icon',
  },
  nutrition: {
    slug: 'nutrition',
    label: 'Nutrición',
    targetUrl: '/nutricion',
    colorVar: '--cat-nutrition-icon',
  },
  study: {
    slug: 'study',
    label: 'Mente',
    targetUrl: '/mente',
    colorVar: '--cat-study-icon',
  },
  routine: {
    slug: 'routine',
    label: 'Rutina',
    targetUrl: '/hoy',
    colorVar: '--cat-routine-icon',
  },
  money: {
    slug: 'money',
    label: 'Dinero',
    targetUrl: '/dinero',
    colorVar: '--cat-money-icon',
  },
  sleep: {
    slug: 'sleep',
    label: 'Sueño',
    targetUrl: '/hoy',
    colorVar: '--cat-sleep-icon',
  },
  leisure: {
    slug: 'leisure',
    label: 'Ocio',
    targetUrl: '/compras',
    colorVar: '--cat-leisure-icon',
  },
};

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  enabled: true,
  offsets_min: [15, 5, 0],
  sleep_offsets_min: [15],
  checkin_offsets_min: [15, 0],
  habit_offsets_min: [5, 0],
  sections: {
    deep_work: true,
    fitness: true,
    nutrition: true,
    study: true,
    routine: true,
    money: true,
    leisure: true,
    sleep: true,
  },
};

function normalizeOffsets(raw: unknown, fallback: number[]): number[] {
  if (!Array.isArray(raw)) return [...fallback];
  const unique = new Set<number>();
  for (const val of raw) {
    if (typeof val === 'number' && Number.isFinite(val)) {
      const clamped = Math.max(0, Math.min(120, Math.round(val)));
      unique.add(clamped);
    }
  }
  return Array.from(unique).sort((a, b) => b - a);
}

export function normalizeNotificationPrefs(
  raw?: Partial<NotificationPrefs> | null,
): NotificationPrefs {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_NOTIFICATION_PREFS,
      offsets_min: [...DEFAULT_NOTIFICATION_PREFS.offsets_min],
      sleep_offsets_min: [...DEFAULT_NOTIFICATION_PREFS.sleep_offsets_min],
      checkin_offsets_min: [...DEFAULT_NOTIFICATION_PREFS.checkin_offsets_min],
      habit_offsets_min: [...DEFAULT_NOTIFICATION_PREFS.habit_offsets_min],
      sections: { ...DEFAULT_NOTIFICATION_PREFS.sections },
    };
  }

  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : DEFAULT_NOTIFICATION_PREFS.enabled,
    offsets_min: normalizeOffsets(raw.offsets_min, DEFAULT_NOTIFICATION_PREFS.offsets_min),
    sleep_offsets_min: normalizeOffsets(
      raw.sleep_offsets_min,
      DEFAULT_NOTIFICATION_PREFS.sleep_offsets_min,
    ),
    checkin_offsets_min: normalizeOffsets(
      raw.checkin_offsets_min,
      DEFAULT_NOTIFICATION_PREFS.checkin_offsets_min,
    ),
    habit_offsets_min: normalizeOffsets(
      raw.habit_offsets_min,
      DEFAULT_NOTIFICATION_PREFS.habit_offsets_min,
    ),
    sections: {
      deep_work: raw.sections?.deep_work ?? true,
      fitness: raw.sections?.fitness ?? true,
      nutrition: raw.sections?.nutrition ?? true,
      study: raw.sections?.study ?? true,
      routine: raw.sections?.routine ?? true,
      money: raw.sections?.money ?? true,
      leisure: raw.sections?.leisure ?? true,
      sleep: raw.sections?.sleep ?? true,
    },
  };
}

export function resolveNotificationSection(
  categorySlug: string | null | undefined,
  titleHint?: string | null,
): NotificationSectionMeta {
  const slug = (categorySlug ?? '').trim().toLowerCase();
  if (slug && slug in NOTIFICATION_SECTIONS) {
    return NOTIFICATION_SECTIONS[slug as NotificationSectionSlug];
  }

  const hint = (titleHint ?? '').toLowerCase();
  if (
    hint.includes('gym') ||
    hint.includes('entren') ||
    hint.includes('ejercicio') ||
    hint.includes('mma') ||
    hint.includes('baile') ||
    hint.includes('cardio') ||
    hint.includes('correr') ||
    hint.includes('calistenia')
  ) {
    return NOTIFICATION_SECTIONS.fitness;
  }
  if (
    hint.includes('deep work') ||
    hint.includes('codigo') ||
    hint.includes('código') ||
    hint.includes('backend') ||
    hint.includes('startup') ||
    hint.includes('proyecto')
  ) {
    return NOTIFICATION_SECTIONS.deep_work;
  }
  if (
    hint.includes('desayuno') ||
    hint.includes('almuerzo') ||
    hint.includes('cena') ||
    hint.includes('comida') ||
    hint.includes('nutrici') ||
    hint.includes('agua') ||
    hint.includes('merienda')
  ) {
    return NOTIFICATION_SECTIONS.nutrition;
  }
  if (
    hint.includes('lectura') ||
    hint.includes('leer') ||
    hint.includes('medit') ||
    hint.includes('estudio') ||
    hint.includes('inglés') ||
    hint.includes('ingles') ||
    hint.includes('libro')
  ) {
    return NOTIFICATION_SECTIONS.study;
  }
  if (
    hint.includes('gasto') ||
    hint.includes('presupuesto') ||
    hint.includes('dinero') ||
    hint.includes('finanzas') ||
    hint.includes('pago') ||
    hint.includes('cobro')
  ) {
    return NOTIFICATION_SECTIONS.money;
  }
  if (hint.includes('sueño') || hint.includes('sueno') || hint.includes('dormir') || hint.includes('descanso')) {
    return NOTIFICATION_SECTIONS.sleep;
  }
  if (hint.includes('compra') || hint.includes('super') || hint.includes('ocio')) {
    return NOTIFICATION_SECTIONS.leisure;
  }

  return NOTIFICATION_SECTIONS.routine;
}

export type DayAgendaInput = {
  block_id: string;
  title: string;
  category_slug: string | null;
  start_time: string;
  end_time: string;
  completed_at?: string | null;
};

export type DayHabitInput = {
  id: string;
  name: string;
  category_slug?: string | null;
  remind_at?: string | null;
  completed?: boolean;
};

export type DayCountdownEvent = {
  tag: string;
  sourceId: string;
  sourceKind: 'block' | 'checkin' | 'habit';
  section: NotificationSectionMeta;
  offsetMin: number;
  startTime: string;
  endTime?: string;
  startMinutes: number;
  triggerMinutes: number;
  title: string;
  body: string;
  targetUrl: string;
};

function parseTimeToMinutes(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const match = /^([01]\d|2[0-3]):([0-5]\d)/.exec(trimmed);
  if (!match || !match[1] || !match[2]) return null;
  return Number.parseInt(match[1], 10) * 60 + Number.parseInt(match[2], 10);
}

function formatHHMM(raw: string): string {
  return raw.trim().slice(0, 5);
}

function safeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || 'item';
}

export function buildDayCountdownEvents(params: {
  localDate: string;
  prefs?: Partial<NotificationPrefs> | null;
  blocks: DayAgendaInput[];
  checkinTime?: string | null;
  checkinDone?: boolean;
  habits?: DayHabitInput[];
}): DayCountdownEvent[] {
  const prefs = normalizeNotificationPrefs(params.prefs);
  if (!prefs.enabled) return [];

  const events: DayCountdownEvent[] = [];

  for (const block of params.blocks) {
    if (block.completed_at) continue;
    const startMin = parseTimeToMinutes(block.start_time);
    if (startMin === null) continue;

    const section = resolveNotificationSection(block.category_slug, block.title);
    if (!prefs.sections[section.slug]) continue;

    const offsets = section.slug === 'sleep' ? prefs.sleep_offsets_min : prefs.offsets_min;
    const startStr = formatHHMM(block.start_time);
    const endStr = formatHHMM(block.end_time);

    for (const offset of offsets) {
      const triggerMin = startMin - offset;
      if (triggerMin < 0 || triggerMin > 1439) continue;

      const title =
        offset === 0
          ? `Ahora · ${block.title}`
          : `${block.title} en ${offset} min`;

      const body =
        offset === 0
          ? `${startStr}–${endStr} · Empieza tu bloque de ${section.label}`
          : section.slug === 'sleep'
            ? `${startStr} · Prepara tu descanso y deja el celular`
            : `${startStr}–${endStr} · ${section.label}`;

      events.push({
        tag: `sd-day-${params.localDate}-b-${safeId(block.block_id)}-${offset}`,
        sourceId: block.block_id,
        sourceKind: 'block',
        section,
        offsetMin: offset,
        startTime: startStr,
        endTime: endStr,
        startMinutes: startMin,
        triggerMinutes: triggerMin,
        title,
        body,
        targetUrl: section.targetUrl,
      });
    }
  }

  if (!params.checkinDone && params.checkinTime && prefs.sections.routine) {
    const checkinMin = parseTimeToMinutes(params.checkinTime);
    if (checkinMin !== null) {
      const startStr = formatHHMM(params.checkinTime);
      const section = NOTIFICATION_SECTIONS.routine;
      for (const offset of prefs.checkin_offsets_min) {
        const triggerMin = checkinMin - offset;
        if (triggerMin < 0 || triggerMin > 1439) continue;
        events.push({
          tag: `sd-day-${params.localDate}-checkin-${offset}`,
          sourceId: 'checkin',
          sourceKind: 'checkin',
          section,
          offsetMin: offset,
          startTime: startStr,
          startMinutes: checkinMin,
          triggerMinutes: triggerMin,
          title: offset === 0 ? 'Ahora · Check-in nocturno' : `Check-in nocturno en ${offset} min`,
          body:
            offset === 0
              ? `${startStr} · Cierra tu día y congela tu punteo`
              : `${startStr} · Repasa hábitos, energía y aprendizajes`,
          targetUrl: '/hoy?checkin=1',
        });
      }
    }
  }

  for (const habit of params.habits ?? []) {
    if (habit.completed || !habit.remind_at) continue;
    const habitMin = parseTimeToMinutes(habit.remind_at);
    if (habitMin === null) continue;

    const section = resolveNotificationSection(habit.category_slug, habit.name);
    if (!prefs.sections[section.slug]) continue;

    const startStr = formatHHMM(habit.remind_at);
    for (const offset of prefs.habit_offsets_min) {
      const triggerMin = habitMin - offset;
      if (triggerMin < 0 || triggerMin > 1439) continue;
      events.push({
        tag: `sd-day-${params.localDate}-h-${safeId(habit.id)}-${offset}`,
        sourceId: habit.id,
        sourceKind: 'habit',
        section,
        offsetMin: offset,
        startTime: startStr,
        startMinutes: habitMin,
        triggerMinutes: triggerMin,
        title: offset === 0 ? `Ahora · ${habit.name}` : `${habit.name} en ${offset} min`,
        body: offset === 0 ? `${startStr} · Hábito de ${section.label}` : `${startStr} · Próximo hábito`,
        targetUrl: '/hoy',
      });
    }
  }

  return events.sort((a, b) => a.triggerMinutes - b.triggerMinutes || a.offsetMin - b.offsetMin);
}

export function getNextUpcomingAction(
  events: DayCountdownEvent[],
  nowMinutes: number,
  maxAheadMin = 60,
): { event: DayCountdownEvent; minutesLeft: number } | null {
  const candidates = events
    .filter((e) => e.startMinutes >= nowMinutes && e.startMinutes - nowMinutes <= maxAheadMin)
    .sort((a, b) => a.startMinutes - b.startMinutes || a.offsetMin - b.offsetMin);

  const chosen = candidates.find((e) => e.offsetMin === 0) ?? candidates[0];
  if (!chosen) return null;

  return {
    event: chosen,
    minutesLeft: Math.max(0, chosen.startMinutes - nowMinutes),
  };
}
