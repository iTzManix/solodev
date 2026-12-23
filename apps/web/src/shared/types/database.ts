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
    };
    Views: Record<string, never>;
    Functions: {
      ensure_core_bootstrap: {
        Args: {
          p_display_name?: string;
        };
        Returns: ProfileRow;
      };
    };
  };
};
