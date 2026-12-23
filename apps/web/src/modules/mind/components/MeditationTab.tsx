'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Check, Pause, Play, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import {
  MEDITATION_PRESETS,
  MEDITATION_TECHNIQUES,
  computeRemainingSeconds,
  formatDurationClock,
  playGentleChime,
} from '@/modules/mind/lib/calculations';
import { meditationSessionSchema } from '@/modules/mind/schemas';
import {
  deleteMeditationSession,
  logMeditationSession,
} from '@/modules/mind/services/mind-service';
import type {
  LogMeditationResult,
  MeditationSessionRow,
  MeditationTimerState,
} from '@/modules/mind/types';
import { Button, IconButton } from '@/shared/ui/Button';
import { Card, CardHeader } from '@/shared/ui/Card';
import { Field, Input, Select, Textarea } from '@/shared/ui/Input';
import { Sheet } from '@/shared/ui/Sheet';
import { useToast } from '@/shared/ui/Toast';

const STORAGE_KEY = 'solodev:mind:meditation-timer:v1';

const DEFAULT_TIMER: MeditationTimerState = {
  targetSeconds: 10 * 60,
  startedAtMs: null,
  accumulatedMs: 0,
  running: false,
  technique: 'Respiración',
  completedNotified: false,
};

function readStoredTimer(): MeditationTimerState {
  if (typeof window === 'undefined') return DEFAULT_TIMER;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_TIMER;
    const parsed = JSON.parse(raw) as Partial<MeditationTimerState>;
    return {
      targetSeconds:
        typeof parsed.targetSeconds === 'number' && parsed.targetSeconds >= 60
          ? parsed.targetSeconds
          : 10 * 60,
      startedAtMs: typeof parsed.startedAtMs === 'number' ? parsed.startedAtMs : null,
      accumulatedMs: typeof parsed.accumulatedMs === 'number' ? Math.max(0, parsed.accumulatedMs) : 0,
      running: Boolean(parsed.running),
      technique: typeof parsed.technique === 'string' ? parsed.technique : 'Respiración',
      completedNotified: Boolean(parsed.completedNotified),
    };
  } catch {
    return DEFAULT_TIMER;
  }
}

