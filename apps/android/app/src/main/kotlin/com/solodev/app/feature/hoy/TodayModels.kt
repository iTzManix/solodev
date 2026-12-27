package com.solodev.app.feature.hoy

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class TodayOverviewPayload(
  @SerialName("local_date") val localDate: String = "",
  val profile: ProfileSummary = ProfileSummary(),
  @SerialName("active_cycle") val activeCycle: CycleSummary? = null,
  @SerialName("agenda_blocks") val agendaBlocks: List<AgendaBlock> = emptyList(),
  val habits: List<HabitItem> = emptyList(),
  @SerialName("habit_logs_today") val habitLogsToday: List<HabitLogItem> = emptyList(),
  @SerialName("habit_streaks") val habitStreaks: List<HabitStreakItem> = emptyList(),
  @SerialName("tasks_today") val tasksToday: List<TodayTaskItem> = emptyList(),
  val checkin: DailyCheckinItem? = null,
  val score: DailyScoreBreakdown = DailyScoreBreakdown(),
  @SerialName("fitness_today") val fitnessToday: FitnessTodaySummary? = null,
  @SerialName("money_today") val moneyToday: MoneyTodaySummary? = null,
  @SerialName("mind_today") val mindToday: MindTodaySummary? = null,
  @SerialName("nutrition_today") val nutritionToday: NutritionTodaySummary? = null,
)

@Serializable
data class ProactiveNotificationPrefs(
  val enabled: Boolean = true,
  @SerialName("offsets_min") val offsetsMin: List<Int> = listOf(15, 5, 0),
  @SerialName("sleep_offsets_min") val sleepOffsetsMin: List<Int> = listOf(15),
  @SerialName("checkin_offsets_min") val checkinOffsetsMin: List<Int> = listOf(15, 0),
  @SerialName("habit_offsets_min") val habitOffsetsMin: List<Int> = listOf(5, 0),
  val sections: Map<String, Boolean> = defaultSections(),
) {
  fun isSectionEnabled(slug: String): Boolean = sections[slug] ?: true

  companion object {
    fun defaultSections(): Map<String, Boolean> = mapOf(
      "deep_work" to true,
      "fitness" to true,
      "nutrition" to true,
      "study" to true,
      "routine" to true,
      "money" to true,
      "leisure" to true,
      "sleep" to true,
    )
  }
}

@Serializable
data class ProfileSummary(
  @SerialName("display_name") val displayName: String = "",
  val timezone: String = "America/La_Paz",
  val currency: String = "BOB",
  @SerialName("checkin_time") val checkinTime: String = "20:45:00",
  @SerialName("notification_prefs") val notificationPrefs: ProactiveNotificationPrefs? = null,
)

@Serializable
data class CycleSummary(
  val id: String = "",
  val name: String = "",
  @SerialName("starts_on") val startsOn: String = "",
  @SerialName("ends_on") val endsOn: String = "",
)

@Serializable
data class AgendaBlock(
  @SerialName("block_id") val blockId: String = "",
  @SerialName("local_date") val localDate: String = "",
  @SerialName("original_date") val originalDate: String = "",
  @SerialName("is_recurring") val isRecurring: Boolean = false,
  val title: String = "",
  @SerialName("category_id") val categoryId: String? = null,
  @SerialName("category_slug") val categorySlug: String? = null,
  val weekdays: List<Int> = emptyList(),
  @SerialName("start_time") val startTime: String = "00:00",
  @SerialName("end_time") val endTime: String = "00:30",
  @SerialName("crosses_midnight") val crossesMidnight: Boolean = false,
  @SerialName("is_key_block") val isKeyBlock: Boolean = false,
  val notes: String = "",
  val location: String = "",
  @SerialName("is_override") val isOverride: Boolean = false,
  @SerialName("completed_at") val completedAt: String? = null,
)

@Serializable
data class HabitItem(
  val id: String = "",
  val name: String = "",
  @SerialName("category_slug") val categorySlug: String? = null,
  val polarity: String = "build",
  val kind: String = "check",
  @SerialName("target_value") val targetValue: Double = 1.0,
  val unit: String = "",
  @SerialName("points_weight") val pointsWeight: Int = 3,
  @SerialName("remind_at") val remindAt: String? = null,
)

@Serializable
data class HabitLogItem(
  val id: String? = null,
  @SerialName("habit_id") val habitId: String = "",
  @SerialName("local_date") val localDate: String = "",
  val status: String = "done",
  val value: Double? = null,
)

@Serializable
data class HabitStreakItem(
  @SerialName("habit_id") val habitId: String = "",
  @SerialName("current_streak") val currentStreak: Int = 0,
  @SerialName("best_streak") val bestStreak: Int = 0,
  @SerialName("rate_30d") val rate30d: Double = 0.0,
)

@Serializable
data class TodayTaskItem(
  val id: String = "",
  @SerialName("board_id") val boardId: String = "",
  @SerialName("column_id") val columnId: String = "",
  @SerialName("column_name") val columnName: String = "",
  @SerialName("column_is_done") val columnIsDone: Boolean = false,
  @SerialName("category_slug") val categorySlug: String? = null,
  val title: String = "",
  val priority: Int = 2,
  @SerialName("completed_at") val completedAt: String? = null,
)

@Serializable
data class DailyCheckinItem(
  val id: String? = null,
  @SerialName("local_date") val localDate: String = "",
  val score: Int = 0,
  val mood: Int? = null,
  val energy: Int? = null,
  @SerialName("sleep_hours") val sleepHours: Double? = null,
  @SerialName("wins_note") val winsNote: String? = null,
  @SerialName("improve_note") val improveNote: String? = null,
  @SerialName("checked_in_at") val checkedInAt: String? = null,
)

@Serializable
data class DailyScoreBreakdown(
  val total: Int = 0,
  val normalized: Boolean = true,
  @SerialName("active_weight") val activeWeight: Int = 100,
)

@Serializable
data class FitnessTodaySummary(
  @SerialName("sessions_count") val sessionsCount: Int = 0,
  @SerialName("total_sets") val totalSets: Int = 0,
  @SerialName("total_volume_kg") val totalVolumeKg: Double = 0.0,
)

@Serializable
data class MoneyTodaySummary(
  @SerialName("expense_bob") val expenseBob: Double = 0.0,
  @SerialName("income_bob") val incomeBob: Double = 0.0,
  @SerialName("tx_count") val txCount: Int = 0,
)

@Serializable
data class MindTodaySummary(
  @SerialName("reading_minutes") val readingMinutes: Int = 0,
  @SerialName("meditation_minutes") val meditationMinutes: Int = 0,
)

@Serializable
data class NutritionTodaySummary(
  val kcal: Double = 0.0,
  @SerialName("clean_meals_count") val cleanMealsCount: Int = 0,
  @SerialName("clean_meals_target") val cleanMealsTarget: Int = 3,
  @SerialName("water_ml") val waterMl: Int = 0,
  @SerialName("water_ml_target") val waterMlTarget: Int = 3000,
)
