import { getBackendClient } from '@/shared/lib/backend-client';
import { logger } from '@/shared/lib/logger';
import type {
  BookInput,
  BookNoteInput,
  JournalEntryInput,
  MeditationSessionInput,
  ReadingSessionInput,
} from '@/modules/mind/schemas';
import type {
  BookNoteFilters,
  BookNoteRow,
  BookNoteWithBook,
  BookRow,
  BookStatus,
  JournalEntryRow,
  JournalFilters,
  LogMeditationResult,
  LogReadingResult,
  MindOverviewPayload,
} from '@/modules/mind/types';

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

export async function fetchMindOverview(
  referenceDate: string,
): Promise<Result<MindOverviewPayload>> {
  const client = getBackendClient();
  const { data, error } = await client.rpc('mind_overview', {
    p_reference_date: referenceDate,
  });
  if (error || !data) {
    logger.error('mind.overview.failed', { code: error?.code });
    return { ok: false, error: 'No se pudo cargar el resumen de Mente.' };
  }
  return { ok: true, data: data as MindOverviewPayload };
}

export async function saveBook(
  input: BookInput & { localDate: string; existingPosition?: number },
): Promise<Result<BookRow>> {
  const client = getBackendClient();

  const payload = {
    title: input.title,
    author: input.author,
    total_pages: input.total_pages,
    current_page: input.total_pages !== null ? Math.min(input.current_page, input.total_pages) : input.current_page,
    status: input.status,
    reading_order: input.reading_order,
    cycle_id: input.cycle_id,
    rating: input.rating,
    notes: input.notes,
    started_on: input.status === 'reading' ? input.localDate : undefined,
    finished_on: input.status === 'finished' ? input.localDate : undefined,
  };

  if (input.id) {
    const { data, error } = await client
      .from('books')
      .update({
        title: payload.title,
        author: payload.author,
        total_pages: payload.total_pages,
        current_page: payload.current_page,
        status: payload.status,
        reading_order: payload.reading_order,
        cycle_id: payload.cycle_id,
        rating: payload.rating,
        notes: payload.notes,
        ...(payload.status === 'finished' ? { finished_on: input.localDate } : {}),
        ...(payload.status === 'reading' ? { started_on: input.localDate } : {}),
      })
      .eq('id', input.id)
      .select('*')
      .single();

    if (error || !data) {
      logger.error('mind.book.update_failed', { code: error?.code });
      return { ok: false, error: 'No se pudo actualizar el libro.' };
    }
    return { ok: true, data };
  }

  const { data, error } = await client
    .from('books')
    .insert({
      title: payload.title,
      author: payload.author,
      total_pages: payload.total_pages,
      current_page: payload.current_page,
      status: payload.status,
      position: input.existingPosition ?? Date.now(),
      reading_order: payload.reading_order,
      cycle_id: payload.cycle_id,
      rating: payload.rating,
      notes: payload.notes,
      started_on: payload.started_on ?? null,
      finished_on: payload.finished_on ?? null,
    })
    .select('*')
    .single();

  if (error || !data) {
    logger.error('mind.book.insert_failed', { code: error?.code });
    return { ok: false, error: 'No se pudo crear el libro.' };
  }
  return { ok: true, data };
}

export async function moveBookInKanban(input: {
  bookId: string;
  status: BookStatus;
  position: number;
  localDate: string;
  totalPages?: number | null;
}): Promise<Result<BookRow>> {
  const client = getBackendClient();
  const patch: {
    status: BookStatus;
    position: number;
    started_on?: string;
    finished_on?: string;
    current_page?: number;
  } = {
    status: input.status,
    position: input.position,
  };
  if (input.status === 'reading') {
    patch.started_on = input.localDate;
  } else if (input.status === 'finished') {
    patch.finished_on = input.localDate;
    if (input.totalPages !== null && input.totalPages !== undefined) {
      patch.current_page = input.totalPages;
    }
  }

  const { data, error } = await client
    .from('books')
    .update(patch)
    .eq('id', input.bookId)
    .select('*')
    .single();

  if (error || !data) {
    logger.error('mind.book.move_failed', { code: error?.code });
    return { ok: false, error: 'No se pudo mover el libro.' };
  }
  return { ok: true, data };
}

export async function updateBookReadingOrder(
  updates: Array<{ id: string; reading_order: number | null; cycle_id: string | null }>,
): Promise<Result<boolean>> {
  const client = getBackendClient();
  for (const item of updates) {
    const { error } = await client
      .from('books')
      .update({ reading_order: item.reading_order, cycle_id: item.cycle_id })
      .eq('id', item.id);
    if (error) {
      logger.error('mind.book.order_failed', { code: error.code });
      return { ok: false, error: 'No se pudo actualizar el orden de la cola.' };
    }
  }
  return { ok: true, data: true };
}

export async function archiveBook(bookId: string): Promise<Result<boolean>> {
  const client = getBackendClient();
  const { error } = await client
    .from('books')
    .update({ archived_at: new Date().toISOString() })
    .eq('id', bookId);

  if (error) {
    logger.error('mind.book.archive_failed', { code: error.code });
    return { ok: false, error: 'No se pudo archivar el libro.' };
  }
  return { ok: true, data: true };
}

