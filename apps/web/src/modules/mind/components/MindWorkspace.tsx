'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  BookOpen,
  BookText,
  Brain,
  Link2,
  Plus,
  Search,
  StickyNote,
} from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { DEFAULT_TIMEZONE, getLocalDateString } from '@/shared/lib/date';
import { getCachedView, invalidateViewCache, setCachedView } from '@/shared/lib/view-cache';
import { BOOK_NOTE_KIND_LABELS, BOOK_STATUS_LABELS } from '@/modules/mind/lib/calculations';
import { BOOK_NOTE_KINDS } from '@/modules/mind/schemas';
import {
  fetchMindOverview,
  listBookNotes,
  moveBookInKanban,
  updateBookReadingOrder,
  updateLinkedMindHabits,
} from '@/modules/mind/services/mind-service';
import type {
  BookNoteKind,
  BookNoteWithBook,
  BookStatus,
  BookWithStats,
  MindOverviewPayload,
} from '@/modules/mind/types';
import { BookDetailSheet } from '@/modules/mind/components/BookDetailSheet';
import { BookSheet } from '@/modules/mind/components/BookSheet';
import { JournalTab } from '@/modules/mind/components/JournalTab';
import { LazyBooksKanban } from '@/modules/mind/components/LazyBooksKanban';
import { LazyMindChartsPanel } from '@/modules/mind/components/LazyMindChartsPanel';
import { MeditationTab } from '@/modules/mind/components/MeditationTab';
import { ReadingTimerCard } from '@/modules/mind/components/ReadingTimerCard';
import { SafeMarkdown } from '@/modules/mind/components/SafeMarkdown';
import { Button, IconButton } from '@/shared/ui/Button';
import { Card, CardHeader } from '@/shared/ui/Card';
import { EmptyState } from '@/shared/ui/EmptyState';
import { Field, Input, Select } from '@/shared/ui/Input';
import { Sheet } from '@/shared/ui/Sheet';
import { Skeleton } from '@/shared/ui/Skeleton';
import { useToast } from '@/shared/ui/Toast';

type MindTab = 'libros' | 'diario' | 'meditacion';

function normalizeTab(raw?: string): MindTab {
  if (raw === 'diario' || raw === 'meditacion' || raw === 'libros') return raw;
  return 'libros';
}

