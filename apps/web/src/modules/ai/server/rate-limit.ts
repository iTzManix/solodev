import type { BackendClient } from '@aws-amplifygen3/backend-client-js';
import type { Database } from '@/shared/types/database';

export const AI_HOURLY_LIMIT = 60;
const DEFAULT_LIMIT_PER_HOUR = AI_HOURLY_LIMIT;
const WINDOW_MS = 60 * 60 * 1000;

const inMemoryHits = new Map<string, number[]>();

export function checkInMemoryRateLimit(
  ownerId: string,
  nowMs = Date.now(),
  limit = DEFAULT_LIMIT_PER_HOUR,
): { allowed: boolean; remaining: number } {
  const cutoff = nowMs - WINDOW_MS;
  const existing = (inMemoryHits.get(ownerId) ?? []).filter((ts) => ts > cutoff);
  if (existing.length >= limit) {
    inMemoryHits.set(ownerId, existing);
    return { allowed: false, remaining: 0 };
  }
  existing.push(nowMs);
  inMemoryHits.set(ownerId, existing);
  return { allowed: true, remaining: Math.max(0, limit - existing.length) };
}

export function resetInMemoryRateLimit(ownerId?: string): void {
  if (ownerId) {
    inMemoryHits.delete(ownerId);
    return;
  }
  inMemoryHits.clear();
}

export async function checkAiRateLimit(options: {
  ownerId: string;
  client: BackendClient<Database, 'public'> | null;
  limit?: number;
}): Promise<{ allowed: boolean; remaining: number }> {
  const limit = options.limit ?? DEFAULT_LIMIT_PER_HOUR;
  const localCheck = checkInMemoryRateLimit(options.ownerId, Date.now(), limit);
  if (!localCheck.allowed) return localCheck;

  if (!options.client) return localCheck;

  const sinceIso = new Date(Date.now() - WINDOW_MS).toISOString();
  const { data, error } = await options.client
    .from('ai_requests')
    .select('id')
    .gte('created_at', sinceIso)
    .in('status', ['ok', 'fallback_ok', 'error'])
    .limit(limit + 1);

  if (error || !data) {
    return localCheck;
  }

  const used = data.length;
  if (used >= limit) {
    return { allowed: false, remaining: 0 };
  }

  return { allowed: true, remaining: Math.max(0, limit - used) };
}
