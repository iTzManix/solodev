export type ThemePreference = 'dark' | 'light' | 'system';
export type CurrencyCode = 'BOB' | 'USD';
export type CategoryColorToken =
  | 'indigo'
  | 'cyan'
  | 'emerald'
  | 'green'
  | 'amber'
  | 'blue'
  | 'violet'
  | 'rose'
  | 'zinc';

export type ScoreWeights = {
  build: number;
  avoid: number;
  blocks: number;
  lifestyle: number;
};

export type NotificationSectionSlug =
  | 'deep_work'
  | 'fitness'
  | 'nutrition'
  | 'study'
  | 'routine'
  | 'money'
  | 'leisure'
  | 'sleep';

export type NotificationPrefs = {
  enabled: boolean;
  offsets_min: number[];
  sleep_offsets_min: number[];
  checkin_offsets_min: number[];
  habit_offsets_min: number[];
  sections: Record<NotificationSectionSlug, boolean>;
};

export type ProfileRow = {
  owner_id: string;
  display_name: string;
  timezone: string;
  locale: string;
  currency: CurrencyCode;
  default_usd_bob_rate: number;
  week_starts_on: number;
  day_start_time: string;
  day_end_time: string;
  theme: ThemePreference;
  checkin_time: string;
  score_weights: ScoreWeights;
  notification_prefs?: NotificationPrefs;
  ai_enabled: boolean;
  reading_habit_id: string | null;
  meditation_habit_id: string | null;
  created_at: string;
  updated_at: string;
};

export type ProfileUpdate = Partial<
  Pick<
    ProfileRow,
    | 'display_name'
    | 'timezone'
    | 'locale'
    | 'currency'
    | 'default_usd_bob_rate'
    | 'week_starts_on'
    | 'day_start_time'
    | 'day_end_time'
    | 'theme'
    | 'checkin_time'
    | 'score_weights'
    | 'notification_prefs'
    | 'ai_enabled'
    | 'reading_habit_id'
    | 'meditation_habit_id'
  >
>;

export type LifeCategoryRow = {
  id: string;
  owner_id: string;
  slug: string;
  name: string;
  icon: string;
  color_token: CategoryColorToken;
  position: number;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
};

export type CycleStatus = 'active' | 'completed' | 'archived';

export type CycleRow = {
  id: string;
  owner_id: string;
  name: string;
  starts_on: string;
  ends_on: string;
  status: CycleStatus;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
};

export type CycleGoalRow = {
  id: string;
  owner_id: string;
  cycle_id: string;
  title: string;
  category_id: string | null;
  priority: number;
  progress_pct: number;
  notes: string;
  created_at: string;
  updated_at: string;
};

export type BoardRow = {
  id: string;
  owner_id: string;
  name: string;
  category_id: string | null;
  position: number;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
};

export type BoardColumnRow = {
  id: string;
  owner_id: string;
  board_id: string;
  name: string;
  position: number;
  is_done: boolean;
  created_at: string;
  updated_at: string;
};

export type TaskRow = {
  id: string;
  owner_id: string;
  board_id: string;
  column_id: string;
  cycle_goal_id: string | null;
  category_id: string | null;
  title: string;
  notes_md: string;
  priority: number;
  due_at: string | null;
  planned_date: string | null;
  estimate_min: number | null;
  position: number;
  completed_at: string | null;
  rrule: string | null;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
};

export type ChecklistItemRow = {
  id: string;
  owner_id: string;
  task_id: string;
  text: string;
  done: boolean;
  position: number;
  created_at: string;
  updated_at: string;
};

export type ScheduleBlockRow = {
  id: string;
  owner_id: string;
  title: string;
  category_id: string | null;
  weekdays: number[];
  local_date: string | null;
  task_id: string | null;
  start_time: string;
  end_time: string;
  crosses_midnight: boolean;
  is_key_block: boolean;
  notes: string;
  location: string;
  valid_from: string | null;
  valid_until: string | null;
  remind_min_before: number | null;
  is_flexible: boolean;
  position: number;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
};

export type ScheduleExceptionKind = 'skip' | 'override';

