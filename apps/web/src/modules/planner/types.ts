import type {
  BoardColumnRow,
  BoardRow,
  CategoryColorToken,
  ChecklistItemRow,
  CycleGoalRow,
  CycleRow,
  DailyCheckinRow,
  HabitKind,
  HabitLogRow,
  HabitLogStatus,
  HabitPolarity,
  HabitRow,
  LifeCategoryRow,
  ProfileRow,
  TaskRow,
} from '@/shared/types/database';

export type AgendaBlock = {
  block_id: string;
  local_date: string;
  original_date: string;
  is_recurring: boolean;
  title: string;
  category_id: string | null;
  category_slug: string | null;
  category_name: string | null;
  category_icon: string | null;
  category_color_token: CategoryColorToken | null;
  weekdays: number[];
  task_id: string | null;
  task_title: string | null;
  task_completed_at: string | null;
  start_time: string;
  end_time: string;
  crosses_midnight: boolean;
  is_key_block: boolean;
  notes: string;
  location: string;
  is_flexible: boolean;
  remind_min_before: number | null;
  completed_at: string | null;
  is_override: boolean;
};

export type BoardWithColumns = BoardRow & {
  columns: Array<Pick<BoardColumnRow, 'id' | 'board_id' | 'name' | 'position' | 'is_done'>>;
};

export type TaskWithItems = TaskRow & {
  checklist_items: ChecklistItemRow[];
};

export type HabitWithMeta = {
  id: string;
  name: string;
  category_id: string | null;
  category_slug: string | null;
  category_icon: string | null;
  category_color_token: CategoryColorToken | null;
  polarity: HabitPolarity;
  kind: HabitKind;
  target_value: number;
  unit: string;
  weekdays: number[];
  points_weight: number;
  remind_at?: string | null;
  start_date: string;
  position: number;
};

export type HabitStreak = {
  habit_id: string;
  current_streak: number;
  best_streak: number;
  done_30d: number;
  scheduled_30d: number;
  rate_30d: number;
  done_60d: number;
  scheduled_60d: number;
  rate_60d: number;
};

export type ScoreBucket = {
  weight: number;
  effective_weight: number;
  earned: number;
  possible: number;
  points: number;
};

export type DailyScoreBreakdown = {
  total: number;
  normalized: boolean;
  active_weight: number;
  buckets: {
    build: ScoreBucket;
    avoid: ScoreBucket;
    blocks: ScoreBucket;
    lifestyle: ScoreBucket;
  };
};

export type HeatmapEntry = {
  local_date: string;
  score: number;
};

export type TodayTaskItem = {
  id: string;
  board_id: string;
  column_id: string;
  column_name: string;
  column_is_done: boolean;
  cycle_goal_id: string | null;
  category_id: string | null;
  category_slug: string | null;
  category_icon: string | null;
  category_color_token: CategoryColorToken | null;
  title: string;
  priority: number;
  planned_date: string | null;
  estimate_min: number | null;
  completed_at: string | null;
};

export type CycleGoalWithMeta = {
  id: string;
  cycle_id: string;
  title: string;
  category_id: string | null;
  category_slug: string | null;
  category_icon: string | null;
  category_color_token: CategoryColorToken | null;
  priority: number;
  progress_pct: number;
  notes: string;
};

export type TodayOverviewPayload = {
  local_date: string;
  profile: ProfileRow;
  categories: LifeCategoryRow[];
  active_cycle: CycleRow | null;
  cycle_goals: CycleGoalWithMeta[];
  agenda_blocks: AgendaBlock[];
  habits: HabitWithMeta[];
  habit_logs_today: HabitLogRow[];
  habit_streaks: HabitStreak[];
  tasks_today: TodayTaskItem[];
  checkin: DailyCheckinRow | null;
  score: DailyScoreBreakdown;
  heatmap: HeatmapEntry[];
  fitness_today?: {
    sessions_count: number;
    total_sets: number;
    total_volume_kg: number;
    total_duration_s: number;
    sessions: Array<{
      id: string;
      kind: string;
      title: string;
      total_sets: number;
      total_volume_kg: number;
      duration_s: number;
    }>;
  };
  fitness_week?: {
    week_sessions: number;
    weekly_target: number;
    weekly_streak: number;
  };
  money_today?: {
    expense_bob: number;
    income_bob: number;
    tx_count: number;
    month_expense_bob: number;
    cooldowns_ready_count: number;
  };
  mind_today?: {
    reading_minutes: number;
    pages_read: number;
    reading_sessions_count: number;
    meditation_minutes: number;
    meditation_sessions_count: number;
    active_book: {
      id: string;
      title: string;
      author: string;
      current_page: number;
      total_pages: number | null;
    } | null;
    reading_streak: number;
  };
  nutrition_today?: {
    kcal: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
    kcal_target: number;
    protein_target: number;
    clean_meals_count: number;
    clean_meals_target: number;
    total_meals_count: number;
    water_ml: number;
    water_ml_target: number;
    clean_streak: number;
  };
};

export type ImportedScheduleBlock = {
  title: string;
  category_slug: string;
  weekdays: number[];
  start_time: string;
  end_time: string;
  crosses_midnight: boolean;
  is_key_block: boolean;
};

export type ImportedHabit = {
  name: string;
  polarity: HabitPolarity;
  kind: HabitKind;
  target_value: number;
  unit: string;
  category_slug: string;
  points_weight: number;
};

export type ImportedCycleGoal = {
  title: string;
  priority: number;
  category_slug: string;
};

export type ScheduleImportPreview = {
  source_filename: string;
  format: 'xlsx_matrix' | 'csv_matrix' | 'csv_flat';
  blocks: ImportedScheduleBlock[];
  build_habits: ImportedHabit[];
  avoid_habits: ImportedHabit[];
  cycle_goals: ImportedCycleGoal[];
  reading_queue: string[];
  warnings: string[];
};

export type HabitDraftState = {
  habit_id: string;
  status: HabitLogStatus | null;
  value?: number | null;
  note?: string;
};

export type {
  BoardColumnRow,
  BoardRow,
  ChecklistItemRow,
  CycleGoalRow,
  CycleRow,
  DailyCheckinRow,
  HabitLogRow,
  HabitLogStatus,
  HabitPolarity,
  HabitRow,
  LifeCategoryRow,
  ProfileRow,
  TaskRow,
};
