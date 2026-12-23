'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { BookOpen, Pause, Play, Plus, RotateCcw, Square } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import {
  computeBookProgressPct,
  computeElapsedSeconds,
  computePagesPerMinute,
  formatDurationClock,
} from '@/modules/mind/lib/calculations';
import { readingSessionSchema } from '@/modules/mind/schemas';
import { logReadingSession } from '@/modules/mind/services/mind-service';
import type { BookWithStats, LogReadingResult, ReadingTimerState } from '@/modules/mind/types';
import { Button } from '@/shared/ui/Button';
import { Card, CardHeader } from '@/shared/ui/Card';
import { Field, Input, Select, Textarea } from '@/shared/ui/Input';
import { Sheet } from '@/shared/ui/Sheet';
import { useToast } from '@/shared/ui/Toast';

const STORAGE_KEY = 'solodev:mind:reading-timer:v1';

function getCurrentTimestamp(): number {
  return Date.now();
}

const EMPTY_TIMER: ReadingTimerState = {
  bookId: null,
  startedAtMs: null,
  accumulatedMs: 0,
  running: false,
  startPage: null,
};

function readStoredTimer(): ReadingTimerState {
  if (typeof window === 'undefined') return EMPTY_TIMER;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_TIMER;
    const parsed = JSON.parse(raw) as Partial<ReadingTimerState>;
    return {
      bookId: typeof parsed.bookId === 'string' ? parsed.bookId : null,
      startedAtMs: typeof parsed.startedAtMs === 'number' ? parsed.startedAtMs : null,
      accumulatedMs: typeof parsed.accumulatedMs === 'number' ? Math.max(0, parsed.accumulatedMs) : 0,
      running: Boolean(parsed.running),
      startPage: typeof parsed.startPage === 'number' ? parsed.startPage : null,
    };
  } catch {
    return EMPTY_TIMER;
  }
}

