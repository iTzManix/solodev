import ExcelJS from 'exceljs';
import type {
  ImportedCycleGoal,
  ImportedHabit,
  ImportedScheduleBlock,
  ScheduleImportPreview,
} from '@/modules/planner/types';
import { minutesToTime, timeToMinutes } from '@/shared/lib/date';

const MAX_IMPORT_ROWS = 1000;

const KNOWN_FILL_TO_CATEGORY: Record<string, string> = {
  FFDBEAFD: 'deep_work',
  DBEAFD: 'deep_work',
  FFD1F9E4: 'fitness',
  D1F9E4: 'fitness',
  FFFDF3C6: 'nutrition',
  FDF3C6: 'nutrition',
  FFCFF9FD: 'routine',
  CFF9FD: 'routine',
  FFECE9FD: 'study',
  ECE9FD: 'study',
  FFFFE3E6: 'leisure',
  FFE3E6: 'leisure',
  FFE1E8EF: 'sleep',
  E1E8EF: 'sleep',
};

const WEEKDAY_HEADER_MAP: Record<string, number> = {
  lunes: 1,
  lun: 1,
  monday: 1,
  mon: 1,
  martes: 2,
  mar: 2,
  tuesday: 2,
  tue: 2,
  miercoles: 3,
  mie: 3,
  wednesday: 3,
  wed: 3,
  jueves: 4,
  jue: 4,
  thursday: 4,
  thu: 4,
  viernes: 5,
  vie: 5,
  friday: 5,
  fri: 5,
  sabado: 6,
  sab: 6,
  saturday: 6,
  sat: 6,
  domingo: 7,
  dom: 7,
  sunday: 7,
  sun: 7,
};

const KEY_CATEGORY_SLUGS = new Set(['deep_work', 'fitness', 'study']);

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function cleanLabel(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function inferCategoryFromText(text: string): string {
  const n = normalizeText(text);
  if (/(sueno|dormir|descanso nocturno)/.test(n)) return 'sleep';
  if (/(gym|entrenamiento|calistenia|baile|cardio|hiit|caminata|mma|movilidad|cuerda)/.test(n)) {
    return 'fitness';
  }
  if (/(desayuno|almuerzo|cena|comida|anti-masas|meal-prep|agua|fruta|proteic)/.test(n)) {
    return 'nutrition';
  }
  if (/(deep work|startup|empleo|algoritmos|neetcode|django|\bgo\b|shell|linux|cv)/.test(n)) {
    return 'deep_work';
  }
  if (/(ingles|lectura|estudio|economia|negocios|yc startup|libro|diario)/.test(n)) {
    return 'study';
  }
  if (/(despertar|ducha|skincare|higiene|alistar|lavar|ordenar|pausa activa|trayecto|salida|regreso|compras)/.test(n)) {
    return 'routine';
  }
  if (/(finanzas|gastos|presupuesto|dinero|bob|usd|48 h)/.test(n)) {
    return 'money';
  }
  if (/(familia|social|amigos|videojuegos|musica|ocio|tiempo libre|sobremesa|descanso|revision semanal)/.test(n)) {
    return 'leisure';
  }
  return 'routine';
}

function inferCategoryFromLegendLabel(label: string): string {
  const n = normalizeText(label);
  if (n.includes('sueno')) return 'sleep';
  if (n.includes('rutina') || n.includes('higiene')) return 'routine';
  if (n.includes('ejercicio') || n.includes('gym') || n.includes('baile')) return 'fitness';
  if (n.includes('alimentacion') || n.includes('nutricion')) return 'nutrition';
  if (n.includes('deep work') || n.includes('startup') || n.includes('empleo')) return 'deep_work';
  if (n.includes('estudio') || n.includes('ingles') || n.includes('lectura')) return 'study';
  if (n.includes('finanza') || n.includes('dinero')) return 'money';
  if (n.includes('ocio') || n.includes('social') || n.includes('hogar')) return 'leisure';
  return inferCategoryFromText(label);
}

function extractCellString(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return cleanLabel(value);
  if (typeof value === 'number') return String(value);
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (value instanceof Date) {
    const h = value.getUTCHours().toString().padStart(2, '0');
    const m = value.getUTCMinutes().toString().padStart(2, '0');
    return `${h}:${m}`;
  }
  if (typeof value === 'object') {
    if ('richText' in value && Array.isArray(value.richText)) {
      return cleanLabel(value.richText.map((part) => part.text).join(''));
    }
    if ('result' in value && value.result !== undefined && value.result !== null) {
      return extractCellString(value.result as ExcelJS.CellValue);
    }
    if ('text' in value && typeof value.text === 'string') {
      return cleanLabel(value.text);
    }
  }
  return '';
}

function extractTimeCellMinutes(value: ExcelJS.CellValue): number | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) {
    return value.getUTCHours() * 60 + value.getUTCMinutes();
  }
  if (typeof value === 'number' && value >= 0 && value < 1) {
    const totalMinutes = Math.round(value * 1440);
    return totalMinutes >= 1440 ? 0 : totalMinutes;
  }
  const str = extractCellString(value);
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(str);
  if (!match || !match[1] || !match[2]) return null;
  const h = Number.parseInt(match[1], 10);
  const m = Number.parseInt(match[2], 10);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

