import { describe, expect, test } from 'bun:test';
import { computeTileSlices } from '@/modules/fitness/lib/tile-slicer';
import { crossValidateWorkoutDraft, mergeParsedTiles } from '@/modules/fitness/lib/tile-merger';
import { detectImageMimeFromBytes } from '@/modules/fitness/server/image-magic';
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
});
