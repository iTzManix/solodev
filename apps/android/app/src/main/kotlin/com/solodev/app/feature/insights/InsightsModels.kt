package com.solodev.app.feature.insights

import com.solodev.app.core.design.CategoryTone
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import java.util.Locale
import kotlin.math.abs
import kotlin.math.roundToInt
import kotlin.math.sqrt

@Serializable
data class DailyCrossPoint(
  @SerialName("local_date") val localDate: String = "",
  val score: Double? = null,
  val mood: Double? = null,
  val energy: Double? = null,
  @SerialName("sleep_hours") val sleepHours: Double? = null,
  @SerialName("workout_sessions") val workoutSessions: Int = 0,
  @SerialName("workout_volume_kg") val workoutVolumeKg: Double = 0.0,
  @SerialName("workout_minutes") val workoutMinutes: Int = 0,
  @SerialName("clean_meals") val cleanMeals: Int = 0,
  @SerialName("total_meals") val totalMeals: Int = 0,
  @SerialName("water_ml") val waterMl: Int = 0,
  @SerialName("reading_minutes") val readingMinutes: Int = 0,
  @SerialName("reading_pages") val readingPages: Int = 0,
  @SerialName("meditation_minutes") val meditationMinutes: Int = 0,
  @SerialName("habits_done") val habitsDone: Int = 0,
  @SerialName("habits_relapsed") val habitsRelapsed: Int = 0,
  @SerialName("expense_bob") val expenseBob: Double = 0.0,
  @SerialName("income_bob") val incomeBob: Double = 0.0,
  @SerialName("cooldown_saved_bob") val cooldownSavedBob: Double = 0.0,
)

@Serializable
data class HabitWeeklyStat(
  val id: String = "",
  val name: String = "",
  val polarity: String = "build",
  @SerialName("done_7d") val done7d: Int = 0,
  @SerialName("relapsed_7d") val relapsed7d: Int = 0,
  @SerialName("expected_7d") val expected7d: Int = 0,
  @SerialName("rate_7d") val rate7d: Int = 0,
  @SerialName("current_streak") val currentStreak: Int = 0,
)

@Serializable
data class WeeklyWinNote(
  @SerialName("local_date") val localDate: String = "",
  @SerialName("wins_note") val winsNote: String = "",
  @SerialName("improve_note") val improveNote: String = "",
  val score: Int = 0,
)

@Serializable
data class WeeklyCycleSummary(
  val id: String = "",
  val name: String = "",
  @SerialName("starts_on") val startsOn: String = "",
  @SerialName("ends_on") val endsOn: String = "",
)

@Serializable
data class WeeklyCycleGoalSummary(
  val id: String = "",
  val title: String = "",
  val priority: Int = 1,
  @SerialName("progress_pct") val progressPct: Int = 0,
)

@Serializable
data class WeeklyReviewSummary(
  @SerialName("avg_score") val avgScore: Double? = null,
  @SerialName("prev_avg_score") val prevAvgScore: Double? = null,
  @SerialName("checkins_count") val checkinsCount: Int = 0,
  @SerialName("avg_sleep_hours") val avgSleepHours: Double? = null,
  @SerialName("avg_energy") val avgEnergy: Double? = null,
  @SerialName("avg_mood") val avgMood: Double? = null,
  @SerialName("workout_sessions") val workoutSessions: Int = 0,
  @SerialName("prev_workout_sessions") val prevWorkoutSessions: Int = 0,
  @SerialName("workout_volume_kg") val workoutVolumeKg: Double = 0.0,
  @SerialName("workout_minutes") val workoutMinutes: Int = 0,
  @SerialName("clean_meals_total") val cleanMealsTotal: Int = 0,
  @SerialName("clean_days_count") val cleanDaysCount: Int = 0,
  @SerialName("avg_water_ml") val avgWaterMl: Int = 0,
  @SerialName("water_target_ml") val waterTargetMl: Int = 3000,
  @SerialName("clean_meals_target") val cleanMealsTarget: Int = 3,
  @SerialName("reading_minutes") val readingMinutes: Int = 0,
  @SerialName("reading_pages") val readingPages: Int = 0,
  @SerialName("meditation_minutes") val meditationMinutes: Int = 0,
  @SerialName("expense_bob") val expenseBob: Double = 0.0,
  @SerialName("prev_expense_bob") val prevExpenseBob: Double = 0.0,
  @SerialName("income_bob") val incomeBob: Double = 0.0,
  @SerialName("cooldown_saved_bob") val cooldownSavedBob: Double = 0.0,
  @SerialName("cooldown_skipped_count") val cooldownSkippedCount: Int = 0,
  @SerialName("active_cycle") val activeCycle: WeeklyCycleSummary? = null,
  @SerialName("cycle_goals") val cycleGoals: List<WeeklyCycleGoalSummary> = emptyList(),
  val wins: List<WeeklyWinNote> = emptyList(),
  @SerialName("habits_performance") val habitsPerformance: List<HabitWeeklyStat> = emptyList(),
  @SerialName("weekly_journal_exists") val weeklyJournalExists: Boolean = false,
)

