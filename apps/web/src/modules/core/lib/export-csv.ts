const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let str =
    typeof value === 'object' ? JSON.stringify(value) : String(value);

  // Neutralize Excel/Sheets CSV formula injection
  if (FORMULA_PREFIX_RE.test(str)) {
    str = `'${str}`;
  }

  if (/[",\r\n]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

export function buildCsvDocument(
  headers: string[],
  rows: Array<Array<unknown>>,
): string {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  // UTF-8 BOM for clean Spanish accent handling in Excel
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export type ExportTables = Record<string, Array<Record<string, unknown>> | undefined>;

export function buildTransactionsCsv(tables: ExportTables): string {
  const accountsById = new Map<string, string>();
  for (const acc of tables.accounts ?? []) {
    if (typeof acc.id === 'string' && typeof acc.name === 'string') {
      accountsById.set(acc.id, acc.name);
    }
  }
  const categoriesById = new Map<string, string>();
  for (const cat of tables.money_categories ?? []) {
    if (typeof cat.id === 'string' && typeof cat.name === 'string') {
      categoriesById.set(cat.id, cat.name);
    }
  }

  const headers = [
    'fecha_local',
    'tipo',
    'descripcion',
    'comercio',
    'cuenta',
    'categoria',
    'monto',
    'moneda',
    'tasa_cambio',
    'monto_bob',
    'notas',
  ];

  const rows = (tables.transactions ?? [])
    .filter((tx) => !tx.archived_at)
    .map((tx) => [
      tx.local_date,
      tx.kind,
      tx.description,
      tx.merchant,
      typeof tx.account_id === 'string' ? (accountsById.get(tx.account_id) ?? '') : '',
      typeof tx.category_id === 'string' ? (categoriesById.get(tx.category_id) ?? '') : '',
      tx.amount,
      tx.currency,
      tx.exchange_rate,
      tx.amount_bob,
      tx.notes,
    ]);

  return buildCsvDocument(headers, rows);
}

export function buildWorkoutsCsv(tables: ExportTables): string {
  const headers = [
    'fecha_local',
    'titulo',
    'tipo',
    'duracion_min',
    'volumen_kg',
    'series_totales',
    'records',
    'sensacion',
    'rpe',
    'calorias',
    'origen',
    'notas',
  ];

  const rows = (tables.workout_sessions ?? [])
    .filter((w) => !w.archived_at)
    .map((w) => [
      w.local_date,
      w.title,
      w.kind,
      typeof w.duration_s === 'number' ? Math.round(w.duration_s / 60) : 0,
      w.total_volume_kg,
      w.total_sets,
      w.records_count,
      w.feeling,
      w.effort_rpe,
      w.calories,
      w.source,
      w.notes,
    ]);

  return buildCsvDocument(headers, rows);
}

export function buildHabitsAndCheckinsCsv(tables: ExportTables): string {
  const habitsById = new Map<string, { name: string; polarity: string }>();
  for (const h of tables.habits ?? []) {
    if (typeof h.id === 'string') {
      habitsById.set(h.id, {
        name: String(h.name ?? ''),
        polarity: String(h.polarity ?? ''),
      });
    }
  }

  const headers = [
    'registro',
    'fecha_local',
    'habito_o_metrica',
    'polaridad',
    'estado_o_punteo',
    'valor_o_sueno_h',
    'animo',
    'energia',
    'nota',
  ];

  const rows: Array<Array<unknown>> = [];

  for (const c of tables.daily_checkins ?? []) {
    rows.push([
      'checkin',
      c.local_date,
      'Check-in diario',
      '',
      c.score,
      c.sleep_hours,
      c.mood,
      c.energy,
      [c.wins_note, c.improve_note].filter(Boolean).join(' | '),
    ]);
  }

  for (const l of tables.habit_logs ?? []) {
    const meta = typeof l.habit_id === 'string' ? habitsById.get(l.habit_id) : undefined;
    rows.push([
      'habito',
      l.local_date,
      meta?.name ?? '',
      meta?.polarity ?? '',
      l.status,
      l.value,
      '',
      '',
      l.note,
    ]);
  }

  return buildCsvDocument(headers, rows);
}
