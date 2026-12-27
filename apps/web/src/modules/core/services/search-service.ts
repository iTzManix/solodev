import { getBackendClient } from '@/shared/lib/backend-client';
import { logger } from '@/shared/lib/logger';

export type GlobalSearchKind =
  | 'task'
  | 'book'
  | 'book_note'
  | 'journal'
  | 'food'
  | 'transaction';

export type GlobalSearchItem = {
  id: string;
  kind: GlobalSearchKind;
  title: string;
  subtitle: string;
  href: string;
  colorVar: string;
};

export const GLOBAL_SEARCH_LABELS: Record<GlobalSearchKind, string> = {
  task: 'Tarea',
  book: 'Libro',
  book_note: 'Nota de libro',
  journal: 'Diario',
  food: 'Alimento',
  transaction: 'Dinero',
};

/**
 * Strips PostgREST filter delimiters so user input can never alter filter structure.
 */
export function sanitizeSearchTerm(raw: string): string {
  return raw
    .trim()
    .replaceAll(/[%,()*\\]/g, ' ')
    .replaceAll(/\s+/g, ' ')
    .slice(0, 60)
    .trim();
}

export function rankSearchResults(query: string, items: GlobalSearchItem[]): GlobalSearchItem[] {
  const q = sanitizeSearchTerm(query).toLowerCase();
  if (!q) return items;
  return [...items].sort((a, b) => {
    const aTitle = a.title.toLowerCase();
    const bTitle = b.title.toLowerCase();
    const aScore = aTitle === q ? 3 : aTitle.startsWith(q) ? 2 : aTitle.includes(q) ? 1 : 0;
    const bScore = bTitle === q ? 3 : bTitle.startsWith(q) ? 2 : bTitle.includes(q) ? 1 : 0;
    if (bScore !== aScore) return bScore - aScore;
    return aTitle.localeCompare(bTitle, 'es');
  });
}

export async function searchWorkspace(rawQuery: string): Promise<GlobalSearchItem[]> {
  const q = sanitizeSearchTerm(rawQuery);
  if (q.length < 2) return [];

  const pattern = `%${q}%`;
  const client = getBackendClient();

  try {
    const [tasksRes, booksRes, notesRes, journalRes, foodsRes, txRes] = await Promise.all([
      client
        .from('tasks')
        .select('id, title, planned_date')
        .is('archived_at', null)
        .ilike('title', pattern)
        .order('updated_at', { ascending: false })
        .limit(4),
      client
        .from('books')
        .select('id, title, author')
        .is('archived_at', null)
        .or(`title.ilike.${pattern},author.ilike.${pattern}`)
        .limit(4),
      client
        .from('book_notes')
        .select('id, content_md, chapter')
        .or(`content_md.ilike.${pattern},chapter.ilike.${pattern}`)
        .order('created_at', { ascending: false })
        .limit(4),
      client
        .from('journal_entries')
        .select('id, title, local_date')
        .is('archived_at', null)
        .or(`title.ilike.${pattern},content_md.ilike.${pattern}`)
        .order('local_date', { ascending: false })
        .limit(4),
      client
        .from('foods')
        .select('id, name, name_es, kcal_100g')
        .is('archived_at', null)
        .or(`name.ilike.${pattern},name_es.ilike.${pattern}`)
        .limit(4),
      client
        .from('transactions')
        .select('id, description, merchant, amount_bob, local_date, kind')
        .is('archived_at', null)
        .or(`description.ilike.${pattern},merchant.ilike.${pattern}`)
        .order('local_date', { ascending: false })
        .limit(4),
    ]);

    const results: GlobalSearchItem[] = [];

    for (const row of tasksRes.data ?? []) {
      results.push({
        id: `task:${row.id}`,
        kind: 'task',
        title: row.title,
        subtitle: row.planned_date ? `Planificada ${row.planned_date}` : 'Kanban',
        href: '/planner?tab=kanban',
        colorVar: '--cat-deep_work-icon',
      });
    }

    for (const row of booksRes.data ?? []) {
      results.push({
        id: `book:${row.id}`,
        kind: 'book',
        title: row.title,
        subtitle: row.author || 'Biblioteca',
        href: '/mente?tab=libros',
        colorVar: '--cat-study-icon',
      });
    }

    for (const row of notesRes.data ?? []) {
      results.push({
        id: `note:${row.id}`,
        kind: 'book_note',
        title: row.content_md.slice(0, 72),
        subtitle: row.chapter ? `Cap. ${row.chapter}` : 'Nota de libro',
        href: '/mente?tab=libros',
        colorVar: '--cat-study-icon',
      });
    }

    for (const row of journalRes.data ?? []) {
      results.push({
        id: `journal:${row.id}`,
        kind: 'journal',
        title: row.title || `Entrada ${row.local_date}`,
        subtitle: row.local_date,
        href: '/mente?tab=diario',
        colorVar: '--cat-study-icon',
      });
    }

    for (const row of foodsRes.data ?? []) {
      results.push({
        id: `food:${row.id}`,
        kind: 'food',
        title: row.name_es || row.name,
        subtitle: `${Math.round(Number(row.kcal_100g))} kcal / 100g`,
        href: '/nutricion',
        colorVar: '--cat-nutrition-icon',
      });
    }

    for (const row of txRes.data ?? []) {
      results.push({
        id: `tx:${row.id}`,
        kind: 'transaction',
        title: row.description || row.merchant || 'Movimiento',
        subtitle: `Bs ${Number(row.amount_bob).toFixed(2)} · ${row.local_date}`,
        href: '/dinero',
        colorVar: '--cat-money-icon',
      });
    }

    return rankSearchResults(q, results);
  } catch (err) {
    logger.warn('search.workspace.failed', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}