function writeStoredTimer(timer: ReadingTimerState): void {
  if (typeof window === 'undefined') return;
  try {
    if (!timer.running && timer.accumulatedMs === 0 && !timer.bookId) {
      window.localStorage.removeItem(STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(timer));
  } catch {
    // Ignore storage quota errors.
  }
}

export function ReadingTimerCard({
  books,
  localDate,
  initialOpenManual = false,
  onNewBook,
  onSaved,
}: {
  books: BookWithStats[];
  localDate: string;
  initialOpenManual?: boolean;
  onNewBook: () => void;
  onSaved: (result: LogReadingResult) => void;
}) {
  const { toast } = useToast();
  const [timer, setTimer] = useState<ReadingTimerState>(() => readStoredTimer());
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [selectedBookId, setSelectedBookId] = useState<string>('');

  const [sheetOpen, setSheetOpen] = useState(initialOpenManual);
  const [formBookId, setFormBookId] = useState(() => books[0]?.id ?? '');
  const [minutes, setMinutes] = useState('25');
  const [pageFrom, setPageFrom] = useState(() => String(books[0]?.current_page ?? 0));
  const [pageTo, setPageTo] = useState(() => String(books[0]?.current_page ?? 0));
  const [sessionDate, setSessionDate] = useState(localDate);
  const [note, setNote] = useState('');
  const [markFinished, setMarkFinished] = useState(false);
  const [fromTimer, setFromTimer] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const selectableBooks = useMemo(
    () => books.filter((b) => b.status !== 'dropped'),
    [books],
  );

  const defaultBook = useMemo(() => {
    const reading = books.find((b) => b.status === 'reading');
    if (reading) return reading;
    const queued = books
      .filter((b) => b.status === 'to_read')
      .sort((a, b) => (a.reading_order ?? 999) - (b.reading_order ?? 999));
    return queued[0] ?? selectableBooks[0] ?? null;
  }, [books, selectableBooks]);

  const effectiveBookId =
    timer.running && timer.bookId && books.some((b) => b.id === timer.bookId)
      ? timer.bookId
      : selectedBookId && books.some((b) => b.id === selectedBookId)
        ? selectedBookId
        : timer.bookId && books.some((b) => b.id === timer.bookId)
          ? timer.bookId
          : defaultBook?.id ?? '';

  const activeBook = books.find((b) => b.id === effectiveBookId) ?? null;

  useEffect(() => {
    writeStoredTimer(timer);
  }, [timer]);

  useEffect(() => {
    if (!timer.running) return;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [timer.running]);

  const openSaveSheet = (useTimerValues: boolean, elapsedSecOverride?: number) => {
    const targetBook = activeBook ?? defaultBook;
    if (!targetBook) {
      onNewBook();
      return;
    }
    const elapsedSec =
      elapsedSecOverride !== undefined
        ? elapsedSecOverride
        : computeElapsedSeconds(timer, getCurrentTimestamp());
    const suggestedMin = useTimerValues ? Math.max(1, Math.round(elapsedSec / 60)) : 25;
    const startP = useTimerValues && timer.startPage !== null ? timer.startPage : targetBook.current_page;

    setFromTimer(useTimerValues);
    setFormBookId(targetBook.id);
    setMinutes(String(suggestedMin));
    setPageFrom(String(startP));
    setPageTo(String(startP));
    setSessionDate(localDate);
    setNote('');
    setMarkFinished(false);
    setFormError(null);
    setSheetOpen(true);
  };

  const elapsedSeconds = computeElapsedSeconds(timer, nowMs);

  const handleStartPause = () => {
    if (!activeBook) {
      onNewBook();
      return;
    }
    const now = getCurrentTimestamp();
    if (timer.running) {
      const delta = timer.startedAtMs !== null ? Math.max(0, now - timer.startedAtMs) : 0;
      setTimer({
        ...timer,
        running: false,
        startedAtMs: null,
        accumulatedMs: timer.accumulatedMs + delta,
      });
    } else {
      setTimer({
        bookId: activeBook.id,
        startedAtMs: now,
        accumulatedMs: timer.bookId === activeBook.id ? timer.accumulatedMs : 0,
        running: true,
        startPage:
          timer.bookId === activeBook.id && timer.startPage !== null
            ? timer.startPage
            : activeBook.current_page,
      });
      setNowMs(now);
    }
  };

  const handleReset = () => {
    setTimer(EMPTY_TIMER);
    setNowMs(getCurrentTimestamp());
  };

  const handleFinishTimer = () => {
    const now = getCurrentTimestamp();
    let totalMs = timer.accumulatedMs;
    if (timer.running) {
      const delta = timer.startedAtMs !== null ? Math.max(0, now - timer.startedAtMs) : 0;
      totalMs += delta;
      setTimer({
        ...timer,
        running: false,
        startedAtMs: null,
        accumulatedMs: totalMs,
      });
    }
    setNowMs(now);
    openSaveSheet(true, Math.floor(totalMs / 1000));
  };

  const formBook = books.find((b) => b.id === formBookId) ?? null;
  const parsedPageFrom = Number.parseInt(pageFrom, 10);
  const parsedPageTo = Number.parseInt(pageTo, 10);
  const parsedMinutes = Number.parseInt(minutes, 10);
  const reachesEnd =
    formBook?.total_pages !== null &&
    formBook?.total_pages !== undefined &&
    Number.isFinite(parsedPageTo) &&
    parsedPageTo >= formBook.total_pages;

  const previewPace =
    Number.isFinite(parsedPageFrom) &&
    Number.isFinite(parsedPageTo) &&
    Number.isFinite(parsedMinutes) &&
    parsedPageTo >= parsedPageFrom
      ? computePagesPerMinute(parsedPageTo - parsedPageFrom, parsedMinutes)
      : null;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    if (
      formBook?.total_pages !== null &&
      formBook?.total_pages !== undefined &&
      parsedPageTo > formBook.total_pages
    ) {
      setFormError(`La página final no puede superar el total (${formBook.total_pages}).`);
      return;
    }

    const parsed = readingSessionSchema.safeParse({
      book_id: formBookId,
      local_date: sessionDate,
      minutes: parsedMinutes,
      page_from: parsedPageFrom,
      page_to: parsedPageTo,
      note,
      mark_finished: markFinished,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Revisa los datos de la sesión.');
      return;
    }

    setSaving(true);
    const res = await logReadingSession({
      ...parsed.data,
      startedAt:
        fromTimer && timer.startedAtMs
          ? new Date(timer.startedAtMs).toISOString()
          : new Date().toISOString(),
    });
    setSaving(false);

    if (!res.ok) {
      setFormError(res.error);
      return;
    }

    if (fromTimer) {
      setTimer(EMPTY_TIMER);
    }
    setSheetOpen(false);
    onSaved(res.data);

    if (res.data.habit_synced && res.data.habit_name) {
      toast(`Sesión guardada · Hábito "${res.data.habit_name}" completado`, 'success');
    } else if (res.data.habit_name && res.data.habit_target) {
      toast(
        `Sesión guardada · ${res.data.habit_name}: ${res.data.habit_current}/${res.data.habit_target} ${res.data.habit_unit ?? 'min'}`,
        'neutral',
      );
    } else {
      toast('Sesión de lectura guardada', 'success');
    }
  };

  if (books.length === 0) {
    return null;
  }

  const pct = activeBook
    ? computeBookProgressPct(activeBook.current_page, activeBook.total_pages)
    : null;

  return (
    <>
      <Card>
        <CardHeader
          title="Lectura activa y cronómetro"
          description="El tiempo corre por timestamp en tu dispositivo (aguanta bloqueo de pantalla sin consumir DB)."
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => openSaveSheet(false)}
              icon={<Plus className="size-3.5" />}
            >
              Manual
            </Button>
          }
        />

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 items-center">
          <div className="lg:col-span-3 flex flex-col gap-3 min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              <div className="flex items-center gap-2 shrink-0">
                <BookOpen
                  className="size-4"
                  style={{ color: 'var(--cat-study-icon)' }}
                  strokeWidth={1.75}
                />
                <span className="text-[12px] text-text-secondary">Libro:</span>
              </div>
              <Select
                aria-label="Seleccionar libro activo"
                value={effectiveBookId}
                disabled={timer.running}
                onChange={(e) => setSelectedBookId(e.target.value)}
                className="sm:max-w-[340px]"
              >
                {books.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title}
                    {b.author ? ` — ${b.author}` : ''}
                  </option>
                ))}
              </Select>
            </div>

            {activeBook ? (
              <div className="flex flex-col gap-1.5">
                {pct !== null ? (
                  <>
                    <div className="h-2 rounded-full bg-surface-2 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-[width]"
                        style={{ width: `${pct}%`, backgroundColor: 'var(--cat-study-icon)' }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[12px] font-mono tabular-nums text-text-secondary">
                      <span>
                        Página {activeBook.current_page} / {activeBook.total_pages}
                      </span>
                      <span>
                        {pct}%
                        {activeBook.pages_per_min !== null
                          ? ` · ${Number(activeBook.pages_per_min).toFixed(2)} págs/min`
                          : ''}
                      </span>
                    </div>
                  </>
                ) : (
                  <p className="text-[12px] font-mono tabular-nums text-text-secondary">
                    Página actual: {activeBook.current_page}
                    {activeBook.pages_per_min !== null
                      ? ` · ${Number(activeBook.pages_per_min).toFixed(2)} págs/min`
                      : ''}
                  </p>
                )}
              </div>
            ) : null}
          </div>

          <div className="lg:col-span-2 flex flex-col sm:flex-row lg:flex-col items-center lg:items-end gap-3 rounded-sm border border-border-subtle bg-subtle p-3.5">
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  'size-2 rounded-full',
                  timer.running ? 'bg-status-success' : 'bg-border-strong',
                )}
                aria-hidden="true"
              />
              <span className="font-mono text-[28px] font-semibold tracking-tight tabular-nums text-text-primary leading-none">
                {formatDurationClock(elapsedSeconds)}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button
                variant={timer.running ? 'secondary' : 'primary'}
                size="sm"
                onClick={handleStartPause}
                icon={
                  timer.running ? (
                    <Pause className="size-3.5" strokeWidth={2} />
                  ) : (
                    <Play className="size-3.5" strokeWidth={2} />
                  )
                }
              >
                {timer.running ? 'Pausar' : elapsedSeconds > 0 ? 'Reanudar' : 'Iniciar'}
              </Button>

              {elapsedSeconds > 0 || timer.running ? (
                <>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleFinishTimer}
                    icon={<Square className="size-3.5" strokeWidth={2} />}
                  >
                    Guardar
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleReset}
                    aria-label="Reiniciar cronómetro"
                    icon={<RotateCcw className="size-3.5" />}
                  />
                </>
              ) : null}
            </div>
          </div>
        </div>
      </Card>

      <Sheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Registrar sesión de lectura"
        description={fromTimer ? 'Datos prellenados desde tu cronómetro.' : 'Ingreso manual rápido.'}
      >
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Field id="rs-book" label="Libro">
            <Select
              id="rs-book"
              value={formBookId}
              onChange={(e) => {
                const nextId = e.target.value;
                setFormBookId(nextId);
                const nextBook = books.find((b) => b.id === nextId);
                if (nextBook) {
                  setPageFrom(String(nextBook.current_page));
                  setPageTo(String(nextBook.current_page));
                  setMarkFinished(false);
                }
              }}
            >
              {books.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title}
                </option>
              ))}
            </Select>
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field id="rs-date" label="Fecha">
              <Input
                id="rs-date"
                type="date"
                value={sessionDate}
                onChange={(e) => setSessionDate(e.target.value)}
                required
              />
            </Field>
            <Field id="rs-min" label="Minutos">
              <Input
                id="rs-min"
                type="number"
                inputMode="numeric"
                min={1}
                max={1440}
                value={minutes}
                onChange={(e) => setMinutes(e.target.value)}
                required
              />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field id="rs-from" label="Página inicial">
              <Input
                id="rs-from"
                type="number"
                inputMode="numeric"
                min={0}
                max={formBook?.total_pages ?? 20000}
                value={pageFrom}
                onChange={(e) => setPageFrom(e.target.value)}
                required
              />
            </Field>
            <Field
              id="rs-to"
              label={
                formBook?.total_pages ? `Página final (de ${formBook.total_pages})` : 'Página final'
              }
            >
              <Input
                id="rs-to"
                type="number"
                inputMode="numeric"
                min={0}
                max={formBook?.total_pages ?? 20000}
                value={pageTo}
                onChange={(e) => {
                  setPageTo(e.target.value);
                  const val = Number.parseInt(e.target.value, 10);
                  if (
                    formBook?.total_pages &&
                    Number.isFinite(val) &&
                    val >= formBook.total_pages
                  ) {
                    setMarkFinished(true);
                  }
                }}
                required
              />
            </Field>
          </div>

          {previewPace !== null && Number.isFinite(parsedPageTo - parsedPageFrom) ? (
            <p className="text-[12px] font-mono tabular-nums text-text-secondary rounded-xs border border-border-subtle bg-surface-2 px-3 py-2">
              {Math.max(0, parsedPageTo - parsedPageFrom)} páginas en {parsedMinutes || 0} min ·{' '}
              Ritmo: {previewPace.toFixed(2)} págs/min
            </p>
          ) : null}

          <label className="flex items-center gap-2.5 rounded-sm border border-border-subtle bg-surface-2 px-3 py-2.5 text-[13px] cursor-pointer">
            <input
              type="checkbox"
              checked={markFinished}
              onChange={(e) => setMarkFinished(e.target.checked)}
              className="size-4 accent-[var(--status-success)]"
            />
            <span>
              {reachesEnd
                ? 'Llegaste al final: pasar este libro a "Leídos"'
                : 'Marcar libro como "Leído"'}
            </span>
          </label>

          <Field id="rs-note" label="Nota rápida (opcional)">
            <Textarea
              id="rs-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={2000}
              placeholder="Idea clave o sensación de la sesión..."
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
    </>
  );
}
