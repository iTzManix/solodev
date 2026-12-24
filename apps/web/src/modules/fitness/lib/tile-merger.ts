import { computeWorkoutTotals, normalizeMuscleKey } from '@/modules/fitness/lib/calculations';
import type {
  CrossValidationWarning,
  ParsedTilePayload,
  WorkoutExerciseDraft,
  WorkoutSessionDraft,
  WorkoutSetDraft,
} from '@/modules/fitness/types';

export function normalizeExerciseName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function setsLookEqual(a: WorkoutSetDraft, b: WorkoutSetDraft): boolean {
  return (
    a.set_type === b.set_type &&
    a.weight_kg === b.weight_kg &&
    a.reps === b.reps &&
    a.duration_s === b.duration_s &&
    a.distance_m === b.distance_m
  );
}

function mergeOverlapSets(existing: WorkoutSetDraft[], incoming: WorkoutSetDraft[]): WorkoutSetDraft[] {
  if (existing.length === 0) return incoming.map((s, idx) => ({ ...s, set_number: idx + 1 }));
  if (incoming.length === 0) return existing;

  // Deduplicate by matching explicit set_number when same values appear in overlap
  const byNumber = new Map<number, WorkoutSetDraft>();
  for (const s of existing) {
    byNumber.set(s.set_number, { ...s });
  }

  let hasExplicitOverlap = false;
  for (const inc of incoming) {
    const prev = byNumber.get(inc.set_number);
    if (prev && setsLookEqual(prev, inc)) {
      hasExplicitOverlap = true;
      break;
    }
  }

  if (hasExplicitOverlap) {
    const extras: WorkoutSetDraft[] = [];
    for (const inc of incoming) {
      const prev = byNumber.get(inc.set_number);
      if (!prev) {
        byNumber.set(inc.set_number, { ...inc });
      } else if (setsLookEqual(prev, inc)) {
        if (inc.is_pr && !prev.is_pr) {
          byNumber.set(inc.set_number, { ...prev, is_pr: true });
        }
      } else {
        // Distinct set sharing a fallback set_number (e.g. consecutive D/F sets)
        extras.push({ ...inc });
      }
    }
    return [...Array.from(byNumber.values()).sort((a, b) => a.set_number - b.set_number), ...extras]
      .map((s, idx) => ({ ...s, set_number: idx + 1 }));
  }

  // Fallback: suffix-prefix overlap detection
  const maxOverlap = Math.min(existing.length, incoming.length);
  let overlapLen = 0;
  for (let len = maxOverlap; len >= 1; len -= 1) {
    let allMatch = true;
    for (let i = 0; i < len; i += 1) {
      const left = existing[existing.length - len + i];
      const right = incoming[i];
      if (!left || !right || !setsLookEqual(left, right)) {
        allMatch = false;
        break;
      }
    }
    if (allMatch) {
      overlapLen = len;
      break;
    }
  }

  const combined = [...existing, ...incoming.slice(overlapLen)];
  return combined.map((s, idx) => ({ ...s, set_number: idx + 1 }));
}

