'use client';

import { useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import { BOOK_STATUSES, bookSchema } from '@/modules/mind/schemas';
import { BOOK_STATUS_LABELS } from '@/modules/mind/lib/calculations';
import { archiveBook, saveBook } from '@/modules/mind/services/mind-service';
import type { BookStatus, BookWithStats, CycleRow } from '@/modules/mind/types';
import { Button } from '@/shared/ui/Button';
import { Field, Input, Select, Textarea } from '@/shared/ui/Input';
import { Sheet } from '@/shared/ui/Sheet';
import { useToast } from '@/shared/ui/Toast';

export function BookSheet({
  open,
  book,
  activeCycle,
  localDate,
  onClose,
  onSaved,
}: {
  open: boolean;
  book: BookWithStats | null;
  activeCycle: CycleRow | null;
  localDate: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={book ? 'Editar libro' : 'Nuevo libro'}
      description="Agrega el libro a tu biblioteca y, si aplica, a la cola del ciclo activo."
    >
      {open ? (
        <BookFormInner
          key={book?.id ?? 'new'}
          book={book}
          activeCycle={activeCycle}
          localDate={localDate}
          onClose={onClose}
          onSaved={onSaved}
        />
      ) : null}
    </Sheet>
  );
}

function BookFormInner({
  book,
  activeCycle,
  localDate,
  onClose,
  onSaved,
}: {
  book: BookWithStats | null;
  activeCycle: CycleRow | null;
  localDate: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { toast } = useToast();
  const [title, setTitle] = useState(book?.title ?? '');
  const [author, setAuthor] = useState(book?.author ?? '');
  const [totalPages, setTotalPages] = useState(book?.total_pages ? String(book.total_pages) : '');
  const [currentPage, setCurrentPage] = useState(String(book?.current_page ?? 0));
  const [status, setStatus] = useState<BookStatus>(book?.status ?? 'to_read');
  const [inQueue, setInQueue] = useState(Boolean(book?.reading_order));
  const [readingOrder, setReadingOrder] = useState(
    book?.reading_order ? String(book.reading_order) : '1',
  );
  const [rating, setRating] = useState(book?.rating ? String(book.rating) : '');
  const [notes, setNotes] = useState(book?.notes ?? '');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [archiving, setArchiving] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const parsedTotal = totalPages.trim() ? Number.parseInt(totalPages, 10) : null;
    const parsedCurrent = currentPage.trim() ? Number.parseInt(currentPage, 10) : 0;
    const parsedOrder = inQueue ? Number.parseInt(readingOrder, 10) : null;
    const parsedRating = rating ? Number.parseInt(rating, 10) : null;

    const parsed = bookSchema.safeParse({
      id: book?.id,
      title,
      author,
      total_pages: parsedTotal,
      current_page: parsedCurrent,
      status,
      reading_order: parsedOrder,
      cycle_id: inQueue ? (book?.cycle_id ?? activeCycle?.id ?? null) : null,
      rating: parsedRating,
      notes,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Revisa los campos.');
      return;
    }

    setSaving(true);
    const res = await saveBook({
      ...parsed.data,
      localDate,
    });
    setSaving(false);

    if (!res.ok) {
      setFormError(res.error);
      return;
    }

    toast(book ? 'Libro actualizado' : 'Libro añadido', 'success');
    onSaved();
    onClose();
  };

  const handleArchive = async () => {
    if (!book) return;
    setArchiving(true);
    const res = await archiveBook(book.id);
    setArchiving(false);
    if (!res.ok) {
      setFormError(res.error);
      return;
    }
    toast('Libro archivado', 'neutral');
    onSaved();
    onClose();
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <Field id="book-title" label="Título">
        <Input
          id="book-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={200}
          placeholder="Ej. Designing Data-Intensive Applications"
          required
        />
      </Field>

      <Field id="book-author" label="Autor">
        <Input
          id="book-author"
          value={author}
          onChange={(e) => setAuthor(e.target.value)}
          maxLength={200}
          placeholder="Ej. Martin Kleppmann"
        />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field id="book-total" label="Páginas totales">
          <Input
            id="book-total"
            type="number"
            inputMode="numeric"
            min={1}
            max={20000}
            value={totalPages}
            onChange={(e) => setTotalPages(e.target.value)}
            placeholder="Opcional"
          />
        </Field>
        <Field id="book-current" label="Página actual">
          <Input
            id="book-current"
            type="number"
            inputMode="numeric"
            min={0}
            max={20000}
            value={currentPage}
            onChange={(e) => setCurrentPage(e.target.value)}
          />
        </Field>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Field id="book-status" label="Estado">
          <Select
            id="book-status"
            value={status}
            onChange={(e) => setStatus(e.target.value as BookStatus)}
          >
            {BOOK_STATUSES.map((s) => (
              <option key={s} value={s}>
                {BOOK_STATUS_LABELS[s]}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="book-rating" label="Calificación">
          <Select id="book-rating" value={rating} onChange={(e) => setRating(e.target.value)}>
            <option value="">Sin calificar</option>
            <option value="5">5 / 5</option>
            <option value="4">4 / 5</option>
            <option value="3">3 / 5</option>
            <option value="2">2 / 5</option>
            <option value="1">1 / 5</option>
          </Select>
        </Field>
      </div>

      <div className="rounded-sm border border-border-subtle bg-surface-2 p-3 flex flex-col gap-2.5">
        <label className="flex items-center gap-2.5 text-[13px] cursor-pointer">
          <input
            type="checkbox"
            checked={inQueue}
            onChange={(e) => setInQueue(e.target.checked)}
            className="size-4 accent-[var(--cat-study-icon)]"
          />
          <span>
            Incluir en cola de lectura
            {activeCycle ? ` (${activeCycle.name})` : ''}
          </span>
        </label>
        {inQueue ? (
          <Field id="book-order" label="Orden en la cola">
            <Input
              id="book-order"
              type="number"
              inputMode="numeric"
              min={1}
              max={999}
              value={readingOrder}
              onChange={(e) => setReadingOrder(e.target.value)}
            />
          </Field>
        ) : null}
      </div>

      <Field id="book-notes" label="Descripción / motivo de lectura (opcional)">
        <Textarea
          id="book-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          maxLength={10000}
          placeholder="Por qué quieres leer este libro..."
        />
      </Field>

      {formError ? (
        <p role="alert" className="text-[12px] text-status-danger">
          {formError}
        </p>
      ) : null}

      <div className="flex items-center justify-between gap-2 pt-2">
        {book ? (
          <Button
            type="button"
            variant="danger"
            size="sm"
            loading={archiving}
            onClick={() => void handleArchive()}
            icon={<Trash2 className="size-3.5" />}
          >
            Archivar
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            {book ? 'Guardar cambios' : 'Crear libro'}
          </Button>
        </div>
      </div>
    </form>
  );
}
