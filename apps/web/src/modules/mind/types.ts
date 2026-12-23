import type {
  BookNoteKind,
  BookNoteRow,
  BookRow,
  BookStatus,
  CycleRow,
  HabitKind,
  JournalEntryRow,
  JournalTemplateKind,
  MeditationSessionRow,
  ReadingSessionRow,
} from '@/shared/types/database';

export type BookWithStats = BookRow & {
  sessions_count: number;
  total_minutes: number;
  total_pages_logged: number;
  pages_per_min: number | null;
  notes_count: number;
};

export type ReadingSessionWithBook = ReadingSessionRow & {
  book_title: string;
  book_author: string;
};

export type BookNoteWithBook = BookNoteRow & {
  book_title: string;
};

export type MindDailyPoint = {
  local_date: string;
  reading_minutes: number;
  pages_read: number;
  meditation_minutes: number;
};

export type BookPacePoint = {
  book_id: string;
  title: string;
  total_minutes: number;
  total_pages: number;
  pages_per_min: number;
};

export type WeeklyPacePoint = {
  week_start: string;
  reading_minutes: number;
  pages_read: number;
  pages_per_min: number;
  meditation_minutes: number;
};

export type MindReadingSummary = {
  today_minutes: number;
  today_pages: number;
  minutes_7d: number;
  minutes_30d: number;
  pages_30d: number;
  avg_pages_per_min: number | null;
  current_streak: number;
  best_streak: number;
  days_read_30d: number;
};

export type MindMeditationSummary = {
  today_minutes: number;
  week_minutes: number;
  month_minutes: number;
  current_streak: number;
  total_sessions: number;
  recent_sessions: MeditationSessionRow[];
};

export type MindJournalSummary = {
  total_entries: number;
  entries_30d: number;
  last_entry_date: string | null;
};

export type LinkableBuildHabit = {
  id: string;
  name: string;
  kind: HabitKind;
  target_value: number;
  unit: string;
};

export type MindLinkedHabits = {
  reading_habit_id: string | null;
  meditation_habit_id: string | null;
};

export type MindOverviewPayload = {
  reference_date: string;
  active_cycle: CycleRow | null;
  linked_habits: MindLinkedHabits;
  available_build_habits: LinkableBuildHabit[];
  books: BookWithStats[];
  recent_reading_sessions: ReadingSessionWithBook[];
  recent_book_notes: BookNoteWithBook[];
  daily_series_30d: MindDailyPoint[];
  pace_by_book: BookPacePoint[];
  pace_by_week: WeeklyPacePoint[];
  reading_summary: MindReadingSummary;
  meditation_summary: MindMeditationSummary;
  journal_summary: MindJournalSummary;
};

export type LogReadingResult = {
  session: ReadingSessionRow;
  book: BookRow;
  habit_synced: boolean;
  habit_name: string | null;
  habit_current: number;
  habit_target: number | null;
  habit_unit: string | null;
};

export type LogMeditationResult = {
  session: MeditationSessionRow;
  habit_synced: boolean;
  habit_name: string | null;
  habit_current: number;
  habit_target: number | null;
  habit_unit: string | null;
};

export type ReadingTimerState = {
  bookId: string | null;
  startedAtMs: number | null;
  accumulatedMs: number;
  running: boolean;
  startPage: number | null;
};

export type MeditationTimerState = {
  targetSeconds: number;
  startedAtMs: number | null;
  accumulatedMs: number;
  running: boolean;
  technique: string;
  completedNotified: boolean;
};

export type JournalFilters = {
  search?: string;
  templateKind?: JournalTemplateKind | 'all';
  tag?: string;
  limit?: number;
  offset?: number;
};

export type BookNoteFilters = {
  bookId?: string;
  kind?: BookNoteKind | 'all';
  search?: string;
  limit?: number;
};

export type {
  BookNoteKind,
  BookNoteRow,
  BookRow,
  BookStatus,
  CycleRow,
  JournalEntryRow,
  JournalTemplateKind,
  MeditationSessionRow,
  ReadingSessionRow,
};
