import { z } from 'zod';
import type { AiProvider, AiSuggestionMode, AiVisionJsonFailure } from '@/modules/ai/types';

export const AI_SUGGESTION_MODES = [
  'daily_focus',
  'weekly_review',
  'nutrition_ideas',
  'meal_swaps',
] as const;

export const aiSuggestionsRequestSchema = z.object({
  mode: z.enum(AI_SUGGESTION_MODES),
  localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (YYYY-MM-DD)'),
});

export const aiSuggestionItemSchema = z.object({
  title: z.string().trim().min(1).max(120),
  detail: z.string().trim().min(1).max(400),
  tag: z.string().trim().min(1).max(40).default('Sugerencia'),
  meta: z.string().trim().max(80).optional(),
});

export const aiSuggestionsOutputSchema = z.object({
  summary: z.string().trim().min(1).max(400),
  items: z.array(aiSuggestionItemSchema).min(2).max(5),
  caution: z.string().trim().max(240).optional(),
});

export type DailySuggestionContext = {
  localDate: string;
  currentScore: number;
  habitsDone: number;
  habitsTotal: number;
  pendingTasks: string[];
  activeGoals: string[];
  todayBlocks: Array<{ title: string; start: string; end: string; done: boolean }>;
  fitnessWeekSessions?: number;
  fitnessWeekTarget?: number;
  fitnessWeeklyStreak?: number;
  readingStreakDays?: number;
  readingMinutesToday?: number;
  meditationMinutesToday?: number;
  cleanMealsToday?: number;
  cleanMealsTarget?: number;
  weeklyAvgScore?: number | null;
  weeklyPrevAvgScore?: number | null;
  weeklyAvgSleepHours?: number | null;
  weeklyWorkoutSessions?: number;
  weeklyWorkoutVolumeKg?: number;
  weeklyCleanMeals?: number;
  weeklyReadingMinutes?: number;
  weeklyMeditationMinutes?: number;
  strongHabits?: string[];
  weakHabits?: string[];
};

export type NutritionSuggestionContext = {
  localDate: string;
  planName: string;
  kcalTarget: number;
  proteinTargetG: number;
  kcalToday: number;
  proteinTodayG: number;
  waterMlToday: number;
  waterMlTarget: number;
  cleanMealsToday: number;
  cleanMealsTarget: number;
  cleanStreakDays: number;
  rules: string[];
  catalogFoods: string[];
};

const SYSTEM_PROMPT = `Eres el asistente de planificación personal de solodev (usuario en La Paz, Bolivia).
Responde SIEMPRE en español claro, directo y accionable.
Devuelve EXCLUSIVAMENTE un objeto JSON válido con esta estructura:
{
  "summary": "Resumen breve en 1-2 frases",
  "items": [
    {
      "title": "Título corto y accionable",
      "detail": "Explicación práctica en 1-2 frases",
      "tag": "Etiqueta corta (ej: Foco, Hábito, Proteína, Reemplazo, Receta)",
      "meta": "Dato útil opcional (ej: ~550 kcal · 40g P o 25 min)"
    }
  ],
  "caution": "Nota breve opcional aclarando que es una sugerencia orientativa"
}
Reglas:
- Entrega entre 3 y 4 elementos en "items".
- No inventes datos financieros ni contenido privado de diario.
- Sé concreto y realista para Bolivia (ingredientes y contexto cotidiano).`;

