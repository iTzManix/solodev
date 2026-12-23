export type AiProviderName = 'gemini' | 'openrouter' | 'none';

export type AiStatus = 'ok' | 'fallback_ok' | 'rate_limited' | 'error' | 'disabled';

export type AllowedImageMime = 'image/jpeg' | 'image/png' | 'image/webp';

export type AiVisionJsonRequest = {
  feature: string;
  systemPrompt: string;
  userPrompt: string;
  imageBase64: string;
  mimeType: AllowedImageMime;
  maxOutputTokens?: number;
  timeoutMs?: number;
};

export type AiVisionJsonSuccess = {
  ok: true;
  provider: AiProviderName;
  model: string;
  data: unknown;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  fallbackUsed: boolean;
};

export type AiVisionJsonFailure = {
  ok: false;
  provider: AiProviderName;
  model: string;
  code:
    | 'AI_DISABLED'
    | 'AI_NOT_CONFIGURED'
    | 'AI_RATE_LIMITED'
    | 'AI_TIMEOUT'
    | 'AI_INVALID_JSON'
    | 'AI_UPSTREAM_ERROR';
  message: string;
  status: number;
  latencyMs: number;
  inputTokens?: number;
  outputTokens?: number;
};

export type AiVisionJsonResult = AiVisionJsonSuccess | AiVisionJsonFailure;

export interface AiProvider {
  readonly name: AiProviderName;
  generateVisionJson(request: AiVisionJsonRequest): Promise<AiVisionJsonResult>;
}
