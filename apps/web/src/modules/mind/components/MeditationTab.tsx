'use client';

import { useEffect, useState, useSyncExternalStore, type FormEvent } from 'react';
import { Check, Pause, Play, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import {
  MEDITATION_PRESETS,
  MEDITATION_TECHNIQUES,
  computeRemainingSeconds,
  formatDurationClock,
} from '@/modules/mind/lib/calculations';
import {
  getMeditationTimerServerSnapshot,
  getMeditationTimerSnapshot,
  setMeditationTimer,
  subscribeMeditationTimer,
} from '@/modules/mind/lib/timer-store';
import { meditationSessionSchema } from '@/modules/mind/schemas';
import {
  deleteMeditationSession,
  logMeditationSession,
  updateMeditationSession,
} from '@/modules/mind/services/mind-service';
import type { LogMeditationResult, MeditationSessionRow } from '@/modules/mind/types';
import { Button, IconButton } from '@/shared/ui/Button';
import { Card, CardHeader } from '@/shared/ui/Card';
import { Field, Input, Select, Textarea } from '@/shared/ui/Input';
import { Sheet } from '@/shared/ui/Sheet';
import { useToast } from '@/shared/ui/Toast';

function readNowMs(): number {
  return Date.now();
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
  const timer = useSyncExternalStore(
    subscribeMeditationTimer,
    getMeditationTimerSnapshot,
    getMeditationTimerServerSnapshot,
  );
  const [nowMs, setNowMs] = useState<number>(() => readNowMs());
  const [customMinutes, setCustomMinutes] = useState<string>(() =>
    String(Math.max(1, Math.round(getMeditationTimerSnapshot().targetSeconds / 60))),
  );

  const [sheetOpen, setSheetOpen] = useState(initialOpenManual);
  const [editingSession, setEditingSession] = useState<MeditationSessionRow | null>(null);
  const [manualDate, setManualDate] = useState(localDate);
  const [manualMinutes, setManualMinutes] = useState('10');
  const [manualTechnique, setManualTechnique] = useState('Respiración');
  const [manualNote, setManualNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Display tick only while running; completion chime/toast handled globally by ActiveTimersWatcher
  useEffect(() => {
    if (!timer.running) return;
    const id = window.setInterval(() => {
      setNowMs(readNowMs());
    }, 500);
    return () => window.clearInterval(id);
  }, [timer.running]);

  const remainingSeconds = computeRemainingSeconds(timer, nowMs);
  const elapsedSeconds = Math.max(0, timer.targetSeconds - remainingSeconds);
  const targetMinutes = Math.max(1, Math.round(timer.targetSeconds / 60));
  const isCustomActive = !(MEDITATION_PRESETS as readonly number[]).includes(targetMinutes);
  const progressPct =
    timer.targetSeconds > 0
      ? Math.min(100, Math.round((elapsedSeconds / timer.targetSeconds) * 100))
      : 0;
  const completed = remainingSeconds === 0 && elapsedSeconds > 0;

  const setPreset = (minutes: number) => {
    const safeMin = Math.max(1, Math.min(600, Math.round(minutes)));
    setCustomMinutes(String(safeMin));
    setMeditationTimer((prev) => ({
      ...prev,
      targetSeconds: safeMin * 60,
      startedAtMs: null,
      accumulatedMs: 0,
      running: false,
      completedNotified: false,
    }));
  };

  const handleCustomMinutesChange = (raw: string) => {
    setCustomMinutes(raw);
    if (timer.running) return;
    const parsed = Number.parseInt(raw, 10);
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 600) {
      setMeditationTimer((prev) => ({
        ...prev,
        targetSeconds: parsed * 60,
        startedAtMs: null,
        accumulatedMs: 0,
        running: false,
        completedNotified: false,
      }));
    }
  };

  const handleToggleRun = () => {
    const now = readNowMs();
    if (timer.running) {
      const delta = timer.startedAtMs !== null ? Math.max(0, now - timer.startedAtMs) : 0;
      setMeditationTimer((prev) => ({
        ...prev,
        running: false,
        startedAtMs: null,
        accumulatedMs: prev.accumulatedMs + delta,
      }));
    } else if (remainingSeconds === 0) {
      const parsed = Number.parseInt(customMinutes, 10);
      const nextTargetSec =
        Number.isFinite(parsed) && parsed >= 1 && parsed <= 600 ? parsed * 60 : timer.targetSeconds;
      setMeditationTimer((prev) => ({
        ...prev,
        targetSeconds: nextTargetSec,
        startedAtMs: now,
        accumulatedMs: 0,
        running: true,
        completedNotified: false,
      }));
      setNowMs(now);
    } else {
      const parsed = Number.parseInt(customMinutes, 10);
      const applyCustom =
        elapsedSeconds === 0 &&
        Number.isFinite(parsed) &&
        parsed >= 1 &&
        parsed <= 600 &&
        parsed * 60 !== timer.targetSeconds;
      setMeditationTimer((prev) => ({
        ...prev,
        targetSeconds: applyCustom ? parsed * 60 : prev.targetSeconds,
        startedAtMs: now,
        running: true,
      }));
      setNowMs(now);
    }
  };

  const handleReset = () => {
    setMeditationTimer((prev) => ({
      ...prev,
      startedAtMs: null,
      accumulatedMs: 0,
      running: false,
      completedNotified: false,
    }));
    setNowMs(readNowMs());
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

  const openNewManual = () => {
    setEditingSession(null);
    setManualDate(localDate);
    setManualMinutes('10');
    setManualTechnique(timer.technique || 'Respiración');
    setManualNote('');
    setFormError(null);
    setSheetOpen(true);
  };

  const openEditSession = (session: MeditationSessionRow) => {
    setEditingSession(session);
    setManualDate(session.local_date);
    setManualMinutes(String(session.minutes));
    setManualTechnique(session.technique || '');
    setManualNote(session.note || '');
    setFormError(null);
    setSheetOpen(true);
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
    if (editingSession) {
      const res = await updateMeditationSession(editingSession.id, parsed.data);
      setSaving(false);
      if (!res.ok) {
        setFormError(res.error);
        return;
      }
      setSheetOpen(false);
      setEditingSession(null);
      toast('Sesión de meditación actualizada', 'success');
      onSaved();
      return;
    }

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
    setSheetOpen(false);
    setEditingSession(null);
    toast('Sesión eliminada', 'neutral');
    onSaved();
  };

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <CardHeader
          title="Temporizador de meditación"
          description="Corre por timestamp aunque cambies de sección o bloquees la pantalla. Aviso suave al finalizar."
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={openNewManual}
              icon={<Plus className="size-3.5" />}
            >
              Manual
            </Button>
          }
        />

        <div className="flex flex-col items-center gap-5 py-3">
          {/* Presets + instant custom minutes */}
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
            <label className="flex items-center gap-1.5 text-[12px] text-text-secondary">
              <Input
                aria-label="Minutos personalizados"
                type="number"
                inputMode="numeric"
                min={1}
                max={600}
                value={customMinutes}
                onChange={(e) => handleCustomMinutesChange(e.target.value)}
                onBlur={() => {
                  const val = Number.parseInt(customMinutes, 10);
                  if (!Number.isFinite(val) || val < 1 || val > 600) {
                    setCustomMinutes(String(targetMinutes));
                  }
                }}
                disabled={timer.running}
                className={cn(
                  'w-[78px] font-mono text-center',
                  isCustomActive && 'border-border-strong bg-surface-2 text-text-primary',
                )}
              />
              <span>min</span>
            </label>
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
              onChange={(e) =>
                setMeditationTimer((prev) => ({ ...prev, technique: e.target.value }))
              }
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

      {/* Historial (clicable para ver/editar detalle) */}
      <Card>
        <CardHeader title={`Historial reciente (${recentSessions.length})`} />
        {recentSessions.length === 0 ? (
          <p className="text-[13px] text-text-secondary py-4 text-center">
            Aún no registraste sesiones de meditación.
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-border-subtle">
            {recentSessions.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-2 py-1.5">
                <button
                  type="button"
                  onClick={() => openEditSession(s)}
                  className="min-w-0 flex-1 text-left px-2 -mx-2 py-1.5 rounded-sm hover:bg-surface-2 cursor-pointer"
                >
                  <p className="text-[13px] text-text-primary">
                    <span className="font-mono tabular-nums font-medium">{s.minutes} min</span>
                    {s.technique ? ` · ${s.technique}` : ''}
                  </p>
                  <p className="text-[12px] text-text-muted font-mono tabular-nums truncate">
                    {s.local_date}
                    {s.note ? ` · ${s.note}` : ''}
                  </p>
                </button>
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
        onClose={() => {
          setSheetOpen(false);
          setEditingSession(null);
        }}
        title={editingSession ? 'Detalle de meditación' : 'Registrar meditación'}
        description={
          editingSession
            ? 'Consulta o edita los datos de la sesión.'
            : 'Registra una sesión pasada o hecha fuera del temporizador.'
        }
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

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-border-subtle">
            {editingSession ? (
              <Button
                type="button"
                variant="danger"
                size="sm"
                onClick={() => void handleDelete(editingSession.id)}
              >
                Eliminar
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setSheetOpen(false);
                  setEditingSession(null);
                }}
              >
                Cancelar
              </Button>
              <Button type="submit" variant="primary" loading={saving}>
                {editingSession ? 'Guardar cambios' : 'Guardar sesión'}
              </Button>
            </div>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
