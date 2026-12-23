'use client';

import { getBackendClient } from '@/shared/lib/backend-client';
import {
  buildRRuleFromMode,
  buildSchedulerName,
  sanitizeInternalTargetUrl,
} from '@/modules/notifications/lib/schedule-expression';
import type {
  PushConfigStatus,
  PushDeviceRow,
  PushPlatform,
  PushSubscriptionPayload,
  ReminderFormInput,
  ReminderRow,
} from '@/modules/notifications/types';

export type ServiceResult<T> =
  | { ok: true; data: T; warning?: string }
  | { ok: false; error: string };

const DEVICE_STORAGE_KEY = 'solodev-push-device-id';

export function getOrCreateLocalDeviceId(): string {
  if (typeof window === 'undefined') return 'device-ssr-placeholder';
  const existing = window.localStorage.getItem(DEVICE_STORAGE_KEY);
  if (existing && /^[a-zA-Z0-9._:-]{8,128}$/.test(existing)) {
    return existing;
  }
  const generated = `dev-${crypto.randomUUID()}`;
  window.localStorage.setItem(DEVICE_STORAGE_KEY, generated);
  return generated;
}

export function detectPushPlatform(): PushPlatform {
  if (typeof navigator === 'undefined') return 'other';
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('android')) return 'android';
  if (ua.includes('iphone') || ua.includes('ipad') || ua.includes('ipod')) return 'ios';
  if (ua.includes('windows') || ua.includes('macintosh') || ua.includes('linux')) return 'desktop';
  return 'other';
}

export function getDefaultDeviceLabel(platform: PushPlatform): string {
  switch (platform) {
    case 'android':
      return 'Android PWA';
    case 'ios':
      return 'iOS PWA';
    case 'desktop':
      return 'PC / Navegador';
    default:
      return 'Dispositivo';
  }
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replaceAll('-', '+').replaceAll('_', '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function fetchPushConfig(): Promise<ServiceResult<PushConfigStatus>> {
  try {
    const res = await fetch('/api/push/subscribe', { cache: 'no-store' });
    const json = (await res.json()) as PushConfigStatus & { error?: { message?: string } };
    if (!res.ok) {
      return { ok: false, error: json.error?.message ?? 'No se pudo verificar la configuración push.' };
    }
    return {
      ok: true,
      data: {
        configured: Boolean(json.configured),
        vapidPublicKey: json.vapidPublicKey ?? null,
      },
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error de red.' };
  }
}

export async function listPushDevices(): Promise<ServiceResult<PushDeviceRow[]>> {
  try {
    const client = getBackendClient();
    const { data, error } = await client
      .from('push_devices')
      .select('*')
      .order('last_seen_at', { ascending: false });
    if (error) return { ok: false, error: error.message };
    return { ok: true, data: data ?? [] };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error al cargar dispositivos.' };
  }
}

export async function registerPushDevice(payload: PushSubscriptionPayload): Promise<ServiceResult<{ deviceId: string }>> {
  try {
    const res = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = (await res.json()) as { ok?: boolean; endpointHash?: string; error?: { message?: string } };
    if (!res.ok || !json.endpointHash) {
      return { ok: false, error: json.error?.message ?? 'No se pudo activar Web Push.' };
    }

    const client = getBackendClient();
    const { error } = await client.from('push_devices').upsert(
      {
        device_id: payload.deviceId,
        label: payload.label,
        platform: payload.platform,
        endpoint_hash: json.endpointHash,
        user_agent: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 300) : '',
        enabled: true,
        last_seen_at: new Date().toISOString(),
      },
      { onConflict: 'owner_id,device_id' },
    );

    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true, data: { deviceId: payload.deviceId } };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error al registrar dispositivo.' };
  }
}

export async function removePushDevice(deviceId: string): Promise<ServiceResult<null>> {
  try {
    const res = await fetch('/api/push/subscribe', {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ deviceId }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    if (!res.ok) {
      return { ok: false, error: json.error?.message ?? 'No se pudo desvincular el dispositivo.' };
    }

    const client = getBackendClient();
    const { error } = await client.from('push_devices').delete().eq('device_id', deviceId);
    if (error) return { ok: false, error: error.message };
    return { ok: true, data: null };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error al desvincular dispositivo.' };
  }
}

export async function sendTestPushNotification(): Promise<
  ServiceResult<{ attempted: number; sent: number; pruned: number; failed: number }>
> {
  try {
    const res = await fetch('/api/push/test', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    const json = (await res.json()) as {
      summary?: { attempted: number; sent: number; pruned: number; failed: number };
      error?: { message?: string };
    };
    if (!res.ok || !json.summary) {
      return { ok: false, error: json.error?.message ?? 'No se pudo enviar la notificación de prueba.' };
    }
    return { ok: true, data: json.summary };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error al enviar la prueba.' };
  }
}

export async function listReminders(): Promise<ServiceResult<ReminderRow[]>> {
  try {
    const client = getBackendClient();
    const { data, error } = await client
      .from('reminders')
      .select('*')
      .is('archived_at', null)
      .order('created_at', { ascending: false });
    if (error) return { ok: false, error: error.message };
    return { ok: true, data: data ?? [] };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error al cargar recordatorios.' };
  }
}

export async function createReminder(
  input: ReminderFormInput,
  timezone: string,
): Promise<ServiceResult<ReminderRow>> {
  const schedulerName = buildSchedulerName();
  const rrule = buildRRuleFromMode(input.mode, input.weekdays);
  const targetUrl = sanitizeInternalTargetUrl(input.targetUrl, '/hoy');

  try {
    const client = getBackendClient();
    const { data, error } = await client
      .from('reminders')
      .insert({
        title: input.title.trim(),
        body: input.body.trim(),
        local_date: input.mode === 'once' ? input.localDate : null,
        local_time: input.localTime,
        rrule,
        source_type: input.sourceType ?? 'manual',
        source_id: input.sourceId ?? null,
        status: 'scheduled',
        scheduler_name: schedulerName,
        target_url: targetUrl,
      })
      .select('*')
      .single();

    if (error || !data) {
      return { ok: false, error: error?.message ?? 'No se pudo crear el recordatorio.' };
    }

    const syncRes = await fetch('/api/planner/reminders', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        reminderId: data.id,
        schedulerName,
        title: data.title,
        body: data.body,
        mode: input.mode,
        localDate: input.mode === 'once' ? input.localDate : null,
        localTime: input.localTime,
        weekdays: input.weekdays,
        targetUrl,
        timezone,
      }),
    });

    if (!syncRes.ok) {
      const errJson = (await syncRes.json().catch(() => ({}))) as {
        error?: { code?: string; message?: string };
      };
      if (errJson.error?.code === 'JOBS_NOT_CONFIGURED') {
        return {
          ok: true,
          data,
          warning: 'Guardado en base de datos. Configura el servicio Go para activar el envío automático.',
        };
      }
      return {
        ok: true,
        data,
        warning: errJson.error?.message ?? 'Guardado localmente, pero falló la sincronización con Scheduler.',
      };
    }

    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error al guardar recordatorio.' };
  }
}