@Serializable
data class CrossModuleOverview(
  @SerialName("reference_date") val referenceDate: String = "",
  @SerialName("from_date") val fromDate: String = "",
  val days: Int = 30,
  @SerialName("week_start") val weekStart: String = "",
  @SerialName("week_end") val weekEnd: String = "",
  @SerialName("daily_series") val dailySeries: List<DailyCrossPoint> = emptyList(),
  @SerialName("weekly_review") val weeklyReview: WeeklyReviewSummary = WeeklyReviewSummary(),
)

data class CorrelationInsight(
  val id: String,
  val title: String,
  val headline: String,
  val detail: String,
  val sampleLabel: String,
  val correlationR: Double?,
  val tone: CategoryTone,
  val positive: Boolean,
)

private fun round1(v: Double): Double = (v * 10.0).roundToInt() / 10.0
private fun formatBs(v: Double): String = String.format(Locale.US, "Bs %.2f", v)

fun computePearson(pairs: List<Pair<Double, Double>>): Double? {
  if (pairs.size < 5) return null
  val meanX = pairs.sumOf { it.first } / pairs.size
  val meanY = pairs.sumOf { it.second } / pairs.size
  var cov = 0.0
  var varX = 0.0
  var varY = 0.0
  for ((x, y) in pairs) {
    val dx = x - meanX
    val dy = y - meanY
    cov += dx * dy
    varX += dx * dx
    varY += dy * dy
  }
  val denom = sqrt(varX * varY)
  if (!denom.isFinite() || denom <= 1e-9) return null
  return ((cov / denom) * 100.0).roundToInt() / 100.0
}

