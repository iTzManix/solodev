export type AiProviderName = 'gemini' | 'openrouter' | 'none';

export type AiStatus = 'ok' | 'fallback_ok' | 'rate_limited' | 'error' | 'disabled';

export type AiTier = 'fast' | 'reasoning';

export type AllowedImageMime = 'image/jpeg' | 'image/png' | 'image/webp';

export type AllowedAudioMime =
  | 'audio/webm'
  | 'audio/ogg'
  | 'audio/mp4'
  | 'audio/wav'
  | 'audio/mpeg';

export type AiVisionJsonRequest = {
  feature: string;
  systemPrompt: string;
  userPrompt: string;
  imageBase64: string;
  mimeType: AllowedImageMime;
  maxOutputTokens?: number;
  timeoutMs?: number;
};

export type AiAudioJsonRequest = {
  feature: string;
  systemPrompt: string;
  userPrompt: string;
  audioBase64: string;
  mimeType: AllowedAudioMime;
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
    | 'AI_UNSUPPORTED'
    | 'AI_UPSTREAM_ERROR';
  message: string;
  status: number;
  latencyMs: number;
  inputTokens?: number;
  outputTokens?: number;
  debugIssues?: string[];
};

export type AiVisionJsonResult = AiVisionJsonSuccess | AiVisionJsonFailure;
export type AiJsonResult = AiVisionJsonResult;

export interface AiProvider {
  readonly name: AiProviderName;
  generateVisionJson(request: AiVisionJsonRequest): Promise<AiVisionJsonResult>;
  generateAudioJson(request: AiAudioJsonRequest): Promise<AiJsonResult>;
  generateTextJson(request: AiTextJsonRequest): Promise<AiJsonResult>;
}

export type AiStatusPayload = {
  aiEnabled: boolean;
  configured: boolean;
  provider: AiProviderName;
  primaryModel: string | null;
  fallbackModel: string | null;
  fastModel: string | null;
  reasoningModel: string | null;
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

export type QuickCaptureTransactionDraft = {
  kind: 'transaction';
  tx_kind: 'expense' | 'income' | 'transfer';
  amount: number;
  currency: 'BOB' | 'USD';
  local_date: string;
  description: string;
  merchant: string;
  notes: string;
};

import type { MealItemSource, MealPhotoItem } from '@/modules/nutrition/types';

export type QuickCaptureMealDraft = {
  kind: 'meal';
  slot: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  label: string;
  local_date: string;
  kcal: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  is_clean_meal: boolean;
  rule_one_third_ok: boolean;
  items?: MealPhotoItem[];
  sources_used?: MealItemSource[];
  notes: string;
};

export type QuickCaptureTaskDraft = {
  kind: 'task';
  title: string;
  planned_date: string | null;
  priority: 1 | 2 | 3 | 4;
  estimate_min: number | null;
  notes: string;
};

export type QuickCaptureScheduleBlockDraft = {
  kind: 'schedule_block';
  title: string;
  local_date: string;
  start_time: string;
  end_time: string;
  is_key_block: boolean;
  location: string;
  notes: string;
};

export type QuickCaptureJournalNoteDraft = {
  kind: 'journal_note';
  local_date: string;
  title: string;
  content_md: string;
  tags: string[];
};

export type QuickCaptureDraft =
  | QuickCaptureTransactionDraft
  | QuickCaptureMealDraft
  | QuickCaptureTaskDraft
  | QuickCaptureScheduleBlockDraft
  | QuickCaptureJournalNoteDraft;

export type QuickCaptureApiResponse = {
  transcript: string;
  confidence: 'high' | 'medium' | 'low';
  draft: QuickCaptureDraft;
  meta: {
    provider: AiProviderName;
    model: string;
    fallbackUsed: boolean;
    latencyMs: number;
    remainingLastHour?: number;
  };
};

export type TranscribeApiResponse = {
  text: string;
  meta: {
    provider: AiProviderName;
    model: string;
    fallbackUsed: boolean;
    latencyMs: number;
    remainingLastHour?: number;
  };
};
