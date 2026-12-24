package com.solodev.app.feature.fitness

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class FitnessSummaryPayload(
  @SerialName("reference_date") val referenceDate: String = "",
  @SerialName("sessions_30d") val sessions30d: Int = 0,
  @SerialName("current_week") val currentWeek: FitnessCurrentWeek = FitnessCurrentWeek(),
  @SerialName("weekly_streak") val weeklyStreak: WeeklyStreakSummary = WeeklyStreakSummary(),
  @SerialName("weekly_volume") val weeklyVolume: List<WeeklyVolumePoint> = emptyList(),
  @SerialName("muscle_load_30d") val muscleLoad30d: Map<String, Double> = emptyMap(),
  @SerialName("active_goals") val activeGoals: List<ActiveGoalWithMeta> = emptyList(),
  @SerialName("latest_body_metric") val latestBodyMetric: BodyMetricRow? = null,
)

@Serializable
data class FitnessCurrentWeek(
  @SerialName("week_start") val weekStart: String = "",
  @SerialName("week_end") val weekEnd: String = "",
  @SerialName("sessions_count") val sessionsCount: Int = 0,
  @SerialName("volume_kg") val volumeKg: Double = 0.0,
  @SerialName("duration_min") val durationMin: Int = 0,
  @SerialName("total_sets") val totalSets: Int = 0,
  @SerialName("records_count") val recordsCount: Int = 0,
)

@Serializable
data class WeeklyStreakSummary(
  @SerialName("current_weeks") val currentWeeks: Int = 0,
  @SerialName("best_weeks") val bestWeeks: Int = 0,
  @SerialName("target_sessions") val targetSessions: Int = 4,
  @SerialName("current_week_sessions") val currentWeekSessions: Int = 0,
  @SerialName("has_explicit_goal") val hasExplicitGoal: Boolean = false,
)

@Serializable
data class WeeklyVolumePoint(
  @SerialName("week_start") val weekStart: String = "",
  @SerialName("sessions_count") val sessionsCount: Int = 0,
  @SerialName("volume_kg") val volumeKg: Double = 0.0,
  @SerialName("duration_min") val durationMin: Int = 0,
  @SerialName("total_sets") val totalSets: Int = 0,
)

@Serializable
data class ActiveGoalWithMeta(
  val id: String = "",
  val title: String = "",
  val metric: String = "sessions_per_week",
  @SerialName("exercise_id") val exerciseId: String? = null,
  @SerialName("exercise_name") val exerciseName: String? = null,
  @SerialName("target_value") val targetValue: Double = 0.0,
  val deadline: String? = null,
  @SerialName("is_active") val isActive: Boolean = true,
)

@Serializable
data class FitnessGoalRow(
  val id: String = "",
  val title: String = "",
  val metric: String = "sessions_per_week",
  @SerialName("exercise_id") val exerciseId: String? = null,
  @SerialName("target_value") val targetValue: Double = 0.0,
  val deadline: String? = null,
  @SerialName("is_active") val isActive: Boolean = true,
)

@Serializable
data class BodyMetricRow(
  val id: String = "",
  @SerialName("local_date") val localDate: String = "",
  @SerialName("weight_kg") val weightKg: Double? = null,
  @SerialName("waist_cm") val waistCm: Double? = null,
  @SerialName("body_fat_pct") val bodyFatPct: Double? = null,
  val note: String = "",
)

@Serializable
data class WorkoutSessionRow(
  val id: String = "",
  val kind: String = "strength_app",
  val title: String = "",
  @SerialName("local_date") val localDate: String = "",
  @SerialName("started_at") val startedAt: String? = null,
  @SerialName("duration_s") val durationS: Int = 0,
  @SerialName("total_volume_kg") val totalVolumeKg: Double = 0.0,
  @SerialName("total_sets") val totalSets: Int = 0,
  @SerialName("records_count") val recordsCount: Int = 0,
  val feeling: String? = null,
  @SerialName("effort_rpe") val effortRpe: Double? = null,
  val calories: Int? = null,
  @SerialName("muscle_load") val muscleLoad: Map<String, Double> = emptyMap(),
  val source: String = "manual",
  val notes: String = "",
)