export function MeditationTab({
  localDate,
  recentSessions,
  initialOpenManual = false,
  onSaved,
}: {
  localDate: string;
  recentSessions: MeditationSessionRow[];
  initialOpenManual?: boolean;
  onSaved: (result?: LogMeditationResult) => void;
}) {
  const { toast } = useToast();
  const [timer, setTimer] = useState<MeditationTimerState>(() => readStoredTimer());
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [customMinutes, setCustomMinutes] = useState('12');

  const [sheetOpen, setSheetOpen] = useState(initialOpenManual);
  const [manualDate, setManualDate] = useState(localDate);
  const [manualMinutes, setManualMinutes] = useState('10');
  const [manualTechnique, setManualTechnique] = useState('Respiración');
  const [manualNote, setManualNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(timer));
    } catch {
      // Ignore storage quota errors.
    }
  }, [timer]);

  useEffect(() => {
    if (!timer.running) return;
    const id = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      const rem = computeRemainingSeconds(timer, current);
      if (rem === 0 && !timer.completedNotified) {
        playGentleChime();
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate([120, 80, 120]);
        }
        toast('Meditación completada', 'success');
        setTimer((prev) => ({
          ...prev,
          running: false,
          startedAtMs: null,
          accumulatedMs: prev.targetSeconds * 1000,
          completedNotified: true,
        }));
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [timer, toast]);

  const remainingSeconds = computeRemainingSeconds(timer, nowMs);
  const elapsedSeconds = Math.max(0, timer.targetSeconds - remainingSeconds);
  const progressPct =
    timer.targetSeconds > 0
      ? Math.min(100, Math.round((elapsedSeconds / timer.targetSeconds) * 100))
      : 0;
  const completed = remainingSeconds === 0 && elapsedSeconds > 0;

  const setPreset = (minutes: number) => {
    const safeMin = Math.max(1, Math.min(600, Math.round(minutes)));
    setTimer({
      ...timer,
      targetSeconds: safeMin * 60,
      startedAtMs: null,
      accumulatedMs: 0,
      running: false,
      completedNotified: false,
    });
  };

  const handleToggleRun = () => {
    const now = Date.now();
    if (timer.running) {
      const delta = timer.startedAtMs !== null ? Math.max(0, now - timer.startedAtMs) : 0;
      setTimer({
        ...timer,
        running: false,
        startedAtMs: null,
        accumulatedMs: timer.accumulatedMs + delta,
      });
    } else if (remainingSeconds === 0) {
      setTimer({
        ...timer,
        startedAtMs: now,
        accumulatedMs: 0,
        running: true,
        completedNotified: false,
      });
      setNowMs(now);
    } else {
      setTimer({
        ...timer,
        startedAtMs: now,
        running: true,
      });
      setNowMs(now);
    }
  };

  const handleReset = () => {
    setTimer({
      ...timer,
      startedAtMs: null,
      accumulatedMs: 0,
      running: false,
      completedNotified: false,
    });
    setNowMs(Date.now());
  };

  const handleSaveFromTimer = async () => {
    const minutesToSave = Math.max(1, Math.round(elapsedSeconds / 60));
    setSaving(true);
    const res = await logMeditationSession({
      local_date: localDate,
      minutes: minutesToSave,
      technique: timer.technique,
      note: '',
    });
    setSaving(false);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    handleReset();
    onSaved(res.data);
    if (res.data.habit_synced && res.data.habit_name) {
      toast(`Meditación guardada · Hábito "${res.data.habit_name}" completado`, 'success');
    } else {
      toast('Sesión de meditación guardada', 'success');
    }
  };

  const handleManualSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    const parsed = meditationSessionSchema.safeParse({
      local_date: manualDate,
      minutes: Number.parseInt(manualMinutes, 10),
      technique: manualTechnique,
      note: manualNote,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Revisa los datos.');
      return;
    }
    setSaving(true);
    const res = await logMeditationSession(parsed.data);
    setSaving(false);
    if (!res.ok) {
      setFormError(res.error);
      return;
    }
    setSheetOpen(false);
    onSaved(res.data);
    if (res.data.habit_synced && res.data.habit_name) {
      toast(`Meditación guardada · Hábito "${res.data.habit_name}" completado`, 'success');
    } else {
      toast('Sesión de meditación guardada', 'success');
    }
  };

  const handleDelete = async (id: string) => {
    const res = await deleteMeditationSession(id);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    toast('Sesión eliminada', 'neutral');
    onSaved();
  };

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <CardHeader
          title="Temporizador de meditación"
          description="Aviso suave al finalizar (Web Audio + vibración en Android). Corre por timestamp."
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setManualDate(localDate);
                setManualMinutes('10');
                setManualTechnique(timer.technique || 'Respiración');
                setManualNote('');
                setFormError(null);
                setSheetOpen(true);
              }}
              icon={<Plus className="size-3.5" />}
            >
              Manual
            </Button>
          }
        />

        <div className="flex flex-col items-center gap-5 py-3">
          {/* Presets */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            {MEDITATION_PRESETS.map((preset) => {
              const active = timer.targetSeconds === preset * 60;
              return (
                <button
                  key={preset}
                  type="button"
                  disabled={timer.running}
                  onClick={() => setPreset(preset)}
                  className={cn(
                    'px-3.5 min-h-[38px] rounded-sm border font-mono text-[13px] cursor-pointer disabled:opacity-50',
                    active
                      ? 'border-border-strong bg-surface-2 text-text-primary'
                      : 'border-border-subtle bg-surface-1 text-text-secondary hover:text-text-primary',
                  )}
                >
                  {preset}m
                </button>
              );
            })}
            <div className="flex items-center gap-1.5">
              <Input
                aria-label="Minutos personalizados"
                type="number"
                inputMode="numeric"
                min={1}
                max={600}
                value={customMinutes}
                onChange={(e) => setCustomMinutes(e.target.value)}
                disabled={timer.running}
                className="w-[74px] font-mono text-center"
              />
              <Button
                variant="ghost"
                size="sm"
                disabled={timer.running}
                onClick={() => {
                  const val = Number.parseInt(customMinutes, 10);
                  if (Number.isFinite(val) && val >= 1 && val <= 600) {
                    setPreset(val);
                  }
                }}
              >
                Fijar
              </Button>
            </div>
          </div>

          {/* Reloj regresivo */}
          <div className="w-full max-w-[340px] flex flex-col items-center gap-3">
            <p className="font-mono text-[44px] font-semibold tracking-tight tabular-nums text-text-primary leading-none">
              {formatDurationClock(remainingSeconds)}
            </p>
            <div className="h-2 w-full rounded-full bg-surface-2 overflow-hidden">
              <div
                className="h-full rounded-full transition-[width]"
                style={{
                  width: `${progressPct}%`,
                  backgroundColor: completed ? 'var(--status-success)' : 'var(--cat-routine-icon)',
                }}
              />
            </div>
          </div>

          {/* Técnica */}
          <div className="w-full max-w-[260px]">
            <Select
              aria-label="Técnica de meditación"
              value={timer.technique}
              onChange={(e) => setTimer({ ...timer, technique: e.target.value })}
            >
              {MEDITATION_TECHNIQUES.map((tech) => (
                <option key={tech} value={tech}>
                  {tech}
                </option>
              ))}
            </Select>
          </div>

          {/* Controles */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button
              variant={timer.running ? 'secondary' : 'primary'}
              onClick={handleToggleRun}
              icon={
                timer.running ? (
                  <Pause className="size-4" strokeWidth={2} />
                ) : (
                  <Play className="size-4" strokeWidth={2} />
                )
              }
            >
              {timer.running ? 'Pausar' : elapsedSeconds > 0 && !completed ? 'Reanudar' : 'Iniciar'}
            </Button>

            {elapsedSeconds > 0 ? (
              <>
                <Button
                  variant="secondary"
                  loading={saving}
                  onClick={() => void handleSaveFromTimer()}
                  icon={<Check className="size-4" />}
                >
                  Guardar ({Math.max(1, Math.round(elapsedSeconds / 60))}m)
                </Button>
                <Button
                  variant="ghost"
                  onClick={handleReset}
                  aria-label="Reiniciar temporizador"
                  icon={<RotateCcw className="size-4" />}
                />
              </>
            ) : null}
          </div>
        </div>
      </Card>

      {/* Historial */}
      <Card>
        <CardHeader title={`Historial reciente (${recentSessions.length})`} />
        {recentSessions.length === 0 ? (
          <p className="text-[13px] text-text-secondary py-4 text-center">
            Aún no registraste sesiones de meditación.
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-border-subtle">
            {recentSessions.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-[13px] text-text-primary">
                    <span className="font-mono tabular-nums font-medium">{s.minutes} min</span>
                    {s.technique ? ` · ${s.technique}` : ''}
                  </p>
                  <p className="text-[12px] text-text-muted font-mono tabular-nums">
                    {s.local_date}
                    {s.note ? ` · ${s.note}` : ''}
                  </p>
                </div>
                <IconButton
                  label="Eliminar sesión de meditación"
                  onClick={() => void handleDelete(s.id)}
                >
                  <Trash2 className="size-3.5 text-text-muted hover:text-status-danger" />
                </IconButton>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Sheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Registrar meditación"
        description="Registra una sesión pasada o hecha fuera del temporizador."
      >
        <form onSubmit={handleManualSubmit} className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <Field id="med-date" label="Fecha">
              <Input
                id="med-date"
                type="date"
                value={manualDate}
                onChange={(e) => setManualDate(e.target.value)}
                required
              />
            </Field>
            <Field id="med-min" label="Minutos">
              <Input
                id="med-min"
                type="number"
                inputMode="numeric"
                min={1}
                max={600}
                value={manualMinutes}
                onChange={(e) => setManualMinutes(e.target.value)}
                required
              />
            </Field>
          </div>

          <Field id="med-tech" label="Técnica (opcional)">
            <Select
              id="med-tech"
              value={manualTechnique}
              onChange={(e) => setManualTechnique(e.target.value)}
            >
              <option value="">Sin especificar</option>
              {MEDITATION_TECHNIQUES.map((tech) => (
                <option key={tech} value={tech}>
                  {tech}
                </option>
              ))}
            </Select>
          </Field>

          <Field id="med-note" label="Nota (opcional)">
            <Textarea
              id="med-note"
              value={manualNote}
              onChange={(e) => setManualNote(e.target.value)}
              maxLength={2000}
              placeholder="Cómo te sentiste antes y después..."
            />
          </Field>

          {formError ? (
            <p role="alert" className="text-[12px] text-status-danger">
              {formError}
            </p>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setSheetOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              Guardar sesión
            </Button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
