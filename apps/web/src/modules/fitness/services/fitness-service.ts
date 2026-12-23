import { getBackendClient } from '@/shared/lib/backend-client';
import { logger } from '@/shared/lib/logger';
import type {
  BodyMetricRow,
  ExerciseProgressionPoint,
  ExerciseRow,
  FitnessGoalMetric,
  FitnessGoalRow,
  FitnessSummaryPayload,
  ParsedTilePayload,
  WorkoutKind,
  WorkoutSessionDetail,
  WorkoutSessionDraft,
  WorkoutSessionRow,
  WorkoutSetRow,
} from '@/modules/fitness/types';

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

export async function fetchFitnessSummary(
  referenceDate: string,
): Promise<Result<FitnessSummaryPayload>> {
  const client = getBackendClient();
  const { data, error } = await client.rpc('fitness_summary', {
    p_reference_date: referenceDate,
  });

  if (error || !data) {
    logger.error('fitness.summary.failed', { code: error?.code });
    return { ok: false, error: 'No se pudo cargar el resumen de ejercicio.' };
  }

  return { ok: true, data: data as FitnessSummaryPayload };
}

export async function listWorkoutSessions(options?: {
  kind?: WorkoutKind | 'all';
  limit?: number;
}): Promise<Result<WorkoutSessionRow[]>> {
  const client = getBackendClient();
  let query = client
    .from('workout_sessions')
    .select('*')
    .is('archived_at', null)
    .order('local_date', { ascending: false })
    .order('started_at', { ascending: false })
    .limit(options?.limit ?? 60);

  if (options?.kind && options.kind !== 'all') {
    query = query.eq('kind', options.kind);
  }

  const { data, error } = await query;
  if (error || !data) {
    logger.error('fitness.sessions.list_failed', { code: error?.code });
    return { ok: false, error: 'No se pudo cargar el historial de sesiones.' };
  }

  return { ok: true, data };
}

export async function fetchWorkoutSessionDetail(
  sessionId: string,
): Promise<Result<WorkoutSessionDetail>> {
  const client = getBackendClient();
  const sessionRes = await client
    .from('workout_sessions')
    .select('*')
    .eq('id', sessionId)
    .single();

  if (sessionRes.error || !sessionRes.data) {
    return { ok: false, error: 'No se encontró la sesión.' };
  }

  const setsRes = await client
    .from('workout_sets')
    .select('*')
    .eq('session_id', sessionId)
    .order('exercise_order', { ascending: true })
    .order('set_number', { ascending: true });

  if (setsRes.error) {
    return { ok: false, error: 'No se pudieron cargar las series.' };
  }

  const sets = (setsRes.data ?? []) as WorkoutSetRow[];
  const exerciseIds = Array.from(new Set(sets.map((s) => s.exercise_id)));
  const exMap = new Map<string, ExerciseRow>();

  if (exerciseIds.length > 0) {
    const exRes = await client.from('exercises').select('*').in('id', exerciseIds);
    for (const ex of exRes.data ?? []) {
      exMap.set(ex.id, ex);
    }
  }

  const grouped = new Map<string, WorkoutSessionDetail['exercises'][number]>();
  for (const set of sets) {
    let bucket = grouped.get(set.exercise_id);
    if (!bucket) {
      const ex = exMap.get(set.exercise_id);
      bucket = {
        exercise_id: set.exercise_id,
        name: ex?.name ?? 'Ejercicio',
        name_es: ex?.name_es ?? '',
        muscle_primary: ex?.muscle_primary ?? 'other',
        equipment: ex?.equipment ?? '',
        sets: [],
      };
      grouped.set(set.exercise_id, bucket);
    }
    bucket.sets.push(set);
  }

  return {
    ok: true,
    data: {
      session: sessionRes.data,
      exercises: Array.from(grouped.values()),
    },
  };
}

export async function saveWorkoutSession(
  draft: WorkoutSessionDraft,
): Promise<Result<{ id: string; session: WorkoutSessionRow; sets_count: number; exercises_created: number }>> {
  const client = getBackendClient();
  const { data, error } = await client.rpc('save_workout_session', {
    p_payload: draft as unknown as Record<string, unknown>,
  });

  if (error || !data) {
    logger.error('fitness.session.save_failed', { code: error?.code });
    return { ok: false, error: 'No se pudo guardar la sesión. Revisa los datos e intenta de nuevo.' };
  }

  return {
    ok: true,
    data: data as {
      id: string;
      session: WorkoutSessionRow;
      sets_count: number;
      exercises_created: number;
    },
  };
}

export async function archiveWorkoutSession(sessionId: string): Promise<Result<true>> {
  const client = getBackendClient();
  const { error } = await client
    .from('workout_sessions')
    .update({ archived_at: new Date().toISOString() })
    .eq('id', sessionId);

  if (error) {
    logger.error('fitness.session.archive_failed', { code: error.code });
    return { ok: false, error: 'No se pudo archivar la sesión.' };
  }

  return { ok: true, data: true };
}

export async function listExercises(): Promise<Result<ExerciseRow[]>> {
  const client = getBackendClient();
  const { data, error } = await client
    .from('exercises')
    .select('*')
    .is('archived_at', null)
    .order('name', { ascending: true })
    .limit(500);

  if (error || !data) {
    return { ok: false, error: 'No se pudo cargar el catálogo de ejercicios.' };
  }
  return { ok: true, data };
}

