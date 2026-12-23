import type {
  BodyMetricRow,
  ExerciseRow,
  FitnessGoalMetric,
  FitnessGoalRow,
  MuscleGroup,
  WorkoutFeeling,
  WorkoutKind,
  WorkoutSessionRow,
  WorkoutSetRow,
  WorkoutSetType,
  WorkoutSource,
} from '@/shared/types/database';

export type WorkoutSetDraft = {
  set_number: number;
  set_type: WorkoutSetType;
  weight_kg: number | null;
  reps: number | null;
  duration_s: number | null;
  distance_m: number | null;
  is_pr: boolean;
};

export type WorkoutExerciseDraft = {
  exercise_id?: string | null;
  name: string;
  name_es?: string;
  muscle_primary: MuscleGroup;
  equipment?: string;
  sets: WorkoutSetDraft[];
};

export type DanceDetails = {
  style?: string;
  academy?: string;
  partner_work?: boolean;
  focus?: string;
  moves_learned?: string[];
};

export type MmaDetails = {
  discipline?: string;
  rounds?: number | null;
  round_min?: number | null;
  sparring?: boolean;
  techniques?: string[];
};

export type CardioDetails = {
  activity?: string;
  distance_km?: number | null;
  elevation_m?: number | null;
  avg_hr?: number | null;
  route?: string;
};

export type WorkoutSessionDraft = {
  id?: string;
  kind: WorkoutKind;
  title: string;
  local_date: string;
  started_at?: string;
  duration_s: number;
  total_volume_kg?: number;
  total_sets?: number;
  records_count?: number;
  feeling: WorkoutFeeling | null;
  effort_rpe: number | null;
  calories: number | null;
  muscle_load: Record<string, number>;
  source: WorkoutSource;
  raw_summary?: string;
  parser_version?: string;
  details: Record<string, unknown>;
  notes: string;
  exercises: WorkoutExerciseDraft[];
};

export type ParsedTilePayload = {
  tile_index: number;
  is_header_tile: boolean;
  title?: string | null;
  local_date?: string | null;
  duration_s?: number | null;
  total_volume_kg?: number | null;
  total_sets?: number | null;
  records_count?: number | null;
  calories?: number | null;
  feeling?: WorkoutFeeling | null;
  muscle_load: Record<string, number>;
  exercises: WorkoutExerciseDraft[];
};

export type CrossValidationWarning = {
  code: 'SETS_MISMATCH' | 'VOLUME_MISMATCH' | 'EMPTY_EXERCISES';
  message: string;
  expected?: number;
  computed?: number;
};

export type WeeklyVolumePoint = {
  week_start: string;
  sessions_count: number;
  volume_kg: number;
  duration_min: number;
  total_sets: number;
};

export type WeeklyStreakSummary = {
  current_weeks: number;
  best_weeks: number;
  target_sessions: number;
  current_week_sessions: number;
  has_explicit_goal: boolean;
};

export type ActiveGoalWithMeta = {
  id: string;
  title: string;
  metric: FitnessGoalMetric;
  exercise_id: string | null;
  exercise_name: string | null;
  target_value: number;
  deadline: string | null;
  is_active: boolean;
};

export type FitnessSummaryPayload = {
  reference_date: string;
  sessions_30d: number;
  current_week: {
    week_start: string;
    week_end: string;
    sessions_count: number;
    volume_kg: number;
    duration_min: number;
    total_sets: number;
    records_count: number;
  };
  weekly_streak: WeeklyStreakSummary;
  weekly_volume: WeeklyVolumePoint[];
  muscle_load_30d: Record<string, number>;
  active_goals: ActiveGoalWithMeta[];
  latest_body_metric: BodyMetricRow | null;
};

export type ExerciseProgressionPoint = {
  session_id: string;
  local_date: string;
  session_title: string;
  max_weight_kg: number;
  best_e1rm_kg: number;
  total_volume_kg: number;
  working_sets: number;
  failure_sets: number;
  has_pr: boolean;
};

export type WorkoutSessionDetail = {
  session: WorkoutSessionRow;
  exercises: Array<{
    exercise_id: string;
    name: string;
    name_es: string;
    muscle_primary: MuscleGroup;
    equipment: string;
    sets: WorkoutSetRow[];
  }>;
};

export type {
  BodyMetricRow,
  ExerciseRow,
  FitnessGoalMetric,
  FitnessGoalRow,
  MuscleGroup,
  WorkoutFeeling,
  WorkoutKind,
  WorkoutSessionRow,
  WorkoutSetRow,
  WorkoutSetType,
  WorkoutSource,
};
