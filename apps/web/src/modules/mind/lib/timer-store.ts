import type { MeditationTimerState, ReadingTimerState } from '@/modules/mind/types';

export const MEDITATION_STORAGE_KEY = 'solodev:mind:meditation-timer:v1';
export const READING_STORAGE_KEY = 'solodev:mind:reading-timer:v1';

export const DEFAULT_MEDITATION_TIMER: MeditationTimerState = {
  targetSeconds: 10 * 60,
  startedAtMs: null,
  accumulatedMs: 0,
  running: false,
  technique: 'Respiración',
  completedNotified: false,
};

export const EMPTY_READING_TIMER: ReadingTimerState = {
  bookId: null,
  startedAtMs: null,
  accumulatedMs: 0,
  running: false,
  startPage: null,
};

type Listener = () => void;

let meditationSnapshot: MeditationTimerState | null = null;
let readingSnapshot: ReadingTimerState | null = null;
const meditationListeners = new Set<Listener>();
const readingListeners = new Set<Listener>();
let storageListenerBound = false;

function parseMeditation(raw: string | null): MeditationTimerState {
  if (!raw) return DEFAULT_MEDITATION_TIMER;
  try {
    const parsed = JSON.parse(raw) as Partial<MeditationTimerState>;
    return {
      targetSeconds:
        typeof parsed.targetSeconds === 'number' && parsed.targetSeconds >= 60
          ? Math.min(600 * 60, Math.round(parsed.targetSeconds))
          : DEFAULT_MEDITATION_TIMER.targetSeconds,
      startedAtMs: typeof parsed.startedAtMs === 'number' ? parsed.startedAtMs : null,
      accumulatedMs:
        typeof parsed.accumulatedMs === 'number' ? Math.max(0, parsed.accumulatedMs) : 0,
      running: Boolean(parsed.running),
      technique:
        typeof parsed.technique === 'string' && parsed.technique.trim()
          ? parsed.technique
          : DEFAULT_MEDITATION_TIMER.technique,
      completedNotified: Boolean(parsed.completedNotified),
    };
  } catch {
    return DEFAULT_MEDITATION_TIMER;
  }
}

function parseReading(raw: string | null): ReadingTimerState {
  if (!raw) return EMPTY_READING_TIMER;
  try {
    const parsed = JSON.parse(raw) as Partial<ReadingTimerState>;
    return {
      bookId: typeof parsed.bookId === 'string' ? parsed.bookId : null,
      startedAtMs: typeof parsed.startedAtMs === 'number' ? parsed.startedAtMs : null,
      accumulatedMs:
        typeof parsed.accumulatedMs === 'number' ? Math.max(0, parsed.accumulatedMs) : 0,
      running: Boolean(parsed.running),
      startPage: typeof parsed.startPage === 'number' ? parsed.startPage : null,
    };
  } catch {
    return EMPTY_READING_TIMER;
  }
}

function bindStorageListener(): void {
  if (typeof window === 'undefined' || storageListenerBound) return;
  storageListenerBound = true;
  window.addEventListener('storage', (event) => {
    if (event.key === MEDITATION_STORAGE_KEY) {
      meditationSnapshot = parseMeditation(event.newValue);
      meditationListeners.forEach((listener) => listener());
    } else if (event.key === READING_STORAGE_KEY) {
      readingSnapshot = parseReading(event.newValue);
      readingListeners.forEach((listener) => listener());
    }
  });
}

export function getMeditationTimerServerSnapshot(): MeditationTimerState {
  return DEFAULT_MEDITATION_TIMER;
}

export function getMeditationTimerSnapshot(): MeditationTimerState {
  if (typeof window === 'undefined') return DEFAULT_MEDITATION_TIMER;
  bindStorageListener();
  if (!meditationSnapshot) {
    try {
      meditationSnapshot = parseMeditation(window.localStorage.getItem(MEDITATION_STORAGE_KEY));
    } catch {
      meditationSnapshot = DEFAULT_MEDITATION_TIMER;
    }
  }
  return meditationSnapshot;
}

export function subscribeMeditationTimer(listener: Listener): () => void {
  meditationListeners.add(listener);
  return () => {
    meditationListeners.delete(listener);
  };
}

export function setMeditationTimer(
  updater: MeditationTimerState | ((prev: MeditationTimerState) => MeditationTimerState),
): MeditationTimerState {
  const prev = getMeditationTimerSnapshot();
  const next = typeof updater === 'function' ? updater(prev) : updater;
  meditationSnapshot = next;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(MEDITATION_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors.
    }
  }
  meditationListeners.forEach((listener) => listener());
  return next;
}

export function getReadingTimerServerSnapshot(): ReadingTimerState {
  return EMPTY_READING_TIMER;
}

export function getReadingTimerSnapshot(): ReadingTimerState {
  if (typeof window === 'undefined') return EMPTY_READING_TIMER;
  bindStorageListener();
  if (!readingSnapshot) {
    try {
      readingSnapshot = parseReading(window.localStorage.getItem(READING_STORAGE_KEY));
    } catch {
      readingSnapshot = EMPTY_READING_TIMER;
    }
  }
  return readingSnapshot;
}

export function subscribeReadingTimer(listener: Listener): () => void {
  readingListeners.add(listener);
  return () => {
    readingListeners.delete(listener);
  };
}

export function setReadingTimer(
  updater: ReadingTimerState | ((prev: ReadingTimerState) => ReadingTimerState),
): ReadingTimerState {
  const prev = getReadingTimerSnapshot();
  const next = typeof updater === 'function' ? updater(prev) : updater;
  readingSnapshot = next;
  if (typeof window !== 'undefined') {
    try {
      if (!next.running && next.accumulatedMs === 0 && !next.bookId) {
        window.localStorage.removeItem(READING_STORAGE_KEY);
      } else {
        window.localStorage.setItem(READING_STORAGE_KEY, JSON.stringify(next));
      }
    } catch {
      // Ignore storage quota errors.
    }
  }
  readingListeners.forEach((listener) => listener());
  return next;
}

export function resetTimerStoreForTests(): void {
  meditationSnapshot = null;
  readingSnapshot = null;
}
