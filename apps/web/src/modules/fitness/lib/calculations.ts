import { addDays, getIsoWeekday } from '@/shared/lib/date';
import type {
  FitnessGoalMetric,
  MuscleGroup,
  WorkoutExerciseDraft,
  WorkoutFeeling,
  WorkoutKind,
} from '@/modules/fitness/types';

export const WORKOUT_KIND_LABELS: Record<WorkoutKind, string> = {
  strength_app: 'Gym / Fuerza',
  dance: 'Baile',
  mma: 'MMA',
  calisthenics: 'Calistenia',
  cardio: 'Cardio',
  walk: 'Caminata',
  other: 'Otro',
};

export const FEELING_LABELS: Record<WorkoutFeeling, string> = {
  terrible: 'Pesado',
  bad: 'Bajo',
  ok: 'Normal',
  good: 'Bien',
  great: 'Excelente',
};

export const GOAL_METRIC_LABELS: Record<FitnessGoalMetric, string> = {
  sessions_per_week: 'Sesiones / semana',
  volume_per_week: 'Volumen / semana (kg)',
  minutes_per_week: 'Minutos / semana',
  exercise_1rm: '1RM objetivo (kg)',
};

export const MUSCLE_LABELS: Record<MuscleGroup, string> = {
  chest: 'Pecho',
  upper_back: 'Espalda alta',
  lats: 'Dorsales',
  lower_back: 'Lumbar',
  front_delts: 'Hombro frontal',
  side_delts: 'Hombro lateral',
  rear_delts: 'Hombro posterior',
  biceps: 'Bíceps',
  triceps: 'Tríceps',
  forearms: 'Antebrazos',
  quads: 'Cuádriceps',
  hamstrings: 'Isquiotibiales',
  glutes: 'Glúteos',
  calves: 'Gemelos',
  abs: 'Abdomen',
  obliques: 'Oblicuos',
  full_body: 'Cuerpo completo',
  cardio: 'Cardio',
  other: 'Otro',
};

const MUSCLE_ALIASES: Record<string, MuscleGroup> = {
  chest: 'chest',
  pecho: 'chest',
  pectoral: 'chest',
  pectorals: 'chest',
  upper_back: 'upper_back',
  'upper back': 'upper_back',
  'espalda alta': 'upper_back',
  'espalda superior': 'upper_back',
  back: 'upper_back',
  espalda: 'upper_back',
  traps: 'upper_back',
  lats: 'lats',
  dorsal: 'lats',
  dorsales: 'lats',
  lower_back: 'lower_back',
  'lower back': 'lower_back',
  lumbar: 'lower_back',
  front_delts: 'front_delts',
  'front delts': 'front_delts',
  'front delt': 'front_delts',
  'hombro frontal': 'front_delts',
  'deltoide frontal': 'front_delts',
  'deltoides frontal': 'front_delts',
  shoulders: 'front_delts',
  delts: 'front_delts',
  hombros: 'front_delts',
  side_delts: 'side_delts',
  'side delts': 'side_delts',
  'lateral delts': 'side_delts',
  'hombro lateral': 'side_delts',
  'deltoide lateral': 'side_delts',
  'deltoides lateral': 'side_delts',
  rear_delts: 'rear_delts',
  'rear delts': 'rear_delts',
  'hombro posterior': 'rear_delts',
  'deltoide posterior': 'rear_delts',
  'deltoides posterior': 'rear_delts',
  biceps: 'biceps',
  bíceps: 'biceps',
  bicep: 'biceps',
  triceps: 'triceps',
  tríceps: 'triceps',
  tricep: 'triceps',
  forearms: 'forearms',
  forearm: 'forearms',
  antebrazo: 'forearms',
  antebrazos: 'forearms',
  quads: 'quads',
  quadriceps: 'quads',
  cuadriceps: 'quads',
  cuádriceps: 'quads',
  legs: 'quads',
  piernas: 'quads',
  hamstrings: 'hamstrings',
  isquiotibiales: 'hamstrings',
  isquios: 'hamstrings',
  glutes: 'glutes',
  gluteos: 'glutes',
  glúteos: 'glutes',
  calves: 'calves',
  gemelos: 'calves',
  abs: 'abs',
  abdominals: 'abs',
  core: 'abs',
  abdomen: 'abs',
  obliques: 'obliques',
  oblicuos: 'obliques',
  full_body: 'full_body',
  'full body': 'full_body',
  'cuerpo completo': 'full_body',
  cardio: 'cardio',
};