export function mergeParsedTiles(
  tiles: ParsedTilePayload[],
  fallbackLocalDate: string,
): {
  draft: WorkoutSessionDraft;
  warnings: CrossValidationWarning[];
} {
  const ordered = [...tiles].sort((a, b) => a.tile_index - b.tile_index);

  let title = '';
  let localDate = fallbackLocalDate;
  let durationS = 0;
  let reportedVolume: number | undefined;
  let reportedSets: number | undefined;
  let reportedRecords: number | undefined;
  let calories: number | null = null;
  let feeling: WorkoutSessionDraft['feeling'] = null;
  const muscleLoad: Record<string, number> = {};

  const mergedExercises: WorkoutExerciseDraft[] = [];
  const indexByKey = new Map<string, number>();

  for (const tile of ordered) {
    if (!title && tile.title?.trim()) title = tile.title.trim();
    if (tile.tile_index === 0 && tile.local_date) localDate = tile.local_date;
    if (durationS === 0 && tile.duration_s && tile.duration_s > 0) {
      durationS = Math.round(tile.duration_s);
    }
    if (reportedVolume === undefined && tile.total_volume_kg != null && tile.total_volume_kg > 0) {
      reportedVolume = tile.total_volume_kg;
    }
    if (reportedSets === undefined && tile.total_sets != null && tile.total_sets > 0) {
      reportedSets = tile.total_sets;
    }
    if (reportedRecords === undefined && tile.records_count != null && tile.records_count > 0) {
      reportedRecords = tile.records_count;
    }
    if (calories === null && tile.calories != null && tile.calories > 0) {
      calories = tile.calories;
    }
    if (feeling === null && tile.feeling) {
      feeling = tile.feeling;
    }

    for (const [k, v] of Object.entries(tile.muscle_load ?? {})) {
      const normalized = normalizeMuscleKey(k);
      const key = normalized === 'other' ? k.toLowerCase().trim() : normalized;
      if (muscleLoad[key] === undefined && v > 0) {
        muscleLoad[key] = v;
      }
    }

    for (const ex of tile.exercises) {
      const key = normalizeExerciseName(ex.name);
      if (!key) continue;

      if (key === 'continuation') {
        const prevExercise = mergedExercises[mergedExercises.length - 1];
        if (prevExercise) {
          prevExercise.sets = mergeOverlapSets(prevExercise.sets, ex.sets);
        }
        continue;
      }

      const existingIdx = indexByKey.get(key);
      if (existingIdx === undefined) {
        const normalizedSets = ex.sets.map((s, idx) => ({
          ...s,
          set_number: s.set_number > 0 ? s.set_number : idx + 1,
        }));
        indexByKey.set(key, mergedExercises.length);
        mergedExercises.push({
          name: ex.name.trim(),
          muscle_primary: normalizeMuscleKey(ex.muscle_primary),
          equipment: ex.equipment,
          sets: normalizedSets,
        });
      } else {
        const target = mergedExercises[existingIdx];
        if (!target) continue;
        target.sets = mergeOverlapSets(target.sets, ex.sets);
        if (target.muscle_primary === 'other' && ex.muscle_primary) {
          target.muscle_primary = normalizeMuscleKey(ex.muscle_primary);
        }
        if (!target.equipment && ex.equipment) {
          target.equipment = ex.equipment;
        }
      }
    }
  }

  const draft: WorkoutSessionDraft = {
    kind: 'strength_app',
    title: title || 'Entrenamiento importado',
    local_date: localDate,
    duration_s: durationS,
    total_volume_kg: reportedVolume,
    total_sets: reportedSets,
    records_count: reportedRecords,
    feeling,
    effort_rpe: null,
    calories,
    muscle_load: muscleLoad,
    source: 'screenshot_ai',
    parser_version: 'gemini-tile-v1',
    details: {},
    notes: '',
    exercises: mergedExercises,
  };

  const warnings = crossValidateWorkoutDraft(draft);
  return { draft, warnings };
}

export function crossValidateWorkoutDraft(draft: WorkoutSessionDraft): CrossValidationWarning[] {
  const warnings: CrossValidationWarning[] = [];
  if (draft.kind === 'strength_app' && draft.exercises.length === 0) {
    warnings.push({
      code: 'EMPTY_EXERCISES',
      message: 'No se detectaron ejercicios en las franjas. Puedes agregarlos manualmente o reintentar.',
    });
    return warnings;
  }

  const computed = computeWorkoutTotals(draft.exercises);

  if (draft.total_sets !== undefined && draft.total_sets > 0) {
    if (computed.totalSets !== draft.total_sets) {
      warnings.push({
        code: 'SETS_MISMATCH',
        message: `La cabecera reporta ${draft.total_sets} series, pero se leyeron ${computed.totalSets}. Revisa el borrador.`,
        expected: draft.total_sets,
        computed: computed.totalSets,
      });
    }
  }

  if (draft.total_volume_kg !== undefined && draft.total_volume_kg > 0 && computed.totalVolumeKg > 0) {
    const diff = Math.abs(computed.totalVolumeKg - draft.total_volume_kg);
    const tolerance = Math.max(25, draft.total_volume_kg * 0.05);
    if (diff > tolerance) {
      warnings.push({
        code: 'VOLUME_MISMATCH',
        message: `La cabecera reporta ${Math.round(draft.total_volume_kg)} kg, pero las series suman ${Math.round(computed.totalVolumeKg)} kg.`,
        expected: draft.total_volume_kg,
        computed: computed.totalVolumeKg,
      });
    }
  }

  return warnings;
}
