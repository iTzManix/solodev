import { cookies, headers } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  createUserBackendClient,
  getServerSessionContext,
} from '@/shared/lib/server-auth';
import { logger } from '@/shared/lib/logger';
import { recordAiRequest } from '@/modules/ai/server/audit';
import { createAiProvider } from '@/modules/ai/server/provider-factory';
import { AI_HOURLY_LIMIT, checkAiRateLimit } from '@/modules/ai/server/rate-limit';
import {
  aiSuggestionsRequestSchema,
  generateAiSuggestions,
  type DailySuggestionContext,
  type NutritionSuggestionContext,
} from '@/modules/ai/server/suggestions';
import type { TodayOverviewPayload } from '@/modules/planner/types';
import type { NutritionOverviewPayload } from '@/modules/nutrition/types';
import type { CrossModuleOverviewPayload } from '@/modules/insights/types';

function isSameOrigin(originHeader: string | null, hostHeader: string | null): boolean {
  if (!originHeader || !hostHeader) return true;
  try {
    return new URL(originHeader).host === hostHeader;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  const host = headerStore.get('host');
  const origin = headerStore.get('origin');
  const proto = headerStore.get('x-forwarded-proto') ?? 'https';
  const secureCookies = proto === 'https' || Boolean(host?.startsWith('localhost'));

  if (!isSameOrigin(origin, host)) {
    return NextResponse.json(
      { error: { code: 'INVALID_ORIGIN', message: 'Origen no autorizado.' } },
      { status: 403 },
    );
  }

  const session = await getServerSessionContext({ cookies: cookieStore, secureCookies });
  if (!session.user) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Sesión requerida.' } },
      { status: 401 },
    );
  }

  const rawBody = await request.json().catch(() => null);
  const parsedBody = aiSuggestionsRequestSchema.safeParse(rawBody);
  if (!parsedBody.success) {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_BODY',
          message: parsedBody.error.issues[0]?.message ?? 'Parámetros inválidos.',
        },
      },
      { status: 400 },
    );
  }

  const { mode, localDate } = parsedBody.data;
  const featureName = `ai_suggestions_${mode}`;
  const dbClient = session.accessToken ? createUserBackendClient(session.accessToken) : null;

  let aiEnabled = true;
  if (dbClient) {
    const profileRes = await dbClient
      .from('profiles')
      .select('ai_enabled')
      .eq('owner_id', session.user.id)
      .maybeSingle();
    if (profileRes.data) {
      aiEnabled = Boolean(profileRes.data.ai_enabled);
    }
  }

  if (!aiEnabled) {
    await recordAiRequest(dbClient, {
      feature: featureName,
      provider: 'none',
      model: 'none',
      inputTokens: 0,
      outputTokens: 0,
      status: 'disabled',
      latencyMs: 0,
    });
    return NextResponse.json(
      {
        error: {
          code: 'AI_DISABLED',
          message: 'Las funciones de IA están apagadas en Ajustes.',
        },
      },
      { status: 403 },
    );
  }

  const rate = await checkAiRateLimit({
    ownerId: session.user.id,
    client: dbClient,
    limit: AI_HOURLY_LIMIT,
  });

  if (!rate.allowed) {
    await recordAiRequest(dbClient, {
      feature: featureName,
      provider: 'none',
      model: 'none',
      inputTokens: 0,
      outputTokens: 0,
      status: 'rate_limited',
      latencyMs: 0,
    });
    return NextResponse.json(
      {
        error: {
          code: 'AI_RATE_LIMITED',
          message: `Límite de ${AI_HOURLY_LIMIT} solicitudes de IA por hora alcanzado. Intenta más tarde.`,
        },
      },
      { status: 429 },
    );
  }

  // Strictly build non-sensitive context (NEVER finances, NEVER journal entries or book notes)
  let context: DailySuggestionContext | NutritionSuggestionContext;

  if (mode === 'daily_focus' || mode === 'weekly_review') {
    let overview: TodayOverviewPayload | null = null;
    if (dbClient) {
      const ovRes = await dbClient.rpc('today_overview', { p_local_date: localDate });
      if (ovRes.data) {
        overview = ovRes.data as TodayOverviewPayload;
      }
    }

    const doneHabitIds = new Set(
      (overview?.habit_logs_today ?? [])
        .filter((l) => l.status === 'done')
        .map((l) => l.habit_id),
    );

    let weeklyMetrics: Partial<DailySuggestionContext> = {};
    if (mode === 'weekly_review' && dbClient) {
      const crossRes = await dbClient.rpc('cross_module_overview', {
        p_reference_date: localDate,
        p_days: 14,
      });
      if (crossRes.data) {
        const rev = (crossRes.data as CrossModuleOverviewPayload).weekly_review;
        const scheduledHabits = (rev.habits_performance ?? []).filter((h) => h.expected_7d > 0);
        weeklyMetrics = {
          weeklyAvgScore: rev.avg_score,
          weeklyPrevAvgScore: rev.prev_avg_score,
          weeklyAvgSleepHours: rev.avg_sleep_hours,
          weeklyWorkoutSessions: rev.workout_sessions,
          weeklyWorkoutVolumeKg: Math.round(rev.workout_volume_kg),
          weeklyCleanMeals: rev.clean_meals_total,
          weeklyReadingMinutes: rev.reading_minutes,
          weeklyMeditationMinutes: rev.meditation_minutes,
          strongHabits: scheduledHabits
            .slice(0, 3)
            .map((h) => `${h.name} (${h.rate_7d}%)`),
          weakHabits: [...scheduledHabits]
            .sort((a, b) => a.rate_7d - b.rate_7d)
            .slice(0, 3)
            .map((h) => `${h.name} (${h.rate_7d}%)`),
        };
      }
    }

    context = {
      localDate,
      currentScore: overview?.score.total ?? 0,
      habitsDone: (overview?.habits ?? []).filter((h) => doneHabitIds.has(h.id)).length,
      habitsTotal: (overview?.habits ?? []).length,
      pendingTasks: (overview?.tasks_today ?? [])
        .filter((t) => !t.completed_at)
        .map((t) => t.title),
      activeGoals: (overview?.cycle_goals ?? []).map((g) => `${g.title} (${g.progress_pct}%)`),
      todayBlocks: (overview?.agenda_blocks ?? [])
        .filter((b) => b.category_slug !== 'sleep')
        .map((b) => ({
          title: b.title,
          start: b.start_time,
          end: b.end_time,
          done: Boolean(b.completed_at),
        })),
      fitnessWeekSessions: overview?.fitness_week?.week_sessions,
      fitnessWeekTarget: overview?.fitness_week?.weekly_target,
      fitnessWeeklyStreak: overview?.fitness_week?.weekly_streak,
      readingStreakDays: overview?.mind_today?.reading_streak,
      readingMinutesToday: overview?.mind_today?.reading_minutes,
      meditationMinutesToday: overview?.mind_today?.meditation_minutes,
      cleanMealsToday: overview?.nutrition_today?.clean_meals_count,
      cleanMealsTarget: overview?.nutrition_today?.clean_meals_target,
      ...weeklyMetrics,
    };
  } else {
    let nutr: NutritionOverviewPayload | null = null;
    if (dbClient) {
      const nRes = await dbClient.rpc('nutrition_overview', { p_reference_date: localDate });
      if (nRes.data) {
        nutr = nRes.data as NutritionOverviewPayload;
      }
    }

    const rules: string[] = [];
    if (nutr?.diet_plan?.rules) {
      rules.push(`${nutr.diet_plan.rules.clean_meals_target} comidas limpias/día`);
      if (nutr.diet_plan.rules.rule_one_third) rules.push('Regla 1/3 en platos');
      if (nutr.diet_plan.rules.avoid_pastries) rules.push('Evitar masas/harinas refinadas');
      if (nutr.diet_plan.rules.avoid_fast_food) rules.push('Evitar comida rápida');
    }

    context = {
      localDate,
      planName: nutr?.diet_plan?.name ?? 'Plan limpio',
      kcalTarget: nutr?.diet_plan?.kcal_target ?? 2200,
      proteinTargetG: Number(nutr?.diet_plan?.protein_g ?? 150),
      kcalToday: Number(nutr?.today_totals.kcal ?? 0),
      proteinTodayG: Number(nutr?.today_totals.protein_g ?? 0),
      waterMlToday: nutr?.today_totals.water_ml ?? 0,
      waterMlTarget: nutr?.diet_plan?.water_ml_target ?? 3000,
      cleanMealsToday: nutr?.today_totals.clean_meals_count ?? 0,
      cleanMealsTarget: nutr?.diet_plan?.rules?.clean_meals_target ?? 3,
      cleanStreakDays: nutr?.clean_streak.current_streak ?? 0,
      rules,
      catalogFoods: (nutr?.foods ?? []).map((f) => f.name_es || f.name),
    };
  }

  const provider = createAiProvider({ aiEnabled: true, tier: 'reasoning' });
  const result = await generateAiSuggestions({ provider, mode, context });

  if (!result.ok) {
    logger.warn('ai.suggestions.failed', {
      mode,
      code: result.failure.code,
      provider: result.failure.provider,
      model: result.failure.model,
      latencyMs: result.failure.latencyMs,
    });
    await recordAiRequest(dbClient, {
      feature: featureName,
      provider: result.failure.provider,
      model: result.failure.model,
      inputTokens: result.failure.inputTokens ?? 0,
      outputTokens: result.failure.outputTokens ?? 0,
      status: result.failure.code === 'AI_RATE_LIMITED' ? 'rate_limited' : 'error',
      latencyMs: result.failure.latencyMs,
    });
    return NextResponse.json(
      { error: { code: result.failure.code, message: result.failure.message } },
      { status: result.failure.status },
    );
  }

  await recordAiRequest(dbClient, {
    feature: featureName,
    provider: result.meta.provider,
    model: result.meta.model,
    inputTokens: result.meta.inputTokens,
    outputTokens: result.meta.outputTokens,
    status: result.meta.fallbackUsed ? 'fallback_ok' : 'ok',
    latencyMs: result.meta.latencyMs,
  });

  return NextResponse.json({
    mode,
    summary: result.data.summary,
    items: result.data.items,
    caution: result.data.caution,
    meta: {
      provider: result.meta.provider,
      model: result.meta.model,
      fallbackUsed: result.meta.fallbackUsed,
      latencyMs: result.meta.latencyMs,
      remainingLastHour: Math.max(0, rate.remaining - 1),
    },
  });
}
