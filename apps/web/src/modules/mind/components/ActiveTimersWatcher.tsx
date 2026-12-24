'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { BookOpen, Brain } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import {
  computeElapsedSeconds,
  computeRemainingSeconds,
  formatDurationClock,
  playGentleChime,
} from '@/modules/mind/lib/calculations';
import {
  getMeditationTimerServerSnapshot,
  getMeditationTimerSnapshot,
  getReadingTimerServerSnapshot,
  getReadingTimerSnapshot,
  setMeditationTimer,
  subscribeMeditationTimer,
  subscribeReadingTimer,
} from '@/modules/mind/lib/timer-store';
import { useToast } from '@/shared/ui/Toast';

function readNowMs(): number {
  return Date.now();
}

export function ActiveTimersWatcher({
  compact = false,
  collapsed = false,
}: {
  compact?: boolean;
  collapsed?: boolean;
}) {
  const { toast } = useToast();
  const meditation = useSyncExternalStore(
    subscribeMeditationTimer,
    getMeditationTimerSnapshot,
    getMeditationTimerServerSnapshot,
  );
  const reading = useSyncExternalStore(
    subscribeReadingTimer,
    getReadingTimerSnapshot,
    getReadingTimerServerSnapshot,
  );

  const anyRunning = meditation.running || reading.running;
  const [nowMs, setNowMs] = useState<number>(() => 0);

  useEffect(() => {
    if (!anyRunning) return;

    const tick = () => {
      const current = readNowMs();
      setNowMs(current);

      const liveMed = getMeditationTimerSnapshot();
      if (liveMed.running && !liveMed.completedNotified) {
        const rem = computeRemainingSeconds(liveMed, current);
        if (rem === 0) {
          playGentleChime();
          if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate([120, 80, 120]);
          }
          toast('Meditación completada · Guarda tu sesión en Mente', 'success');
          setMeditationTimer((prev) => ({
            ...prev,
            running: false,
            startedAtMs: null,
            accumulatedMs: prev.targetSeconds * 1000,
            completedNotified: true,
          }));
        }
      }
    };

    const raf = window.requestAnimationFrame(tick);
    const id = window.setInterval(tick, 1000);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearInterval(id);
    };
  }, [anyRunning, toast]);

  const effectiveNow = nowMs || (anyRunning ? readNowMs() : 0);
  const medRemaining = computeRemainingSeconds(meditation, effectiveNow);
  const medElapsed = Math.max(0, meditation.targetSeconds - medRemaining);
  const showMeditation = meditation.running || (meditation.completedNotified && medElapsed > 0);
  const showReading = reading.running;

  if (!showMeditation && !showReading) return null;

  if (compact) {
    return (
      <div className="flex items-center gap-1.5">
        {showMeditation ? (
          <Link
            href="/mente?tab=meditacion"
            className="inline-flex items-center gap-1 rounded-xs border border-border-default bg-surface-2 px-2 py-1 text-[11px] font-mono tabular-nums text-text-primary"
          >
            <Brain className="size-3 shrink-0" style={{ color: 'var(--cat-routine-icon)' }} />
            <span>{meditation.running ? formatDurationClock(medRemaining) : 'Lista'}</span>
          </Link>
        ) : null}
        {showReading ? (
          <Link
            href="/mente?tab=libros"
            className="inline-flex items-center gap-1 rounded-xs border border-border-default bg-surface-2 px-2 py-1 text-[11px] font-mono tabular-nums text-text-primary"
          >
            <BookOpen className="size-3 shrink-0" style={{ color: 'var(--cat-study-icon)' }} />
            <span>{formatDurationClock(computeElapsedSeconds(reading, effectiveNow))}</span>
          </Link>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      {showMeditation ? (
        <Link
          href="/mente?tab=meditacion"
          title="Ir al temporizador de meditación"
          className={cn(
            'flex items-center gap-2 rounded-sm border border-border-default bg-surface-2 px-2.5 py-1.5 text-[12px] text-text-primary hover:border-border-strong',
            collapsed && 'justify-center px-0',
          )}
        >
          <Brain
            className="size-3.5 shrink-0"
            style={{ color: meditation.running ? 'var(--cat-routine-icon)' : 'var(--status-success)' }}
          />
          {!collapsed ? (
            <>
              <span className="flex-1 truncate">
                {meditation.running ? 'Meditando' : 'Meditación lista'}
              </span>
              <span className="font-mono tabular-nums text-[11px] text-text-secondary">
                {formatDurationClock(medRemaining)}
              </span>
            </>
          ) : null}
        </Link>
      ) : null}
      {showReading ? (
        <Link
          href="/mente?tab=libros"
          title="Ir al cronómetro de lectura"
          className={cn(
            'flex items-center gap-2 rounded-sm border border-border-default bg-surface-2 px-2.5 py-1.5 text-[12px] text-text-primary hover:border-border-strong',
            collapsed && 'justify-center px-0',
          )}
        >
          <BookOpen className="size-3.5 shrink-0" style={{ color: 'var(--cat-study-icon)' }} />
          {!collapsed ? (
            <>
              <span className="flex-1 truncate">Leyendo</span>
              <span className="font-mono tabular-nums text-[11px] text-text-secondary">
                {formatDurationClock(computeElapsedSeconds(reading, effectiveNow))}
              </span>
            </>
          ) : null}
        </Link>
      ) : null}
    </div>
  );
}
