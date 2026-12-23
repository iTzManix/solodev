import type { BackendClient } from '@aws-amplifygen3/backend-client-js';
import { logger } from '@/shared/lib/logger';
import type { AiProviderKind, AiRequestStatus, Database } from '@/shared/types/database';

export async function recordAiRequest(
  client: BackendClient<Database, 'public'> | null,
  record: {
    feature: string;
    provider: AiProviderKind;
    model: string;
    inputTokens: number;
    outputTokens: number;
    status: AiRequestStatus;
    latencyMs: number;
  },
): Promise<void> {
  if (!client) return;

  const { error } = await client.from('ai_requests').insert({
    feature: record.feature.slice(0, 80),
    provider: record.provider,
    model: record.model.slice(0, 120),
    input_tokens: Math.max(0, Math.round(record.inputTokens)),
    output_tokens: Math.max(0, Math.round(record.outputTokens)),
    status: record.status,
    latency_ms: Math.max(0, Math.round(record.latencyMs)),
  });

  if (error) {
    logger.warn('ai.audit.insert_failed', {
      code: error.code,
      feature: record.feature,
    });
  }
}
