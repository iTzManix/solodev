import type {
  AiJsonResult,
  AiProvider,
  AiTextJsonRequest,
  AiVisionJsonRequest,
  AiVisionJsonResult,
} from '@/modules/ai/types';
import { extractJsonFromModelText } from '@/modules/ai/server/gemini-provider';

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const DEFAULT_TIMEOUT_MS = 25_000;

type OpenRouterPayload = {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
  };
};

export class OpenRouterProvider implements AiProvider {
  readonly name = 'openrouter' as const;

  constructor(
    private readonly options: {
      apiKey: string;
      model: string;
      fetchImpl?: typeof fetch;
    },
  ) {}

  async generateVisionJson(request: AiVisionJsonRequest): Promise<AiVisionJsonResult> {
    return this.callOpenRouter({
      systemPrompt: request.systemPrompt,
      userContent: [
        { type: 'text', text: request.userPrompt },
        {
          type: 'image_url',
          image_url: {
            url: `data:${request.mimeType};base64,${request.imageBase64}`,
          },
        },
      ],
      temperature: 0.1,
      maxTokens: request.maxOutputTokens ?? 2048,
      timeoutMs: request.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    });
  }

  async generateAudioJson(): Promise<AiJsonResult> {
    return {
      ok: false,
      provider: this.name,
      model: this.options.model,
      code: 'AI_UNSUPPORTED',
      message: 'El dictado por audio requiere una clave de Gemini configurada. Puedes escribir el texto.',
      status: 501,
      latencyMs: 0,
    };
  }

  async generateTextJson(request: AiTextJsonRequest): Promise<AiJsonResult> {
    return this.callOpenRouter({
      systemPrompt: request.systemPrompt,
      userContent: request.userPrompt,
      temperature: request.temperature ?? 0.35,
      maxTokens: request.maxOutputTokens ?? 1500,
      timeoutMs: request.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    });
  }

  private async callOpenRouter(params: {
    systemPrompt: string;
    userContent:
      | string
      | Array<
          | { type: 'text'; text: string }
          | { type: 'image_url'; image_url: { url: string } }
        >;
    temperature: number;
    maxTokens: number;
    timeoutMs: number;
  }): Promise<AiJsonResult> {
    const startedAt = Date.now();
    const fetchFn = this.options.fetchImpl ?? fetch;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), params.timeoutMs);

    try {
      const response = await fetchFn(OPENROUTER_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.options.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: this.options.model,
          temperature: params.temperature,
          max_tokens: params.maxTokens,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: params.systemPrompt },
            { role: 'user', content: params.userContent },
          ],
        }),
        signal: controller.signal,
        cache: 'no-store',
      });

      const latencyMs = Date.now() - startedAt;

      if (!response.ok) {
        const isRateLimit = response.status === 429;
        return {
          ok: false,
          provider: this.name,
          model: this.options.model,
          code: isRateLimit ? 'AI_RATE_LIMITED' : 'AI_UPSTREAM_ERROR',
          message: isRateLimit
            ? 'Límite temporal de OpenRouter alcanzado.'
            : 'OpenRouter respondió con un error temporal.',
          status: isRateLimit ? 429 : 502,
          latencyMs,
        };
      }

      const payload = (await response.json()) as OpenRouterPayload;
      const inputTokens = Math.max(0, payload.usage?.prompt_tokens ?? 0);
      const outputTokens = Math.max(0, payload.usage?.completion_tokens ?? 0);
      const rawText = payload.choices?.[0]?.message?.content ?? '';

      if (!rawText.trim()) {
        return {
          ok: false,
          provider: this.name,
          model: this.options.model,
          code: 'AI_INVALID_JSON',
          message: 'El modelo devolvió una respuesta vacía.',
          status: 502,
          latencyMs,
          inputTokens,
          outputTokens,
        };
      }

      try {
        return {
          ok: true,
          provider: this.name,
          model: this.options.model,
          data: extractJsonFromModelText(rawText),
          inputTokens,
          outputTokens,
          latencyMs,
          fallbackUsed: false,
        };
      } catch {
        return {
          ok: false,
          provider: this.name,
          model: this.options.model,
          code: 'AI_INVALID_JSON',
          message: 'La respuesta del modelo no tuvo formato JSON válido.',
          status: 502,
          latencyMs,
          inputTokens,
          outputTokens,
        };
      }
    } catch (err) {
      const latencyMs = Date.now() - startedAt;
      const isAbort = err instanceof Error && err.name === 'AbortError';
      return {
        ok: false,
        provider: this.name,
        model: this.options.model,
        code: isAbort ? 'AI_TIMEOUT' : 'AI_UPSTREAM_ERROR',
        message: isAbort
          ? 'Tiempo de espera agotado esperando respuesta de OpenRouter.'
          : 'Error de red al conectar con OpenRouter.',
        status: isAbort ? 504 : 502,
        latencyMs,
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
