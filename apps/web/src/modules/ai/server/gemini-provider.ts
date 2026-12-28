import type {
  AiAudioJsonRequest,
  AiJsonResult,
  AiProvider,
  AiTextJsonRequest,
  AiVisionJsonFailure,
  AiVisionJsonRequest,
  AiVisionJsonResult,
} from '@/modules/ai/types';

const GEMINI_API_HOST = 'https://generativelanguage.googleapis.com/v1beta/models/';
const DEFAULT_TIMEOUT_MS = 18_000;
const FALLBACK_STATUSES = new Set([404, 429, 500, 502, 503, 504]);

type GeminiResponsePayload = {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
      }>;
    };
  }>;
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
  };
};

type GeminiPart =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } };

function unwrapSingleObjectArray(parsed: unknown): unknown {
  if (
    Array.isArray(parsed) &&
    parsed.length === 1 &&
    parsed[0] !== null &&
    typeof parsed[0] === 'object' &&
    !Array.isArray(parsed[0])
  ) {
    return parsed[0];
  }
  return parsed;
}

export function extractJsonFromModelText(rawText: string): unknown {
  const trimmed = rawText.trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)\s*```/i.exec(trimmed);
  const candidate = fenced && fenced[1] ? fenced[1].trim() : trimmed;
  try {
    return unwrapSingleObjectArray(JSON.parse(candidate) as unknown);
  } catch {
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      return unwrapSingleObjectArray(JSON.parse(candidate.slice(firstBrace, lastBrace + 1)) as unknown);
    }
    throw new SyntaxError('No valid JSON object found in model output');
  }
}

export class GeminiProvider implements AiProvider {
  readonly name = 'gemini' as const;

  constructor(
    private readonly options: {
      apiKey: string;
      primaryModel: string;
      fallbackModel: string;
      minimalThinking?: boolean;
      fetchImpl?: typeof fetch;
    },
  ) {}

  async generateVisionJson(request: AiVisionJsonRequest): Promise<AiVisionJsonResult> {
    return this.runWithFallback({
      systemPrompt: request.systemPrompt,
      parts: [
        { text: request.userPrompt },
        {
          inlineData: {
            mimeType: request.mimeType,
            data: request.imageBase64,
          },
        },
      ],
      temperature: 0.1,
      maxOutputTokens: request.maxOutputTokens ?? 2048,
      timeoutMs: request.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      emptyMessage: 'Gemini devolvió una respuesta vacía para esta imagen.',
    });
  }

  async generateAudioJson(request: AiAudioJsonRequest): Promise<AiJsonResult> {
    return this.runWithFallback({
      systemPrompt: request.systemPrompt,
      parts: [
        { text: request.userPrompt },
        {
          inlineData: {
            mimeType: request.mimeType,
            data: request.audioBase64,
          },
        },
      ],
      temperature: 0.1,
      maxOutputTokens: request.maxOutputTokens ?? 2048,
      timeoutMs: request.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      emptyMessage: 'Gemini devolvió una respuesta vacía para este audio.',
    });
  }

  async generateTextJson(request: AiTextJsonRequest): Promise<AiJsonResult> {
    return this.runWithFallback({
      systemPrompt: request.systemPrompt,
      parts: [{ text: request.userPrompt }],
      temperature: request.temperature ?? 0.35,
      maxOutputTokens: request.maxOutputTokens ?? 4096,
      timeoutMs: request.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      emptyMessage: 'Gemini devolvió una respuesta vacía.',
    });
  }

  private async runWithFallback(params: {
    systemPrompt: string;
    parts: GeminiPart[];
    temperature: number;
    maxOutputTokens: number;
    timeoutMs: number;
    emptyMessage: string;
  }): Promise<AiJsonResult> {
    const startedAt = Date.now();
    const deadline = startedAt + params.timeoutMs;
    const models = [this.options.primaryModel];
    if (
      this.options.fallbackModel &&
      this.options.fallbackModel !== this.options.primaryModel
    ) {
      models.push(this.options.fallbackModel);
    }

    let lastFailure: AiVisionJsonFailure | null = null;

    for (let i = 0; i < models.length; i += 1) {
      const remainingMs = deadline - Date.now();
      if (i > 0 && remainingMs < 2_500) {
        break;
      }
      const attemptTimeoutMs =
        i === 0 && models.length > 1
          ? Math.min(11_000, Math.max(3_000, remainingMs))
          : Math.max(3_000, remainingMs);

      const model = models[i] ?? this.options.primaryModel;
      const isFallback = i > 0;

      const attempt = await this.callModel(
        model,
        { ...params, timeoutMs: attemptTimeoutMs },
        startedAt,
        isFallback,
      );
      if (attempt.ok) {
        return attempt;
      }

      lastFailure = attempt.failure;
      if (!attempt.shouldFallback) {
        return attempt.failure;
      }
    }

    return (
      lastFailure ?? {
        ok: false,
        provider: this.name,
        model: this.options.primaryModel,
        code: 'AI_UPSTREAM_ERROR',
        message: 'No se pudo obtener respuesta de Gemini.',
        status: 502,
        latencyMs: Date.now() - startedAt,
      }
    );
  }

  private async callModel(
    model: string,
    params: {
      systemPrompt: string;
      parts: GeminiPart[];
      temperature: number;
      maxOutputTokens: number;
      timeoutMs: number;
      emptyMessage: string;
    },
    startedAt: number,
    fallbackUsed: boolean,
  ): Promise<
    | {
        ok: true;
        provider: 'gemini';
        model: string;
        data: unknown;
        inputTokens: number;
        outputTokens: number;
        latencyMs: number;
        fallbackUsed: boolean;
      }
    | { ok: false; shouldFallback: boolean; failure: AiVisionJsonFailure }
  > {
    const fetchFn = this.options.fetchImpl ?? fetch;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), params.timeoutMs);

    const url = `${GEMINI_API_HOST}${encodeURIComponent(model)}:generateContent`;

    try {
      const response = await fetchFn(url, {
        method: 'POST',
        headers: {
          'x-goog-api-key': this.options.apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: params.systemPrompt }],
          },
          contents: [
            {
              role: 'user',
              parts: params.parts,
            },
          ],
          generationConfig: {
            temperature: params.temperature,
            responseMimeType: 'application/json',
            maxOutputTokens: params.maxOutputTokens,
            ...(this.options.minimalThinking && model.startsWith('gemini-3')
              ? { thinkingConfig: { thinkingLevel: 'minimal' } }
              : {}),
          },
        }),
        signal: controller.signal,
        cache: 'no-store',
      });

      const latencyMs = Date.now() - startedAt;

      if (!response.ok) {
        const shouldFallback = FALLBACK_STATUSES.has(response.status);
        const isRateLimit = response.status === 429;
        return {
          ok: false,
          shouldFallback,
          failure: {
            ok: false,
            provider: this.name,
            model,
            code: isRateLimit ? 'AI_RATE_LIMITED' : 'AI_UPSTREAM_ERROR',
            message: isRateLimit
              ? 'Límite temporal de Gemini alcanzado. Reintenta en unos segundos.'
              : 'El modelo de IA respondió con un error temporal.',
            status: isRateLimit ? 429 : 502,
            latencyMs,
          },
        };
      }

      const payload = (await response.json()) as GeminiResponsePayload;
      const inputTokens = Math.max(0, payload.usageMetadata?.promptTokenCount ?? 0);
      const outputTokens = Math.max(0, payload.usageMetadata?.candidatesTokenCount ?? 0);
      const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text ?? '';

      if (!rawText.trim()) {
        return {
          ok: false,
          shouldFallback: true,
          failure: {
            ok: false,
            provider: this.name,
            model,
            code: 'AI_INVALID_JSON',
            message: params.emptyMessage,
            status: 502,
            latencyMs,
            inputTokens,
            outputTokens,
          },
        };
      }

      try {
        const parsed = extractJsonFromModelText(rawText);
        return {
          ok: true,
          provider: this.name,
          model,
          data: parsed,
          inputTokens,
          outputTokens,
          latencyMs,
          fallbackUsed,
        };
      } catch {
        return {
          ok: false,
          shouldFallback: true,
          failure: {
            ok: false,
            provider: this.name,
            model,
            code: 'AI_INVALID_JSON',
            message: 'La respuesta del modelo no tuvo formato JSON válido.',
            status: 502,
            latencyMs,
            inputTokens,
            outputTokens,
          },
        };
      }
    } catch (err) {
      const latencyMs = Date.now() - startedAt;
      const isAbort = err instanceof Error && err.name === 'AbortError';
      return {
        ok: false,
        shouldFallback: true,
        failure: {
          ok: false,
          provider: this.name,
          model,
          code: isAbort ? 'AI_TIMEOUT' : 'AI_UPSTREAM_ERROR',
          message: isAbort
            ? 'Tiempo de espera agotado esperando respuesta de Gemini.'
            : 'Error de red al conectar con Gemini.',
          status: isAbort ? 504 : 502,
          latencyMs,
        },
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
