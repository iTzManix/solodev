import { readAiEnv } from '@/shared/config/env';
import type { AiProvider, AiTier } from '@/modules/ai/types';
import { GeminiProvider } from '@/modules/ai/server/gemini-provider';
import { NullProvider } from '@/modules/ai/server/null-provider';
import { OpenRouterProvider } from '@/modules/ai/server/openrouter-provider';

export function createAiProvider(options: {
  aiEnabled: boolean;
  tier?: AiTier;
  fetchImpl?: typeof fetch;
}): AiProvider {
  if (!options.aiEnabled) {
    return new NullProvider('disabled');
  }

  const env = readAiEnv();
  const tier = options.tier ?? 'fast';

  if (env.GEMINI_API_KEY) {
    const primaryModel =
      tier === 'reasoning' ? env.GEMINI_MODEL_REASONING : env.GEMINI_MODEL_PRIMARY;
    const fallbackModel =
      tier === 'reasoning' ? env.GEMINI_MODEL_PRIMARY : env.GEMINI_MODEL_FALLBACK;

    return new GeminiProvider({
      apiKey: env.GEMINI_API_KEY,
      primaryModel,
      fallbackModel,
      minimalThinking: tier === 'fast',
      fetchImpl: options.fetchImpl,
    });
  }

  if (env.OPENROUTER_API_KEY) {
    return new OpenRouterProvider({
      apiKey: env.OPENROUTER_API_KEY,
      model: env.OPENROUTER_MODEL_VISION,
      fetchImpl: options.fetchImpl,
    });
  }

  return new NullProvider('not_configured');
}