function extractFillArgb(cell: ExcelJS.Cell): string | null {
  const fill = cell.fill;
  if (!fill || fill.type !== 'pattern' || fill.pattern === 'none') return null;
  const argb = fill.fgColor?.argb?.toUpperCase();
  if (!argb || argb === 'FFFFFFFF' || argb === '00000000') return null;
  return argb;
}

function parseHabitLine(raw: string, forcedAvoid: boolean): ImportedHabit {
  const cleaned = cleanLabel(raw.replace(/^\d+[\.\)]\s*/, ''));
  const normalized = normalizeText(cleaned);
  const startsWithPositiveCount = /^[1-9]\d*\s+/.test(cleaned);
  const isAvoid =
    forcedAvoid ||
    /^0\s+/.test(cleaned) ||
    (!startsWithPositiveCount &&
      /(fuera de cama|shorts|tiktok|porn|comida rapida|gastos impulsivos|masas en)/.test(normalized));

  let kind: ImportedHabit['kind'] = 'check';
  let targetValue = 1;
  let unit = '';

  const rangeLiters = /(\d+(?:[.,]\d+)?)\s*-\s*(\d+(?:[.,]\d+)?)\s*l\b/i.exec(cleaned);
  const durationMin = /(\d+)\s*(?:min|m)\b/i.exec(cleaned);
  const mealsCount = /(\d+)\s*comidas?\b/i.exec(cleaned);

  if (rangeLiters && rangeLiters[1] && rangeLiters[2]) {
    kind = 'count';
    const lo = Number.parseFloat(rangeLiters[1].replace(',', '.'));
    const hi = Number.parseFloat(rangeLiters[2].replace(',', '.'));
    targetValue = Math.round(((lo + hi) / 2) * 10) / 10;
    unit = 'L';
  } else if (durationMin && durationMin[1] && !isAvoid && !/\bregistro\b/i.test(cleaned)) {
    kind = 'duration';
    targetValue = Number.parseInt(durationMin[1], 10);
    unit = 'min';
  } else if (mealsCount && mealsCount[1] && !isAvoid) {
    kind = 'count';
    targetValue = Number.parseInt(mealsCount[1], 10);
    unit = 'comidas';
  }

  const categorySlug =
    isAvoid && /(gastos|impulsivos)/.test(normalized)
      ? 'money'
      : inferCategoryFromText(cleaned);

  return {
    name: cleaned.slice(0, 140),
    polarity: isAvoid ? 'avoid' : 'build',
    kind,
    target_value: targetValue > 0 ? targetValue : 1,
    unit,
    category_slug: categorySlug,
    points_weight: isAvoid ? 4 : 3,
  };
}

type DaySlot = {
  startMin: number;
  endMin: number;
  title: string;
  categorySlug: string;
};