fun computeCorrelations(overview: CrossModuleOverview): List<CorrelationInsight> {
  val days = overview.dailySeries
  val rev = overview.weeklyReview

  // 1. Sueño y punteo vs. Ejercicio
  val sleepPairs = days.filter { it.sleepHours != null && it.score != null }
    .map { it.sleepHours!! to it.score!! }
  val rSleep = computePearson(sleepPairs)
  val goodSleep = days.filter { (it.sleepHours ?: -1.0) >= 7.0 }
  val shortSleep = days.filter { it.sleepHours != null && it.sleepHours < 7.0 }
  val sleepCard = if (goodSleep.size >= 2 && shortSleep.size >= 2) {
    val goodScore = goodSleep.mapNotNull { it.score }.average()
    val shortScore = shortSleep.mapNotNull { it.score }.average()
    val goodGym = ((goodSleep.count { it.workoutSessions > 0 }.toDouble() / goodSleep.size) * 100).roundToInt()
    val shortGym = ((shortSleep.count { it.workoutSessions > 0 }.toDouble() / shortSleep.size) * 100).roundToInt()
    val delta = if (goodScore.isFinite() && shortScore.isFinite()) round1(goodScore - shortScore) else 0.0
    CorrelationInsight(
      id = "sleep_fitness",
      title = "Sueño y punteo vs. Ejercicio",
      headline = "${if (delta >= 0) "+" else ""}$delta pts con ≥ 7 h de sueño",
      detail = "Con ≥ 7 h: punteo ${round1(goodScore)} y entreno $goodGym% · Con < 7 h: punteo ${round1(shortScore)} y entreno $shortGym%.",
      sampleLabel = "n = ${goodSleep.size + shortSleep.size}d",
      correlationR = rSleep,
      tone = CategoryTone.FITNESS,
      positive = delta >= 4.0,
    )
  } else {
    CorrelationInsight(
      id = "sleep_fitness",
      title = "Sueño y punteo vs. Ejercicio",
      headline = "${rev.workoutSessions} sesiones esta semana",
      detail = "Registra horas de sueño en el check-in nocturno (20:45) para cruzar descanso vs. rendimiento.",
      sampleLabel = "n = ${sleepPairs.size}d",
      correlationR = rSleep,
      tone = CategoryTone.FITNESS,
      positive = rev.workoutSessions >= 4,
    )
  }

  // 2. Nutrición vs. Punteo y energía
  val cleanTarget = rev.cleanMealsTarget.coerceAtLeast(1)
  val waterThreshold = (rev.waterTargetMl.coerceAtLeast(500) * 0.8).roundToInt()
  val scored = days.filter { it.score != null }
  val highNutr = scored.filter { it.cleanMeals >= cleanTarget || it.waterMl >= waterThreshold }
  val lowNutr = scored.filter { !(it.cleanMeals >= cleanTarget || it.waterMl >= waterThreshold) }
  val rNutr = computePearson(scored.map { it.cleanMeals.toDouble() to it.score!! })
  val nutrCard = if (highNutr.size >= 2 && lowNutr.size >= 2) {
    val diff = round1(highNutr.mapNotNull { it.score }.average() - lowNutr.mapNotNull { it.score }.average())
    CorrelationInsight(
      id = "nutrition_score",
      title = "Nutrición vs. Punteo y energía",
      headline = "${if (diff >= 0) "+" else ""}$diff pts en días limpios / hidratados",
      detail = "Meta ≥ $cleanTarget comidas o ≥ 80% agua frente al resto de días registrados.",
      sampleLabel = "n = ${scored.size}d",
      correlationR = rNutr,
      tone = CategoryTone.NUTRITION,
      positive = diff >= 3.0,
    )
  } else {
    CorrelationInsight(
      id = "nutrition_score",
      title = "Nutrición vs. Punteo y energía",
      headline = "${rev.cleanMealsTotal} comidas limpias (7d)",
      detail = "Agua promedio: ${rev.avgWaterMl} ml/día (meta ${rev.waterTargetMl} ml).",
      sampleLabel = "n = ${scored.size}d",
      correlationR = rNutr,
      tone = CategoryTone.NUTRITION,
      positive = rev.cleanDaysCount >= 4,
    )
  }

  // 3. Mente vs. Hábitos
  val activeMind = days.filter { it.readingMinutes + it.meditationMinutes > 0 }
  val idleMind = days.filter { it.readingMinutes + it.meditationMinutes == 0 && (it.habitsDone > 0 || it.habitsRelapsed > 0 || it.score != null) }
  val rMind = computePearson(days.map { (it.readingMinutes + it.meditationMinutes).toDouble() to it.habitsDone.toDouble() })
  val mindCard = if (activeMind.size >= 2 && idleMind.size >= 2) {
    val activeH = activeMind.map { it.habitsDone }.average()
    val idleH = idleMind.map { it.habitsDone }.average()
    val diff = round1(activeH - idleH)
    CorrelationInsight(
      id = "mind_habits",
      title = "Mente vs. Consistencia de hábitos",
      headline = "${if (diff >= 0) "+" else ""}$diff hábitos en días con mente",
      detail = "Con lectura/meditación: ${round1(activeH)} hábitos/día vs ${round1(idleH)} hábitos/día.",
      sampleLabel = "n = ${activeMind.size + idleMind.size}d",
      correlationR = rMind,
      tone = CategoryTone.STUDY,
      positive = diff >= 0.5,
    )
  } else {
    val totalMin = rev.readingMinutes + rev.meditationMinutes
    CorrelationInsight(
      id = "mind_habits",
      title = "Mente vs. Consistencia de hábitos",
      headline = "$totalMin min de mente esta semana",
      detail = "${rev.readingMinutes} min lectura (${rev.readingPages} págs) · ${rev.meditationMinutes} min meditación.",
      sampleLabel = "n = ${activeMind.size}d",
      correlationR = rMind,
      tone = CategoryTone.STUDY,
      positive = totalMin >= 120,
    )
  }

  // 4. Dinero y Regla 48 h
  val deltaExp = rev.expenseBob - rev.prevExpenseBob
  val deltaPct = if (rev.prevExpenseBob > 0) ((deltaExp / rev.prevExpenseBob) * 100.0).roundToInt() else null
  val moneyHeadline = when {
    deltaPct != null -> "Gasto ${if (deltaPct > 0) "+" else ""}$deltaPct% vs sem. pasada"
    rev.expenseBob > 0 -> "Gasto semanal: ${formatBs(rev.expenseBob)}"
    else -> "Sin gastos esta semana"
  }
  val moneyCard = CorrelationInsight(
    id = "money_cooldown",
    title = "Dinero semanal y Regla 48 h",
    headline = moneyHeadline,
    detail = "Gasto: ${formatBs(rev.expenseBob)} · Ahorro Regla 48 h: ${formatBs(rev.cooldownSavedBob)} (${if (deltaExp <= 0) "↓" else "↑"} ${formatBs(abs(deltaExp))}).",
    sampleLabel = "${overview.days}d",
    correlationR = null,
    tone = CategoryTone.MONEY,
    positive = deltaExp <= 0,
  )

  return listOf(sleepCard, nutrCard, mindCard, moneyCard)
}

