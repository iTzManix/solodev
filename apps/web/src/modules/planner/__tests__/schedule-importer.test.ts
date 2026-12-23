import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseCsvSchedule, parseXlsxSchedule } from '@/modules/planner/server/schedule-importer';

describe('planner/server/schedule-importer', () => {
  test('parses real docs/plantillas/horario_60_dias.xlsx with color categories and Column J', async () => {
    const filePath = join(process.cwd(), '..', '..', 'docs', 'plantillas', 'horario_60_dias.xlsx');
    const buffer = readFileSync(filePath);
    const preview = await parseXlsxSchedule(buffer, 'horario_60_dias.xlsx');

    expect(preview.format).toBe('xlsx_matrix');
    expect(preview.blocks.length).toBeGreaterThan(20);

    // Check merged Deep Work #1 block (09:00 - 11:30 Mon/Tue/Thu/Fri)
    const deepWork = preview.blocks.find(
      (b) => b.title.includes('Deep Work #1: Go + Startup') && b.start_time === '09:00',
    );
    expect(deepWork).toBeTruthy();
    expect(deepWork?.end_time).toBe('11:30');
    expect(deepWork?.category_slug).toBe('deep_work');
    expect(deepWork?.is_key_block).toBe(true);

    // Check Gym block mapped from emerald fill #FFD1F9E4
    const gym = preview.blocks.find((b) => b.title.includes('Gym: Torso A'));
    expect(gym?.category_slug).toBe('fitness');
    expect(gym?.start_time).toBe('07:00');
    expect(gym?.end_time).toBe('08:00');

    // Check Sleep crosses midnight handling
    const sleep = preview.blocks.find(
      (b) => b.category_slug === 'sleep' && b.crosses_midnight,
    );
    expect(sleep).toBeTruthy();

    // Check Column J sections
    expect(preview.build_habits.length).toBeGreaterThanOrEqual(5);
    expect(preview.avoid_habits.length).toBeGreaterThanOrEqual(5);
    expect(preview.cycle_goals).toHaveLength(3);
    expect(preview.reading_queue).toHaveLength(4);
  });

  test('parses flat CSV format (dia,inicio,fin,titulo,categoria)', () => {
    const csv = [
      'dia,inicio,fin,titulo,categoria',
      'Lunes,06:15,07:45,Entrenamiento fuerza,Ejercicio',
      'Miercoles,06:15,07:45,Entrenamiento fuerza,Ejercicio',
      'Martes,09:00,11:25,Deep Work Go,Deep Work',
    ].join('\n');

    const preview = parseCsvSchedule(csv, 'horario.csv');
    expect(preview.format).toBe('csv_flat');
    expect(preview.blocks).toHaveLength(2);
    expect(preview.blocks[0]?.weekdays).toEqual([1, 3]);
    expect(preview.blocks[0]?.category_slug).toBe('fitness');
    expect(preview.blocks[1]?.start_time).toBe('09:00');
    expect(preview.blocks[1]?.end_time).toBe('11:25');
  });
});