export type ScheduleExceptionRow = {
  id: string;
  owner_id: string;
  block_id: string;
  local_date: string;
  kind: ScheduleExceptionKind;
  override_start: string | null;
  override_end: string | null;
  override_title: string | null;
  override_date: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type HabitPolarity = 'build' | 'avoid';
export type HabitKind = 'check' | 'count' | 'duration';
export type HabitLogStatus = 'done' | 'skipped' | 'relapsed';

export type HabitRow = {
  id: string;
  owner_id: string;
  name: string;
  category_id: string | null;
  polarity: HabitPolarity;
  kind: HabitKind;
  target_value: number;
  unit: string;
  weekdays: number[];
  rrule: string;
  remind_at: string | null;
  points_weight: number;
  start_date: string;
  position: number;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
};

export type HabitLogRow = {
  id: string;
  owner_id: string;
  habit_id: string;
  local_date: string;
  status: HabitLogStatus;
  value: number | null;
  note: string;
  created_at: string;
  updated_at: string;
};

export type DailyCheckinRow = {
  id: string;
  owner_id: string;
  local_date: string;
  score: number;
  score_breakdown: Record<string, unknown>;
  mood: number | null;
  energy: number | null;
  sleep_hours: number | null;
  wins_note: string;
  improve_note: string;
  checked_in_at: string;
  created_at: string;
  updated_at: string;
};

export type PushPlatform = 'android' | 'desktop' | 'ios' | 'other';

export type PushDeviceRow = {
  id: string;
  owner_id: string;
  device_id: string;
  label: string;
  platform: PushPlatform;
  endpoint_hash: string;
  user_agent: string;
  enabled: boolean;
  last_seen_at: string;
  created_at: string;
  updated_at: string;
};

export type ReminderSourceType =
  | 'manual'
  | 'schedule_block'
  | 'habit'
  | 'task'
  | 'subscription'
  | 'cooldown';

export type ReminderStatus = 'scheduled' | 'paused' | 'fired' | 'cancelled';

export type ReminderRow = {
  id: string;
  owner_id: string;
  title: string;
  body: string;
  remind_at: string | null;
  local_date: string | null;
  local_time: string | null;
  rrule: string;
  source_type: ReminderSourceType;
  source_id: string | null;
  status: ReminderStatus;
  scheduler_name: string;
  target_url: string;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
};

export type ShoppingListRow = {
  id: string;
  owner_id: string;
  name: string;
  category_id: string | null;
  position: number;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
};

export type ShoppingItemRow = {
  id: string;
  owner_id: string;
  list_id: string;
  name: string;
  quantity: number;
  unit: string;
  est_price_bob: number | null;
  notes: string;
  checked_at: string | null;
  position: number;
  recipe_id: string | null;
  created_at: string;
  updated_at: string;
};

export type MuscleGroup =
  | 'chest'
  | 'upper_back'
  | 'lats'
  | 'lower_back'
  | 'front_delts'
  | 'side_delts'
  | 'rear_delts'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'calves'
  | 'abs'
  | 'obliques'
  | 'full_body'
  | 'cardio'
  | 'other';

export type WorkoutKind =
  | 'strength_app'
  | 'dance'
  | 'mma'
  | 'calisthenics'
  | 'cardio'
  | 'walk'
  | 'other';

export type WorkoutFeeling = 'terrible' | 'bad' | 'ok' | 'good' | 'great';
export type WorkoutSource = 'screenshot_ai' | 'text_parse' | 'manual';
export type WorkoutSetType = 'normal' | 'failure' | 'warmup' | 'dropset';
export type FitnessGoalMetric =
  | 'sessions_per_week'
  | 'volume_per_week'
  | 'exercise_1rm'
  | 'minutes_per_week';

export type AiProviderKind = 'gemini' | 'openrouter' | 'none';
export type AiRequestStatus = 'ok' | 'fallback_ok' | 'rate_limited' | 'error' | 'disabled';

export type ExerciseRow = {
  id: string;
  owner_id: string;
  name: string;
  name_es: string;
  muscle_primary: MuscleGroup;
  muscles_secondary: string[];
  equipment: string;
  aliases: string[];
  created_at: string;
  updated_at: string;
  archived_at: string | null;
};

export type WorkoutSessionRow = {
  id: string;
  owner_id: string;
  kind: WorkoutKind;
  title: string;
  started_at: string;
  ended_at: string | null;
  local_date: string;
  duration_s: number;
  total_volume_kg: number;
  total_sets: number;
  records_count: number;
  feeling: WorkoutFeeling | null;
  effort_rpe: number | null;
  calories: number | null;
  muscle_load: Record<string, number>;
  source: WorkoutSource;
  raw_summary: string;
  parser_version: string;
  details: Record<string, unknown>;
  notes: string;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
};

export type WorkoutSetRow = {
  id: string;
  owner_id: string;
  session_id: string;
  exercise_id: string;
  exercise_order: number;
  set_number: number;
  set_type: WorkoutSetType;
  weight_kg: number | null;
  reps: number | null;
  duration_s: number | null;
  distance_m: number | null;
  is_pr: boolean;
  created_at: string;
  updated_at: string;
};

export type FitnessGoalRow = {
  id: string;
  owner_id: string;
  title: string;
  metric: FitnessGoalMetric;
  exercise_id: string | null;
  target_value: number;
  deadline: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
};

export type BodyMetricRow = {
  id: string;
  owner_id: string;
  local_date: string;
  weight_kg: number | null;
  waist_cm: number | null;
  body_fat_pct: number | null;
  note: string;
  created_at: string;
  updated_at: string;
};

export type AiRequestRow = {
  id: string;
  owner_id: string;
  feature: string;
  provider: AiProviderKind;
  model: string;
  input_tokens: number;
  output_tokens: number;
  status: AiRequestStatus;
  latency_ms: number;
  created_at: string;
};

export type AccountKind = 'cash' | 'bank' | 'card' | 'wallet';
export type MoneyCategoryKind = 'income' | 'expense';
export type TransactionKind = 'income' | 'expense' | 'transfer';
export type BudgetPeriod = 'weekly' | 'monthly';
export type SubscriptionCycle = 'weekly' | 'monthly' | 'yearly';
export type CooldownDecision = 'waiting' | 'bought' | 'skipped';
export type VentureStage = 'idea' | 'validating' | 'building' | 'launched' | 'paused';

export type AccountRow = {
  id: string;
  owner_id: string;
  name: string;
  kind: AccountKind;
  currency: CurrencyCode;
  track_balance: boolean;
  opening_balance: number;
  position: number;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
};

export type MoneyCategoryRow = {
  id: string;
  owner_id: string;
  name: string;
  kind: MoneyCategoryKind;
  parent_id: string | null;
  icon: string;
  color_token: CategoryColorToken;
  position: number;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
};

export type VentureRow = {
  id: string;
  owner_id: string;
  name: string;
  stage: VentureStage;
  description: string;
  board_id: string | null;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
};

export type SubscriptionRow = {
  id: string;
  owner_id: string;
  name: string;
  amount: number;
  currency: CurrencyCode;
  cycle: SubscriptionCycle;
  next_charge_on: string;
  category_id: string | null;
  account_id: string | null;
  remind_days_before: number;
  reminder_id: string | null;
  is_active: boolean;
  notes: string;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
};

export type TransactionRow = {
  id: string;
  owner_id: string;
  account_id: string | null;
  category_id: string | null;
  kind: TransactionKind;
  amount: number;
  currency: CurrencyCode;
  exchange_rate: number;
  amount_bob: number;
  occurred_at: string;
  local_date: string;
  description: string;
  merchant: string;
  subscription_id: string | null;
  transfer_account_id: string | null;
  transfer_amount: number | null;
  venture_id: string | null;
  notes: string;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
};

export type BudgetRow = {
  id: string;
  owner_id: string;
  category_id: string;
  period: BudgetPeriod;
  amount_bob: number;
  starts_on: string;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
};

export type PurchaseCooldownRow = {
  id: string;
  owner_id: string;
  item_name: string;
  est_amount_bob: number;
  reason: string;
  category_id: string | null;
  unlocks_at: string;
  reminder_id: string | null;
  decision: CooldownDecision;
  decided_at: string | null;
  transaction_id: string | null;
  created_at: string;
  updated_at: string;
};

export type BookStatus = 'to_read' | 'reading' | 'finished' | 'dropped';
export type BookNoteKind = 'quote' | 'idea' | 'summary';
export type JournalTemplateKind = 'free' | 'reflection' | 'daily_review' | 'weekly_review';

export type BookRow = {
  id: string;
  owner_id: string;
  title: string;
  author: string;
  total_pages: number | null;
  current_page: number;
  status: BookStatus;
  position: number;
  reading_order: number | null;
  cycle_id: string | null;
  started_on: string | null;
  finished_on: string | null;
  rating: number | null;
  notes: string;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
};

export type ReadingSessionRow = {
  id: string;
  owner_id: string;
  book_id: string;
  started_at: string;
  local_date: string;
  minutes: number;
  page_from: number;
  page_to: number;
  pages_read: number;
  note: string;
  created_at: string;
  updated_at: string;
};

export type BookNoteRow = {
  id: string;
  owner_id: string;
  book_id: string;
  chapter: string;
  page: number | null;
  kind: BookNoteKind;
  content_md: string;
  created_at: string;
  updated_at: string;
};

export type JournalEntryRow = {
  id: string;
  owner_id: string;
  local_date: string;
  title: string;
  template_kind: JournalTemplateKind;
  content_md: string;
  mood: number | null;
  energy: number | null;
  tags: string[];
  created_at: string;
  updated_at: string;
  archived_at: string | null;
};

export type MeditationSessionRow = {
  id: string;
  owner_id: string;
  started_at: string;
  local_date: string;
  minutes: number;
  technique: string;
  note: string;
  created_at: string;
  updated_at: string;
};

export type FoodSource = 'usda' | 'openfoodfacts' | 'fatsecret' | 'custom';
export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export type MealEntryMode = 'quick_clean' | 'detailed' | 'photo_vision';
export type NutriScore = 'a' | 'b' | 'c' | 'd' | 'e';

export type DietPlanRules = {
  clean_meals_target: number;
  rule_one_third: boolean;
  avoid_pastries: boolean;
  avoid_fast_food: boolean;
};

export type DietPlanRow = {
  id: string;
  owner_id: string;
  name: string;
  kcal_target: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
  water_ml_target: number;
  active_from: string | null;
  active_until: string | null;
  is_active: boolean;
  rules: DietPlanRules;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
};

export type FoodRow = {
  id: string;
  owner_id: string;
  external_source: FoodSource;
  external_id: string | null;
  barcode: string | null;
  name: string;
  name_es: string;
  brand: string;
  category: string;
  kcal_100g: number;
  protein_100g: number;
  carbs_100g: number;
  fat_100g: number;
  fiber_100g: number | null;
  sugar_100g: number | null;
  sodium_mg_100g: number | null;
  nutriscore: NutriScore | null;
  is_clean: boolean;
  tags: string[];
  raw_meta: Record<string, unknown>;
  cached_until: string | null;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
};

export type FoodServingRow = {
  id: string;
  owner_id: string;
  food_id: string;
  external_serving_id: string | null;
  label: string;
  grams: number;
  is_default: boolean;
  created_at: string;
  updated_at: string;
};

export type RecipeRow = {
  id: string;
  owner_id: string;
  title: string;
  instructions_md: string;
  servings: number;
  prep_min: number | null;
  meal_slot: MealSlot;
  is_clean: boolean;
  tags: string[];
  created_at: string;
  updated_at: string;
  archived_at: string | null;
};

export type RecipeIngredientRow = {
  id: string;
  owner_id: string;
  recipe_id: string;
  food_id: string;
  serving_id: string | null;
  quantity: number;
  grams: number;
  note: string;
  created_at: string;
  updated_at: string;
};

export type RecipeMacrosViewRow = {
  recipe_id: string;
  owner_id: string;
  title: string;
  servings: number;
  ingredient_count: number;
  total_kcal: number;
  total_protein_g: number;
  total_carbs_g: number;
  total_fat_g: number;
  total_fiber_g: number;
  per_serving_kcal: number;
  per_serving_protein_g: number;
  per_serving_carbs_g: number;
  per_serving_fat_g: number;
  per_serving_fiber_g: number;
};

export type MealPlanEntryRow = {
  id: string;
  owner_id: string;
  local_date: string;
  slot: MealSlot;
  recipe_id: string | null;
  food_id: string | null;
  label: string;
  servings: number;
  notes: string;
  created_at: string;
  updated_at: string;
};

export type MealLogRow = {
  id: string;
  owner_id: string;
  eaten_at: string;
  local_date: string;
  slot: MealSlot;
  entry_mode: MealEntryMode;
  label: string;
  recipe_id: string | null;
  food_id: string | null;
  serving_id: string | null;
  quantity: number;
  grams: number | null;
  kcal: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  is_clean_meal: boolean;
  rule_one_third_ok: boolean;
  ai_items: Array<Record<string, unknown>>;
  notes: string;
  created_at: string;
  updated_at: string;
};

export type FoodSwapRow = {
  id: string;
  owner_id: string;
  food_id: string;
  alternative_food_id: string;
  reason: string;
  created_at: string;
  updated_at: string;
};

export type WaterLogRow = {
  id: string;
  owner_id: string;
  local_date: string;
  amount_ml: number;
  logged_at: string;
  created_at: string;
  updated_at: string;
};

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow;
        Insert: Partial<ProfileRow> & { owner_id?: string };
        Update: ProfileUpdate;
        Relationships: [];
      };
      life_categories: {
        Row: LifeCategoryRow;
        Insert: {
          id?: string;
          owner_id?: string;
          slug: string;
          name: string;
          icon: string;
          color_token: CategoryColorToken;
          position?: number;
          archived_at?: string | null;
        };
        Update: Partial<{
          slug: string;
          name: string;
          icon: string;
          color_token: CategoryColorToken;
          position: number;
          archived_at: string | null;
        }>;
        Relationships: [];
      };
      cycles: {
        Row: CycleRow;
        Insert: {
          id?: string;
          owner_id?: string;
          name: string;
          starts_on: string;
          ends_on: string;
          status?: CycleStatus;
          archived_at?: string | null;
        };
        Update: Partial<Pick<CycleRow, 'name' | 'starts_on' | 'ends_on' | 'status' | 'archived_at'>>;
        Relationships: [];
      };
      cycle_goals: {
        Row: CycleGoalRow;
        Insert: {
          id?: string;
          owner_id?: string;
          cycle_id: string;
          title: string;
          category_id?: string | null;
          priority?: number;
          progress_pct?: number;
          notes?: string;
        };
        Update: Partial<
          Pick<CycleGoalRow, 'title' | 'category_id' | 'priority' | 'progress_pct' | 'notes'>
        >;
        Relationships: [];
      };
      boards: {
        Row: BoardRow;
        Insert: {
          id?: string;
          owner_id?: string;
          name: string;
          category_id?: string | null;
          position?: number;
          archived_at?: string | null;
        };
        Update: Partial<Pick<BoardRow, 'name' | 'category_id' | 'position' | 'archived_at'>>;
        Relationships: [];
      };
      board_columns: {
        Row: BoardColumnRow;
        Insert: {
          id?: string;
          owner_id?: string;
          board_id: string;
          name: string;
          position?: number;
          is_done?: boolean;
        };
        Update: Partial<Pick<BoardColumnRow, 'name' | 'position' | 'is_done'>>;
        Relationships: [];
      };
      tasks: {
        Row: TaskRow;
        Insert: {
          id?: string;
          owner_id?: string;
          board_id: string;
          column_id: string;
          cycle_goal_id?: string | null;
          category_id?: string | null;
          title: string;
          notes_md?: string;
          priority?: number;
          due_at?: string | null;
          planned_date?: string | null;
          estimate_min?: number | null;
          position?: number;
          completed_at?: string | null;
          rrule?: string | null;
          archived_at?: string | null;
        };
        Update: Partial<
          Pick<
            TaskRow,
            | 'board_id'
            | 'column_id'
            | 'cycle_goal_id'
            | 'category_id'
            | 'title'
            | 'notes_md'
            | 'priority'
            | 'due_at'
            | 'planned_date'
            | 'estimate_min'
            | 'position'
            | 'completed_at'
            | 'rrule'
            | 'archived_at'
          >
        >;
        Relationships: [];
      };
      checklist_items: {
        Row: ChecklistItemRow;
        Insert: {
          id?: string;
          owner_id?: string;
          task_id: string;
          text: string;
          done?: boolean;
          position?: number;
        };
        Update: Partial<Pick<ChecklistItemRow, 'text' | 'done' | 'position'>>;
        Relationships: [];
      };
      schedule_blocks: {
        Row: ScheduleBlockRow;
        Insert: {
          id?: string;
          owner_id?: string;
          title: string;
          category_id?: string | null;
          weekdays?: number[];
          local_date?: string | null;
          task_id?: string | null;
          start_time: string;
          end_time: string;
          crosses_midnight?: boolean;
          is_key_block?: boolean;
          notes?: string;
          location?: string;
          valid_from?: string | null;
          valid_until?: string | null;
          remind_min_before?: number | null;
          is_flexible?: boolean;
          position?: number;
          completed_at?: string | null;
          archived_at?: string | null;
        };
        Update: Partial<
          Pick<
            ScheduleBlockRow,
            | 'title'
            | 'category_id'
            | 'weekdays'
            | 'local_date'
            | 'task_id'
            | 'start_time'
            | 'end_time'
            | 'crosses_midnight'
            | 'is_key_block'
            | 'notes'
            | 'location'
            | 'valid_from'
            | 'valid_until'
            | 'remind_min_before'
            | 'is_flexible'
            | 'position'
            | 'completed_at'
            | 'archived_at'
          >
        >;
        Relationships: [];
      };
      schedule_exceptions: {
        Row: ScheduleExceptionRow;
        Insert: {
          id?: string;
          owner_id?: string;
          block_id: string;
          local_date: string;
          kind: ScheduleExceptionKind;
          override_start?: string | null;
          override_end?: string | null;
          override_title?: string | null;
          override_date?: string | null;
          completed_at?: string | null;
        };
        Update: Partial<
          Pick<
            ScheduleExceptionRow,
            'kind' | 'override_start' | 'override_end' | 'override_title' | 'override_date' | 'completed_at'
          >
        >;
        Relationships: [];
      };
      habits: {
        Row: HabitRow;
        Insert: {
          id?: string;
          owner_id?: string;
          name: string;
          category_id?: string | null;
          polarity: HabitPolarity;
          kind?: HabitKind;
          target_value?: number;
          unit?: string;
          weekdays?: number[];
          rrule?: string;
          remind_at?: string | null;
          points_weight?: number;
          start_date?: string;
          position?: number;
          archived_at?: string | null;
        };
        Update: Partial<
          Pick<
            HabitRow,
            | 'name'
            | 'category_id'
            | 'polarity'
            | 'kind'
            | 'target_value'
            | 'unit'
            | 'weekdays'
            | 'rrule'
            | 'remind_at'
            | 'points_weight'
            | 'start_date'
            | 'position'
            | 'archived_at'
          >
        >;
        Relationships: [];
      };
      habit_logs: {
        Row: HabitLogRow;
        Insert: {
          id?: string;
          owner_id?: string;
          habit_id: string;
          local_date: string;
          status: HabitLogStatus;
          value?: number | null;
          note?: string;
        };
        Update: Partial<Pick<HabitLogRow, 'status' | 'value' | 'note'>>;
        Relationships: [];
      };
      daily_checkins: {
        Row: DailyCheckinRow;
        Insert: {
          id?: string;
          owner_id?: string;
          local_date: string;
          score: number;
          score_breakdown?: Record<string, unknown>;
          mood?: number | null;
          energy?: number | null;
          sleep_hours?: number | null;
          wins_note?: string;
          improve_note?: string;
          checked_in_at?: string;
        };
        Update: Partial<
          Pick<
            DailyCheckinRow,
            'score' | 'score_breakdown' | 'mood' | 'energy' | 'sleep_hours' | 'wins_note' | 'improve_note' | 'checked_in_at'
          >
        >;
        Relationships: [];
      };
      push_devices: {
        Row: PushDeviceRow;
        Insert: {
          id?: string;
          owner_id?: string;
          device_id: string;
          label?: string;
          platform?: PushPlatform;
          endpoint_hash: string;
          user_agent?: string;
          enabled?: boolean;
          last_seen_at?: string;
        };
        Update: Partial<
          Pick<
            PushDeviceRow,
            'label' | 'platform' | 'endpoint_hash' | 'user_agent' | 'enabled' | 'last_seen_at'
          >
        >;
        Relationships: [];
      };
      reminders: {
        Row: ReminderRow;
        Insert: {
          id?: string;
          owner_id?: string;
          title: string;
          body?: string;
          remind_at?: string | null;
          local_date?: string | null;
          local_time?: string | null;
          rrule?: string;
          source_type?: ReminderSourceType;
          source_id?: string | null;
          status?: ReminderStatus;
          scheduler_name: string;
          target_url?: string;
          archived_at?: string | null;
        };
        Update: Partial<
          Pick<
            ReminderRow,
            | 'title'
            | 'body'
            | 'remind_at'
            | 'local_date'
            | 'local_time'
            | 'rrule'
            | 'source_type'
            | 'source_id'
            | 'status'
            | 'scheduler_name'
            | 'target_url'
            | 'archived_at'
          >
        >;
        Relationships: [];
      };
      shopping_lists: {
        Row: ShoppingListRow;
        Insert: {
          id?: string;
          owner_id?: string;
          name: string;
          category_id?: string | null;
          position?: number;
          archived_at?: string | null;
        };
        Update: Partial<Pick<ShoppingListRow, 'name' | 'category_id' | 'position' | 'archived_at'>>;
        Relationships: [];
      };
      shopping_items: {
        Row: ShoppingItemRow;
        Insert: {
          id?: string;
          owner_id?: string;
          list_id: string;
          name: string;
          quantity?: number;
          unit?: string;
          est_price_bob?: number | null;
          notes?: string;
          checked_at?: string | null;
          position?: number;
          recipe_id?: string | null;
        };
        Update: Partial<
          Pick<
            ShoppingItemRow,
            | 'list_id'
            | 'name'
            | 'quantity'
            | 'unit'
            | 'est_price_bob'
            | 'notes'
            | 'checked_at'
            | 'position'
            | 'recipe_id'
          >
        >;
        Relationships: [];
      };
      exercises: {
        Row: ExerciseRow;
        Insert: {
          id?: string;
          owner_id?: string;
          name: string;
          name_es?: string;
          muscle_primary?: MuscleGroup;
          muscles_secondary?: string[];
          equipment?: string;
          aliases?: string[];
          archived_at?: string | null;
        };
        Update: Partial<
          Pick<
            ExerciseRow,
            'name' | 'name_es' | 'muscle_primary' | 'muscles_secondary' | 'equipment' | 'aliases' | 'archived_at'
          >
        >;
        Relationships: [];
      };
      workout_sessions: {
        Row: WorkoutSessionRow;
        Insert: {
          id?: string;
          owner_id?: string;
          kind?: WorkoutKind;
          title: string;
          started_at?: string;
          ended_at?: string | null;
          local_date: string;
          duration_s?: number;
          total_volume_kg?: number;
          total_sets?: number;
          records_count?: number;
          feeling?: WorkoutFeeling | null;
          effort_rpe?: number | null;
          calories?: number | null;
          muscle_load?: Record<string, number>;
          source?: WorkoutSource;
          raw_summary?: string;
          parser_version?: string;
          details?: Record<string, unknown>;
          notes?: string;
          archived_at?: string | null;
        };
        Update: Partial<
          Pick<
            WorkoutSessionRow,
            | 'kind'
            | 'title'
            | 'started_at'
            | 'ended_at'
            | 'local_date'
            | 'duration_s'
            | 'total_volume_kg'
            | 'total_sets'
            | 'records_count'
            | 'feeling'
            | 'effort_rpe'
            | 'calories'
            | 'muscle_load'
            | 'source'
            | 'raw_summary'
            | 'parser_version'
            | 'details'
            | 'notes'
            | 'archived_at'
          >
        >;
        Relationships: [];
      };
      workout_sets: {
        Row: WorkoutSetRow;
        Insert: {
          id?: string;
          owner_id?: string;
          session_id: string;
          exercise_id: string;
          exercise_order?: number;
          set_number?: number;
          set_type?: WorkoutSetType;
          weight_kg?: number | null;
          reps?: number | null;
          duration_s?: number | null;
          distance_m?: number | null;
          is_pr?: boolean;
        };
        Update: Partial<
          Pick<
            WorkoutSetRow,
            | 'exercise_id'
            | 'exercise_order'
            | 'set_number'
            | 'set_type'
            | 'weight_kg'
            | 'reps'
            | 'duration_s'
            | 'distance_m'
            | 'is_pr'
          >
        >;
        Relationships: [];
      };
      fitness_goals: {
        Row: FitnessGoalRow;
        Insert: {
          id?: string;
          owner_id?: string;
          title?: string;
          metric: FitnessGoalMetric;
          exercise_id?: string | null;
          target_value: number;
          deadline?: string | null;
          is_active?: boolean;
          archived_at?: string | null;
        };
        Update: Partial<
          Pick<
            FitnessGoalRow,
            'title' | 'metric' | 'exercise_id' | 'target_value' | 'deadline' | 'is_active' | 'archived_at'
          >
        >;
        Relationships: [];
      };
      body_metrics: {
        Row: BodyMetricRow;
        Insert: {
          id?: string;
          owner_id?: string;
          local_date: string;
          weight_kg?: number | null;
          waist_cm?: number | null;
          body_fat_pct?: number | null;
          note?: string;
        };
        Update: Partial<
          Pick<BodyMetricRow, 'local_date' | 'weight_kg' | 'waist_cm' | 'body_fat_pct' | 'note'>
        >;
        Relationships: [];
      };
      ai_requests: {
        Row: AiRequestRow;
        Insert: {
          id?: string;
          owner_id?: string;
          feature: string;
          provider?: AiProviderKind;
          model: string;
          input_tokens?: number;
          output_tokens?: number;
          status: AiRequestStatus;
          latency_ms?: number;
        };
        Update: Partial<
          Pick<
            AiRequestRow,
            'feature' | 'provider' | 'model' | 'input_tokens' | 'output_tokens' | 'status' | 'latency_ms'
          >
        >;
        Relationships: [];
      };
      accounts: {
        Row: AccountRow;
        Insert: {
          id?: string;
          owner_id?: string;
          name: string;
          kind?: AccountKind;
          currency?: CurrencyCode;
          track_balance?: boolean;
          opening_balance?: number;
          position?: number;
          archived_at?: string | null;
        };
        Update: Partial<
          Pick<
            AccountRow,
            'name' | 'kind' | 'currency' | 'track_balance' | 'opening_balance' | 'position' | 'archived_at'
          >
        >;
        Relationships: [];
      };
      money_categories: {
        Row: MoneyCategoryRow;
        Insert: {
          id?: string;
          owner_id?: string;
          name: string;
          kind?: MoneyCategoryKind;
          parent_id?: string | null;
          icon?: string;
          color_token?: CategoryColorToken;
          position?: number;
          archived_at?: string | null;
        };
        Update: Partial<
          Pick<
            MoneyCategoryRow,
            'name' | 'kind' | 'parent_id' | 'icon' | 'color_token' | 'position' | 'archived_at'
          >
        >;
        Relationships: [];
      };
      ventures: {
        Row: VentureRow;
        Insert: {
          id?: string;
          owner_id?: string;
          name: string;
          stage?: VentureStage;
          description?: string;
          board_id?: string | null;
          archived_at?: string | null;
        };
        Update: Partial<
          Pick<VentureRow, 'name' | 'stage' | 'description' | 'board_id' | 'archived_at'>
        >;
        Relationships: [];
      };
      subscriptions: {
        Row: SubscriptionRow;
        Insert: {
          id?: string;
          owner_id?: string;
          name: string;
          amount: number;
          currency?: CurrencyCode;
          cycle?: SubscriptionCycle;
          next_charge_on: string;
          category_id?: string | null;
          account_id?: string | null;
          remind_days_before?: number;
          reminder_id?: string | null;
          is_active?: boolean;
          notes?: string;
          archived_at?: string | null;
        };
        Update: Partial<
          Pick<
            SubscriptionRow,
            | 'name'
            | 'amount'
            | 'currency'
            | 'cycle'
            | 'next_charge_on'
            | 'category_id'
            | 'account_id'
            | 'remind_days_before'
            | 'reminder_id'
            | 'is_active'
            | 'notes'
            | 'archived_at'
          >
        >;
        Relationships: [];
      };
      transactions: {
        Row: TransactionRow;
        Insert: {
          id?: string;
          owner_id?: string;
          account_id?: string | null;
          category_id?: string | null;
          kind?: TransactionKind;
          amount: number;
          currency?: CurrencyCode;
          exchange_rate?: number;
          amount_bob: number;
          occurred_at?: string;
          local_date: string;
          description?: string;
          merchant?: string;
          subscription_id?: string | null;
          transfer_account_id?: string | null;
          transfer_amount?: number | null;
          venture_id?: string | null;
          notes?: string;
          archived_at?: string | null;
        };
        Update: Partial<
          Pick<
            TransactionRow,
            | 'account_id'
            | 'category_id'
            | 'kind'
            | 'amount'
            | 'currency'
            | 'exchange_rate'
            | 'amount_bob'
            | 'occurred_at'
            | 'local_date'
            | 'description'
            | 'merchant'
            | 'subscription_id'
            | 'transfer_account_id'
            | 'transfer_amount'
            | 'venture_id'
            | 'notes'
            | 'archived_at'
          >
        >;
        Relationships: [];
      };
      budgets: {
        Row: BudgetRow;
        Insert: {
          id?: string;
          owner_id?: string;
          category_id: string;
          period?: BudgetPeriod;
          amount_bob: number;
          starts_on?: string;
          archived_at?: string | null;
        };
        Update: Partial<
          Pick<BudgetRow, 'category_id' | 'period' | 'amount_bob' | 'starts_on' | 'archived_at'>
        >;
        Relationships: [];
      };
      purchase_cooldowns: {
        Row: PurchaseCooldownRow;
        Insert: {
          id?: string;
          owner_id?: string;
          item_name: string;
          est_amount_bob: number;
          reason?: string;
          category_id?: string | null;
          unlocks_at?: string;
          reminder_id?: string | null;
          decision?: CooldownDecision;
          decided_at?: string | null;
          transaction_id?: string | null;
        };
        Update: Partial<
          Pick<
            PurchaseCooldownRow,
            | 'item_name'
            | 'est_amount_bob'
            | 'reason'
            | 'category_id'
            | 'unlocks_at'
            | 'reminder_id'
            | 'decision'
            | 'decided_at'
            | 'transaction_id'
          >
        >;
        Relationships: [];
      };
      books: {
        Row: BookRow;
        Insert: {
          id?: string;
          owner_id?: string;
          title: string;
          author?: string;
          total_pages?: number | null;
          current_page?: number;
          status?: BookStatus;
          position?: number;
          reading_order?: number | null;
          cycle_id?: string | null;
          started_on?: string | null;
          finished_on?: string | null;
          rating?: number | null;
          notes?: string;
          archived_at?: string | null;
        };
        Update: Partial<
          Pick<
            BookRow,
            | 'title'
            | 'author'
            | 'total_pages'
            | 'current_page'
            | 'status'
            | 'position'
            | 'reading_order'
            | 'cycle_id'
            | 'started_on'
            | 'finished_on'
            | 'rating'
            | 'notes'
            | 'archived_at'
          >
        >;
        Relationships: [];
      };
      reading_sessions: {
        Row: ReadingSessionRow;
        Insert: {
          id?: string;
          owner_id?: string;
          book_id: string;
          started_at?: string;
          local_date: string;
          minutes: number;
          page_from?: number;
          page_to?: number;
          note?: string;
        };
        Update: Partial<
          Pick<ReadingSessionRow, 'started_at' | 'local_date' | 'minutes' | 'page_from' | 'page_to' | 'note'>
        >;
        Relationships: [];
      };
      book_notes: {
        Row: BookNoteRow;
        Insert: {
          id?: string;
          owner_id?: string;
          book_id: string;
          chapter?: string;
          page?: number | null;
          kind?: BookNoteKind;
          content_md: string;
        };
        Update: Partial<Pick<BookNoteRow, 'chapter' | 'page' | 'kind' | 'content_md'>>;
        Relationships: [];
      };
      journal_entries: {
        Row: JournalEntryRow;
        Insert: {
          id?: string;
          owner_id?: string;
          local_date: string;
          title?: string;
          template_kind?: JournalTemplateKind;
          content_md: string;
          mood?: number | null;
          energy?: number | null;
          tags?: string[];
          archived_at?: string | null;
        };
        Update: Partial<
          Pick<
            JournalEntryRow,
            | 'local_date'
            | 'title'
            | 'template_kind'
            | 'content_md'
            | 'mood'
            | 'energy'
            | 'tags'
            | 'archived_at'
          >
        >;
        Relationships: [];
      };
      meditation_sessions: {
        Row: MeditationSessionRow;
        Insert: {
          id?: string;
          owner_id?: string;
          started_at?: string;
          local_date: string;
          minutes: number;
          technique?: string;
          note?: string;
        };
        Update: Partial<Pick<MeditationSessionRow, 'started_at' | 'local_date' | 'minutes' | 'technique' | 'note'>>;
        Relationships: [];
      };
      diet_plans: {
        Row: DietPlanRow;
        Insert: {
          id?: string;
          owner_id?: string;
          name: string;
          kcal_target?: number;
          protein_g?: number;
          carbs_g?: number;
          fat_g?: number;
          fiber_g?: number;
          water_ml_target?: number;
          active_from?: string | null;
          active_until?: string | null;
          is_active?: boolean;
          rules?: DietPlanRules;
          archived_at?: string | null;
        };
        Update: Partial<
          Pick<
            DietPlanRow,
            | 'name'
            | 'kcal_target'
            | 'protein_g'
            | 'carbs_g'
            | 'fat_g'
            | 'fiber_g'
            | 'water_ml_target'
            | 'active_from'
            | 'active_until'
            | 'is_active'
            | 'rules'
            | 'archived_at'
          >
        >;
        Relationships: [];
      };
      foods: {
        Row: FoodRow;
        Insert: {
          id?: string;
          owner_id?: string;
          external_source?: FoodSource;
          external_id?: string | null;
          barcode?: string | null;
          name: string;
          name_es?: string;
          brand?: string;
          category?: string;
          kcal_100g?: number;
          protein_100g?: number;
          carbs_100g?: number;
          fat_100g?: number;
          fiber_100g?: number | null;
          sugar_100g?: number | null;
          sodium_mg_100g?: number | null;
          nutriscore?: NutriScore | null;
          is_clean?: boolean;
          tags?: string[];
          raw_meta?: Record<string, unknown>;
          cached_until?: string | null;
          archived_at?: string | null;
        };
        Update: Partial<
          Pick<
            FoodRow,
            | 'barcode'
            | 'name'
            | 'name_es'
            | 'brand'
            | 'category'
            | 'kcal_100g'
            | 'protein_100g'
            | 'carbs_100g'
            | 'fat_100g'
            | 'fiber_100g'
            | 'sugar_100g'
            | 'sodium_mg_100g'
            | 'nutriscore'
            | 'is_clean'
            | 'tags'
            | 'raw_meta'
            | 'cached_until'
            | 'archived_at'
          >
        >;
        Relationships: [];
      };
      food_servings: {
        Row: FoodServingRow;
        Insert: {
          id?: string;
          owner_id?: string;
          food_id: string;
          external_serving_id?: string | null;
          label: string;
          grams: number;
          is_default?: boolean;
        };
        Update: Partial<Pick<FoodServingRow, 'label' | 'grams' | 'is_default'>>;
        Relationships: [];
      };
      recipes: {
        Row: RecipeRow;
        Insert: {
          id?: string;
          owner_id?: string;
          title: string;
          instructions_md?: string;
          servings?: number;
          prep_min?: number | null;
          meal_slot?: MealSlot;
          is_clean?: boolean;
          tags?: string[];
          archived_at?: string | null;
        };
        Update: Partial<
          Pick<
            RecipeRow,
            'title' | 'instructions_md' | 'servings' | 'prep_min' | 'meal_slot' | 'is_clean' | 'tags' | 'archived_at'
          >
        >;
        Relationships: [];
      };
      recipe_ingredients: {
        Row: RecipeIngredientRow;
        Insert: {
          id?: string;
          owner_id?: string;
          recipe_id: string;
          food_id: string;
          serving_id?: string | null;
          quantity?: number;
          grams: number;
          note?: string;
        };
        Update: Partial<Pick<RecipeIngredientRow, 'food_id' | 'serving_id' | 'quantity' | 'grams' | 'note'>>;
        Relationships: [];
      };
      meal_plan_entries: {
        Row: MealPlanEntryRow;
        Insert: {
          id?: string;
          owner_id?: string;
          local_date: string;
          slot: MealSlot;
          recipe_id?: string | null;
          food_id?: string | null;
          label?: string;
          servings?: number;
          notes?: string;
        };
        Update: Partial<
          Pick<MealPlanEntryRow, 'local_date' | 'slot' | 'recipe_id' | 'food_id' | 'label' | 'servings' | 'notes'>
        >;
        Relationships: [];
      };
      meal_logs: {
        Row: MealLogRow;
        Insert: {
          id?: string;
          owner_id?: string;
          eaten_at?: string;
          local_date: string;
          slot: MealSlot;
          entry_mode?: MealEntryMode;
          label: string;
          recipe_id?: string | null;
          food_id?: string | null;
          serving_id?: string | null;
          quantity?: number;
          grams?: number | null;
          kcal?: number | null;
          protein_g?: number | null;
          carbs_g?: number | null;
          fat_g?: number | null;
          is_clean_meal?: boolean;
          rule_one_third_ok?: boolean;
          ai_items?: Array<Record<string, unknown>>;
          notes?: string;
        };
        Update: Partial<
          Pick<
            MealLogRow,
            | 'eaten_at'
            | 'local_date'
            | 'slot'
            | 'entry_mode'
            | 'label'
            | 'recipe_id'
            | 'food_id'
            | 'serving_id'
            | 'quantity'
            | 'grams'
            | 'kcal'
            | 'protein_g'
            | 'carbs_g'
            | 'fat_g'
            | 'is_clean_meal'
            | 'rule_one_third_ok'
            | 'ai_items'
            | 'notes'
          >
        >;
        Relationships: [];
      };
      food_swaps: {
        Row: FoodSwapRow;
        Insert: {
          id?: string;
          owner_id?: string;
          food_id: string;
          alternative_food_id: string;
          reason?: string;
        };
        Update: Partial<Pick<FoodSwapRow, 'reason'>>;
        Relationships: [];
      };
      water_logs: {
        Row: WaterLogRow;
        Insert: {
          id?: string;
          owner_id?: string;
          local_date: string;
          amount_ml: number;
          logged_at?: string;
        };
        Update: Partial<Pick<WaterLogRow, 'amount_ml' | 'logged_at'>>;
        Relationships: [];
      };
    };
    Views: {
      recipe_macros: {
        Row: RecipeMacrosViewRow;
        Relationships: [];
      };
    };
    Functions: {
      ensure_nutrition_bootstrap: {
        Args: Record<string, never>;
        Returns: unknown;
      };
      nutrition_overview: {
        Args: {
          p_reference_date: string;
        };
        Returns: unknown;
      };
      ensure_core_bootstrap: {
        Args: {
          p_display_name?: string;
        };
        Returns: ProfileRow;
      };
      ensure_default_board: {
        Args: Record<string, never>;
        Returns: unknown;
      };
      ensure_default_shopping_lists: {
        Args: Record<string, never>;
        Returns: ShoppingListRow[];
      };
      ensure_money_bootstrap: {
        Args: Record<string, never>;
        Returns: unknown;
      };
      money_overview: {
        Args: {
          p_reference_date: string;
        };
        Returns: unknown;
      };
      mind_overview: {
        Args: {
          p_reference_date: string;
        };
        Returns: unknown;
      };
      log_reading_session: {
        Args: {
          p_book_id: string;
          p_started_at: string;
          p_local_date: string;
          p_minutes: number;
          p_page_from: number;
          p_page_to: number;
          p_note?: string;
          p_mark_finished?: boolean;
        };
        Returns: unknown;
      };
      log_meditation_session: {
        Args: {
          p_started_at: string;
          p_local_date: string;
          p_minutes: number;
          p_technique?: string;
          p_note?: string;
        };
        Returns: unknown;
      };
      agenda_range: {
        Args: {
          p_from_date: string;
          p_to_date: string;
        };
        Returns: unknown;
      };
      move_schedule_block: {
        Args: {
          p_block_id: string;
          p_scope: 'day' | 'series';
          p_local_date: string;
          p_new_weekday: number;
          p_new_start: string;
          p_new_end: string;
          p_new_date?: string | null;
        };
        Returns: unknown;
      };
      daily_score_breakdown: {
        Args: {
          p_local_date: string;
        };
        Returns: unknown;
      };
      habit_streaks: {
        Args: {
          p_reference_date: string;
        };
        Returns: unknown;
      };
      today_overview: {
        Args: {
          p_local_date: string;
        };
        Returns: unknown;
      };
      save_workout_session: {
        Args: {
          p_payload: Record<string, unknown>;
        };
        Returns: unknown;
      };
      fitness_summary: {
        Args: {
          p_reference_date: string;
        };
        Returns: unknown;
      };
      exercise_progression: {
        Args: {
          p_exercise_id: string;
          p_limit?: number;
        };
        Returns: unknown;
      };
      cross_module_overview: {
        Args: {
          p_reference_date: string;
          p_days?: number;
        };
        Returns: unknown;
      };
      export_user_data: {
        Args: Record<string, never>;
        Returns: unknown;
      };
    };
  };
};
