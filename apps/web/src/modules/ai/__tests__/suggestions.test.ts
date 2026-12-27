import { describe, expect, test } from 'bun:test';
import {
  aiSuggestionsOutputSchema,
  buildSuggestionsPrompt,
  generateAiSuggestions,
} from '@/modules/ai/server/suggestions';
import type { AiProvider } from '@/modules/ai/types';

describe('modules/ai/server/suggestions', () => {
  test('buildSuggestionsPrompt excludes finance and journal terms', () => {
    const prompt = buildSuggestionsPrompt('daily_focus', {
      localDate: '2026-12-23',
      currentScore: 72,
      habitsDone: 4,
      habitsTotal: 6,
      pendingTasks: ['Revisar PR Go'],
      activeGoals: ['MVP Startup (40%)'],
      todayBlocks: [{ title: 'Deep Work', start: '10:00', end: '12:00', done: false }],
    });

    expect(prompt).toContain('Revisar PR Go');
    expect(prompt).not.toContain('transactions');
    expect(prompt).not.toContain('journal_entries');
    expect(prompt).not.toContain('BOB');
  });

  test('validates nutrition prompt with remaining protein and kcal', () => {
    const prompt = buildSuggestionsPrompt('nutrition_ideas', {
      localDate: '2026-12-23',
      planName: 'Plan limpio',
      kcalTarget: 2200,
      proteinTargetG: 150,
      kcalToday: 1200,
      proteinTodayG: 80,
      waterMlToday: 1500,
      waterMlTarget: 3000,
      cleanMealsToday: 2,
      cleanMealsTarget: 3,
      cleanStreakDays: 4,
      rules: ['Regla 1/3'],
      catalogFoods: ['Pechuga de pollo', 'Arroz integral'],
    });
    expect(prompt).toContain('"restante_kcal":1000');
    expect(prompt).toContain('"restante_proteina_g":70');
    expect(prompt).toContain('Pechuga de pollo');
  });

  test('rejects malformed AI suggestion payloads safely', async () => {
    const badProvider: AiProvider = {
      name: 'gemini',
      async generateVisionJson() {
        throw new Error('unused');
      },
      async generateTextJson() {
        return {
          ok: true,
          provider: 'gemini',
          model: 'gemini-3.1-flash-lite',
          data: { summary: 'ok', items: [{ title: 'only one', detail: 'bad' }] },
          inputTokens: 10,
          outputTokens: 10,
          latencyMs: 50,
          fallbackUsed: false,
        };
      },
      async generateAudioJson() {
        throw new Error('unused');
      },
    };

    const res = await generateAiSuggestions({
      provider: badProvider,
      mode: 'meal_swaps',
      context: {
        localDate: '2026-12-23',
        planName: 'Plan limpio',
        kcalTarget: 2200,
        proteinTargetG: 150,
        kcalToday: 0,
        proteinTodayG: 0,
        waterMlToday: 0,
        waterMlTarget: 3000,
        cleanMealsToday: 0,
        cleanMealsTarget: 3,
        cleanStreakDays: 0,
        rules: [],
        catalogFoods: [],
      },
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.failure.code).toBe('AI_INVALID_JSON');
      expect(res.failure.status).toBe(502);
    }
  });

  test('aiSuggestionsOutputSchema accepts valid structured suggestions', () => {
    const parsed = aiSuggestionsOutputSchema.safeParse({
      summary: 'Vas bien encaminado hoy.',
      items: [
        { title: 'Cerrar bloque Go', detail: 'Termina el endpoint antes de almorzar.', tag: 'Foco' },
        { title: 'Agua', detail: 'Toma 500 ml antes de entrenar.', tag: 'Salud', meta: '500 ml' },
      ],
    });
    expect(parsed.success).toBe(true);
  });

  test('weekly_review prompt includes aggregated 7d metrics and excludes finance/journal', () => {
    const prompt = buildSuggestionsPrompt('weekly_review', {
      localDate: '2026-12-27',
      currentScore: 80,
      habitsDone: 5,
      habitsTotal: 7,
      pendingTasks: [],
      activeGoals: ['Startup MVP (60%)'],
      todayBlocks: [],
      weeklyAvgScore: 78.5,
      weeklyPrevAvgScore: 72,
      weeklyAvgSleepHours: 7.2,
      weeklyWorkoutSessions: 5,
      weeklyWorkoutVolumeKg: 18500,
      weeklyCleanMeals: 17,
      weeklyReadingMinutes: 140,
      weeklyMeditationMinutes: 45,
      strongHabits: ['Agua 3 L (100%)'],
      weakHabits: ['Lectura (43%)'],
    });
    expect(prompt).toContain('"punteo_prom_7d":78.5');
    expect(prompt).toContain('"entrenos_7d":5');
    expect(prompt).toContain('Agua 3 L (100%)');
    expect(prompt).not.toContain('expense_bob');
    expect(prompt).not.toContain('cooldown_saved_bob');
    expect(prompt).not.toContain('wins_note');
  });
});