fun buildWeeklyJournalMarkdown(
  review: WeeklyReviewSummary,
  weekStart: String,
  weekEnd: String,
): String {
  val sb = StringBuilder()
  sb.appendLine("## Resumen automático (7 días: $weekStart → $weekEnd)")
  if (review.avgScore != null) {
    sb.appendLine("- **Punteo promedio:** ${review.avgScore.roundToInt()} / 100 (${review.checkinsCount} check-ins)")
  } else {
    sb.appendLine("- **Check-ins cerrados:** ${review.checkinsCount} / 7")
  }
  sb.appendLine("- **Ejercicio:** ${review.workoutSessions} sesiones (${review.workoutVolumeKg.roundToInt()} kg de volumen)")
  sb.appendLine("- **Nutrición:** ${review.cleanMealsTotal} comidas limpias · agua prom. ${review.avgWaterMl} ml/día")
  sb.appendLine("- **Mente:** ${review.readingMinutes} min lectura (${review.readingPages} págs) · ${review.meditationMinutes} min meditación")
  sb.appendLine("- **Dinero:** gasto ${formatBs(review.expenseBob)} · ahorro Regla 48 h ${formatBs(review.cooldownSavedBob)}")

  sb.appendLine("\n## Victorias de la semana")
  val wins = review.wins.filter { it.winsNote.isNotBlank() }
  if (wins.isEmpty()) {
    sb.appendLine("- ")
  } else {
    wins.forEach { sb.appendLine("- **${it.localDate}:** ${it.winsNote.trim()}") }
  }

  sb.appendLine("\n## ¿Qué no salió como esperaba y por qué?")
  val improves = review.wins.filter { it.improveNote.isNotBlank() }
  if (improves.isEmpty()) {
    sb.appendLine("- ")
  } else {
    improves.forEach { sb.appendLine("- **${it.localDate}:** ${it.improveNote.trim()}") }
  }

  sb.appendLine("\n## Avance en mis metas Top 3")
  if (review.cycleGoals.isEmpty()) {
    sb.appendLine("- ")
  } else {
    review.cycleGoals.forEach { sb.appendLine("- **${it.title}** (${it.progressPct}%)") }
  }

  sb.appendLine("\n## Foco para la próxima semana")
  sb.appendLine("- ")
  return sb.toString()
}
