'use client';

import { useEffect, useState } from 'react';
import { Bell, Pause, Play, Plus, Sparkles } from 'lucide-react';
import {
  createReminder,
  deleteReminder,
  fetchPushConfig,
  listReminders,
  toggleReminderStatus,
  updateReminder,
} from '@/modules/notifications/services/notifications-service';
import { formatReminderScheduleLabel } from '@/modules/notifications/lib/schedule-expression';
import type { PushConfigStatus, ReminderFormInput, ReminderRow } from '@/modules/notifications/types';
import { ReminderSheet } from '@/modules/notifications/components/ReminderSheet';
import { Button, IconButton } from '@/shared/ui/Button';
import { Card, CardHeader } from '@/shared/ui/Card';
import { EmptyState } from '@/shared/ui/EmptyState';
import { Skeleton } from '@/shared/ui/Skeleton';
import { useToast } from '@/shared/ui/Toast';
import { cn } from '@/shared/lib/cn';

export function RemindersView({
  timezone,
  todayLocalDate,
  checkinTime,
  autoOpenNew = false,
}: {
  timezone: string;
  todayLocalDate: string;
  checkinTime: string;
  autoOpenNew?: boolean;
}) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [reminders, setReminders] = useState<ReminderRow[]>([]);
  const [config, setConfig] = useState<PushConfigStatus>({ configured: false, vapidPublicKey: null });
  const [sheetOpen, setSheetOpen] = useState(autoOpenNew);
  const [editing, setEditing] = useState<ReminderRow | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const [remRes, cfgRes] = await Promise.all([listReminders(), fetchPushConfig()]);
      if (cancelled) return;
      if (remRes.ok) setReminders(remRes.data);
      if (cfgRes.ok) setConfig(cfgRes.data);
      setLoading(false);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const hasCheckinReminder = reminders.some((r) => r.target_url === '/hoy?checkin=1');

  const handleCreateCheckinPreset = async () => {
    setSaving(true);
    const res = await createReminder(
      {
        title: 'Check-in nocturno',
        body: 'Cierra tu día, revisa tu punteo y define tus notas.',
        mode: 'daily',
        localDate: todayLocalDate,
        localTime: checkinTime.slice(0, 5),
        weekdays: [1, 2, 3, 4, 5, 6, 7],
        targetUrl: '/hoy?checkin=1',
        sourceType: 'manual',
      },
      timezone,
    );
    setSaving(false);

    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }

    setReminders((prev) => [res.data, ...prev]);
    toast(res.warning ?? 'Recordatorio de check-in creado', res.warning ? 'warning' : 'success');
  };

  const handleSave = async (input: ReminderFormInput) => {
    setSaving(true);
    const res = editing
      ? await updateReminder(editing, input, timezone)
      : await createReminder(input, timezone);
    setSaving(false);

    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }

    if (editing) {
      setReminders((prev) => prev.map((r) => (r.id === res.data.id ? res.data : r)));
    } else {
      setReminders((prev) => [res.data, ...prev]);
    }
    setSheetOpen(false);
    setEditing(null);
    toast(res.warning ?? (editing ? 'Recordatorio actualizado' : 'Recordatorio creado'), res.warning ? 'warning' : 'success');
  };

  const handleDelete = async () => {
    if (!editing) return;
    setSaving(true);
    const res = await deleteReminder(editing);
    setSaving(false);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    setReminders((prev) => prev.filter((r) => r.id !== editing.id));
    setSheetOpen(false);
    setEditing(null);
    toast('Recordatorio eliminado', 'success');
  };

  const handleToggle = async (reminder: ReminderRow) => {
    const nextStatus = reminder.status === 'paused' ? 'scheduled' : 'paused';
    const res = await toggleReminderStatus(reminder, nextStatus, timezone);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    setReminders((prev) => prev.map((r) => (r.id === res.data.id ? res.data : r)));
    toast(nextStatus === 'paused' ? 'Recordatorio en pausa' : 'Recordatorio reactivado', 'success');
  };

  if (loading) {
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-12 w-full" />
        <Skeleton variant="card" className="h-44" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-xs px-2 py-0.5 text-[11px] font-medium',
              config.configured
                ? 'bg-status-success-bg text-status-success'
                : 'bg-status-warning-bg text-status-warning',
            )}
          >
            {config.configured ? 'Push sincronizado con Go' : 'Modo local (falta configurar Go)'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {!hasCheckinReminder ? (
            <Button
              variant="secondary"
              size="sm"
              loading={saving}
              onClick={() => void handleCreateCheckinPreset()}
              icon={<Sparkles className="size-3.5" strokeWidth={1.75} />}
            >
              Activar check-in {checkinTime.slice(0, 5)}
            </Button>
          ) : null}
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setEditing(null);
              setSheetOpen(true);
            }}
            icon={<Plus className="size-3.5" strokeWidth={2} />}
          >
            Nuevo recordatorio
          </Button>
        </div>
      </div>

      {reminders.length === 0 ? (
        <EmptyState
          icon={<Bell className="size-5 text-text-muted" strokeWidth={1.75} />}
          title="Sin recordatorios programados"
          description="Crea alertas diarias, semanales o únicas para hábitos, check-in 20:45 o tareas. Los envíos corren en EventBridge Scheduler."
          action={
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setEditing(null);
                setSheetOpen(true);
              }}
              icon={<Plus className="size-3.5" />}
            >
              Crear recordatorio
            </Button>
          }
        />
      ) : (
        <Card className="p-0 md:p-0 overflow-hidden">
          <CardHeader
            title={`Recordatorios (${reminders.length})`}
            description="Toca cualquiera para editar su hora, días o destino."
            className="px-4 md:px-5 pt-4 md:pt-5 mb-2"
          />
          <ul className="divide-y divide-border-subtle">
            {reminders.map((rem) => {
              const paused = rem.status === 'paused';
              return (
                <li
                  key={rem.id}
                  className="flex items-center justify-between gap-3 px-4 md:px-5 min-h-[58px] hover:bg-surface-2 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(rem);
                      setSheetOpen(true);
                    }}
                    className="flex-1 min-w-0 text-left py-2.5 cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          'text-[14px] font-medium truncate',
                          paused ? 'text-text-muted line-through' : 'text-text-primary',
                        )}
                      >
                        {rem.title}
                      </span>
                      {paused ? (
                        <span className="text-[11px] font-mono text-text-muted">Pausado</span>
                      ) : null}
                    </div>
                    <p className="text-[12px] font-mono tabular-nums text-text-secondary mt-0.5 truncate">
                      {formatReminderScheduleLabel(rem)} · {rem.target_url}
                    </p>
                  </button>

                  <IconButton
                    label={paused ? `Reanudar ${rem.title}` : `Pausar ${rem.title}`}
                    onClick={() => void handleToggle(rem)}
                  >
                    {paused ? (
                      <Play className="size-4 text-status-success" strokeWidth={1.75} />
                    ) : (
                      <Pause className="size-4 text-text-secondary" strokeWidth={1.75} />
                    )}
                  </IconButton>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <ReminderSheet
        open={sheetOpen}
        existing={editing}
        todayLocalDate={todayLocalDate}
        saving={saving}
        onSave={handleSave}
        onDelete={editing ? handleDelete : undefined}
        onClose={() => {
          setSheetOpen(false);
          setEditing(null);
        }}
      />
    </div>
  );
}