function clampList(items: string[], maxItems: number, maxLen: number): string[] {
  return items
    .map((s) => s.trim().slice(0, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

export function buildSuggestionsPrompt(
  mode: AiSuggestionMode,
  context: DailySuggestionContext | NutritionSuggestionContext,
): string {
  if (mode === 'daily_focus' || mode === 'weekly_review') {
    const c = context as DailySuggestionContext;
    const safeContext = {
      fecha: c.localDate,
      punteo_actual: c.currentScore,
      habitos: `${c.habitsDone}/${c.habitsTotal}`,
      tareas_pendientes: clampList(c.pendingTasks, 8, 80),
      metas_activas: clampList(c.activeGoals, 5, 100),
      bloques_hoy: c.todayBlocks.slice(0, 12).map((b) => ({
        titulo: b.title.slice(0, 70),
        horario: `${b.start}-${b.end}`,
        hecho: b.done,
      })),
      ejercicio_semana:
        c.fitnessWeekSessions !== undefined
          ? `${c.fitnessWeekSessions}/${c.fitnessWeekTarget ?? 5} (racha ${c.fitnessWeeklyStreak ?? 0} sem)`
          : undefined,
      lectura:
        c.readingStreakDays !== undefined
          ? `racha ${c.readingStreakDays}d, hoy ${c.readingMinutesToday ?? 0} min`
          : undefined,
      meditacion_hoy_min: c.meditationMinutesToday ?? 0,
      comidas_limpias_hoy:
        c.cleanMealsToday !== undefined
          ? `${c.cleanMealsToday}/${c.cleanMealsTarget ?? 3}`
          : undefined,
    };

    if (mode === 'daily_focus') {
      return `Genera 3 recomendaciones concretas de foco y priorización para lo que queda del día.
Datos agregados (sin finanzas ni diario):
${JSON.stringify(safeContext)}`;
    }

    return `Genera una revisión semanal breve y 3 ajustes prácticos para mejorar consistencia la próxima semana.
Datos agregados (sin finanzas ni diario):
${JSON.stringify({
      ...safeContext,
      punteo_prom_7d: c.weeklyAvgScore,
      punteo_prom_sem_ant: c.weeklyPrevAvgScore,
      sueno_prom_7d_h: c.weeklyAvgSleepHours,
      entrenos_7d: c.weeklyWorkoutSessions,
      volumen_7d_kg: c.weeklyWorkoutVolumeKg,
      comidas_limpias_7d: c.weeklyCleanMeals,
      lectura_7d_min: c.weeklyReadingMinutes,
      meditacion_7d_min: c.weeklyMeditationMinutes,
      habitos_fuertes: c.strongHabits ? clampList(c.strongHabits, 4, 80) : undefined,
      habitos_a_reforzar: c.weakHabits ? clampList(c.weakHabits, 4, 80) : undefined,
    })}`;
  }

  const n = context as NutritionSuggestionContext;
  const remainingKcal = Math.max(0, Math.round(n.kcalTarget - n.kcalToday));
  const remainingProtein = Math.max(0, Math.round(n.proteinTargetG - n.proteinTodayG));
  const safeNutr = {
    fecha: n.localDate,
    plan: n.planName.slice(0, 80),
    meta_kcal: n.kcalTarget,
    consumido_kcal: Math.round(n.kcalToday),
    restante_kcal: remainingKcal,
    meta_proteina_g: n.proteinTargetG,
    consumido_proteina_g: Math.round(n.proteinTodayG),
    restante_proteina_g: remainingProtein,
    agua_ml: `${n.waterMlToday}/${n.waterMlTarget}`,
    comidas_limpias: `${n.cleanMealsToday}/${n.cleanMealsTarget} (racha ${n.cleanStreakDays}d)`,
    reglas_activas: clampList(n.rules, 6, 80),
    alimentos_en_catalogo: clampList(n.catalogFoods, 18, 60),
  };

  if (mode === 'nutrition_ideas') {
    return `Sugiere 3 ideas de comidas o recetas limpias y rápidas (con ingredientes fáciles de conseguir en Bolivia y priorizando lo que está en el catálogo). Indica kcal y proteína estimadas aproximadas en "meta".
Datos agregados:
${JSON.stringify(safeNutr)}`;
  }

  return `Sugiere 3 o 4 alternativas saludables concretas (estilo "evitar X → cambiar por Y") alineadas a las reglas activas del usuario y a comida cotidiana de Bolivia.
Datos agregados:
${JSON.stringify(safeNutr)}`;
}

export async function generateAiSuggestions(params: {
  provider: AiProvider;
  mode: AiSuggestionMode;
  context: DailySuggestionContext | NutritionSuggestionContext;
}): Promise<
  | {
      ok: true;
      data: z.infer<typeof aiSuggestionsOutputSchema>;
      meta: {
        provider: AiProvider['name'];
        model: string;
        inputTokens: number;
        outputTokens: number;
        latencyMs: number;
        fallbackUsed: boolean;
      };
    }
  | { ok: false; failure: AiVisionJsonFailure }
> {
  const userPrompt = buildSuggestionsPrompt(params.mode, params.context);
  const res = await params.provider.generateTextJson({
    feature: `ai_suggestions_${params.mode}`,
    systemPrompt: SYSTEM_PROMPT,
    userPrompt,
    maxOutputTokens: 4096,
    timeoutMs: 32_000,
    temperature: 0.35,
  });

  if (!res.ok) {
    return { ok: false, failure: res };
  }

  const parsed = aiSuggestionsOutputSchema.safeParse(res.data);
  if (!parsed.success) {
    return {
      ok: false,
      failure: {
        ok: false,
        provider: res.provider,
        model: res.model,
        code: 'AI_INVALID_JSON',
        message: 'La IA devolvió sugerencias con formato inesperado. Intenta de nuevo.',
        status: 502,
        latencyMs: res.latencyMs,
        inputTokens: res.inputTokens,
        outputTokens: res.outputTokens,
      },
    };
  }

  return {
    ok: true,
    data: parsed.data,
    meta: {
      provider: res.provider,
      model: res.model,
      inputTokens: res.inputTokens,
      outputTokens: res.outputTokens,
      latencyMs: res.latencyMs,
      fallbackUsed: res.fallbackUsed,
    },
  };
}