function mergeSlotsForWeekday(slots: DaySlot[], weekday: number): ImportedScheduleBlock[] {
  if (slots.length === 0) return [];
  const merged: Array<{
    title: string;
    categorySlug: string;
    startMin: number;
    endMin: number;
  }> = [];

  for (const slot of slots) {
    const prev = merged[merged.length - 1];
    if (
      prev &&
      prev.title === slot.title &&
      prev.categorySlug === slot.categorySlug &&
      prev.endMin === slot.startMin
    ) {
      prev.endMin = slot.endMin;
    } else {
      merged.push({
        title: slot.title,
        categorySlug: slot.categorySlug,
        startMin: slot.startMin,
        endMin: slot.endMin,
      });
    }
  }

  return merged.map((item) => {
    const crossesMidnight = item.endMin > 1440;
    const normalizedEnd = crossesMidnight ? item.endMin % 1440 : item.endMin;
    const startTime = minutesToTime(item.startMin % 1440);
    const endTime = normalizedEnd === 1440 ? '23:59' : minutesToTime(normalizedEnd);
    return {
      title: item.title.slice(0, 200),
      category_slug: item.categorySlug,
      weekdays: [weekday],
      start_time: startTime,
      end_time: endTime,
      crosses_midnight: crossesMidnight || endTime <= startTime,
      is_key_block: KEY_CATEGORY_SLUGS.has(item.categorySlug),
    };
  });
}

function consolidateMultiWeekdayBlocks(blocks: ImportedScheduleBlock[]): ImportedScheduleBlock[] {
  const bySignature = new Map<string, ImportedScheduleBlock>();
  for (const block of blocks) {
    const sig = `${block.title}|${block.category_slug}|${block.start_time}|${block.end_time}|${block.crosses_midnight}`;
    const existing = bySignature.get(sig);
    if (existing) {
      const mergedDays = Array.from(new Set([...existing.weekdays, ...block.weekdays])).sort(
        (a, b) => a - b,
      );
      existing.weekdays = mergedDays;
    } else {
      bySignature.set(sig, { ...block, weekdays: [...block.weekdays] });
    }
  }
  return Array.from(bySignature.values()).sort((a, b) => {
    const minA = a.weekdays[0] ?? 8;
    const minB = b.weekdays[0] ?? 8;
    if (minA !== minB) return minA - minB;
    return a.start_time.localeCompare(b.start_time);
  });
}

function parseSlotStepMinutes(times: number[]): number {
  const diffs: number[] = [];
  for (let i = 1; i < times.length; i += 1) {
    const prev = times[i - 1];
    const curr = times[i];
    if (prev === undefined || curr === undefined) continue;
    const diff = curr - prev;
    if (diff > 0 && diff <= 180) diffs.push(diff);
  }
  if (diffs.length === 0) return 30;
  diffs.sort((a, b) => a - b);
  return diffs[Math.floor(diffs.length / 2)] ?? 30;
}