export async function fetchExerciseProgression(
  exerciseId: string,
  limit = 24,
): Promise<Result<ExerciseProgressionPoint[]>> {
  const client = getBackendClient();
  const { data, error } = await client.rpc('exercise_progression', {
    p_exercise_id: exerciseId,
    p_limit: limit,
  });

  if (error || !data) {
    return { ok: false, error: 'No se pudo cargar la progresión del ejercicio.' };
  }
  return { ok: true, data: data as ExerciseProgressionPoint[] };
}

export async function listFitnessGoals(): Promise<Result<FitnessGoalRow[]>> {
  const client = getBackendClient();
  const { data, error } = await client
    .from('fitness_goals')
    .select('*')
    .is('archived_at', null)
    .order('created_at', { ascending: true });

  if (error || !data) {
    return { ok: false, error: 'No se pudieron cargar las metas.' };
  }
  return { ok: true, data };
}

export async function upsertFitnessGoal(input: {
  id?: string;
  title: string;
  metric: FitnessGoalMetric;
  exercise_id?: string | null;
  target_value: number;
  deadline?: string | null;
  is_active: boolean;
}): Promise<Result<FitnessGoalRow>> {
  const client = getBackendClient();
  if (input.id) {
    const { data, error } = await client
      .from('fitness_goals')
      .update({
        title: input.title,
        metric: input.metric,
        exercise_id: input.exercise_id ?? null,
        target_value: input.target_value,
        deadline: input.deadline ?? null,
        is_active: input.is_active,
      })
      .eq('id', input.id)
      .select()
      .single();
    if (error || !data) return { ok: false, error: 'No se pudo actualizar la meta.' };
    return { ok: true, data };
  }

  const { data, error } = await client
    .from('fitness_goals')
    .insert({
      title: input.title,
      metric: input.metric,
      exercise_id: input.exercise_id ?? null,
      target_value: input.target_value,
      deadline: input.deadline ?? null,
      is_active: input.is_active,
    })
    .select()
    .single();
  if (error || !data) return { ok: false, error: 'No se pudo crear la meta.' };
  return { ok: true, data };
}

export async function archiveFitnessGoal(goalId: string): Promise<Result<true>> {
  const client = getBackendClient();
  const { error } = await client
    .from('fitness_goals')
    .update({ archived_at: new Date().toISOString(), is_active: false })
    .eq('id', goalId);
  if (error) return { ok: false, error: 'No se pudo eliminar la meta.' };
  return { ok: true, data: true };
}

export async function listBodyMetrics(limit = 30): Promise<Result<BodyMetricRow[]>> {
  const client = getBackendClient();
  const { data, error } = await client
    .from('body_metrics')
    .select('*')
    .order('local_date', { ascending: false })
    .limit(limit);
  if (error || !data) return { ok: false, error: 'No se pudieron cargar las medidas.' };
  return { ok: true, data };
}

export async function upsertBodyMetric(input: {
  local_date: string;
  weight_kg: number | null;
  waist_cm: number | null;
  body_fat_pct: number | null;
  note: string;
}): Promise<Result<BodyMetricRow>> {
  const client = getBackendClient();
  const { data, error } = await client
    .from('body_metrics')
    .upsert(
      {
        local_date: input.local_date,
        weight_kg: input.weight_kg,
        waist_cm: input.waist_cm,
        body_fat_pct: input.body_fat_pct,
        note: input.note,
      },
      { onConflict: 'owner_id,local_date' },
    )
    .select()
    .single();

  if (error || !data) {
    logger.error('fitness.body_metric.upsert_failed', { code: error?.code });
    return { ok: false, error: 'No se pudo guardar la medida corporal.' };
  }
  return { ok: true, data };
}

export async function deleteBodyMetric(id: string): Promise<Result<true>> {
  const client = getBackendClient();
  const { error } = await client.from('body_metrics').delete().eq('id', id);
  if (error) return { ok: false, error: 'No se pudo eliminar el registro.' };
  return { ok: true, data: true };
}

export async function parseTileViaApi(options: {
  blob: Blob;
  tileIndex: number;
  totalTiles: number;
}): Promise<Result<{ tile: ParsedTilePayload; model: string; fallbackUsed: boolean }>> {
  const formData = new FormData();
  formData.append('tile', options.blob, `tile-${options.tileIndex}.jpg`);
  formData.append('tileIndex', String(options.tileIndex));
  formData.append('totalTiles', String(options.totalTiles));

  const response = await fetch('/api/fitness/parse-tile', {
    method: 'POST',
    body: formData,
  });

  const payload = (await response.json().catch(() => null)) as
    | {
        tile?: ParsedTilePayload;
        meta?: { model?: string; fallbackUsed?: boolean };
        error?: { message?: string };
      }
    | null;

  if (!response.ok || !payload?.tile) {
    return {
      ok: false,
      error: payload?.error?.message ?? 'Error al analizar esta franja.',
    };
  }

  return {
    ok: true,
    data: {
      tile: payload.tile,
      model: payload.meta?.model ?? 'gemini',
      fallbackUsed: Boolean(payload.meta?.fallbackUsed),
    },
  };
}

export async function parseTextViaApi(
  text: string,
  localDate: string,
): Promise<Result<WorkoutSessionDraft>> {
  const response = await fetch('/api/fitness/parse-text', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, local_date: localDate }),
  });

  const payload = (await response.json().catch(() => null)) as
    | { draft?: WorkoutSessionDraft; error?: { message?: string } }
    | null;

  if (!response.ok || !payload?.draft) {
    return {
      ok: false,
      error: payload?.error?.message ?? 'No se pudo interpretar el texto.',
    };
  }

  return { ok: true, data: payload.draft };
}
