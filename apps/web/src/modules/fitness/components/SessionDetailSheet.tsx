'use client';

import { Copy, Edit3, Trash2, Trophy } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { formatLongLocalDate } from '@/shared/lib/date';
import {
  FEELING_LABELS,
  formatDurationSeconds,
  formatVolumeKg,
  getMuscleLabel,
  MUSCLE_LABELS,
  WORKOUT_KIND_LABELS,
} from '@/modules/fitness/lib/calculations';
import type { WorkoutSessionDetail } from '@/modules/fitness/types';
import { Button } from '@/shared/ui/Button';
import { Sheet } from '@/shared/ui/Sheet';
import { Skeleton } from '@/shared/ui/Skeleton';

export function SessionDetailSheet({
  open,
  onClose,
  detail,
  loading,
  onEdit,
  onRepeat,
  onArchive,
}: {
  open: boolean;
  onClose: () => void;
  detail: WorkoutSessionDetail | null;
  loading: boolean;
  onEdit: (detail: WorkoutSessionDetail) => void;
  onRepeat: (detail: WorkoutSessionDetail) => void;
  onArchive: (sessionId: string) => Promise<void>;
}) {
  const session = detail?.session;
  const muscleEntries = Object.entries(session?.muscle_load ?? {})
    .filter(([, pct]) => typeof pct === 'number' && pct > 0)
    .sort((a, b) => b[1] - a[1]);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      size="lg"
      title={session?.title ?? 'Detalle de sesión'}
      description={
        session
          ? `${WORKOUT_KIND_LABELS[session.kind]} · ${formatLongLocalDate(session.local_date)}`
          : undefined
      }
    >
      {loading || !detail || !session ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-sm border border-border-subtle bg-surface-2 p-2.5">
              <p className="text-[11px] text-text-muted">Duración</p>
              <p className="text-[15px] font-semibold font-mono tabular-nums text-text-primary">
                {formatDurationSeconds(session.duration_s)}
              </p>
            </div>
            <div className="rounded-sm border border-border-subtle bg-surface-2 p-2.5">
              <p className="text-[11px] text-text-muted">Volumen</p>
              <p className="text-[15px] font-semibold font-mono tabular-nums text-text-primary">
                {formatVolumeKg(Number(session.total_volume_kg))}
              </p>
            </div>
            <div className="rounded-sm border border-border-subtle bg-surface-2 p-2.5">
              <p className="text-[11px] text-text-muted">Series</p>
              <p className="text-[15px] font-semibold font-mono tabular-nums text-text-primary">
                {session.total_sets}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 text-[12px]">
            {session.feeling ? (
              <span className="rounded-xs border border-border-default bg-surface-2 px-2 py-0.5 text-text-secondary">
                Sensación: {FEELING_LABELS[session.feeling]}
              </span>
            ) : null}
            {session.effort_rpe ? (
              <span className="rounded-xs border border-border-default bg-surface-2 px-2 py-0.5 font-mono text-text-secondary">
                RPE {session.effort_rpe}/10
              </span>
            ) : null}
            {session.calories ? (
              <span className="rounded-xs border border-border-default bg-surface-2 px-2 py-0.5 font-mono text-text-secondary">
                {session.calories} kcal
              </span>
            ) : null}
            {session.records_count > 0 ? (
              <span className="rounded-xs border border-status-warning bg-status-warning-bg px-2 py-0.5 font-mono text-status-warning inline-flex items-center gap-1">
                <Trophy className="size-3" />
                {session.records_count} PR
              </span>
            ) : null}
          </div>

          {muscleEntries.length > 0 ? (
            <div className="rounded-md border border-border-subtle bg-surface-2 p-3 flex flex-col gap-2">
              <p className="text-[12px] font-medium text-text-secondary">Carga muscular</p>
              <div className="flex flex-col gap-1.5">
                {muscleEntries.map(([muscle, pct]) => (
                  <div key={muscle} className="grid grid-cols-[120px_1fr_40px] items-center gap-2 text-[12px]">
                    <span className="text-text-secondary truncate">{getMuscleLabel(muscle)}</span>
                    <div className="h-2 rounded-full bg-surface-3 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(100, Math.max(2, pct))}%`,
                          backgroundColor: 'var(--cat-fitness-icon)',
                        }}
                      />
                    </div>
                    <span className="font-mono tabular-nums text-right text-text-muted">
                      {Math.round(pct)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {detail.exercises.length > 0 ? (
            <div className="flex flex-col gap-3">
              {detail.exercises.map((ex) => (
                <div
                  key={ex.exercise_id}
                  className="rounded-md border border-border-default bg-surface-1 p-3 flex flex-col gap-2"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <h4 className="text-[14px] font-medium text-text-primary">{ex.name}</h4>
                    <span className="text-[11px] text-text-muted">
                      {MUSCLE_LABELS[ex.muscle_primary] ?? 'Otro'}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    {ex.sets.map((set) => (
                      <div
                        key={set.id}
                        className="flex items-center justify-between gap-2 text-[13px] py-1 border-b border-border-subtle last:border-0"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={cn(
                              'w-6 text-center rounded-xs border text-[11px] font-mono font-semibold',
                              set.set_type === 'failure'
                                ? 'border-status-failure-set text-status-failure-set bg-surface-2'
                                : set.set_type === 'warmup'
                                  ? 'border-status-warning text-status-warning bg-surface-2'
                                  : 'border-border-default text-text-secondary bg-surface-2',
                            )}
                          >
                            {set.set_type === 'failure'
                              ? 'F'
                              : set.set_type === 'warmup'
                                ? 'W'
                                : set.set_type === 'dropset'
                                  ? 'D'
                                  : set.set_number}
                          </span>
                          <span className="font-mono tabular-nums text-text-primary">
                            {set.weight_kg != null ? `${Number(set.weight_kg)} kg` : 'PC'} ×{' '}
                            {set.reps ?? 0}
                          </span>
                        </div>
                        {set.is_pr ? (
                          <span className="text-[11px] font-mono text-status-warning inline-flex items-center gap-1">
                            <Trophy className="size-3" /> PR
                          </span>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {session.notes ? (
            <div className="rounded-sm border border-border-subtle bg-surface-2 p-3">
              <p className="text-[12px] font-medium text-text-secondary mb-1">Notas</p>
              <p className="text-[13px] text-text-primary whitespace-pre-wrap">{session.notes}</p>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border-subtle">
            <Button
              variant="danger"
              size="sm"
              onClick={() => void onArchive(session.id)}
              icon={<Trash2 className="size-3.5" />}
            >
              Archivar
            </Button>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onRepeat(detail)}
                icon={<Copy className="size-3.5" />}
              >
                Repetir
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => onEdit(detail)}
                icon={<Edit3 className="size-3.5" />}
              >
                Editar
              </Button>
            </div>
          </div>
        </div>
      )}
    </Sheet>
  );
}