function dedupeHabits(habits: ImportedHabit[]): ImportedHabit[] {
  const seen = new Set<string>();
  const out: ImportedHabit[] = [];
  for (const habit of habits) {
    const key = `${habit.polarity}:${normalizeText(habit.name)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(habit);
  }
  return out;
}

function parseColumnJSections(lines: string[]): {
  build_habits: ImportedHabit[];
  avoid_habits: ImportedHabit[];
  cycle_goals: ImportedCycleGoal[];
  reading_queue: string[];
} {
  const buildHabits: ImportedHabit[] = [];
  const avoidHabits: ImportedHabit[] = [];
  const cycleGoals: ImportedCycleGoal[] = [];
  const readingQueue: string[] = [];

  type ColJSection = 'none' | 'daily_habits' | 'top3' | 'reading' | 'avoid';
  let currentSection: ColJSection = 'none';

  for (const raw of lines) {
    const text = cleanLabel(raw);
    if (!text) continue;
    const norm = normalizeText(text);

    if (norm.includes('habitos diarios')) {
      currentSection = 'daily_habits';
      continue;
    }
    if (norm.includes('top 3 profesional')) {
      currentSection = 'top3';
      continue;
    }
    if (norm.includes('orden de lectura')) {
      currentSection = 'reading';
      continue;
    }
    if (norm.includes('habitos a eliminar')) {
      currentSection = 'avoid';
      continue;
    }

    if (currentSection === 'daily_habits') {
      const parsedHabit = parseHabitLine(text, false);
      if (parsedHabit.polarity === 'avoid') avoidHabits.push(parsedHabit);
      else buildHabits.push(parsedHabit);
    } else if (currentSection === 'avoid') {
      avoidHabits.push(parseHabitLine(text, true));
    } else if (currentSection === 'top3') {
      const numMatch = /^(\d+)[\.\)]\s*(.+)$/.exec(text);
      const priority = numMatch?.[1]
        ? Math.min(3, Math.max(1, Number.parseInt(numMatch[1], 10)))
        : cycleGoals.length + 1;
      const title = cleanLabel(numMatch?.[2] ?? text).slice(0, 200);
      if (priority <= 3 && title) {
        cycleGoals.push({
          title,
          priority,
          category_slug: inferCategoryFromText(title),
        });
      }
    } else if (currentSection === 'reading') {
      const title = cleanLabel(text.replace(/^\d+[\.\)]\s*/, '')).slice(0, 200);
      if (title) readingQueue.push(title);
    }
  }

  return {
    build_habits: dedupeHabits(buildHabits),
    avoid_habits: dedupeHabits(avoidHabits),
    cycle_goals: cycleGoals.sort((a, b) => a.priority - b.priority).slice(0, 3),
    reading_queue: readingQueue,
  };
}

export async function parseXlsxSchedule(
  buffer: Buffer,
  filename: string,
): Promise<ScheduleImportPreview> {
  const workbook = new ExcelJS.Workbook();
  const arrayBuffer = buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength,
  ) as ArrayBuffer;
  await workbook.xlsx.load(arrayBuffer);

  const sheet = workbook.worksheets[0];
  if (!sheet) {
    throw new Error('El archivo Excel no contiene hojas.');
  }

  const warnings: string[] = [];
  const rowCount = Math.min(sheet.rowCount, MAX_IMPORT_ROWS);

  // 1. Build fill-color map from default known fills + optional legend in columns L:M
  const colorToCategory = new Map<string, string>(Object.entries(KNOWN_FILL_TO_CATEGORY));
  for (let r = 2; r <= Math.min(rowCount, 30); r += 1) {
    const colorCell = sheet.getCell(r, 12); // L
    const labelCell = sheet.getCell(r, 13); // M
    const label = extractCellString(labelCell.value);
    const argb = extractFillArgb(colorCell);
    if (argb && label && normalizeText(label) !== 'categoria / bloque') {
      colorToCategory.set(argb, inferCategoryFromLegendLabel(label));
    }
  }

  // 2. Detect weekday columns in row 1
  const weekdayCols: Array<{ col: number; weekday: number }> = [];
  for (let c = 2; c <= Math.min(sheet.columnCount, 12); c += 1) {
    const header = normalizeText(extractCellString(sheet.getCell(1, c).value));
    const wd = WEEKDAY_HEADER_MAP[header];
    if (wd) weekdayCols.push({ col: c, weekday: wd });
  }

  if (weekdayCols.length === 0) {
    throw new Error('No se encontraron columnas de días (Lunes..Domingo) en la fila 1.');
  }

  // 3. Read time rows (column A) handling midnight rollover (e.g. 23:30 -> 00:00 becomes 1440)
  const rawTimeEntries: Array<{ row: number; minute: number }> = [];
  let prevMinute = -1;
  let dayOffset = 0;

  for (let r = 2; r <= rowCount; r += 1) {
    const parsedMin = extractTimeCellMinutes(sheet.getCell(r, 1).value);
    if (parsedMin === null) continue;
    let adjusted = parsedMin + dayOffset;
    if (prevMinute !== -1 && adjusted < prevMinute) {
      dayOffset += 1440;
      adjusted = parsedMin + dayOffset;
    }
    rawTimeEntries.push({ row: r, minute: adjusted });
    prevMinute = adjusted;
  }

  if (rawTimeEntries.length === 0) {
    throw new Error('No se encontraron horas válidas en la columna A.');
  }

  const defaultStep = parseSlotStepMinutes(rawTimeEntries.map((e) => e.minute));

  const perDayRawBlocks: ImportedScheduleBlock[] = [];
  for (const { col, weekday } of weekdayCols) {
    const slots: DaySlot[] = [];
    for (let i = 0; i < rawTimeEntries.length; i += 1) {
      const entry = rawTimeEntries[i];
      if (!entry) continue;
      const nextEntry = rawTimeEntries[i + 1];
      const cell = sheet.getCell(entry.row, col);
      const title = extractCellString(cell.value);
      if (!title) continue;

      const endMin =
        nextEntry && nextEntry.minute > entry.minute
          ? nextEntry.minute
          : entry.minute + defaultStep;

      const argb = extractFillArgb(cell);
      const categorySlug = (argb ? colorToCategory.get(argb) : undefined) ?? inferCategoryFromText(title);

      slots.push({
        startMin: entry.minute,
        endMin,
        title,
        categorySlug,
      });
    }
    perDayRawBlocks.push(...mergeSlotsForWeekday(slots, weekday));
  }

  const blocks = consolidateMultiWeekdayBlocks(perDayRawBlocks);

  // 4. Parse optional Column J sections (Hábitos diarios, Top 3 Profesional, Orden de Lectura, Hábitos a Eliminar)
  const colJLines: string[] = [];
  for (let r = 1; r <= rowCount; r += 1) {
    colJLines.push(extractCellString(sheet.getCell(r, 10).value)); // Column J
  }
  const colJ = parseColumnJSections(colJLines);

  if (sheet.rowCount > MAX_IMPORT_ROWS) {
    warnings.push(`El archivo supera ${MAX_IMPORT_ROWS} filas; solo se leyeron las primeras ${MAX_IMPORT_ROWS}.`);
  }

  return {
    source_filename: filename,
    format: 'xlsx_matrix',
    blocks,
    build_habits: colJ.build_habits,
    avoid_habits: colJ.avoid_habits,
    cycle_goals: colJ.cycle_goals,
    reading_queue: colJ.reading_queue,
    warnings,
  };
}

/**
 * Minimal RFC-4180 CSV parser supporting quoted fields and escaped quotes.
 */
function parseCsvRows(content: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  const normalized = content.replace(/^\uFEFF/, '');
  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    if (inQuotes) {
      if (ch === '"') {
        if (normalized[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cleanLabel(field));
      field = '';
    } else if (ch === '\r') {
      if (normalized[i + 1] === '\n') i += 1;
      row.push(cleanLabel(field));
      field = '';
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      if (rows.length >= MAX_IMPORT_ROWS) break;
    } else if (ch === '\n') {
      row.push(cleanLabel(field));
      field = '';
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      if (rows.length >= MAX_IMPORT_ROWS) break;
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(cleanLabel(field));
    if (row.some((cell) => cell.length > 0) && rows.length < MAX_IMPORT_ROWS) {
      rows.push(row);
    }
  }

  return rows;
}

export function parseCsvSchedule(content: string, filename: string): ScheduleImportPreview {
  const rows = parseCsvRows(content);
  const header = rows[0];
  if (!header || rows.length < 2) {
    throw new Error('El CSV está vacío o no tiene filas de datos.');
  }

  const normalizedHeaders = header.map(normalizeText);
  const warnings: string[] = [];

  // Format A: flat CSV (dia,inicio,fin,titulo,categoria)
  const isFlat =
    normalizedHeaders.includes('inicio') &&
    normalizedHeaders.includes('fin') &&
    normalizedHeaders.includes('titulo');

  if (isFlat) {
    const dayIdx = normalizedHeaders.findIndex((h) => h === 'dia' || h === 'weekday' || h === 'day');
    const startIdx = normalizedHeaders.indexOf('inicio');
    const endIdx = normalizedHeaders.indexOf('fin');
    const titleIdx = normalizedHeaders.indexOf('titulo');
    const catIdx = normalizedHeaders.indexOf('categoria');

    const rawBlocks: ImportedScheduleBlock[] = [];
    for (let r = 1; r < rows.length; r += 1) {
      const cells = rows[r];
      if (!cells) continue;
      const dayRaw = dayIdx >= 0 ? normalizeText(cells[dayIdx] ?? '') : '';
      const startRaw = cells[startIdx] ?? '';
      const endRaw = cells[endIdx] ?? '';
      const titleRaw = cells[titleIdx] ?? '';
      const catRaw = catIdx >= 0 ? cells[catIdx] ?? '' : '';

      if (!titleRaw || !startRaw || !endRaw) continue;
      const wd = WEEKDAY_HEADER_MAP[dayRaw] ?? Number.parseInt(dayRaw, 10);
      if (!Number.isInteger(wd) || wd < 1 || wd > 7) {
        warnings.push(`Fila ${r + 1}: día inválido "${dayRaw}".`);
        continue;
      }

      try {
        const startMin = timeToMinutes(startRaw);
        const endMin = timeToMinutes(endRaw);
        const categorySlug = catRaw ? inferCategoryFromLegendLabel(catRaw) : inferCategoryFromText(titleRaw);
        rawBlocks.push({
          title: titleRaw.slice(0, 200),
          category_slug: categorySlug,
          weekdays: [wd],
          start_time: minutesToTime(startMin),
          end_time: minutesToTime(endMin),
          crosses_midnight: endMin <= startMin,
          is_key_block: KEY_CATEGORY_SLUGS.has(categorySlug),
        });
      } catch {
        warnings.push(`Fila ${r + 1}: hora inválida "${startRaw} - ${endRaw}".`);
      }
    }

    return {
      source_filename: filename,
      format: 'csv_flat',
      blocks: consolidateMultiWeekdayBlocks(rawBlocks),
      build_habits: [],
      avoid_habits: [],
      cycle_goals: [],
      reading_queue: [],
      warnings,
    };
  }

  // Format B: Excel-style matrix CSV (Hrs., Lunes..Domingo)
  const weekdayCols: Array<{ col: number; weekday: number }> = [];
  for (let c = 1; c < normalizedHeaders.length; c += 1) {
    const wd = WEEKDAY_HEADER_MAP[normalizedHeaders[c] ?? ''];
    if (wd) weekdayCols.push({ col: c, weekday: wd });
  }
  if (weekdayCols.length === 0) {
    throw new Error(
      'Formato CSV no reconocido. Usa columnas "dia,inicio,fin,titulo,categoria" o matriz "Hrs.,Lunes..Domingo".',
    );
  }

  const rawTimeEntries: Array<{ row: number; minute: number }> = [];
  let prevMinute = -1;
  let dayOffset = 0;

  for (let r = 1; r < rows.length; r += 1) {
    const firstCell = rows[r]?.[0] ?? '';
    const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(firstCell);
    if (!match || !match[1] || !match[2]) continue;
    let adjusted = Number.parseInt(match[1], 10) * 60 + Number.parseInt(match[2], 10) + dayOffset;
    if (prevMinute !== -1 && adjusted < prevMinute) {
      dayOffset += 1440;
      adjusted += 1440;
    }
    rawTimeEntries.push({ row: r, minute: adjusted });
    prevMinute = adjusted;
  }

  if (rawTimeEntries.length === 0) {
    throw new Error('El CSV matriz no tiene horas válidas en la primera columna.');
  }

  const defaultStep = parseSlotStepMinutes(rawTimeEntries.map((e) => e.minute));
  const perDayRawBlocks: ImportedScheduleBlock[] = [];

  for (const { col, weekday } of weekdayCols) {
    const slots: DaySlot[] = [];
    for (let i = 0; i < rawTimeEntries.length; i += 1) {
      const entry = rawTimeEntries[i];
      if (!entry) continue;
      const nextEntry = rawTimeEntries[i + 1];
      const title = rows[entry.row]?.[col] ?? '';
      if (!title) continue;
      const endMin =
        nextEntry && nextEntry.minute > entry.minute ? nextEntry.minute : entry.minute + defaultStep;
      slots.push({
        startMin: entry.minute,
        endMin,
        title,
        categorySlug: inferCategoryFromText(title),
      });
    }
    perDayRawBlocks.push(...mergeSlotsForWeekday(slots, weekday));
  }

  const colJ = parseColumnJSections(rows.map((r) => r[9] ?? ''));

  return {
    source_filename: filename,
    format: 'csv_matrix',
    blocks: consolidateMultiWeekdayBlocks(perDayRawBlocks),
    build_habits: colJ.build_habits,
    avoid_habits: colJ.avoid_habits,
    cycle_goals: colJ.cycle_goals,
    reading_queue: colJ.reading_queue,
    warnings,
  };
}

export async function parseScheduleFile(
  buffer: Buffer,
  filename: string,
): Promise<ScheduleImportPreview> {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.xlsx')) {
    return parseXlsxSchedule(buffer, filename);
  }
  if (lower.endsWith('.csv')) {
    return parseCsvSchedule(buffer.toString('utf8'), filename);
  }
  throw new Error('Solo se admiten archivos .xlsx o .csv.');
}