export async function logReadingSession(
  input: ReadingSessionInput & { startedAt?: string },
): Promise<Result<LogReadingResult>> {
  const client = getBackendClient();
  const { data, error } = await client.rpc('log_reading_session', {
    p_book_id: input.book_id,
    p_started_at: input.startedAt ?? new Date().toISOString(),
    p_local_date: input.local_date,
    p_minutes: input.minutes,
    p_page_from: input.page_from,
    p_page_to: input.page_to,
    p_note: input.note,
    p_mark_finished: input.mark_finished,
  });

  if (error || !data) {
    logger.error('mind.reading.log_failed', { code: error?.code });
    return { ok: false, error: 'No se pudo guardar la sesión de lectura.' };
  }
  return { ok: true, data: data as LogReadingResult };
}

export async function deleteReadingSession(sessionId: string): Promise<Result<boolean>> {
  const client = getBackendClient();
  const { error } = await client.from('reading_sessions').delete().eq('id', sessionId);
  if (error) {
    logger.error('mind.reading.delete_failed', { code: error.code });
    return { ok: false, error: 'No se pudo eliminar la sesión de lectura.' };
  }
  return { ok: true, data: true };
}

export async function updateReadingSession(
  sessionId: string,
  patch: {
    local_date: string;
    minutes: number;
    page_from: number;
    page_to: number;
    note: string;
  },
): Promise<Result<boolean>> {
  const client = getBackendClient();
  const { error } = await client
    .from('reading_sessions')
    .update({
      local_date: patch.local_date,
      minutes: patch.minutes,
      page_from: patch.page_from,
      page_to: patch.page_to,
      note: patch.note,
    })
    .eq('id', sessionId);
  if (error) {
    logger.error('mind.reading.update_failed', { code: error.code });
    return { ok: false, error: 'No se pudo actualizar la sesión de lectura.' };
  }
  return { ok: true, data: true };
}

export async function listBookNotes(
  filters: BookNoteFilters = {},
): Promise<Result<BookNoteWithBook[]>> {
  const client = getBackendClient();
  const limit = filters.limit ?? 100;

  let query = client
    .from('book_notes')
    .select('*, books!inner(title, archived_at)')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (filters.bookId) {
    query = query.eq('book_id', filters.bookId);
  }
  if (filters.kind && filters.kind !== 'all') {
    query = query.eq('kind', filters.kind);
  }
  if (filters.search && filters.search.trim()) {
    const safe = filters.search.trim().replaceAll(/[%,()]/g, '');
    if (safe) {
      query = query.or(`content_md.ilike.%${safe}%,chapter.ilike.%${safe}%`);
    }
  }

  const { data, error } = await query;
  if (error || !data) {
    logger.error('mind.notes.list_failed', { code: error?.code });
    return { ok: false, error: 'No se pudieron cargar las notas.' };
  }

  const rows = (data as unknown as Array<BookNoteRow & { books: { title: string; archived_at: string | null } }>)
    .filter((row) => row.books.archived_at === null)
    .map((row) => ({
      id: row.id,
      owner_id: row.owner_id,
      book_id: row.book_id,
      chapter: row.chapter,
      page: row.page,
      kind: row.kind,
      content_md: row.content_md,
      created_at: row.created_at,
      updated_at: row.updated_at,
      book_title: row.books.title,
    }));

  return { ok: true, data: rows };
}

export async function saveBookNote(input: BookNoteInput): Promise<Result<BookNoteRow>> {
  const client = getBackendClient();

  if (input.id) {
    const { data, error } = await client
      .from('book_notes')
      .update({
        chapter: input.chapter,
        page: input.page,
        kind: input.kind,
        content_md: input.content_md,
      })
      .eq('id', input.id)
      .select('*')
      .single();

    if (error || !data) {
      logger.error('mind.note.update_failed', { code: error?.code });
      return { ok: false, error: 'No se pudo actualizar la nota.' };
    }
    return { ok: true, data };
  }

  const { data, error } = await client
    .from('book_notes')
    .insert({
      book_id: input.book_id,
      chapter: input.chapter,
      page: input.page,
      kind: input.kind,
      content_md: input.content_md,
    })
    .select('*')
    .single();

  if (error || !data) {
    logger.error('mind.note.insert_failed', { code: error?.code });
    return { ok: false, error: 'No se pudo guardar la nota.' };
  }
  return { ok: true, data };
}

export async function deleteBookNote(noteId: string): Promise<Result<boolean>> {
  const client = getBackendClient();
  const { error } = await client.from('book_notes').delete().eq('id', noteId);
  if (error) {
    logger.error('mind.note.delete_failed', { code: error.code });
    return { ok: false, error: 'No se pudo eliminar la nota.' };
  }
  return { ok: true, data: true };
}

