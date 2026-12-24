import { describe, expect, test } from 'bun:test';
import { computeTileSlices } from '@/modules/fitness/lib/tile-slicer';
import { crossValidateWorkoutDraft, mergeParsedTiles } from '@/modules/fitness/lib/tile-merger';
import { detectImageMimeFromBytes } from '@/modules/fitness/server/image-magic';
import { sanitizeRawTilePayload } from '@/modules/fitness/server/parse-tile';
import { parsedTileRawSchema } from '@/modules/fitness/schemas';
import { normalizeMuscleKey } from '@/modules/fitness/lib/calculations';
import type { ParsedTilePayload } from '@/modules/fitness/types';

describe('modules/fitness tile pipeline', () => {
  test('keeps normal screenshot as a single tile', () => {
    const slices = computeTileSlices(1080, 1920);
    expect(slices.length).toBe(1);
    expect(slices[0]?.destWidth).toBe(1080);
  });

  test('slices tall scrolling screenshot with vertical overlap', () => {
    const slices = computeTileSlices(1080, 7200);
    expect(slices.length).toBeGreaterThanOrEqual(5);
    expect(slices[0]?.srcY).toBe(0);
    expect(slices[1]!.srcY).toBeLessThan(slices[0]!.srcHeight); // overlap present
    const last = slices[slices.length - 1]!;
    expect(last.srcY + last.srcHeight).toBe(7200);
  });

  test('merges overlapping tiles deduplicating repeated exercise sets', () => {
    const tile0: ParsedTilePayload = {
      tile_index: 0,
      is_header_tile: true,
      title: 'Push',
      duration_s: 3600,
      total_volume_kg: 900,
      total_sets: 3,
      muscle_load: { chest: 60, triceps: 40 },
      exercises: [
        {
          name: 'Incline Bench Press',
          muscle_primary: 'chest',
          sets: [
            { set_number: 1, set_type: 'normal', weight_kg: 30, reps: 10, duration_s: null, distance_m: null, is_pr: false },
            { set_number: 2, set_type: 'normal', weight_kg: 30, reps: 10, duration_s: null, distance_m: null, is_pr: false },
          ],
        },
      ],
    };

    const tile1: ParsedTilePayload = {
      tile_index: 1,
      is_header_tile: false,
      muscle_load: {},
      exercises: [
        {
          name: 'incline bench press',
          muscle_primary: 'chest',
          sets: [
            { set_number: 2, set_type: 'normal', weight_kg: 30, reps: 10, duration_s: null, distance_m: null, is_pr: false },
            { set_number: 3, set_type: 'failure', weight_kg: 30, reps: 10, duration_s: null, distance_m: null, is_pr: true },
          ],
        },
      ],
    };

    const { draft, warnings } = mergeParsedTiles([tile0, tile1], '2026-12-23');
    expect(draft.title).toBe('Push');
    expect(draft.exercises.length).toBe(1);
    expect(draft.exercises[0]?.sets.length).toBe(3);
    expect(draft.exercises[0]?.sets[2]?.set_type).toBe('failure');
    expect(draft.exercises[0]?.sets[2]?.is_pr).toBe(true);
    expect(warnings.length).toBe(0);
  });

  test('flags cross-validation discrepancy when header sets/volume disagree', () => {
    const warnings = crossValidateWorkoutDraft({
      kind: 'strength_app',
      title: 'Push',
      local_date: '2026-12-23',
      duration_s: 3600,
      total_sets: 10,
      total_volume_kg: 2500,
      feeling: null,
      effort_rpe: null,
      calories: null,
      muscle_load: {},
      source: 'screenshot_ai',
      details: {},
      notes: '',
      exercises: [
        {
          name: 'Bench Press',
          muscle_primary: 'chest',
          sets: [
            { set_number: 1, set_type: 'normal', weight_kg: 40, reps: 10, duration_s: null, distance_m: null, is_pr: false },
          ],
        },
      ],
    });

    expect(warnings.some((w) => w.code === 'SETS_MISMATCH')).toBe(true);
    expect(warnings.some((w) => w.code === 'VOLUME_MISMATCH')).toBe(true);
  });

  test('detects image MIME from magic bytes only', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
    const bad = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0, 0, 0, 0, 0, 0, 0, 0]);

    expect(detectImageMimeFromBytes(jpeg)).toBe('image/jpeg');
    expect(detectImageMimeFromBytes(png)).toBe('image/png');
    expect(detectImageMimeFromBytes(webp)).toBe('image/webp');
    expect(detectImageMimeFromBytes(bad)).toBeNull();
  });

  test('sanitizes messy Spanish gym OCR JSON with F sets and formatted values', () => {
    const rawFromGemini = {
      title: 'Push',
      local_date: 'Mié, 29 Jul 2026',
      duration_s: '1 h, 52 m, 22 s',
      total_volume_kg: '6,990',
      total_sets: '24',
      records_count: '0',
      calories: null,
      feeling: 'Genial',
      muscle_load: {
        Pecho: '47%',
        Tríceps: '33%',
        'Deltoide frontal': '11%',
        'Deltoide lateral': '5%',
        Antebrazo: '2%',
        'Deltoide posterior': '1%',
        'Espalda superior': '1%',
      },
      exercises: [
        {
          name: 'Incline Bench Press',
          muscle_primary: null,
          equipment: null,
          sets: [
            { set_number: 1, set_type: 'normal', weight_kg: '30', reps: '10', is_pr: false },
            { set_number: 2, set_type: 'normal', weight_kg: 30, reps: 10, is_pr: null },
            { set_number: 3, set_type: 'normal', weight_kg: 30, reps: 10 },
            { set_number: 'F', set_type: null, weight_kg: 30, reps: 10 },
          ],
        },
        {
          name: 'Lateral Raise',
          muscle_primary: 'Deltoide lateral',
          equipment: '',
          sets: [
            { set_number: 1, set_type: 'working', weight_kg: 10, reps: 10 },
            { set_number: 2, set_type: 'normal', weight_kg: 10, reps: 10 },
            { set_number: null, set_type: 'F', weight_kg: 10, reps: 10 },
            { set_number: null, set_type: 'fallo', weight_kg: 10, reps: 8 },
          ],
        },
      ],
    };

    const sanitized = sanitizeRawTilePayload(rawFromGemini);
    const parsed = parsedTileRawSchema.safeParse(sanitized);
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;

    expect(parsed.data.local_date).toBe('2026-07-29');
    expect(parsed.data.duration_s).toBe(6742);
    expect(parsed.data.total_volume_kg).toBe(6990);
    expect(parsed.data.total_sets).toBe(24);
    expect(parsed.data.feeling).toBe('great');
    expect(parsed.data.muscle_load?.Pecho).toBe(47);
    expect(normalizeMuscleKey('Deltoide frontal')).toBe('front_delts');
    expect(normalizeMuscleKey('Deltoide lateral')).toBe('side_delts');
    expect(normalizeMuscleKey('Deltoide posterior')).toBe('rear_delts');
    expect(normalizeMuscleKey('Antebrazo')).toBe('forearms');
    expect(normalizeMuscleKey('Espalda superior')).toBe('upper_back');

    const incline = parsed.data.exercises?.[0];
    expect(incline?.sets?.[3]?.set_number).toBe(4);
    expect(incline?.sets?.[3]?.set_type).toBe('failure');

    const lateral = parsed.data.exercises?.[1];
    expect(lateral?.sets?.[2]?.set_number).toBe(3);
    expect(lateral?.sets?.[2]?.set_type).toBe('failure');
    expect(lateral?.sets?.[3]?.set_number).toBe(4);
    expect(lateral?.sets?.[3]?.set_type).toBe('failure');
  });

  test('merges full 7-exercise 24-set Push session with exact 6,990 kg volume and zero warnings', () => {
    const mkSets = (rows: Array<[number, 'normal' | 'failure', number, number]>) =>
      rows.map(([n, t, w, r]) => ({
        set_number: n,
        set_type: t,
        weight_kg: w,
        reps: r,
        duration_s: null,
        distance_m: null,
        is_pr: false,
      }));

    const tile0: ParsedTilePayload = {
      tile_index: 0,
      is_header_tile: true,
      title: 'Push',
      local_date: '2026-07-29',
      duration_s: 6742,
      total_volume_kg: 6990,
      total_sets: 24,
      records_count: 0,
      feeling: 'great',
      muscle_load: { chest: 47, triceps: 33, front_delts: 11, side_delts: 5, forearms: 2, rear_delts: 1, upper_back: 1 },
      exercises: [
        { name: 'Incline Bench Press', muscle_primary: 'chest', sets: mkSets([[1, 'normal', 30, 10], [2, 'normal', 30, 10], [3, 'normal', 30, 10], [4, 'failure', 30, 10]]) },
        { name: 'Lateral Raise', muscle_primary: 'side_delts', sets: mkSets([[1, 'normal', 10, 10], [2, 'normal', 10, 10], [3, 'failure', 10, 10], [4, 'failure', 10, 8]]) },
      ],
    };
    const tile1: ParsedTilePayload = {
      tile_index: 1,
      is_header_tile: false,
      muscle_load: {},
      exercises: [
        { name: 'Bench Press', muscle_primary: 'chest', sets: mkSets([[1, 'normal', 30, 10], [2, 'normal', 30, 10], [3, 'normal', 30, 10], [4, 'failure', 30, 12]]) },
        { name: 'Arnold Press', muscle_primary: 'front_delts', sets: mkSets([[1, 'normal', 20, 10], [2, 'normal', 20, 10], [3, 'failure', 20, 10]]) },
        { name: 'Fly', muscle_primary: 'chest', sets: mkSets([[1, 'normal', 40, 10], [2, 'normal', 40, 12], [3, 'failure', 40, 12]]) },
        { name: 'Triceps Pushdown', muscle_primary: 'triceps', sets: mkSets([[1, 'normal', 40, 12], [2, 'normal', 40, 12], [3, 'failure', 40, 12]]) },
        { name: 'Incline Triceps Extension', muscle_primary: 'triceps', sets: mkSets([[1, 'normal', 25, 10], [2, 'normal', 25, 10], [3, 'failure', 25, 10]]) },
      ],
    };

    const { draft, warnings } = mergeParsedTiles([tile0, tile1], '2026-12-24');
    expect(draft.exercises.length).toBe(7);
    expect(draft.feeling).toBe('great');
    expect(draft.local_date).toBe('2026-07-29');
    expect(warnings.length).toBe(0);
  });

  test('recognizes W/1..3/D/F legend and attaches __continuation__ orphan sets to previous exercise', () => {
    const rawTile0 = {
      title: 'Upper',
      exercises: [
        {
          name: 'Bench Press',
          muscle_primary: 'chest',
          sets: [
            { set_number: 'W', set_type: 'calentamiento', weight_kg: 20, reps: 15 },
            { set_number: 1, set_type: 'normal', weight_kg: 60, reps: 8 },
            { set_number: 2, set_type: 'normal', weight_kg: 60, reps: 8 },
          ],
        },
      ],
    };
    const rawTile1 = {
      exercises: [
        {
          name: '__continuation__',
          sets: [
            { set_number: 'D', set_type: 'descendiente', weight_kg: 45, reps: 10 },
            { set_number: 'F', set_type: 'failure', weight_kg: 30, reps: 12 },
          ],
        },
      ],
    };

    const s0 = parsedTileRawSchema.parse(sanitizeRawTilePayload(rawTile0));
    const s1 = parsedTileRawSchema.parse(sanitizeRawTilePayload(rawTile1));

    const toTile = (idx: number, parsed: ReturnType<typeof parsedTileRawSchema.parse>): ParsedTilePayload => ({
      tile_index: idx,
      is_header_tile: idx === 0,
      title: parsed.title ?? null,
      muscle_load: parsed.muscle_load ?? {},
      exercises: (parsed.exercises ?? []).map((ex) => ({
        name: ex.name,
        muscle_primary: normalizeMuscleKey(ex.muscle_primary ?? undefined),
        sets: (ex.sets ?? []).map((s, i) => ({
          set_number: s.set_number ?? i + 1,
          set_type: s.set_type ?? 'normal',
          weight_kg: s.weight_kg ?? null,
          reps: s.reps ?? null,
          duration_s: s.duration_s ?? null,
          distance_m: s.distance_m ?? null,
          is_pr: s.is_pr ?? false,
        })),
      })),
    });

    const { draft } = mergeParsedTiles([toTile(0, s0), toTile(1, s1)], '2026-12-24');
    expect(draft.exercises.length).toBe(1);
    expect(draft.exercises[0]?.name).toBe('Bench Press');
    expect(draft.exercises[0]?.sets.map((s) => s.set_type)).toEqual([
      'warmup',
      'normal',
      'normal',
      'dropset',
      'failure',
    ]);
  });
});
