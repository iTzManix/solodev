import { getBackendClient } from '@/shared/lib/backend-client';
import { logger } from '@/shared/lib/logger';
import type { TodayOverviewPayload } from '@/modules/planner/types';

export async function fetchTodayOverview(localDate: string): Promise<{
  data: TodayOverviewPayload | null;
  error: string | null;
}> {
  const client = getBackendClient();
  const { data, error } = await client.rpc('today_overview', {
    p_local_date: localDate,
  });

  if (error || !data) {
    logger.error('dashboard.today_overview.failed', {
      code: error?.code,
      requestId: error?.requestId,
    });
    return {
      data: null,
      error: 'No se pudo cargar el resumen de hoy. Verifica tu conexión y reintenta.',
    };
  }

  return {
    data: data as TodayOverviewPayload,
    error: null,
  };
}
