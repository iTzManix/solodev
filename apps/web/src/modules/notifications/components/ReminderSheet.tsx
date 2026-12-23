'use client';

import { useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import { normalizeTimeHHMM } from '@/shared/lib/date';
import { parseRRule } from '@/modules/notifications/lib/schedule-expression';
import type {
  ReminderFormInput,
  ReminderRecurrenceMode,
  ReminderRow,
} from '@/modules/notifications/types';
import { Button } from '@/shared/ui/Button';
import { Field, Input, Select } from '@/shared/ui/Input';
import { Sheet } from '@/shared/ui/Sheet';
import { cn } from '@/shared/lib/cn';

const WEEKDAYS = [
  { iso: 1, short: 'L' },
  { iso: 2, short: 'M' },
  { iso: 3, short: 'X' },
  { iso: 4, short: 'J' },
  { iso: 5, short: 'V' },
  { iso: 6, short: 'S' },
  { iso: 7, short: 'D' },
];

const QUICK_ROUTES = [
  { value: '/hoy', label: 'Hoy (/hoy)' },
  { value: '/hoy?checkin=1', label: 'Check-in nocturno (/hoy?checkin=1)' },
  { value: '/planner?tab=horario', label: 'Horario (/planner)' },
  { value: '/planner?tab=habitos', label: 'Hábitos' },
  { value: '/compras', label: 'Compras (/compras)' },
  { value: '/ajustes', label: 'Ajustes (/ajustes)' },
];

function ReminderFormContent({
  existing,
  todayLocalDate,
  saving,
  onSave,
  onDelete,
  onClose,
}: {
  existing: ReminderRow | null;
  todayLocalDate: string;
  saving: boolean;
  onSave: (input: ReminderFormInput) => Promise<void>;
  onDelete?: () => Promise<void>;
  onClose: () => void;
}) {
  const initialSchedule = existing ? parseRRule(existing.rrule) : { mode: 'daily' as const, weekdays: [1, 2, 3, 4, 5] };

  const [title, setTitle] = useState(existing?.title ?? '');
  const [body, setBody] = useState(existing?.body ?? '');
  const [mode, setMode] = useState<ReminderRecurrenceMode>(initialSchedule.mode);
  const [localDate, setLocalDate] = useState(existing?.local_date ?? todayLocalDate);
  const [localTime, setLocalTime] = useState(
    existing?.local_time ? normalizeTimeHHMM(existing.local_time) : '20:45',
  );
  const [weekdays, setWeekdays] = useState<number[]>(
    initialSchedule.weekdays.length > 0 ? initialSchedule.weekdays : [1, 2, 3, 4, 5],
  );
  const [targetUrl, setTargetUrl] = useState(existing?.target_url ?? '/hoy?checkin=1');
  const [formError, setFormError] = useState<string | null>(null);

  const toggleDay = (iso: number) => {
    setWeekdays((prev) =>
      prev.includes(iso) ? prev.filter((d) => d !== iso) : [...prev, iso].sort((a, b) => a - b),
    );
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    if (!title.trim()) {
      setFormError('Escribe un título para el recordatorio.');
      return;
    }
    if (mode === 'once' && !localDate) {
      setFormError('Selecciona una fecha.');
      return;
    }
    if (mode === 'weekly' && weekdays.length === 0) {
      setFormError('Elige al menos un día de la semana.');
      return;
    }

    await onSave({
      title: title.trim(),
      body: body.trim(),
      mode,
      localDate,
      localTime,
      weekdays,
      targetUrl,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <Field id="rem-title" label="Título">
        <Input
          id="rem-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ej: Check-in nocturno"
          maxLength={140}
          required
        />
      </Field>

      <Field id="rem-body" label="Mensaje (opcional)">
        <Input
          id="rem-body"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Texto corto en la notificación"
          maxLength={500}
        />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field id="rem-mode" label="Frecuencia">
          <Select
            id="rem-mode"
            value={mode}
            onChange={(e) => setMode(e.target.value as ReminderRecurrenceMode)}
          >
            <option value="daily">Todos los días</option>
            <option value="weekly">Días específicos</option>
            <option value="once">Una sola vez</option>
          </Select>
        </Field>

        <Field id="rem-time" label="Hora (La Paz)">
          <Input
            id="rem-time"
            type="time"
            value={localTime}
            onChange={(e) => setLocalTime(e.target.value)}
            className="font-mono tabular-nums"
            required
          />
        </Field>
      </div>

      {mode === 'once' ? (
        <Field id="rem-date" label="Fecha">
          <Input
            id="rem-date"
            type="date"
            value={localDate}
            onChange={(e) => setLocalDate(e.target.value)}
            className="font-mono tabular-nums"
            required
          />
        </Field>
      ) : null}

      {mode === 'weekly' ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-text-primary">Días</span>
          <div className="grid grid-cols-7 gap-1.5">
            {WEEKDAYS.map((day) => {
              const active = weekdays.includes(day.iso);
              return (
                <button
                  key={day.iso}
                  type="button"
                  onClick={() => toggleDay(day.iso)}
                  className={cn(
                    'min-h-[40px] rounded-sm border text-[13px] font-medium transition-colors cursor-pointer',
                    active
                      ? 'bg-action-primary-bg text-action-primary-fg border-transparent'
                      : 'bg-surface-2 text-text-secondary border-border-default hover:border-border-strong',
                  )}
                >
                  {day.short}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      <Field id="rem-url" label="Al tocar, abrir">
        <Select id="rem-url" value={targetUrl} onChange={(e) => setTargetUrl(e.target.value)}>
          {QUICK_ROUTES.map((route) => (
            <option key={route.value} value={route.value}>
              {route.label}
            </option>
          ))}
        </Select>
      </Field>

      {formError ? (
        <div
          role="alert"
          className="rounded-sm border border-status-danger bg-status-danger-bg px-3 py-2 text-[13px] text-status-danger"
        >
          {formError}
        </div>
      ) : null}

      <div className="flex items-center justify-between gap-2 pt-2 border-t border-border-subtle">
        {existing && onDelete ? (
          <Button
            type="button"
            variant="danger"
            size="sm"
            disabled={saving}
            onClick={() => void onDelete()}
            icon={<Trash2 className="size-3.5" />}
          >
            Eliminar
          </Button>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" size="sm" loading={saving}>
            {existing ? 'Guardar' : 'Crear'}
          </Button>
        </div>
      </div>
    </form>
  );
}

export function ReminderSheet({
  open,
  existing,
  todayLocalDate,
  saving,
  onSave,
  onDelete,
  onClose,
}: {
  open: boolean;
  existing: ReminderRow | null;
  todayLocalDate: string;
  saving: boolean;
  onSave: (input: ReminderFormInput) => Promise<void>;
  onDelete?: () => Promise<void>;
  onClose: () => void;
}) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={existing ? 'Editar recordatorio' : 'Nuevo recordatorio'}
      description="Sincronizado con EventBridge Scheduler (America/La_Paz)"
    >
      <ReminderFormContent
        key={existing?.id ?? `new-${open ? '1' : '0'}`}
        existing={existing}
        todayLocalDate={todayLocalDate}
        saving={saving}
        onSave={onSave}
        onDelete={onDelete}
        onClose={onClose}
      />
    </Sheet>
  );
}
