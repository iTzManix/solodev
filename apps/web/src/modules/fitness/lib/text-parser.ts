import { normalizeMuscleKey } from '@/modules/fitness/lib/calculations';
import type {
  WorkoutExerciseDraft,
  WorkoutSessionDraft,
  WorkoutSetDraft,
  WorkoutSetType,
} from '@/modules/fitness/types';

const LB_TO_KG = 0.45359237;

function parseSetTypeToken(token: string): WorkoutSetType {
  const upper = token.trim().toUpperCase();
  if (upper === 'F' || upper === 'FAILURE' || upper === 'FALLO') return 'failure';
  if (upper === 'W' || upper === 'WARMUP' || upper === 'CALENTAMIENTO') return 'warmup';
  if (upper === 'D' || upper === 'DROP' || upper === 'DROPSET') return 'dropset';
  return 'normal';
}

function parseWeightKg(rawValue: string, unitRaw?: string): number {
  const value = Number.parseFloat(rawValue.replace(',', '.'));
  if (!Number.isFinite(value) || value < 0) return 0;
  const unit = (unitRaw ?? 'kg').toLowerCase();
  const kg = unit.startsWith('lb') ? value * LB_TO_KG : value;
  return Math.round(kg * 100) / 100;
}

function parseDurationSeconds(text: string): number {
  const hms = /(\d+)\s*h(?:r|rs|oras?)?\s*(\d+)?\s*(?:m|min|mins|minutos)?/i.exec(text);
  if (hms && hms[1]) {
    const hours = Number.parseInt(hms[1], 10);
    const mins = hms[2] ? Number.parseInt(hms[2], 10) : 0;
    return hours * 3600 + mins * 60;
  }
  const minsOnly = /(\d+)\s*(?:m|min|mins|minutos)\b/i.exec(text);
  if (minsOnly && minsOnly[1]) {
    return Number.parseInt(minsOnly[1], 10) * 60;
  }
  return 0;
}

function guessMuscleFromExerciseName(name: string): WorkoutExerciseDraft['muscle_primary'] {
  const lower = name.toLowerCase();
  if (/bench|incline|decline|chest|pec|fly|press\s+de\s+banca|pecho|apertura/.test(lower)) return 'chest';
  if (/tricep|pushdown|skull|extension|fondos|dips/.test(lower)) return 'triceps';
  if (/bicep|curl|martillo|hammer/.test(lower)) return 'biceps';
  if (/lateral\s+raise|side\s+delt|elevacion\s+lateral/.test(lower)) return 'side_delts';
  if (/rear\s+delt|face\s+pull|pajaro|posterior/.test(lower)) return 'rear_delts';
  if (/ohp|overhead|shoulder|military|militar|hombro|front\s+raise/.test(lower)) return 'front_delts';
  if (/pulldown|pull\s*up|chin\s*up|dominada|lat|dorsal/.test(lower)) return 'lats';
  if (/row|remo|shrug|trap/.test(lower)) return 'upper_back';
  if (/deadlift|peso\s+muerto|rdl|romanian|isquio|hamstring|leg\s+curl/.test(lower)) return 'hamstrings';
  if (/squat|sentadilla|leg\s+press|prensa|lunge|zancada|quad|extension\s+de\s+pierna|leg\s+ext/.test(lower)) return 'quads';
  if (/hip\s+thrust|glute|glúteo|gluteo/.test(lower)) return 'glutes';
  if (/calf|gemelo|pantorrilla/.test(lower)) return 'calves';
  if (/plank|crunch|ab|plancha|abdominal/.test(lower)) return 'abs';
  return normalizeMuscleKey(lower);
}

const SET_LINE_WITH_INDEX =
  /^(?:set\s+|serie\s+)?(\d+|F|W|D)\s*[:.)\-]?\s*(\d+(?:[.,]\d+)?)\s*(kg|kgs|lb|lbs)?\s*(?:x|×|\*|for|por)\s*(\d+)(?:\s*(?:reps?|r))?(.*)$/i;

const SET_LINE_SIMPLE =
  /^(\d+(?:[.,]\d+)?)\s*(kg|kgs|lb|lbs)?\s*(?:x|×|\*)\s*(\d+)(?:\s*(?:reps?|r))?(.*)$/i;

const SET_LINE_BODYWEIGHT =
  /^(?:set\s+|serie\s+)?(\d+|F|W|D)\s*[:.)\-]?\s*(?:bw|bodyweight|peso\s*corporal)\s*(?:x|×|\*)\s*(\d+)(.*)$/i;

const IGNORE_HEADER_RE =
  /^(total|volumen|volume|series|sets|duración|duracion|duration|fecha|date|récords|records|calorías|calories|notas?|notes?)\s*[:\-]/i;

