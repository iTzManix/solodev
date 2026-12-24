'use client';

import { useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import {
  BOOK_NOTE_KIND_LABELS,
  BOOK_STATUS_LABELS,
  computeBookProgressPct,
} from '@/modules/mind/lib/calculations';
import { BOOK_NOTE_KINDS, bookNoteSchema } from '@/modules/mind/schemas';
import {
  deleteBookNote,
  deleteReadingSession,
  saveBookNote,
  updateReadingSession,
} from '@/modules/mind/services/mind-service';
import type {
  BookNoteKind,
  BookNoteWithBook,
  BookWithStats,
  ReadingSessionWithBook,
} from '@/modules/mind/types';
import { LazyMarkdownEditor } from '@/modules/mind/components/LazyMarkdownEditor';
import { SafeMarkdown } from '@/modules/mind/components/SafeMarkdown';
import { Button, IconButton } from '@/shared/ui/Button';
import { Field, Input, Select } from '@/shared/ui/Input';
import { Sheet } from '@/shared/ui/Sheet';
import { useToast } from '@/shared/ui/Toast';

export function BookDetailSheet({
  open,
  book,
  notes,
  sessions,
  onClose,
  onEditBook,
  onChanged,
}: {
  open: boolean;
  book: BookWithStats | null;
  notes: BookNoteWithBook[];
  sessions: ReadingSessionWithBook[];
  onClose: () => void;
  onEditBook: (book: BookWithStats) => void;
  onChanged: () => void;
}) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={book?.title ?? 'Detalle del libro'}
      description={
        book
          ? `${book.author ? `${book.author} · ` : ''}${BOOK_STATUS_LABELS[book.status]}`
          : undefined
      }
      size="lg"
    >
      {open && book ? (
        <BookDetailInner
          key={book.id}
          book={book}
          notes={notes.filter((n) => n.book_id === book.id)}
          sessions={sessions.filter((s) => s.book_id === book.id)}
          onEditBook={() => onEditBook(book)}
          onChanged={onChanged}
        />
      ) : null}
    </Sheet>
  );
}