@Serializable
data class WorkoutSetRow(
  val id: String = "",
  @SerialName("session_id") val sessionId: String = "",
  @SerialName("exercise_id") val exerciseId: String = "",
  @SerialName("exercise_order") val exerciseOrder: Int = 0,
  @SerialName("set_number") val setNumber: Int = 1,
  @SerialName("set_type") val setType: String = "normal",
  @SerialName("weight_kg") val weightKg: Double? = null,
  val reps: Int? = null,
  @SerialName("duration_s") val durationS: Int? = null,
  @SerialName("distance_m") val distanceM: Double? = null,
  @SerialName("is_pr") val isPr: Boolean = false,
)

@Serializable
data class ExerciseRow(
  val id: String = "",
  val name: String = "",
  @SerialName("name_es") val nameEs: String = "",
  @SerialName("muscle_primary") val musclePrimary: String = "other",
  val equipment: String = "",
)

@Serializable
data class ExerciseProgressionPoint(
  @SerialName("session_id") val sessionId: String = "",
  @SerialName("local_date") val localDate: String = "",
  @SerialName("session_title") val sessionTitle: String = "",
  @SerialName("max_weight_kg") val maxWeightKg: Double = 0.0,
  @SerialName("best_e1rm_kg") val bestE1rmKg: Double = 0.0,
  @SerialName("total_volume_kg") val totalVolumeKg: Double = 0.0,
  @SerialName("working_sets") val workingSets: Int = 0,
  @SerialName("failure_sets") val failureSets: Int = 0,
  @SerialName("has_pr") val hasPr: Boolean = false,
)

data class WorkoutSessionDetailExercise(
  val exerciseId: String,
  val name: String,
  val musclePrimary: String,
  val equipment: String,
  val sets: List<WorkoutSetRow>,
)

data class WorkoutSessionDetail(
  val session: WorkoutSessionRow,
  val exercises: List<WorkoutSessionDetailExercise>,
)

@Serializable
data class WorkoutSetDraft(
  @SerialName("set_number") val setNumber: Int = 1,
  @SerialName("set_type") val setType: String = "normal",
  @SerialName("weight_kg") val weightKg: Double? = null,
  val reps: Int? = null,
  @SerialName("duration_s") val durationS: Int? = null,
  @SerialName("distance_m") val distanceM: Double? = null,
  @SerialName("is_pr") val isPr: Boolean = false,
)

@Serializable
data class WorkoutExerciseDraft(
  @SerialName("exercise_id") val exerciseId: String? = null,
  val name: String = "",
  @SerialName("name_es") val nameEs: String = "",
  @SerialName("muscle_primary") val musclePrimary: String = "other",
  val equipment: String = "",
  val sets: List<WorkoutSetDraft> = emptyList(),
)

@Serializable
data class WorkoutSessionDraft(
  val id: String? = null,
  val kind: String = "strength_app",
  val title: String = "",
  @SerialName("local_date") val localDate: String = "",
  @SerialName("duration_s") val durationS: Int = 0,
  @SerialName("total_volume_kg") val totalVolumeKg: Double? = null,
  @SerialName("total_sets") val totalSets: Int? = null,
  @SerialName("records_count") val recordsCount: Int? = null,
  val feeling: String? = null,
  @SerialName("effort_rpe") val effortRpe: Double? = null,
  val calories: Int? = null,
  @SerialName("muscle_load") val muscleLoad: Map<String, Double> = emptyMap(),
  val source: String = "manual",
  @SerialName("parser_version") val parserVersion: String? = null,
  val notes: String = "",
  val exercises: List<WorkoutExerciseDraft> = emptyList(),
)

@Serializable
data class ParsedTilePayload(
  @SerialName("tile_index") val tileIndex: Int = 0,
  @SerialName("is_header_tile") val isHeaderTile: Boolean = false,
  val title: String? = null,
  @SerialName("local_date") val localDate: String? = null,
  @SerialName("duration_s") val durationS: Int? = null,
  @SerialName("total_volume_kg") val totalVolumeKg: Double? = null,
  @SerialName("total_sets") val totalSets: Int? = null,
  @SerialName("records_count") val recordsCount: Int? = null,
  val calories: Int? = null,
  val feeling: String? = null,
  @SerialName("muscle_load") val muscleLoad: Map<String, Double> = emptyMap(),
  val exercises: List<WorkoutExerciseDraft> = emptyList(),
)

@Serializable
data class ParseTileApiResponse(
  val tile: ParsedTilePayload? = null,
)

@Serializable
data class ParseTextApiResponse(
  val draft: WorkoutSessionDraft? = null,
)

data class CrossValidationWarning(
  val code: String,
  val message: String,
)

data class WorkoutTotals(
  val totalVolumeKg: Double,
  val totalSets: Int,
  val recordsCount: Int,
)