export function parseWorkoutSummaryText(
  rawText: string,
  localDate: string,
): WorkoutSessionDraft {
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  let title = '';
  let durationS = 0;
  let reportedVolume: number | undefined;
  let reportedSets: number | undefined;

  const exercises: WorkoutExerciseDraft[] = [];
  let currentExercise: WorkoutExerciseDraft | null = null;

  const commitCurrent = () => {
    if (currentExercise && currentExercise.sets.length > 0) {
      exercises.push(currentExercise);
    }
    currentExercise = null;
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? '';

    const durMatch = /^(?:duración|duracion|duration|tiempo|time)\s*[:\-]\s*(.+)$/i.exec(line);
    if (durMatch && durMatch[1]) {
      durationS = parseDurationSeconds(durMatch[1]);
      continue;
    }

    const volMatch = /^(?:volumen|volume|total\s+volume)\s*[:\-]\s*([\d.,]+)\s*(kg|kgs|lb|lbs)?/i.exec(line);
    if (volMatch && volMatch[1]) {
      const cleaned = volMatch[1].replace(/[.,](?=\d{3}\b)/g, '');
      reportedVolume = parseWeightKg(cleaned, volMatch[2]);
      continue;
    }

    const setsMetaMatch = /^(?:series|sets|total\s+sets)\s*[:\-]\s*(\d+)/i.exec(line);
    if (setsMetaMatch && setsMetaMatch[1]) {
      reportedSets = Number.parseInt(setsMetaMatch[1], 10);
      continue;
    }

    const indexed = SET_LINE_WITH_INDEX.exec(line);
    if (indexed && indexed[1] && indexed[2] && indexed[4]) {
      if (!currentExercise) {
        currentExercise = {
          name: 'Ejercicio',
          muscle_primary: 'other',
          sets: [],
        };
      }
      const marker = indexed[1];
      const weightKg = parseWeightKg(indexed[2], indexed[3]);
      const reps = Number.parseInt(indexed[4], 10);
      const tail = (indexed[5] ?? '').toUpperCase();
      const isFailure = /\b(F|FALLO|FAILURE)\b/.test(tail);
      const isWarmup = /\b(W|WARMUP|CALENTAMIENTO)\b/.test(tail);
      const isDrop = /\b(D|DROP|DROPSET)\b/.test(tail);
      const setType: WorkoutSetType = isFailure
        ? 'failure'
        : isWarmup
          ? 'warmup'
          : isDrop
            ? 'dropset'
            : /^\d+$/.test(marker)
              ? 'normal'
              : parseSetTypeToken(marker);

      const nextSet: WorkoutSetDraft = {
        set_number: currentExercise.sets.length + 1,
        set_type: setType,
        weight_kg: weightKg,
        reps: Number.isFinite(reps) ? reps : 0,
        duration_s: null,
        distance_m: null,
        is_pr: /\bPR\b|🏆|⭐/.test(tail),
      };
      currentExercise.sets.push(nextSet);
      continue;
    }

    const bw = SET_LINE_BODYWEIGHT.exec(line);
    if (bw && bw[1] && bw[2]) {
      if (!currentExercise) {
        currentExercise = {
          name: 'Ejercicio',
          muscle_primary: 'other',
          sets: [],
        };
      }
      const tail = (bw[3] ?? '').toUpperCase();
      currentExercise.sets.push({
        set_number: currentExercise.sets.length + 1,
        set_type: /\b(F|FALLO|FAILURE)\b/.test(tail) ? 'failure' : parseSetTypeToken(bw[1]),
        weight_kg: 0,
        reps: Number.parseInt(bw[2], 10),
        duration_s: null,
        distance_m: null,
        is_pr: /\bPR\b|🏆/.test(tail),
      });
      continue;
    }

    const simple = SET_LINE_SIMPLE.exec(line);
    if (simple && simple[1] && simple[3]) {
      if (!currentExercise) {
        currentExercise = {
          name: 'Ejercicio',
          muscle_primary: 'other',
          sets: [],
        };
      }
      const tail = (simple[4] ?? '').toUpperCase();
      const setType: WorkoutSetType = /\b(F|FALLO|FAILURE)\b/.test(tail)
        ? 'failure'
        : /\b(W|WARMUP|CALENTAMIENTO)\b/.test(tail)
          ? 'warmup'
          : /\b(D|DROP|DROPSET)\b/.test(tail)
            ? 'dropset'
            : 'normal';
      currentExercise.sets.push({
        set_number: currentExercise.sets.length + 1,
        set_type: setType,
        weight_kg: parseWeightKg(simple[1], simple[2]),
        reps: Number.parseInt(simple[3], 10),
        duration_s: null,
        distance_m: null,
        is_pr: /\bPR\b|🏆/.test(tail),
      });
      continue;
    }

    if (IGNORE_HEADER_RE.test(line)) {
      if (durationS === 0) {
        const inlineDur = parseDurationSeconds(line);
        if (inlineDur > 0) durationS = inlineDur;
      }
      continue;
    }

    if (line.startsWith('http://') || line.startsWith('https://')) continue;

    // Standalone title on first line if no exercise started yet and next line doesn't look like a set
    const nextLine = lines[i + 1] ?? '';
    const nextIsSet =
      SET_LINE_WITH_INDEX.test(nextLine) ||
      SET_LINE_SIMPLE.test(nextLine) ||
      SET_LINE_BODYWEIGHT.test(nextLine);

    if (!title && !currentExercise && !nextIsSet && exercises.length === 0) {
      title = line.replace(/^#+\s*/, '').slice(0, 200);
      continue;
    }

    // Exercise heading
    commitCurrent();
    const cleanName = line.replace(/^#+\s*/, '').replace(/:$/, '').trim().slice(0, 140);
    if (cleanName) {
      currentExercise = {
        name: cleanName,
        muscle_primary: guessMuscleFromExerciseName(cleanName),
        sets: [],
      };
    }
  }

  commitCurrent();

  return {
    kind: 'strength_app',
    title: title || (exercises.length > 0 ? 'Sesión importada desde texto' : 'Entrenamiento'),
    local_date: localDate,
    duration_s: durationS,
    total_volume_kg: reportedVolume,
    total_sets: reportedSets,
    feeling: null,
    effort_rpe: null,
    calories: null,
    muscle_load: {},
    source: 'text_parse',
    raw_summary: rawText.slice(0, 10000),
    parser_version: 'text-v1',
    details: {},
    notes: '',
    exercises,
  };
}