export function MindWorkspace({
  initialTab,
  initialAction,
}: {
  initialTab?: string;
  initialAction?: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const todayLocal = useMemo(() => getLocalDateString(new Date(), DEFAULT_TIMEZONE), []);
  const cacheKey = `mind:${todayLocal}`;
  const cached = getCachedView<MindOverviewPayload>(cacheKey);

  const urlTab = searchParams.get('tab') ?? initialTab;
  const urlAction = searchParams.get('new') ?? initialAction;

  const [tab, setTab] = useState<MindTab>(() => normalizeTab(urlTab));
  const [overview, setOverview] = useState<MindOverviewPayload | null>(() => cached ?? null);
  const [loading, setLoading] = useState(() => !cached);
  const [error, setError] = useState<string | null>(null);
  const [showCharts, setShowCharts] = useState(false);

  const [bookSheetOpen, setBookSheetOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<BookWithStats | null>(null);
  const [detailBookId, setDetailBookId] = useState<string | null>(null);
  const [habitsSheetOpen, setHabitsSheetOpen] = useState(false);
  const [linkReadingId, setLinkReadingId] = useState(
    () => cached?.linked_habits.reading_habit_id ?? '',
  );
  const [linkMeditationId, setLinkMeditationId] = useState(
    () => cached?.linked_habits.meditation_habit_id ?? '',
  );
  const [savingLinks, setSavingLinks] = useState(false);

  const [readingManualSignal, setReadingManualSignal] = useState(false);
  const [journalNewSignal, setJournalNewSignal] = useState(false);
  const [meditationManualSignal, setMeditationManualSignal] = useState(false);
  const handledUrlRef = useRef<string | null>(null);

  useEffect(() => {
    const nextTab = normalizeTab(urlTab);
    if (!urlAction && urlTab === undefined) return;
    const sig = `${urlTab ?? ''}:${urlAction ?? ''}`;
    if (handledUrlRef.current === sig) return;
    handledUrlRef.current = sig;

    const raf = window.requestAnimationFrame(() => {
      if (urlTab) setTab(nextTab);
      if (urlAction === 'book') setBookSheetOpen(true);
      else if (urlAction === 'reading') setReadingManualSignal(true);
      else if (urlAction === 'journal') setJournalNewSignal(true);
      else if (urlAction === 'meditation') setMeditationManualSignal(true);
      if (urlAction) {
        router.replace(nextTab === 'libros' ? '/mente' : `/mente?tab=${nextTab}`, { scroll: false });
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [router, urlAction, urlTab]);

  // Buscador de notas de libros
  const [notesSearch, setNotesSearch] = useState('');
  const [notesKind, setNotesKind] = useState<BookNoteKind | 'all'>('all');
  const [notesBookFilter, setNotesBookFilter] = useState('');
  const [filteredNotes, setFilteredNotes] = useState<BookNoteWithBook[] | null>(null);

  const load = useCallback(async () => {
    const refDate = getLocalDateString(new Date(), DEFAULT_TIMEZONE);
    const res = await fetchMindOverview(refDate);
    if (!res.ok) {
      if (!getCachedView<MindOverviewPayload>(`mind:${refDate}`)) {
        setError(res.error);
      }
      setLoading(false);
      return;
    }
    setCachedView(`mind:${refDate}`, res.data);
    invalidateViewCache('hoy:');
    setOverview(res.data);
    setLinkReadingId(res.data.linked_habits.reading_habit_id ?? '');
    setLinkMeditationId(res.data.linked_habits.meditation_habit_id ?? '');
    setError(null);
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    const refDate = getLocalDateString(new Date(), DEFAULT_TIMEZONE);
    void fetchMindOverview(refDate).then((res) => {
      if (!active) return;
      if (!res.ok) {
        if (!getCachedView<MindOverviewPayload>(`mind:${refDate}`)) {
          setError(res.error);
        }
      } else {
        setCachedView(`mind:${refDate}`, res.data);
        setOverview(res.data);
        setLinkReadingId(res.data.linked_habits.reading_habit_id ?? '');
        setLinkMeditationId(res.data.linked_habits.meditation_habit_id ?? '');
        setError(null);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const hasNotesFilter = Boolean(notesSearch.trim() || notesKind !== 'all' || notesBookFilter);

  useEffect(() => {
    if (!hasNotesFilter) return;
    const id = window.setTimeout(() => {
      void listBookNotes({
        search: notesSearch.trim() || undefined,
        kind: notesKind,
        bookId: notesBookFilter || undefined,
        limit: 100,
      }).then((res) => {
        if (res.ok) {
          setFilteredNotes(res.data);
        }
      });
    }, 180);
    return () => window.clearTimeout(id);
  }, [hasNotesFilter, notesSearch, notesKind, notesBookFilter]);

  const queueBooks = useMemo(() => {
    if (!overview) return [];
    return overview.books
      .filter((b) => b.reading_order !== null && b.status !== 'dropped')
      .sort((a, b) => (a.reading_order ?? 999) - (b.reading_order ?? 999));
  }, [overview]);

  const detailBook = useMemo(() => {
    if (!overview || !detailBookId) return null;
    return overview.books.find((b) => b.id === detailBookId) ?? null;
  }, [overview, detailBookId]);

  const handleMoveBook = async (book: BookWithStats, status: BookStatus, position: number) => {
    if (!overview) return;
    const prevBooks = overview.books;
    setOverview({
      ...overview,
      books: prevBooks.map((b) =>
        b.id === book.id
          ? {
              ...b,
              status,
              position,
              ...(status === 'finished' && b.total_pages !== null
                ? { current_page: b.total_pages }
                : {}),
            }
          : b,
      ),
    });

    const res = await moveBookInKanban({
      bookId: book.id,
      status,
      position,
      localDate: todayLocal,
      totalPages: book.total_pages,
    });
    if (!res.ok) {
      setOverview((curr) => (curr ? { ...curr, books: prevBooks } : curr));
      toast(res.error, 'danger');
      return;
    }
    toast(`Movido a ${BOOK_STATUS_LABELS[status]}`, 'success');
    await load();
  };

  const handleReorderQueue = async (index: number, delta: -1 | 1) => {
    if (!overview) return;
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= queueBooks.length) return;
    const swapped = [...queueBooks];
    const current = swapped[index];
    const target = swapped[targetIndex];
    if (!current || !target) return;
    swapped[index] = target;
    swapped[targetIndex] = current;

    const cycleId = overview.active_cycle?.id ?? null;
    const updates = swapped.map((book, idx) => ({
      id: book.id,
      reading_order: idx + 1,
      cycle_id: book.cycle_id ?? cycleId,
    }));

    const res = await updateBookReadingOrder(updates);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    await load();
  };

  const handleSaveHabitLinks = async () => {
    setSavingLinks(true);
    const res = await updateLinkedMindHabits({
      reading_habit_id: linkReadingId || null,
      meditation_habit_id: linkMeditationId || null,
    });
    setSavingLinks(false);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    toast('Vínculo de hábitos actualizado', 'success');
    setHabitsSheetOpen(false);
    await load();
  };

  const handleOpenNewBook = () => {
    setEditingBook(null);
    setBookSheetOpen(true);
  };

  const displayedNotes = hasNotesFilter
    ? (filteredNotes ?? overview?.recent_book_notes ?? [])
    : (overview?.recent_book_notes ?? []);

  if (loading) {
    return (
      <div className="flex flex-col gap-5">
        <Skeleton className="h-8 w-48" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Skeleton variant="card" className="h-20" />
          <Skeleton variant="card" className="h-20" />
          <Skeleton variant="card" className="h-20" />
          <Skeleton variant="card" className="h-20" />
        </div>
        <Skeleton variant="card" className="h-64" />
      </div>
    );
  }

  if (error || !overview) {
    return (
      <Card>
        <CardHeader
          title="No se pudo cargar Mente"
          description={error ?? 'Intenta recargar la página.'}
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setLoading(true);
                void load();
              }}
            >
              Reintentar
            </Button>
          }
        />
      </Card>
    );
  }

  const rs = overview.reading_summary;
  const ms = overview.meditation_summary;

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-border-subtle pb-4">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight text-text-primary">Mente</h1>
          <p className="text-[13px] text-text-secondary mt-0.5">
            Lectura, cola de 60 días, notas, diario seguro y meditación.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowCharts((v) => !v)}
            icon={<BarChart3 className="size-3.5" />}
          >
            {showCharts ? 'Ocultar gráficas' : 'Gráficas'}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setHabitsSheetOpen(true)}
            icon={<Link2 className="size-3.5" />}
          >
            Hábitos
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={handleOpenNewBook}
            icon={<Plus className="size-3.5" />}
          >
            Nuevo libro
          </Button>
        </div>
      </header>

      {/* Barra de KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-md border border-border-subtle bg-surface-1 px-3.5 py-3">
          <p className="text-[12px] text-text-secondary">Lectura hoy</p>
          <p className="text-[18px] font-semibold font-mono tabular-nums text-text-primary mt-0.5">
            {rs.today_minutes} min
          </p>
          <p className="text-[11px] font-mono tabular-nums text-text-muted">
            {rs.today_pages} págs · 7d: {rs.minutes_7d} min
          </p>
        </div>

        <div className="rounded-md border border-border-subtle bg-surface-1 px-3.5 py-3">
          <p className="text-[12px] text-text-secondary">Ritmo (30d)</p>
          <p className="text-[18px] font-semibold font-mono tabular-nums text-text-primary mt-0.5">
            {rs.avg_pages_per_min !== null
              ? `${Number(rs.avg_pages_per_min).toFixed(2)} p/m`
              : '—'}
          </p>
          <p className="text-[11px] font-mono tabular-nums text-text-muted">
            {rs.pages_30d} págs · {rs.minutes_30d} min
          </p>
        </div>

        <div className="rounded-md border border-border-subtle bg-surface-1 px-3.5 py-3">
          <p className="text-[12px] text-text-secondary">Racha lectura</p>
          <p className="text-[18px] font-semibold font-mono tabular-nums text-text-primary mt-0.5">
            {rs.current_streak} d
          </p>
          <p className="text-[11px] font-mono tabular-nums text-text-muted">
            Mejor: {rs.best_streak} d · {rs.days_read_30d}/30d
          </p>
        </div>

        <div className="rounded-md border border-border-subtle bg-surface-1 px-3.5 py-3">
          <p className="text-[12px] text-text-secondary">Meditación</p>
          <p className="text-[18px] font-semibold font-mono tabular-nums text-text-primary mt-0.5">
            {ms.week_minutes} min
          </p>
          <p className="text-[11px] font-mono tabular-nums text-text-muted">
            Hoy: {ms.today_minutes}m · Racha: {ms.current_streak} d
          </p>
        </div>
      </div>

      {/* Gráficas Recharts (lazy-loaded) */}
      {showCharts ? <LazyMindChartsPanel overview={overview} /> : null}

      {/* 3 pestañas acordadas */}
      <nav
        aria-label="Secciones de Mente"
        className="flex gap-1 border-b border-border-subtle overflow-x-auto"
      >
        {(
          [
            { id: 'libros', label: 'Libros', icon: BookOpen },
            { id: 'diario', label: 'Diario', icon: BookText },
            { id: 'meditacion', label: 'Meditación', icon: Brain },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                'inline-flex items-center gap-2 px-3.5 min-h-[42px] border-b-2 text-[13px] font-medium shrink-0 cursor-pointer transition-colors',
                active
                  ? 'border-text-primary text-text-primary'
                  : 'border-transparent text-text-secondary hover:text-text-primary',
              )}
            >
              <Icon
                className="size-4"
                strokeWidth={1.75}
                style={active ? { color: 'var(--cat-study-icon)' } : undefined}
              />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Contenido de pestaña */}
      {tab === 'libros' ? (
        <div className="flex flex-col gap-5">
          {overview.books.length === 0 ? (
            <EmptyState
              icon={
                <BookOpen
                  className="size-5"
                  style={{ color: 'var(--cat-study-icon)' }}
                  strokeWidth={1.75}
                />
              }
              title="Tu biblioteca está lista"
              description="Agrega tu primer libro para usar el cronómetro de lectura, medir páginas por minuto, organizar tu cola de 60 días y guardar notas."
              action={
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleOpenNewBook}
                  icon={<Plus className="size-3.5" />}
                >
                  Nuevo libro
                </Button>
              }
            />
          ) : (
            <>
              <ReadingTimerCard
                books={overview.books}
                localDate={todayLocal}
                initialOpenManual={readingManualSignal}
                onNewBook={handleOpenNewBook}
                onSaved={() => {
                  setReadingManualSignal(false);
                  void load();
                }}
              />

              {/* Cola ordenada del ciclo activo */}
              <Card>
                <CardHeader
                  title={
                    overview.active_cycle
                      ? `Cola de lectura · ${overview.active_cycle.name}`
                      : 'Cola de lectura'
                  }
                  description="Prioriza los libros que vas a leer en tu ciclo actual."
                  action={
                    <Button variant="ghost" size="sm" onClick={handleOpenNewBook}>
                      + Libro
                    </Button>
                  }
                />
                {queueBooks.length === 0 ? (
                  <p className="text-[13px] text-text-secondary">
                    Marca &ldquo;Incluir en cola de lectura&rdquo; al crear o editar un libro.
                  </p>
                ) : (
                  <ol className="flex flex-col divide-y divide-border-subtle">
                    {queueBooks.map((book, idx) => (
                      <li
                        key={book.id}
                        className="flex items-center justify-between gap-3 py-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => setDetailBookId(book.id)}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <span className="font-mono text-[12px] tabular-nums text-text-muted w-6 shrink-0">
                            #{idx + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="text-[13px] font-medium text-text-primary truncate">
                              {book.title}
                            </p>
                            <p className="text-[12px] text-text-secondary truncate">
                              {book.author ? `${book.author} · ` : ''}
                              {BOOK_STATUS_LABELS[book.status]}
                              {book.total_pages
                                ? ` · ${book.current_page}/${book.total_pages} págs`
                                : ''}
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center gap-0.5 shrink-0">
                          <IconButton
                            label="Subir en cola"
                            disabled={idx === 0}
                            onClick={() => void handleReorderQueue(idx, -1)}
                          >
                            <ArrowUp className="size-3.5" />
                          </IconButton>
                          <IconButton
                            label="Bajar en cola"
                            disabled={idx === queueBooks.length - 1}
                            onClick={() => void handleReorderQueue(idx, 1)}
                          >
                            <ArrowDown className="size-3.5" />
                          </IconButton>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </Card>

              {/* Kanban DnD lazy */}
              <section className="flex flex-col gap-3">
                <h2 className="text-[15px] font-semibold text-text-primary">Kanban de libros</h2>
                <LazyBooksKanban
                  books={overview.books}
                  onOpenBook={(book) => setDetailBookId(book.id)}
                  onMoveBook={(book, status, pos) => void handleMoveBook(book, status, pos)}
                />
              </section>

              {/* Sesiones recientes de lectura (clicable para abrir detalle y editar) */}
              {overview.recent_reading_sessions.length > 0 ? (
                <Card>
                  <CardHeader
                    title={`Sesiones recientes de lectura (${overview.recent_reading_sessions.length})`}
                    description="Toca una sesión para abrir el libro y editar sus datos o notas."
                  />
                  <ul className="divide-y divide-border-subtle">
                    {overview.recent_reading_sessions.slice(0, 8).map((s) => (
                      <li key={s.id}>
                        <button
                          type="button"
                          onClick={() => setDetailBookId(s.book_id)}
                          className="w-full flex items-center justify-between gap-3 py-2.5 px-2 -mx-2 rounded-sm hover:bg-surface-2 text-left cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="text-[13px] font-medium text-text-primary truncate">
                              {s.book_title}
                            </p>
                            <p className="text-[11px] font-mono tabular-nums text-text-muted truncate">
                              {s.local_date} · pág. {s.page_from}→{s.page_to}
                              {s.note ? ` · ${s.note}` : ''}
                            </p>
                          </div>
                          <span className="text-[12px] font-mono tabular-nums text-text-secondary shrink-0">
                            {s.minutes} min · {s.pages_read}p
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </Card>
              ) : null}

              {/* Buscador rápido de notas de libros */}
              <Card>
                <CardHeader
                  title={`Notas de libros (${displayedNotes.length})`}
                  description="Filtra tus citas, ideas y resúmenes entre todos tus libros."
                />

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mb-4">
                  <div className="relative">
                    <Search
                      className="size-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <Input
                      value={notesSearch}
                      onChange={(e) => setNotesSearch(e.target.value)}
                      placeholder="Buscar texto o capítulo..."
                      className="pl-8"
                    />
                  </div>
                  <Select
                    aria-label="Filtrar notas por libro"
                    value={notesBookFilter}
                    onChange={(e) => setNotesBookFilter(e.target.value)}
                  >
                    <option value="">Todos los libros</option>
                    {overview.books.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.title}
                      </option>
                    ))}
                  </Select>
                  <Select
                    aria-label="Filtrar notas por tipo"
                    value={notesKind}
                    onChange={(e) => setNotesKind(e.target.value as BookNoteKind | 'all')}
                  >
                    <option value="all">Todos los tipos</option>
                    {BOOK_NOTE_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {BOOK_NOTE_KIND_LABELS[k]}
                      </option>
                    ))}
                  </Select>
                </div>

                {displayedNotes.length === 0 ? (
                  <p className="text-[13px] text-text-secondary py-6 text-center">
                    No hay notas que coincidan. Abre un libro para añadir citas, ideas o resúmenes.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {displayedNotes.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => setDetailBookId(n.book_id)}
                        className="text-left rounded-sm border border-border-subtle bg-subtle hover:border-border-default p-3 flex flex-col gap-2 cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-text-muted">
                          <span className="inline-flex items-center gap-1.5 truncate">
                            <StickyNote
                              className="size-3 shrink-0"
                              style={{ color: 'var(--cat-study-icon)' }}
                            />
                            <span className="truncate text-text-primary font-sans font-medium">
                              {n.book_title}
                            </span>
                          </span>
                          <span className="shrink-0">
                            {BOOK_NOTE_KIND_LABELS[n.kind]}
                            {n.page !== null ? ` · p.${n.page}` : ''}
                          </span>
                        </div>
                        <div className="line-clamp-4">
                          <SafeMarkdown content={n.content_md} className="text-[13px]" />
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </Card>
            </>
          )}
        </div>
      ) : null}

      {tab === 'diario' ? (
        <JournalTab
          localDate={todayLocal}
          initialOpenNew={journalNewSignal}
          onChanged={() => {
            setJournalNewSignal(false);
            void load();
          }}
        />
      ) : null}

      {tab === 'meditacion' ? (
        <MeditationTab
          localDate={todayLocal}
          recentSessions={ms.recent_sessions}
          initialOpenManual={meditationManualSignal}
          onSaved={() => {
            setMeditationManualSignal(false);
            void load();
          }}
        />
      ) : null}

      {/* Sheets */}
      <BookSheet
        open={bookSheetOpen}
        book={editingBook}
        activeCycle={overview.active_cycle}
        localDate={todayLocal}
        onClose={() => setBookSheetOpen(false)}
        onSaved={() => void load()}
      />

      <BookDetailSheet
        open={Boolean(detailBook)}
        book={detailBook}
        notes={overview.recent_book_notes}
        sessions={overview.recent_reading_sessions}
        onClose={() => setDetailBookId(null)}
        onEditBook={(book) => {
          setDetailBookId(null);
          setEditingBook(book);
          setBookSheetOpen(true);
        }}
        onChanged={() => void load()}
      />

      <Sheet
        open={habitsSheetOpen}
        onClose={() => setHabitsSheetOpen(false)}
        title="Vincular hábitos de Planner"
        description="Opcional: al registrar lectura o meditación se marcará el hábito elegido si alcanza su meta diaria."
      >
        <div className="flex flex-col gap-4">
          <Field id="link-reading" label="Hábito de lectura">
            <Select
              id="link-reading"
              value={linkReadingId}
              onChange={(e) => setLinkReadingId(e.target.value)}
            >
              <option value="">Sin vincular</option>
              {overview.available_build_habits.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name} ({h.kind === 'check' ? 'Check' : `${h.target_value} ${h.unit}`})
                </option>
              ))}
            </Select>
          </Field>

          <Field id="link-meditation" label="Hábito de meditación">
            <Select
              id="link-meditation"
              value={linkMeditationId}
              onChange={(e) => setLinkMeditationId(e.target.value)}
            >
              <option value="">Sin vincular</option>
              {overview.available_build_habits.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name} ({h.kind === 'check' ? 'Check' : `${h.target_value} ${h.unit}`})
                </option>
              ))}
            </Select>
          </Field>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setHabitsSheetOpen(false)}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              loading={savingLinks}
              onClick={() => void handleSaveHabitLinks()}
            >
              Guardar vínculo
            </Button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