object FitnessLabels {
  val kindOptions = listOf(
    "all" to "Todo",
    "strength_app" to "Gym / Fuerza",
    "dance" to "Baile",
    "mma" to "MMA",
    "calisthenics" to "Calistenia",
    "cardio" to "Cardio",
    "walk" to "Caminata",
    "other" to "Otro",
  )

  fun kindLabel(kind: String): String = when (kind) {
    "strength_app" -> "Gym / Fuerza"
    "dance" -> "Baile"
    "mma" -> "MMA"
    "calisthenics" -> "Calistenia"
    "cardio" -> "Cardio"
    "walk" -> "Caminata"
    else -> "Otro"
  }

  fun muscleLabel(muscle: String): String = when (muscle.lowercase().trim()) {
    "chest", "pecho" -> "Pecho"
    "upper_back", "espalda superior", "espalda alta", "back", "espalda" -> "Espalda alta"
    "lats", "dorsal", "dorsales" -> "Dorsales"
    "lower_back", "lumbar" -> "Lumbar"
    "front_delts", "deltoide frontal", "hombro frontal", "shoulders", "hombros" -> "Hombro frontal"
    "side_delts", "deltoide lateral", "hombro lateral" -> "Hombro lateral"
    "rear_delts", "deltoide posterior", "hombro posterior" -> "Hombro posterior"
    "biceps", "bíceps" -> "Bíceps"
    "triceps", "tríceps" -> "Tríceps"
    "forearms", "antebrazo", "antebrazos" -> "Antebrazos"
    "quads", "quadriceps", "cuadriceps", "cuádriceps", "legs", "piernas" -> "Cuádriceps"
    "hamstrings", "isquiotibiales", "isquios", "femorales" -> "Isquios"
    "glutes", "gluteos", "glúteos" -> "Glúteos"
    "calves", "pantorrillas", "gemelos" -> "Gemelos"
    "abs", "core", "abdomen" -> "Abdomen"
    "obliques", "oblicuos" -> "Oblicuos"
    "full_body", "cuerpo completo" -> "Cuerpo completo"
    "cardio" -> "Cardio"
    else -> "Otros"
  }

  fun setTypeBadge(type: String): String = when (type.lowercase().trim()) {
    "warmup", "w", "c" -> "W"
    "dropset", "drop", "d" -> "D"
    "failure", "f" -> "F"
    else -> "N"
  }

  fun setRowBadge(type: String, setNumber: Int): String = when (type.lowercase().trim()) {
    "warmup", "w", "c" -> "W"
    "dropset", "drop", "d" -> "D"
    "failure", "f" -> "F"
    else -> setNumber.coerceAtLeast(1).toString()
  }

  fun setTypeLabel(type: String): String = when (type.lowercase().trim()) {
    "warmup", "w", "c" -> "Calentamiento"
    "dropset", "drop", "d" -> "Descendiente"
    "failure", "f" -> "Fallo"
    else -> "Normal"
  }

  val feelingOptions = listOf(
    "great" to "Genial",
    "good" to "Bien",
    "ok" to "Normal",
    "bad" to "Bajo",
    "terrible" to "Pesado",
  )

  fun feelingLabel(feeling: String?): String = when (feeling?.lowercase()?.trim()) {
    "great", "genial" -> "Genial"
    "good", "bien" -> "Bien"
    "ok", "normal", "regular" -> "Normal"
    "bad", "tired", "bajo", "mal" -> "Bajo"
    "terrible", "pesado" -> "Pesado"
    else -> "Sin definir"
  }

  val goalMetrics = listOf(
    "sessions_per_week" to "Sesiones / semana",
    "volume_per_week" to "Volumen / semana (kg)",
    "minutes_per_week" to "Minutos / semana",
    "exercise_1rm" to "1RM objetivo (kg)",
  )

  fun goalMetricLabel(metric: String): String = when (metric) {
    "sessions_per_week" -> "ses/sem"
    "volume_per_week" -> "kg/sem"
    "minutes_per_week" -> "min/sem"
    "exercise_1rm" -> "kg 1RM"
    else -> ""
  }

  fun formatVolume(volumeKg: Double): String {
    val rounded = kotlin.math.round(volumeKg).toLong()
    return if (rounded >= 1000L) {
      val k = rounded / 1000.0
      String.format(java.util.Locale.US, "%.1fk kg", k)
    } else {
      "$rounded kg"
    }
  }
}