export async function updateReminder(
  existing: ReminderRow,
  input: ReminderFormInput,
  timezone: string,
): Promise<ServiceResult<ReminderRow>> {
  const rrule = buildRRuleFromMode(input.mode, input.weekdays);
  const targetUrl = sanitizeInternalTargetUrl(input.targetUrl, '/hoy');

  try {
    const client = getBackendClient();
    const { data, error } = await client
      .from('reminders')
      .update({
        title: input.title.trim(),
        body: input.body.trim(),
        local_date: input.mode === 'once' ? input.localDate : null,
        local_time: input.localTime,
        rrule,
        status: 'scheduled',
        target_url: targetUrl,
      })
      .eq('id', existing.id)
      .select('*')
      .single();

    if (error || !data) {
      return { ok: false, error: error?.message ?? 'No se pudo actualizar el recordatorio.' };
    }

    const syncRes = await fetch('/api/planner/reminders', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        reminderId: data.id,
        schedulerName: data.scheduler_name,
        title: data.title,
        body: data.body,
        mode: input.mode,
        localDate: input.mode === 'once' ? input.localDate : null,
        localTime: input.localTime,
        weekdays: input.weekdays,
        targetUrl,
        timezone,
      }),
    });

    if (!syncRes.ok) {
      const errJson = (await syncRes.json().catch(() => ({}))) as {
        error?: { code?: string; message?: string };
      };
      return {
        ok: true,
        data,
        warning:
          errJson.error?.code === 'JOBS_NOT_CONFIGURED'
            ? 'Actualizado en base de datos. El servicio Go aún no está configurado.'
            : (errJson.error?.message ?? 'No se pudo sincronizar el cambio con Scheduler.'),
      };
    }

    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error al actualizar recordatorio.' };
  }
}

export async function toggleReminderStatus(
  reminder: ReminderRow,
  nextStatus: 'scheduled' | 'paused',
  timezone: string,
): Promise<ServiceResult<ReminderRow>> {
  try {
    const client = getBackendClient();
    const { data, error } = await client
      .from('reminders')
      .update({ status: nextStatus })
      .eq('id', reminder.id)
      .select('*')
      .single();

    if (error || !data) {
      return { ok: false, error: error?.message ?? 'No se pudo actualizar el estado.' };
    }

    if (nextStatus === 'paused') {
      await fetch('/api/planner/reminders', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ schedulerName: reminder.scheduler_name }),
      }).catch(() => undefined);
    } else {
      const parsedRRule = reminder.rrule.toUpperCase();
      const mode = !parsedRRule
        ? 'once'
        : parsedRRule.includes('FREQ=DAILY')
          ? 'daily'
          : 'weekly';
      const byDayMatch = /BYDAY=([A-Z,]+)/.exec(parsedRRule);
      const map: Record<string, number> = { MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6, SU: 7 };
      const weekdays = byDayMatch?.[1]
        ? byDayMatch[1]
            .split(',')
            .map((c) => map[c.trim()])
            .filter((n): n is number => typeof n === 'number')
        : [];
      await fetch('/api/planner/reminders', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          reminderId: data.id,
          schedulerName: data.scheduler_name,
          title: data.title,
          body: data.body,
          mode,
          localDate: data.local_date,
          localTime: (data.local_time ?? '09:00').slice(0, 5),
          weekdays,
          targetUrl: data.target_url,
          timezone,
        }),
      }).catch(() => undefined);
    }

    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error al cambiar estado.' };
  }
}

export async function deleteReminder(reminder: ReminderRow): Promise<ServiceResult<null>> {
  try {
    await fetch('/api/planner/reminders', {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ schedulerName: reminder.scheduler_name }),
    }).catch(() => undefined);

    const client = getBackendClient();
    const { error } = await client.from('reminders').delete().eq('id', reminder.id);
    if (error) return { ok: false, error: error.message };
    return { ok: true, data: null };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error al eliminar recordatorio.' };
  }
}
