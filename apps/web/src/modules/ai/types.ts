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

export type AiTextJsonRequest = {
  feature: string;
  systemPrompt: string;
  userPrompt: string;
  maxOutputTokens?: number;
  timeoutMs?: number;
  temperature?: number;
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
export type AiJsonResult = AiVisionJsonResult;

export interface AiProvider {
  readonly name: AiProviderName;
  generateVisionJson(request: AiVisionJsonRequest): Promise<AiVisionJsonResult>;
  generateTextJson(request: AiTextJsonRequest): Promise<AiJsonResult>;
}

export type AiStatusPayload = {
  aiEnabled: boolean;
  configured: boolean;
  provider: AiProviderName;
  primaryModel: string | null;
  fallbackModel: string | null;
  hourlyLimit: number;
  usedLastHour: number;
  remainingLastHour: number;
};

export type AiSuggestionMode =
  | 'daily_focus'
  | 'weekly_review'
  | 'nutrition_ideas'
  | 'meal_swaps';

export type AiSuggestionItem = {
  title: string;
  detail: string;
  tag: string;
  meta?: string;
};

export type AiSuggestionsPayload = {
  mode: AiSuggestionMode;
  summary: string;
  items: AiSuggestionItem[];
  caution?: string;
  meta: {
    provider: AiProviderName;
    model: string;
    fallbackUsed: boolean;
    latencyMs: number;
    remainingLastHour?: number;
  };
};
