export type {
  CategoryColorToken,
  CurrencyCode,
  LifeCategoryRow,
  NotificationPrefs,
  NotificationSectionSlug,
  ProfileRow,
  ProfileUpdate,
  ScoreWeights,
  ThemePreference,
} from '@/shared/types/database';

export type CoreDataState = {
  profile: import('@/shared/types/database').ProfileRow | null;
  categories: import('@/shared/types/database').LifeCategoryRow[];
  loading: boolean;
  error: string | null;
};
