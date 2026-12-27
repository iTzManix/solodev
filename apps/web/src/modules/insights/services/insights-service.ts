import { getBackendClient } from '@/shared/lib/backend-client';
import { logger } from '@/shared/lib/logger';
import { buildWeeklyJournalMarkdown } from '@/modules/insights/lib/correlations';
import type {
  CrossModuleOverviewPayload,
  InsightsRangeDays,
  WeeklyReviewSummary,
} from '@/modules/insights/types';

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

export async function fetchCrossModuleOverview(
  referenceDate: string,
  days: InsightsRangeDays,
): Promise<Result<CrossModuleOverviewPayload>> {
  const client = getBackendClient();
  const { data, error } = await client.rpc('cross_module_overview', {
    p_reference_date: referenceDate,
    p_days: days,
  });

  if (error || !data) {
    logger.error('insights.overview.failed', { code: error?.code });
    return {
      ok: false,
      error: 'No se pudo cargar el resumen cruzado. Verifica tu conexión y reintenta.',
    };
  }

  return { ok: true, data: data as CrossModuleOverviewPayload };
}

export async function createWeeklyJournalDraft(params: {
  localDate: string;
  weekStart: string;
  weekEnd: string;
  review: WeeklyReviewSummary;
}): Promise<Result<{ id: string }>> {
  const client = getBackendClient();
  const contentMd = buildWeeklyJournalMarkdown(params.review, params.weekStart, params.weekEnd);
  const { data, error } = await client
    .from('journal_entries')
    .insert({
      local_date: params.localDate,
      title: `Revisión semanal (${params.weekStart} → ${params.weekEnd})`,
      template_kind: 'weekly_review',
      content_md: contentMd,
      tags: ['revision-semanal', 'automatica'],
    })
    .select('id')
    .single();

  if (error || !data) {
    logger.error('insights.weekly_draft.failed', { code: error?.code });
    return {
      ok: false,
      error: 'No se pudo guardar el borrador semanal en el Diario.',
    };
  }

  return { ok: true, data: { id: data.id } };
}
