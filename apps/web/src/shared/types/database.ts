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
  ai_enabled: boolean;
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
    | 'ai_enabled'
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
    };
    Views: Record<string, never>;
    Functions: {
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
    };
  };
};