export async function listJournalEntries(
  filters: JournalFilters = {},
): Promise<Result<JournalEntryRow[]>> {
  const client = getBackendClient();
  const limit = filters.limit ?? 40;
  const offset = filters.offset ?? 0;

  let query = client
    .from('journal_entries')
    .select('*')
    .is('archived_at', null)
    .order('local_date', { ascending: false })
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (filters.templateKind && filters.templateKind !== 'all') {
    query = query.eq('template_kind', filters.templateKind);
  }
  if (filters.tag && filters.tag.trim()) {
    query = query.contains('tags', [filters.tag.trim().toLowerCase()]);
  }
  if (filters.search && filters.search.trim()) {
    const safe = filters.search.trim().replaceAll(/[%,()]/g, '');
    if (safe) {
      query = query.or(`title.ilike.%${safe}%,content_md.ilike.%${safe}%`);
    }
  }

  const { data, error } = await query;
  if (error || !data) {
    logger.error('mind.journal.list_failed', { code: error?.code });
    return { ok: false, error: 'No se pudieron cargar las entradas del diario.' };
  }
  return { ok: true, data };
}

export async function saveJournalEntry(
  input: JournalEntryInput,
): Promise<Result<JournalEntryRow>> {
  const client = getBackendClient();

  if (input.id) {
    const { data, error } = await client
      .from('journal_entries')
      .update({
        local_date: input.local_date,
        title: input.title,
        template_kind: input.template_kind,
        content_md: input.content_md,
        mood: input.mood,
        energy: input.energy,
        tags: input.tags,
      })
      .eq('id', input.id)
      .select('*')
      .single();

    if (error || !data) {
      logger.error('mind.journal.update_failed', { code: error?.code });
      return { ok: false, error: 'No se pudo actualizar la entrada.' };
    }
    return { ok: true, data };
  }

  const { data, error } = await client
    .from('journal_entries')
    .insert({
      local_date: input.local_date,
      title: input.title,
      template_kind: input.template_kind,
      content_md: input.content_md,
      mood: input.mood,
      energy: input.energy,
      tags: input.tags,
    })
    .select('*')
    .single();

  if (error || !data) {
    logger.error('mind.journal.insert_failed', { code: error?.code });
    return { ok: false, error: 'No se pudo guardar la entrada.' };
  }
  return { ok: true, data };
}

export async function archiveJournalEntry(entryId: string): Promise<Result<boolean>> {
  const client = getBackendClient();
  const { error } = await client
    .from('journal_entries')
    .update({ archived_at: new Date().toISOString() })
    .eq('id', entryId);

  if (error) {
    logger.error('mind.journal.archive_failed', { code: error.code });
    return { ok: false, error: 'No se pudo eliminar la entrada.' };
  }
  return { ok: true, data: true };
}

export async function logMeditationSession(
  input: MeditationSessionInput & { startedAt?: string },
): Promise<Result<LogMeditationResult>> {
  const client = getBackendClient();
  const { data, error } = await client.rpc('log_meditation_session', {
    p_started_at: input.startedAt ?? new Date().toISOString(),
    p_local_date: input.local_date,
    p_minutes: input.minutes,
    p_technique: input.technique,
    p_note: input.note,
  });

  if (error || !data) {
    logger.error('mind.meditation.log_failed', { code: error?.code });
    return { ok: false, error: 'No se pudo guardar la sesión de meditación.' };
  }
  return { ok: true, data: data as LogMeditationResult };
}

export async function deleteMeditationSession(sessionId: string): Promise<Result<boolean>> {
  const client = getBackendClient();
  const { error } = await client.from('meditation_sessions').delete().eq('id', sessionId);
  if (error) {
    logger.error('mind.meditation.delete_failed', { code: error.code });
    return { ok: false, error: 'No se pudo eliminar la sesión de meditación.' };
  }
  return { ok: true, data: true };
}

export async function updateMeditationSession(
  sessionId: string,
  patch: {
    local_date: string;
    minutes: number;
    technique: string;
    note: string;
  },
): Promise<Result<boolean>> {
  const client = getBackendClient();
  const { error } = await client
    .from('meditation_sessions')
    .update({
      local_date: patch.local_date,
      minutes: patch.minutes,
      technique: patch.technique,
      note: patch.note,
    })
    .eq('id', sessionId);
  if (error) {
    logger.error('mind.meditation.update_failed', { code: error.code });
    return { ok: false, error: 'No se pudo actualizar la sesión de meditación.' };
  }
  return { ok: true, data: true };
}

export async function updateLinkedMindHabits(patch: {
  reading_habit_id: string | null;
  meditation_habit_id: string | null;
}): Promise<Result<boolean>> {
  const client = getBackendClient();
  const profileRes = await client.from('profiles').select('owner_id').single();
  if (profileRes.error || !profileRes.data) {
    logger.error('mind.habits.profile_failed', { code: profileRes.error?.code });
    return { ok: false, error: 'No se pudo cargar tu perfil para guardar el enlace.' };
  }
  const { error } = await client
    .from('profiles')
    .update(patch)
    .eq('owner_id', profileRes.data.owner_id);
  if (error) {
    logger.error('mind.habits.link_failed', { code: error.code });
    return { ok: false, error: 'No se pudo guardar el enlace de hábitos.' };
  }
  return { ok: true, data: true };
}
