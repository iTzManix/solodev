'use client';

import { useEffect, useState } from 'react';
import { Bell, BellOff, Monitor, Send, Smartphone, Trash2 } from 'lucide-react';
import {
  detectPushPlatform,
  fetchPushConfig,
  getDefaultDeviceLabel,
  getOrCreateLocalDeviceId,
  listPushDevices,
  registerPushDevice,
  removePushDevice,
  sendTestPushNotification,
  urlBase64ToUint8Array,
} from '@/modules/notifications/services/notifications-service';
import type { PushConfigStatus, PushDeviceRow } from '@/modules/notifications/types';
import { Button, IconButton } from '@/shared/ui/Button';
import { Card, CardHeader } from '@/shared/ui/Card';
import { Skeleton } from '@/shared/ui/Skeleton';
import { useToast } from '@/shared/ui/Toast';

export function PushDevicesCard() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [config, setConfig] = useState<PushConfigStatus>({ configured: false, vapidPublicKey: null });
  const [devices, setDevices] = useState<PushDeviceRow[]>([]);
  const [subscribing, setSubscribing] = useState(false);
  const [testing, setTesting] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [supported, setSupported] = useState(false);
  const [localDeviceId, setLocalDeviceId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const isPushSupported =
      typeof window !== 'undefined' &&
      'serviceWorker' in navigator &&
      'PushManager' in window &&
      'Notification' in window;

    async function load() {
      const [cfgRes, devRes] = await Promise.all([fetchPushConfig(), listPushDevices()]);
      if (cancelled) return;
      setSupported(isPushSupported);
      setLocalDeviceId(getOrCreateLocalDeviceId());
      if (cfgRes.ok) setConfig(cfgRes.data);
      if (devRes.ok) setDevices(devRes.data);
      setLoading(false);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const currentRegistered = Boolean(
    localDeviceId && devices.some((d) => d.device_id === localDeviceId),
  );

  const handleEnablePush = async () => {
    if (!supported) {
      toast('Este navegador no soporta Web Push.', 'danger');
      return;
    }
    if (!config.configured || !config.vapidPublicKey) {
      toast('Configura JOBS_API_URL y VAPID_PUBLIC_KEY en Amplify primero.', 'danger');
      return;
    }

    setSubscribing(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        toast('Permiso de notificaciones denegado en el navegador.', 'danger');
        return;
      }

      const registration = await navigator.serviceWorker.ready;
      const existingSub = await registration.pushManager.getSubscription();
      const subscription =
        existingSub ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(config.vapidPublicKey),
        }));

      const json = subscription.toJSON();
      const p256dh = json.keys?.p256dh;
      const auth = json.keys?.auth;
      if (!json.endpoint || !p256dh || !auth) {
        toast('No se pudieron leer las claves de suscripción push.', 'danger');
        return;
      }

      const deviceId = getOrCreateLocalDeviceId();
      const platform = detectPushPlatform();
      const res = await registerPushDevice({
        deviceId,
        label: getDefaultDeviceLabel(platform),
        platform,
        subscription: {
          endpoint: json.endpoint,
          keys: { p256dh, auth },
        },
      });

      if (!res.ok) {
        toast(res.error, 'danger');
        return;
      }

      const listRes = await listPushDevices();
      if (listRes.ok) setDevices(listRes.data);
      toast('Notificaciones activadas en este dispositivo', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error al activar Web Push', 'danger');
    } finally {
      setSubscribing(false);
    }
  };

  const handleRemoveDevice = async (deviceId: string) => {
    setRemovingId(deviceId);
    const res = await removePushDevice(deviceId);
    setRemovingId(null);

    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }

    if (deviceId === localDeviceId && supported) {
      const reg = await navigator.serviceWorker.ready.catch(() => null);
      const sub = await reg?.pushManager.getSubscription().catch(() => null);
      await sub?.unsubscribe().catch(() => undefined);
    }

    setDevices((prev) => prev.filter((d) => d.device_id !== deviceId));
    toast('Dispositivo desvinculado', 'success');
  };

  const handleSendTest = async () => {
    setTesting(true);
    const res = await sendTestPushNotification();
    setTesting(false);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    toast(
      `Prueba enviada: ${res.data.sent} entregado(s), ${res.data.pruned} expirado(s).`,
      res.data.sent > 0 ? 'success' : 'warning',
    );
    if (res.data.pruned > 0) {
      const listRes = await listPushDevices();
      if (listRes.ok) setDevices(listRes.data);
    }
  };

  return (
    <Card>
      <CardHeader
        title="Notificaciones Web Push"
        description="Recordatorios directos en Android y PC enviados por EventBridge + Lambda Go sin despertar Postgres."
        action={
          <span
            className={
              config.configured
                ? 'inline-flex items-center gap-1 rounded-xs bg-status-success-bg px-2 py-0.5 text-[11px] font-medium text-status-success'
                : 'inline-flex items-center gap-1 rounded-xs bg-status-warning-bg px-2 py-0.5 text-[11px] font-medium text-status-warning'
            }
          >
            {config.configured ? 'Servicio Go activo' : 'Pendiente de configurar'}
          </span>
        }
      />

      {loading ? (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {!config.configured ? (
            <div className="rounded-sm border border-border-default bg-surface-2 px-3.5 py-2.5 text-[13px] text-text-secondary">
              Despliega <span className="font-mono text-text-primary">services/jobs</span> y configura{' '}
              <span className="font-mono text-text-primary">JOBS_API_URL</span>,{' '}
              <span className="font-mono text-text-primary">JOBS_API_SECRET</span> y{' '}
              <span className="font-mono text-text-primary">VAPID_PUBLIC_KEY</span> en Amplify para habilitar push.
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="primary"
              size="sm"
              loading={subscribing}
              disabled={!supported || !config.configured}
              onClick={() => void handleEnablePush()}
              icon={<Bell className="size-3.5" strokeWidth={1.75} />}
            >
              {currentRegistered ? 'Reactivar este dispositivo' : 'Activar notificaciones'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={testing}
              disabled={!config.configured || devices.length === 0}
              onClick={() => void handleSendTest()}
              icon={<Send className="size-3.5" strokeWidth={1.75} />}
            >
              Enviar prueba
            </Button>
          </div>

          {!supported ? (
            <p className="text-[12px] text-text-muted flex items-center gap-1.5">
              <BellOff className="size-3.5" />
              Instala la PWA o usa Chrome/Edge/Android para recibir notificaciones Web Push.
            </p>
          ) : null}

          {devices.length === 0 ? (
            <p className="text-[13px] text-text-secondary">
              No hay dispositivos registrados todavía.
            </p>
          ) : (
            <ul className="flex flex-col divide-y divide-border-subtle border border-border-default rounded-sm bg-surface-2">
              {devices.map((device) => {
                const isMobile = device.platform === 'android' || device.platform === 'ios';
                const Icon = isMobile ? Smartphone : Monitor;
                return (
                  <li
                    key={device.id}
                    className="flex items-center justify-between gap-3 px-3.5 min-h-[52px]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon className="size-4 text-text-secondary shrink-0" strokeWidth={1.75} />
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium text-text-primary truncate">
                          {device.label}
                          {device.device_id === localDeviceId ? (
                            <span className="ml-2 text-[11px] font-normal text-text-muted">
                              Este dispositivo
                            </span>
                          ) : null}
                        </p>
                        <p className="text-[11px] font-mono text-text-muted truncate">
                          {device.platform} · {device.endpoint_hash.slice(0, 12)}…
                        </p>
                      </div>
                    </div>
                    <IconButton
                      label={`Desvincular ${device.label}`}
                      disabled={removingId === device.device_id}
                      onClick={() => void handleRemoveDevice(device.device_id)}
                    >
                      <Trash2 className="size-4 text-text-secondary" strokeWidth={1.75} />
                    </IconButton>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </Card>
  );
}
