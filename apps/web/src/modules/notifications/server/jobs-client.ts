import { createHash } from 'node:crypto';
import type { PushPlatform } from '@/shared/types/database';

const REQUEST_TIMEOUT_MS = 8000;

export type JobsServiceConfig = {
  baseUrl: string;
  secret: string;
  vapidPublicKey: string;
};

export function readJobsServiceConfig(): JobsServiceConfig | null {
  const baseUrl = (process.env.JOBS_API_URL ?? '').trim().replace(/\/+$/, '');
  const secret = (process.env.JOBS_API_SECRET ?? '').trim();
  const vapidPublicKey = (process.env.VAPID_PUBLIC_KEY ?? '').trim();

  if (!baseUrl || !secret || !vapidPublicKey) return null;

  try {
    const parsed = new URL(baseUrl);
    if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') {
      return null;
    }
  } catch {
    return null;
  }

  return { baseUrl, secret, vapidPublicKey };
}

export function isJobsServiceConfigured(): boolean {
  return readJobsServiceConfig() !== null;
}

export function getVapidPublicKey(): string | null {
  const raw = (process.env.VAPID_PUBLIC_KEY ?? '').trim();
  return raw.length > 0 ? raw : null;
}

export function hashEndpoint(endpoint: string): string {
  return createHash('sha256').update(endpoint.trim()).digest('hex');
}

async function callJobsApi<T>(
  path: string,
  init: {
    method: 'POST' | 'PUT' | 'DELETE';
    body?: unknown;
  },
): Promise<{ ok: true; data: T } | { ok: false; code: string; message: string; status: number }> {
  const cfg = readJobsServiceConfig();
  if (!cfg) {
    return {
      ok: false,
      code: 'JOBS_NOT_CONFIGURED',
      message: 'El servicio Go de recordatorios (JOBS_API_URL / VAPID_PUBLIC_KEY) aún no está configurado.',
      status: 503,
    };
  }

  try {
    const response = await fetch(`${cfg.baseUrl}${path}`, {
      method: init.method,
      headers: {
        'content-type': 'application/json',
        'x-jobs-secret': cfg.secret,
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      cache: 'no-store',
    });

    const json = (await response.json().catch(() => null)) as
      | (T & { error?: { code?: string; message?: string } })
      | null;

    if (!response.ok) {
      return {
        ok: false,
        code: json?.error?.code ?? 'JOBS_API_ERROR',
        message: json?.error?.message ?? `El servicio de recordatorios respondió HTTP ${response.status}.`,
        status: response.status >= 400 && response.status < 600 ? response.status : 502,
      };
    }

    return { ok: true, data: (json ?? {}) as T };
  } catch (err) {
    return {
      ok: false,
      code: 'JOBS_UNREACHABLE',
      message: err instanceof Error ? err.message : 'No se pudo contactar al servicio Go de recordatorios.',
      status: 502,
    };
  }
}

export async function upsertPushSubscriptionInGo(input: {
  ownerId: string;
  deviceId: string;
  label: string;
  platform: PushPlatform;
  endpoint: string;
  p256dh: string;
  auth: string;
}) {
  return callJobsApi<{ ok: boolean; device_id: string }>('/v1/push/subscriptions', {
    method: 'POST',
    body: {
      owner_id: input.ownerId,
      device_id: input.deviceId,
      label: input.label,
      platform: input.platform,
      endpoint: input.endpoint,
      p256dh: input.p256dh,
      auth: input.auth,
      enabled: true,
    },
  });
}

export async function deletePushSubscriptionInGo(ownerId: string, deviceId: string) {
  const qs = new URLSearchParams({ owner_id: ownerId }).toString();
  return callJobsApi<{ ok: boolean }>(
    `/v1/push/subscriptions/${encodeURIComponent(deviceId)}?${qs}`,
    { method: 'DELETE' },
  );
}

export async function sendTestPushViaGo(input: {
  ownerId: string;
  title: string;
  body: string;
  url: string;
}) {
  return callJobsApi<{
    ok: boolean;
    summary: { attempted: number; sent: number; pruned: number; failed: number };
  }>('/v1/push/test', {
    method: 'POST',
    body: {
      owner_id: input.ownerId,
      title: input.title,
      body: input.body,
      url: input.url,
      tag: 'solodev-test',
    },
  });
}

export async function upsertScheduleInGo(input: {
  name: string;
  expression: string;
  timezone: string;
  payload: {
    owner_id: string;
    reminder_id?: string;
    title: string;
    body: string;
    url: string;
    tag?: string;
  };
}) {
  return callJobsApi<{ ok: boolean; name: string }>(
    `/v1/schedules/${encodeURIComponent(input.name)}`,
    {
      method: 'PUT',
      body: {
        expression: input.expression,
        timezone: input.timezone,
        payload: input.payload,
      },
    },
  );
}

export async function deleteScheduleInGo(name: string) {
  return callJobsApi<{ ok: boolean }>(`/v1/schedules/${encodeURIComponent(name)}`, {
    method: 'DELETE',
  });
}
