export type InsightsRangeDays = 14 | 30 | 60;

export type DailyCrossPoint = {
  local_date: string;
  score: number | null;
  mood: number | null;
  energy: number | null;
  sleep_hours: number | null;
  workout_sessions: number;
  workout_volume_kg: number;
  workout_minutes: number;
  clean_meals: number;
  total_meals: number;
  water_ml: number;
  reading_minutes: number;
  reading_pages: number;
  meditation_minutes: number;
  habits_done: number;
  habits_relapsed: number;
  expense_bob: number;
  income_bob: number;
  cooldown_saved_bob: number;
};

export type WeeklyCrossPoint = {
  week_start: string;
  avg_score: number | null;
  avg_sleep_hours: number | null;
  workout_sessions: number;
  workout_volume_kg: number;
  clean_meals: number;
  avg_water_ml: number;
  mind_minutes: number;
  expense_bob: number;
  income_bob: number;
  cooldown_saved_bob: number;
};

export type HabitWeeklyStat = {
  id: string;
  name: string;
  polarity: 'build' | 'avoid';
  done_7d: number;
  relapsed_7d: number;
  expected_7d: number;
  rate_7d: number;
  current_streak: number;
};

export type WeeklyWinNote = {
  local_date: string;
  wins_note: string;
  improve_note: string;
  score: number;
};

export type WeeklyCycleSummary = {
  id: string;
  name: string;
  starts_on: string;
  ends_on: string;
};

export type WeeklyCycleGoalSummary = {
  id: string;
  title: string;
  priority: number;
  progress_pct: number;
};

export type WeeklyReviewSummary = {
  avg_score: number | null;
  prev_avg_score: number | null;
  checkins_count: number;
  avg_sleep_hours: number | null;
  avg_energy: number | null;
  avg_mood: number | null;
  workout_sessions: number;
  prev_workout_sessions: number;
  workout_volume_kg: number;
  workout_minutes: number;
  clean_meals_total: number;
  clean_days_count: number;
  avg_water_ml: number;
  water_target_ml: number;
  clean_meals_target: number;
  reading_minutes: number;
  reading_pages: number;
  meditation_minutes: number;
  expense_bob: number;
  prev_expense_bob: number;
  income_bob: number;
  cooldown_saved_bob: number;
  cooldown_skipped_count: number;
  active_cycle: WeeklyCycleSummary | null;
  cycle_goals: WeeklyCycleGoalSummary[];
  wins: WeeklyWinNote[];
  habits_performance: HabitWeeklyStat[];
  weekly_journal_exists: boolean;
  latest_weekly_journal_id: string | null;
  ai_enabled: boolean;
};

export type CrossModuleOverviewPayload = {
  reference_date: string;
  from_date: string;
  days: number;
  week_start: string;
  week_end: string;
  daily_series: DailyCrossPoint[];
  weekly_series: WeeklyCrossPoint[];
  weekly_review: WeeklyReviewSummary;
};

export type CorrelationTone = 'fitness' | 'nutrition' | 'study' | 'money' | 'deep_work';

export type CorrelationCard = {
  id: 'sleep_fitness' | 'nutrition_score' | 'mind_habits' | 'money_cooldown';
  title: string;
  headline: string;
  detail: string;
  sampleLabel: string;
  correlationR: number | null;
  tone: CorrelationTone;
  status: 'positive' | 'neutral' | 'warning' | 'insufficient';
};
