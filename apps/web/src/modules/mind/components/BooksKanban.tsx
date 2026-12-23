'use client';

import { useMemo, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, StickyNote, Star } from 'lucide-react';
import { computeFractionalPosition } from '@/modules/planner';
import { cn } from '@/shared/lib/cn';
import { BOOK_STATUS_LABELS, computeBookProgressPct } from '@/modules/mind/lib/calculations';
import type { BookStatus, BookWithStats } from '@/modules/mind/types';
import { Select } from '@/shared/ui/Input';

const COLUMNS: BookStatus[] = ['to_read', 'reading', 'finished', 'dropped'];

function BookCardContent({
  book,
  onOpen,
  onQuickMove,
  dragHandleProps,
  showMobileMove = false,
}: {
  book: BookWithStats;
  onOpen?: () => void;
  onQuickMove?: (nextStatus: BookStatus) => void;
  dragHandleProps?: React.HTMLAttributes<HTMLButtonElement>;
  showMobileMove?: boolean;
}) {
  const pct = computeBookProgressPct(book.current_page, book.total_pages);

  return (
    <div className="rounded-sm border border-border-default bg-surface-1 hover:border-border-strong p-3 flex flex-col gap-2">
      <div className="flex items-start gap-1.5">
        {dragHandleProps ? (
          <button
            type="button"
            aria-label={`Arrastrar ${book.title}`}
            className="text-text-muted hover:text-text-primary cursor-grab active:cursor-grabbing mt-0.5 -ml-1 p-0.5 touch-none shrink-0"
            {...dragHandleProps}
          >
            <GripVertical className="size-3.5" />
          </button>
        ) : null}
        <button
          type="button"
          onClick={onOpen}
          className="flex-1 text-left min-w-0 cursor-pointer"
        >
          <p className="text-[13px] font-medium text-text-primary leading-snug line-clamp-2">
            {book.title}
          </p>
          {book.author ? (
            <p className="text-[12px] text-text-secondary truncate mt-0.5">{book.author}</p>
          ) : null}
        </button>
      </div>

      {pct !== null ? (
        <div className="flex flex-col gap-1">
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
          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-text-muted">
            <span>
              {book.current_page}/{book.total_pages} págs
            </span>
            <span>{pct}%</span>
          </div>
        </div>
      ) : (
        <p className="text-[11px] font-mono tabular-nums text-text-muted">
          Pág. {book.current_page}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2 text-[11px] text-text-muted font-mono tabular-nums">
        {book.reading_order ? (
          <span
            className="px-1.5 py-0.5 rounded-xs border"
            style={{
              color: 'var(--cat-study-icon)',
              backgroundColor: 'var(--cat-study-bg)',
              borderColor: 'var(--cat-study-border)',
            }}
          >
            Cola #{book.reading_order}
          </span>
        ) : null}
        {book.pages_per_min !== null ? <span>{Number(book.pages_per_min).toFixed(2)} p/m</span> : null}
        {book.notes_count > 0 ? (
          <span className="inline-flex items-center gap-1">
            <StickyNote className="size-3" />
            {book.notes_count}
          </span>
        ) : null}
        {book.rating ? (
          <span className="inline-flex items-center gap-0.5">
            <Star className="size-3" style={{ color: 'var(--status-warning)' }} />
            {book.rating}
          </span>
        ) : null}
      </div>

      {showMobileMove && onQuickMove ? (
        <Select
          aria-label={`Mover ${book.title} a columna`}
          value={book.status}
          onChange={(e) => onQuickMove(e.target.value as BookStatus)}
          className="text-[12px] min-h-[38px]"
        >
          {COLUMNS.map((col) => (
            <option key={col} value={col}>
              Mover a: {BOOK_STATUS_LABELS[col]}
            </option>
          ))}
        </Select>
      ) : null}
    </div>
  );
}

function SortableBookCard({
  book,
  onOpen,
}: {
  book: BookWithStats;
  onOpen: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: book.id,
  });

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.45 : 1,
      }}
    >
      <BookCardContent
        book={book}
        onOpen={onOpen}
        dragHandleProps={{ ...attributes, ...listeners }}
      />
    </div>
  );
}

function DroppableBookColumn({
  status,
  books,
  onOpenBook,
}: {
  status: BookStatus;
  books: BookWithStats[];
  onOpenBook: (book: BookWithStats) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `col:${status}` });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'flex flex-col gap-2 rounded-md border bg-subtle p-2.5 min-h-[220px] transition-colors',
        isOver ? 'border-accent-focus' : 'border-border-subtle',
      )}
    >
      <div className="flex items-center justify-between px-1 pb-1">
        <span className="text-[13px] font-medium text-text-primary">
          {BOOK_STATUS_LABELS[status]}
        </span>
        <span className="text-[12px] font-mono tabular-nums text-text-muted">{books.length}</span>
      </div>

      <SortableContext items={books.map((b) => b.id)} strategy={verticalListSortingStrategy}>
        <div className="flex flex-col gap-2">
          {books.map((book) => (
            <SortableBookCard key={book.id} book={book} onOpen={() => onOpenBook(book)} />
          ))}
        </div>
      </SortableContext>
    </div>
  );
}