function BookDetailInner({
  book,
  notes,
  sessions,
  onEditBook,
  onChanged,
}: {
  book: BookWithStats;
  notes: BookNoteWithBook[];
  sessions: ReadingSessionWithBook[];
  onEditBook: () => void;
  onChanged: () => void;
}) {
  const { toast } = useToast();
  const [noteFormOpen, setNoteFormOpen] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | undefined>(undefined);
  const [noteKind, setNoteKind] = useState<BookNoteKind>('idea');
  const [chapter, setChapter] = useState('');
  const [page, setPage] = useState('');
  const [contentMd, setContentMd] = useState('');
  const [noteError, setNoteError] = useState<string | null>(null);
  const [savingNote, setSavingNote] = useState(false);
  const [kindFilter, setKindFilter] = useState<BookNoteKind | 'all'>('all');

  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [sDate, setSDate] = useState('');
  const [sMinutes, setSMinutes] = useState('20');
  const [sFrom, setSFrom] = useState('0');
  const [sTo, setSTo] = useState('0');
  const [sNote, setSNote] = useState('');
  const [savingSession, setSavingSession] = useState(false);

  const pct = computeBookProgressPct(book.current_page, book.total_pages);
  const filteredNotes =
    kindFilter === 'all' ? notes : notes.filter((n) => n.kind === kindFilter);

  const openNewNote = () => {
    setEditingNoteId(undefined);
    setNoteKind('idea');
    setChapter('');
    setPage(book.current_page > 0 ? String(book.current_page) : '');
    setContentMd('');
    setNoteError(null);
    setNoteFormOpen(true);
  };

  const openEditNote = (note: BookNoteWithBook) => {
    setEditingNoteId(note.id);
    setNoteKind(note.kind);
    setChapter(note.chapter);
    setPage(note.page !== null ? String(note.page) : '');
    setContentMd(note.content_md);
    setNoteError(null);
    setNoteFormOpen(true);
  };

  const handleSaveNote = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setNoteError(null);
    const parsedPage = page.trim() ? Number.parseInt(page, 10) : null;
    const parsed = bookNoteSchema.safeParse({
      id: editingNoteId,
      book_id: book.id,
      chapter,
      page: parsedPage,
      kind: noteKind,
      content_md: contentMd,
    });
    if (!parsed.success) {
      setNoteError(parsed.error.issues[0]?.message ?? 'Revisa los campos de la nota.');
      return;
    }

    setSavingNote(true);
    const res = await saveBookNote(parsed.data);
    setSavingNote(false);
    if (!res.ok) {
      setNoteError(res.error);
      return;
    }
    toast(editingNoteId ? 'Nota actualizada' : 'Nota guardada', 'success');
    setNoteFormOpen(false);
    onChanged();
  };

  const handleDeleteNote = async (noteId: string) => {
    const res = await deleteBookNote(noteId);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    toast('Nota eliminada', 'neutral');
    onChanged();
  };

  const handleDeleteSession = async (sessionId: string) => {
    const res = await deleteReadingSession(sessionId);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    if (editingSessionId === sessionId) setEditingSessionId(null);
    toast('Sesión eliminada', 'neutral');
    onChanged();
  };

  const openEditSession = (session: ReadingSessionWithBook) => {
    setEditingSessionId(session.id);
    setSDate(session.local_date);
    setSMinutes(String(session.minutes));
    setSFrom(String(session.page_from));
    setSTo(String(session.page_to));
    setSNote(session.note || '');
  };

  const handleSaveSessionEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingSessionId) return;
    const min = Number.parseInt(sMinutes, 10);
    const from = Number.parseInt(sFrom, 10);
    const to = Number.parseInt(sTo, 10);
    if (!Number.isFinite(min) || min < 1 || !Number.isFinite(from) || !Number.isFinite(to) || to < from) {
      toast('Revisa minutos y rango de páginas.', 'danger');
      return;
    }
    setSavingSession(true);
    const res = await updateReadingSession(editingSessionId, {
      local_date: sDate,
      minutes: min,
      page_from: from,
      page_to: to,
      note: sNote.trim(),
    });
    setSavingSession(false);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    setEditingSessionId(null);
    toast('Sesión de lectura actualizada', 'success');
    onChanged();
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Progreso y métricas del libro */}
      <div className="rounded-sm border border-border-subtle bg-subtle p-3.5 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="grid grid-cols-3 gap-3 flex-1">
            <div>
              <p className="text-[11px] text-text-muted">Progreso</p>
              <p className="text-[14px] font-mono tabular-nums font-medium text-text-primary">
                {pct !== null ? `${pct}%` : `Pág. ${book.current_page}`}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-text-muted">Tiempo</p>
              <p className="text-[14px] font-mono tabular-nums font-medium text-text-primary">
                {book.total_minutes} min
              </p>
            </div>
            <div>
              <p className="text-[11px] text-text-muted">Ritmo</p>
              <p className="text-[14px] font-mono tabular-nums font-medium text-text-primary">
                {book.pages_per_min !== null
                  ? `${Number(book.pages_per_min).toFixed(2)} p/m`
                  : '—'}
              </p>
            </div>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={onEditBook}
            icon={<Pencil className="size-3.5" />}
          >
            Editar
          </Button>
        </div>

        {pct !== null ? (
          <div className="h-1.5 rounded-full bg-surface-2 overflow-hidden">
            <div
              className="h-full rounded-full"
              style={{
                width: `${pct}%`,
                backgroundColor:
                  book.status === 'finished' ? 'var(--status-success)' : 'var(--cat-study-icon)',
              }}
            />
          </div>
        ) : null}

        {book.notes ? <p className="text-[13px] text-text-secondary">{book.notes}</p> : null}
      </div>

      {/* Notas del libro */}
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[14px] font-semibold text-text-primary">
            Notas del libro ({notes.length})
          </h3>
          <Button
            variant="primary"
            size="sm"
            onClick={openNewNote}
            icon={<Plus className="size-3.5" />}
          >
            Nueva nota
          </Button>
        </div>

        <div className="flex gap-1.5 flex-wrap">
          {(['all', ...BOOK_NOTE_KINDS] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKindFilter(k)}
              className={cn(
                'px-2.5 h-7 rounded-xs border text-[12px] cursor-pointer',
                kindFilter === k
                  ? 'border-border-strong bg-surface-2 text-text-primary'
                  : 'border-border-subtle bg-surface-1 text-text-secondary hover:text-text-primary',
              )}
            >
              {k === 'all' ? 'Todas' : BOOK_NOTE_KIND_LABELS[k]}
            </button>
          ))}
        </div>

        {noteFormOpen ? (
          <form
            onSubmit={handleSaveNote}
            className="rounded-sm border border-border-default bg-surface-1 p-3 flex flex-col gap-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <Field id="bn-kind" label="Tipo">
                <Select
                  id="bn-kind"
                  value={noteKind}
                  onChange={(e) => setNoteKind(e.target.value as BookNoteKind)}
                >
                  {BOOK_NOTE_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {BOOK_NOTE_KIND_LABELS[k]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field id="bn-chapter" label="Capítulo">
                <Input
                  id="bn-chapter"
                  value={chapter}
                  onChange={(e) => setChapter(e.target.value)}
                  maxLength={200}
                  placeholder="Cap. 3"
                />
              </Field>
              <Field id="bn-page" label="Página">
                <Input
                  id="bn-page"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={20000}
                  value={page}
                  onChange={(e) => setPage(e.target.value)}
                  placeholder="Opcional"
                />
              </Field>
            </div>

            <LazyMarkdownEditor
              id="bn-content"
              value={contentMd}
              onChange={setContentMd}
              maxLength={10000}
              minHeightClass="min-h-[140px]"
              placeholder="Escribe la cita, idea o resumen en Markdown..."
            />

            {noteError ? (
              <p role="alert" className="text-[12px] text-status-danger">
                {noteError}
              </p>
            ) : null}

            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setNoteFormOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" variant="primary" size="sm" loading={savingNote}>
                {editingNoteId ? 'Actualizar' : 'Guardar nota'}
              </Button>
            </div>
          </form>
        ) : null}

        {filteredNotes.length === 0 ? (
          <p className="text-[13px] text-text-secondary py-4 text-center rounded-sm border border-border-subtle bg-subtle">
            Sin notas registradas todavía.
          </p>
        ) : (
          <div className="flex flex-col gap-2.5">
            {filteredNotes.map((n) => (
              <article
                key={n.id}
                className="rounded-sm border border-border-subtle bg-surface-1 p-3 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-text-muted">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="px-1.5 py-0.5 rounded-xs border"
                      style={{
                        color: 'var(--cat-study-icon)',
                        backgroundColor: 'var(--cat-study-bg)',
                        borderColor: 'var(--cat-study-border)',
                      }}
                    >
                      {BOOK_NOTE_KIND_LABELS[n.kind]}
                    </span>
                    {n.chapter ? <span className="truncate">{n.chapter}</span> : null}
                    {n.page !== null ? <span>pág. {n.page}</span> : null}
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <IconButton label="Editar nota" onClick={() => openEditNote(n)}>
                      <Pencil className="size-3.5" />
                    </IconButton>
                    <IconButton
                      label="Eliminar nota"
                      onClick={() => void handleDeleteNote(n.id)}
                    >
                      <Trash2 className="size-3.5 text-status-danger" />
                    </IconButton>
                  </div>
                </div>
                <SafeMarkdown content={n.content_md} className="text-[13px]" />
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Sesiones recientes de este libro */}
      <section className="flex flex-col gap-2 pt-2 border-t border-border-subtle">
        <h3 className="text-[14px] font-semibold text-text-primary">
          Sesiones recientes ({sessions.length})
        </h3>
        {sessions.length === 0 ? (
          <p className="text-[13px] text-text-secondary">Aún no hay sesiones para este libro.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border-subtle rounded-sm border border-border-subtle bg-surface-1">
            {sessions.map((s) => (
              <li key={s.id} className="px-3 py-2 text-[12px]">
                {editingSessionId === s.id ? (
                  <form onSubmit={handleSaveSessionEdit} className="flex flex-col gap-2.5 py-1">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <Input type="date" value={sDate} onChange={(e) => setSDate(e.target.value)} required />
                      <Input type="number" min={1} max={1440} value={sMinutes} onChange={(e) => setSMinutes(e.target.value)} placeholder="min" required />
                      <Input type="number" min={0} value={sFrom} onChange={(e) => setSFrom(e.target.value)} placeholder="desde" required />
                      <Input type="number" min={0} value={sTo} onChange={(e) => setSTo(e.target.value)} placeholder="hasta" required />
                    </div>
                    <Input value={sNote} onChange={(e) => setSNote(e.target.value)} placeholder="Nota de la sesión..." maxLength={2000} />
                    <div className="flex justify-end gap-2">
                      <Button type="button" variant="ghost" size="sm" onClick={() => setEditingSessionId(null)}>
                        Cancelar
                      </Button>
                      <Button type="submit" variant="primary" size="sm" loading={savingSession}>
                        Guardar
                      </Button>
                    </div>
                  </form>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => openEditSession(s)}
                      className="min-w-0 flex-1 text-left py-0.5 rounded-xs hover:bg-surface-2 px-1 -mx-1 cursor-pointer"
                    >
                      <p className="font-mono tabular-nums text-text-primary">
                        {s.local_date} · {s.minutes} min · pág. {s.page_from}→{s.page_to} ({s.pages_read}{' '}
                        p)
                      </p>
                      {s.note ? <p className="text-text-secondary truncate">{s.note}</p> : null}
                    </button>
                    <IconButton
                      label="Eliminar sesión"
                      onClick={() => void handleDeleteSession(s.id)}
                    >
                      <Trash2 className="size-3.5 text-text-muted hover:text-status-danger" />
                    </IconButton>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
