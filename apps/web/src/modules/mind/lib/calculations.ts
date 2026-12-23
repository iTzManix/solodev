import { addDays } from '@/shared/lib/date';
import type {
  BookNoteKind,
  BookStatus,
  JournalTemplateKind,
  MeditationTimerState,
  ReadingTimerState,
} from '@/modules/mind/types';

export const BOOK_STATUS_LABELS: Record<BookStatus, string> = {
  to_read: 'Por leer',
  reading: 'Leyendo',
  finished: 'Leídos',
  dropped: 'Abandonados',
};

export const BOOK_NOTE_KIND_LABELS: Record<BookNoteKind, string> = {
  quote: 'Cita',
  idea: 'Idea',
  summary: 'Resumen',
};

export const MEDITATION_PRESETS = [5, 10, 15, 20] as const;

export const MEDITATION_TECHNIQUES = [
  'Respiración',
  'Mindfulness',
  'Escaneo corporal',
  'Silencio',
  'Guiada',
] as const;

export const JOURNAL_TEMPLATES: Record<
  JournalTemplateKind,
  { label: string; defaultTitle: string; body: string }
> = {
  free: {
    label: 'Libre',
    defaultTitle: '',
    body: '',
  },
  reflection: {
    label: 'Reflexión',
    defaultTitle: 'Reflexión',
    body: `## ¿Qué está ocupando mi mente hoy?


## ¿Qué aprendí o noté distinto?


## Un siguiente paso concreto
- `,
  },
  daily_review: {
    label: 'Revisión diaria',
    defaultTitle: 'Revisión diaria',
    body: `## 3 logros de hoy
- 
- 
- 

## ¿Qué puedo ajustar mañana?
- 

## Energía y enfoque
- Principal distracción:
- Qué me dio más impulso:

## Gratitud
- `,
  },
  weekly_review: {
    label: 'Revisión semanal',
    defaultTitle: 'Revisión semanal',
    body: `## Victorias de la semana
- 

## ¿Qué no salió como esperaba y por qué?
- 

## Avance en mis metas Top 3
- 

## Foco para la próxima semana
- `,
  },
};

export function computePagesPerMinute(pages: number, minutes: number): number | null {
  if (!Number.isFinite(pages) || !Number.isFinite(minutes) || minutes <= 0 || pages < 0) {
    return null;
  }
  return Math.round((pages / minutes) * 100) / 100;
}

export function computeBookProgressPct(
  currentPage: number,
  totalPages: number | null,
): number | null {
  if (totalPages === null || !Number.isFinite(totalPages) || totalPages <= 0) {
    return null;
  }
  const safeCurrent = Math.max(0, Math.min(currentPage, totalPages));
  return Math.round((safeCurrent / totalPages) * 100);
}

export function computeElapsedSeconds(timer: ReadingTimerState, nowMs: number): number {
  const runningDelta =
    timer.running && timer.startedAtMs !== null ? Math.max(0, nowMs - timer.startedAtMs) : 0;
  const totalMs = Math.max(0, timer.accumulatedMs + runningDelta);
  return Math.floor(totalMs / 1000);
}

export function computeRemainingSeconds(timer: MeditationTimerState, nowMs: number): number {
  const runningDelta =
    timer.running && timer.startedAtMs !== null ? Math.max(0, nowMs - timer.startedAtMs) : 0;
  const elapsedSec = Math.floor(Math.max(0, timer.accumulatedMs + runningDelta) / 1000);
  return Math.max(0, Math.max(0, Math.floor(timer.targetSeconds)) - elapsedSec);
}

export function formatDurationClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function computeConsecutiveDayStreak(
  dates: string[],
  referenceDate: string,
): { current: number; best: number } {
  const valid = new Set(dates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= referenceDate));
  if (valid.size === 0) return { current: 0, best: 0 };

  let current = 0;
  let cursor = valid.has(referenceDate) ? referenceDate : addDays(referenceDate, -1);
  while (valid.has(cursor)) {
    current += 1;
    cursor = addDays(cursor, -1);
  }

  const sorted = Array.from(valid).sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of sorted) {
    if (prev !== null && addDays(prev, 1) === d) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > best) best = run;
    prev = d;
  }

  return { current, best };
}

export function parseTagsInput(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(',')) {
    const clean = part.trim().toLowerCase().slice(0, 32);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= 12) break;
  }
  return out;
}

/**
 * Plays a gentle Web Audio chime without external assets.
 * Safe no-op in SSR or browsers blocking audio playback.
 */
export function playGentleChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [528, 660];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.25);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.25);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.25 + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.25 + 1.1);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.25);
      osc.stop(now + idx * 0.25 + 1.15);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1800);
  } catch {
    // Audio playback may be restricted by browser autoplay policy.
  }
}