export function BooksKanban({
  books,
  onOpenBook,
  onMoveBook,
}: {
  books: BookWithStats[];
  onOpenBook: (book: BookWithStats) => void;
  onMoveBook: (book: BookWithStats, status: BookStatus, position: number) => void;
}) {
  const [mobileStatus, setMobileStatus] = useState<BookStatus>('reading');
  const [activeId, setActiveId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const grouped = useMemo(() => {
    const map: Record<BookStatus, BookWithStats[]> = {
      to_read: [],
      reading: [],
      finished: [],
      dropped: [],
    };
    for (const b of books) {
      map[b.status].push(b);
    }
    for (const status of COLUMNS) {
      map[status].sort((a, b) => a.position - b.position);
    }
    return map;
  }, [books]);

  const activeBook = activeId ? books.find((b) => b.id === activeId) ?? null : null;

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(String(event.active.id));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveId(null);
    const { active, over } = event;
    if (!over) return;

    const draggedId = String(active.id);
    const overId = String(over.id);
    const dragged = books.find((b) => b.id === draggedId);
    if (!dragged) return;

    let targetStatus: BookStatus = dragged.status;
    let targetIndex = -1;

    if (overId.startsWith('col:')) {
      targetStatus = overId.replace('col:', '') as BookStatus;
      targetIndex = grouped[targetStatus].length;
    } else {
      const overBook = books.find((b) => b.id === overId);
      if (!overBook) return;
      targetStatus = overBook.status;
      targetIndex = grouped[targetStatus].findIndex((b) => b.id === overBook.id);
    }

    const colItems = grouped[targetStatus].filter((b) => b.id !== dragged.id);
    const boundedIndex = Math.max(0, Math.min(targetIndex, colItems.length));
    const prev = boundedIndex > 0 ? colItems[boundedIndex - 1]?.position ?? null : null;
    const next = boundedIndex < colItems.length ? colItems[boundedIndex]?.position ?? null : null;
    const nextPos = computeFractionalPosition(prev, next);

    if (dragged.status === targetStatus && dragged.position === nextPos) return;
    onMoveBook(dragged, targetStatus, nextPos);
  };

  const handleMobileMove = (book: BookWithStats, status: BookStatus) => {
    if (book.status === status) return;
    const colItems = grouped[status];
    const lastPos = colItems.length > 0 ? colItems[colItems.length - 1]?.position ?? null : null;
    onMoveBook(book, status, computeFractionalPosition(lastPos, null));
  };

  return (
    <div>
      {/* Vista móvil (< 768 px): pestañas por columna + selector rápido */}
      <div className="md:hidden flex flex-col gap-3">
        <div className="flex gap-1 overflow-x-auto pb-1">
          {COLUMNS.map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setMobileStatus(status)}
              className={cn(
                'shrink-0 px-3 min-h-[38px] rounded-sm border text-[13px] font-medium cursor-pointer',
                mobileStatus === status
                  ? 'border-border-strong bg-surface-2 text-text-primary'
                  : 'border-border-subtle bg-surface-1 text-text-secondary',
              )}
            >
              {BOOK_STATUS_LABELS[status]} ({grouped[status].length})
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2">
          {grouped[mobileStatus].length === 0 ? (
            <p className="text-[13px] text-text-secondary rounded-sm border border-border-subtle bg-subtle px-3 py-6 text-center">
              Sin libros en {BOOK_STATUS_LABELS[mobileStatus]}.
            </p>
          ) : (
            grouped[mobileStatus].map((book) => (
              <BookCardContent
                key={book.id}
                book={book}
                onOpen={() => onOpenBook(book)}
                showMobileMove
                onQuickMove={(next) => handleMobileMove(book, next)}
              />
            ))
          )}
        </div>
      </div>

      {/* Vista PC (≥ 768 px): 4 columnas con Drag & Drop */}
      <div className="hidden md:block">
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
            {COLUMNS.map((status) => (
              <DroppableBookColumn
                key={status}
                status={status}
                books={grouped[status]}
                onOpenBook={onOpenBook}
              />
            ))}
          </div>

          <DragOverlay>
            {activeBook ? <BookCardContent book={activeBook} /> : null}
          </DragOverlay>
        </DndContext>
      </div>
    </div>
  );
}
