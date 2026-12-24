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

  test('parses matrix CSV format including Column J habits, Top 3 goals, and reading queue', () => {
    const csv = [
      'Hrs.,Lunes,Martes,Miercoles,Jueves,Viernes,Sábado,Domingo,,Habitos Diarios (Check 20:45)',
      '07:00:00,Gym: Push A,Gym: Pull A,Gym: Legs A,Gym: Push B,Gym: Pull B,Gym: Legs B,Caminata,,Agua 3.0 - 3.5 L',
      '07:30:00,Gym: Push A,Gym: Pull A,Gym: Legs A,Gym: Push B,Gym: Pull B,Gym: Legs B,Caminata,,0 Shorts/TikTok/Porn',
      '09:00:00,Deep Work #1,Deep Work #1,Deep Work #1,Deep Work #1,Deep Work #1,Sprint Go,Descanso,,Lectura 45 min antes de dormir',
      '10:00:00,,,,,,,,,"Top 3 Profesional (60 Días - Main Go)"',
      '10:30:00,,,,,,,,,"1. Startup MVP en Go + PostgreSQL"',
      '11:00:00,,,,,,,,,"2. Empleo Go Backend"',
      '11:30:00,,,,,,,,,"3. Inglés B2->C1"',
      '12:00:00,,,,,,,,,"Orden de Lectura (60 Días)"',
      '12:30:00,,,,,,,,,"1. El bosón de Higgs"',
      '13:00:00,,,,,,,,,"2. Historia del tiempo"',
      '13:30:00,,,,,,,,,"Hábitos a Eliminar"',
      '14:00:00,,,,,,,,,"Gastos impulsivos (Regla 48 h)"',
    ].join('\n');

    const preview = parseCsvSchedule(csv, 'horario_60_dias.csv');
    expect(preview.format).toBe('csv_matrix');
    expect(preview.blocks.length).toBeGreaterThanOrEqual(4);
    expect(preview.build_habits.map((h) => h.name)).toContain('Agua 3.0 - 3.5 L');
    expect(preview.build_habits.map((h) => h.name)).toContain('Lectura 45 min antes de dormir');
    expect(preview.avoid_habits.map((h) => h.name)).toContain('0 Shorts/TikTok/Porn');
    expect(preview.avoid_habits.map((h) => h.name)).toContain('Gastos impulsivos (Regla 48 h)');
    expect(preview.cycle_goals).toHaveLength(3);
    expect(preview.reading_queue).toEqual(['El bosón de Higgs', 'Historia del tiempo']);
  });
});
