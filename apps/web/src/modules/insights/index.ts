export { InsightsWorkspace } from '@/modules/insights/components/InsightsWorkspace';
export {
  buildDeterministicCorrelations,
  buildWeeklyJournalMarkdown,
  computePearsonCorrelation,
} from '@/modules/insights/lib/correlations';
export type {
  CorrelationCard,
  CrossModuleOverviewPayload,
  DailyCrossPoint,
  HabitWeeklyStat,
  InsightsRangeDays,
  WeeklyCrossPoint,
  WeeklyReviewSummary,
} from '@/modules/insights/types';