export function normalizeMuscleKey(raw: string | undefined | null): MuscleGroup {
  if (!raw) return 'other';
  const normalized = raw
    .trim()
    .toLowerCase()
    .replace(/[-]+/g, ' ')
    .replace(/\s+/g, ' ');
  return MUSCLE_ALIASES[normalized] ?? MUSCLE_ALIASES[normalized.replace(/ /g, '_')] ?? 'other';
}

export function getMuscleLabel(key: string): string {
  const normalized = normalizeMuscleKey(key);
  if (normalized !== 'other' || key === 'other') {
    return MUSCLE_LABELS[normalized];
  }
  return key.replace(/_/g, ' ');
}

export function estimateEpley1RM(weightKg: number, reps: number): number {
  if (!Number.isFinite(weightKg) || weightKg <= 0 || !Number.isFinite(reps) || reps <= 0) {
    return 0;
  }
  if (reps === 1) return Math.round(weightKg * 10) / 10;
  return Math.round(weightKg * (1 + reps / 30) * 10) / 10;
}

export function computeWorkoutTotals(exercises: WorkoutExerciseDraft[]): {
  totalSets: number;
  workingSets: number;
  failureSets: number;
  totalVolumeKg: number;
  recordsCount: number;
} {
  let totalSets = 0;
  let workingSets = 0;
  let failureSets = 0;
  let totalVolumeKg = 0;
  let recordsCount = 0;

  for (const exercise of exercises) {
    for (const set of exercise.sets) {
      totalSets += 1;
      if (set.set_type !== 'warmup') {
        workingSets += 1;
        if (set.weight_kg !== null && set.reps !== null) {
          totalVolumeKg += set.weight_kg * set.reps;
        }
      }
      if (set.set_type === 'failure') {
        failureSets += 1;
      }
      if (set.is_pr) {
        recordsCount += 1;
      }
    }
  }

  return {
    totalSets,
    workingSets,
    failureSets,
    totalVolumeKg: Math.round(totalVolumeKg * 100) / 100,
    recordsCount,
  };
}

export function formatDurationSeconds(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  if (safe === 0) return '0 m';
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  if (hours === 0) return `${Math.max(1, mins)} m`;
  if (mins === 0) return `${hours} h`;
  return `${hours} h ${mins} m`;
}

export function formatVolumeKg(volumeKg: number): string {
  return `${new Intl.NumberFormat('es-BO', {
    maximumFractionDigits: volumeKg % 1 === 0 ? 0 : 1,
  }).format(volumeKg)} kg`;
}

export function computeWeeklyGoalStreak(
  sessionsByWeekStart: Record<string, number>,
  targetSessions: number,
  currentWeekStart: string,
  lookbackWeeks = 52,
): { currentWeeks: number; bestWeeks: number } {
  const safeTarget = Math.max(1, Math.ceil(targetSessions));
  let bestWeeks = 0;
  let running = 0;

  for (let i = lookbackWeeks - 1; i >= 0; i -= 1) {
    const wk = addDays(currentWeekStart, -i * 7);
    const count = sessionsByWeekStart[wk] ?? 0;
    if (count >= safeTarget) {
      running += 1;
      if (running > bestWeeks) bestWeeks = running;
    } else if (wk < currentWeekStart) {
      running = 0;
    }
  }

  let currentWeeks = 0;
  for (let i = 0; i < lookbackWeeks; i += 1) {
    const wk = addDays(currentWeekStart, -i * 7);
    const count = sessionsByWeekStart[wk] ?? 0;
    if (count >= safeTarget) {
      currentWeeks += 1;
    } else if (wk === currentWeekStart) {
      // Week still in progress keeps previous closed streak alive
      continue;
    } else {
      break;
    }
  }

  return { currentWeeks, bestWeeks };
}

export function getWeekStartForLocalDate(localDate: string, weekStartsOn = 1): string {
  const iso = getIsoWeekday(localDate);
  const start = weekStartsOn === 7 ? 7 : 1;
  const offset = (iso - start + 7) % 7;
  return addDays(localDate, -offset);
}
