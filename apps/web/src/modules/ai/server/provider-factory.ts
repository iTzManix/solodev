import { readAiEnv } from '@/shared/config/env';
import type { AiProvider } from '@/modules/ai/types';
import { GeminiProvider } from '@/modules/ai/server/gemini-provider';
import { NullProvider } from '@/modules/ai/server/null-provider';
import { OpenRouterProvider } from '@/modules/ai/server/openrouter-provider';

export function createAiProvider(options: {
  aiEnabled: boolean;
  fetchImpl?: typeof fetch;
}): AiProvider {
  if (!options.aiEnabled) {
    return new NullProvider('disabled');
  }

  const env = readAiEnv();

  if (env.GEMINI_API_KEY) {
    return new GeminiProvider({
      apiKey: env.GEMINI_API_KEY,
      primaryModel: env.GEMINI_MODEL_PRIMARY,
      fallbackModel: env.GEMINI_MODEL_FALLBACK,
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
