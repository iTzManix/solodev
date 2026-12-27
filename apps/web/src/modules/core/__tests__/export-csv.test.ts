import { describe, expect, test } from 'bun:test';
import {
  buildHabitsAndCheckinsCsv,
  buildTransactionsCsv,
  buildWorkoutsCsv,
  escapeCsvCell,
} from '@/modules/core/lib/export-csv';

describe('core/lib/export-csv', () => {
  test('neutralizes Excel formula injection and escapes quotes/commas/newlines', () => {
    expect(escapeCsvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(escapeCsvCell('+cmd|calc')).toBe("'+cmd|calc");
    expect(escapeCsvCell('-100')).toBe("'-100");
    expect(escapeCsvCell('@evil')).toBe("'@evil");
    expect(escapeCsvCell('hola, "mundo"')).toBe('"hola, ""mundo"""');
    expect(escapeCsvCell('línea 1\nlínea 2')).toBe('"línea 1\nlínea 2"');
    expect(escapeCsvCell(null)).toBe('');
  });

  test('builds UTF-8 BOM CSV for transactions, workouts, and habits/checkins', () => {
    const tables = {
      accounts: [{ id: 'a1', name: 'Banco QR' }],
      money_categories: [{ id: 'c1', name: 'Alimentación' }],
      transactions: [
        {
          local_date: '2026-12-27',
          kind: 'expense',
          description: '=HYPERLINK("http://evil")',
          merchant: 'Mercado',
          account_id: 'a1',
          category_id: 'c1',
          amount: 45.5,
          currency: 'BOB',
          exchange_rate: 1,
          amount_bob: 45.5,
          notes: 'Almuerzo limpio',
          archived_at: null,
        },
        { local_date: '2026-12-01', kind: 'expense', archived_at: '2026-12-02T00:00:00Z' },
      ],
      workout_sessions: [
        {
          local_date: '2026-12-27',
          title: 'Push A',
          kind: 'strength_app',
          duration_s: 3600,
          total_volume_kg: 6500,
          total_sets: 18,
          records_count: 2,
          feeling: 'good',
          effort_rpe: 8,
          calories: 420,
          source: 'screenshot_ai',
          notes: '',
          archived_at: null,
        },
      ],
      habits: [{ id: 'h1', name: 'Agua 3 L', polarity: 'build' }],
      habit_logs: [{ habit_id: 'h1', local_date: '2026-12-27', status: 'done', value: 3, note: '' }],
      daily_checkins: [
        {
          local_date: '2026-12-27',
          score: 86,
          sleep_hours: 7.5,
          mood: 4,
          energy: 5,
          wins_note: 'Deploy OK',
          improve_note: '',
        },
      ],
    };

    const txCsv = buildTransactionsCsv(tables);
    expect(txCsv.startsWith('\uFEFFfecha_local,')).toBe(true);
    expect(txCsv).toContain('Banco QR');
    expect(txCsv).toContain('Alimentación');
    expect(txCsv).toContain("\"'=HYPERLINK(\"\"http://evil\"\")\"");
    expect(txCsv).not.toContain('2026-12-01');

    const wCsv = buildWorkoutsCsv(tables);
    expect(wCsv).toContain('Push A');
    expect(wCsv).toContain(',60,6500,18,');

    const hCsv = buildHabitsAndCheckinsCsv(tables);
    expect(hCsv).toContain('Check-in diario');
    expect(hCsv).toContain('Agua 3 L');
    expect(hCsv).toContain('Deploy OK');
  });
});
