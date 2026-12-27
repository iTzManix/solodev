package com.solodev.app.core.notifications

import com.solodev.app.core.time.LaPazTime
import com.solodev.app.feature.hoy.ProactiveNotificationPrefs
import com.solodev.app.feature.hoy.TodayOverviewPayload
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZonedDateTime
import kotlin.math.abs

data class ScheduledSectionAlert(
  val requestCode: Int,
  val triggerAtMs: Long,
  val title: String,
  val body: String,
  val section: NotificationSection,
  val targetRoute: String,
  val offsetMin: Int,
)

object DayCountdownPlanner {
  private const val BASE_REQUEST_CODE = 500_000
  private const val MAX_REQUEST_SPAN = 400_000

  fun buildDayProactiveAlerts(
    overview: TodayOverviewPayload,
    prefs: ProactiveNotificationPrefs = ProactiveNotificationPrefs(),
    nowZoned: ZonedDateTime = LaPazTime.now(),
  ): List<ScheduledSectionAlert> {
    if (!prefs.enabled) return emptyList()

    val dateStr = overview.localDate.ifBlank { nowZoned.toLocalDate().toString() }
    val localDate = runCatching { LocalDate.parse(dateStr) }.getOrDefault(nowZoned.toLocalDate())
    val zone = nowZoned.zone
    val nowMs = nowZoned.toInstant().toEpochMilli()
    val alerts = mutableListOf<ScheduledSectionAlert>()

    // 1. Schedule blocks
    for (block in overview.agendaBlocks) {
      if (!block.completedAt.isNullOrBlank()) continue
      val startTime = parseLocalTime(block.startTime) ?: continue
      val startStr = block.startTime.trim().take(5)
      val endStr = block.endTime.trim().take(5)

      val section = NotificationBranding.resolveSection(block.categorySlug, block.title)
      if (!prefs.isSectionEnabled(section.slug)) continue

      val offsets = if (section == NotificationSection.SLEEP) {
        prefs.sleepOffsetsMin
      } else {
        prefs.offsetsMin
      }.distinct().sortedDescending()

      for (offset in offsets) {
        val triggerTime = startTime.minusMinutes(offset.toLong())
        // Skip wraps past midnight for same-day alerts
        if (offset > 0 && triggerTime.isAfter(startTime)) continue
        val triggerZdt = ZonedDateTime.of(localDate, triggerTime, zone)
        val triggerMs = triggerZdt.toInstant().toEpochMilli()
        if (triggerMs <= nowMs) continue

        val title = if (offset == 0) {
          "Ahora · ${block.title}"
        } else {
          "${block.title} en $offset min"
        }
        val body = when {
          offset == 0 -> "$startStr–$endStr · Empieza tu bloque de ${section.label}"
          section == NotificationSection.SLEEP -> "$startStr · Prepara tu descanso y deja el celular"
          else -> "$startStr–$endStr · ${section.label}"
        }

        alerts += ScheduledSectionAlert(
          requestCode = deterministicCode("sd-b-$dateStr-${block.blockId}-$offset"),
          triggerAtMs = triggerMs,
          title = title,
          body = body,
          section = section,
          targetRoute = section.targetRoute,
          offsetMin = offset,
        )
      }
    }

    // 2. Nightly check-in
    val checkinDone = !overview.checkin?.checkedInAt.isNullOrBlank()
    val checkinTime = parseLocalTime(overview.profile.checkinTime)
    if (!checkinDone && checkinTime != null && prefs.isSectionEnabled(NotificationSection.ROUTINE.slug)) {
      val startStr = overview.profile.checkinTime.trim().take(5)
      for (offset in prefs.checkinOffsetsMin.distinct().sortedDescending()) {
        val triggerTime = checkinTime.minusMinutes(offset.toLong())
        if (offset > 0 && triggerTime.isAfter(checkinTime)) continue
        val triggerMs = ZonedDateTime.of(localDate, triggerTime, zone).toInstant().toEpochMilli()
        if (triggerMs <= nowMs) continue

        alerts += ScheduledSectionAlert(
          requestCode = deterministicCode("sd-checkin-$dateStr-$offset"),
          triggerAtMs = triggerMs,
          title = if (offset == 0) "Ahora · Check-in nocturno" else "Check-in nocturno en $offset min",
          body = if (offset == 0) {
            "$startStr · Cierra tu día y congela tu punteo"
          } else {
            "$startStr · Repasa hábitos, energía y aprendizajes"
          },
          section = NotificationSection.ROUTINE,
          targetRoute = "checkin",
          offsetMin = offset,
        )
      }
    }

    // 3. Habits with explicit remind_at
    val loggedHabitIds = overview.habitLogsToday
      .filter { it.status == "done" || it.status == "relapsed" }
      .map { it.habitId }
      .toSet()

    for (habit in overview.habits) {
      if (habit.id in loggedHabitIds) continue
      val remindTime = parseLocalTime(habit.remindAt) ?: continue
      val section = NotificationBranding.resolveSection(habit.categorySlug, habit.name)
      if (!prefs.isSectionEnabled(section.slug)) continue
      val startStr = habit.remindAt!!.trim().take(5)

      for (offset in prefs.habitOffsetsMin.distinct().sortedDescending()) {
        val triggerTime = remindTime.minusMinutes(offset.toLong())
        if (offset > 0 && triggerTime.isAfter(remindTime)) continue
        val triggerMs = ZonedDateTime.of(localDate, triggerTime, zone).toInstant().toEpochMilli()
        if (triggerMs <= nowMs) continue

        alerts += ScheduledSectionAlert(
          requestCode = deterministicCode("sd-h-$dateStr-${habit.id}-$offset"),
          triggerAtMs = triggerMs,
          title = if (offset == 0) "Ahora · ${habit.name}" else "${habit.name} en $offset min",
          body = if (offset == 0) {
            "$startStr · Hábito de ${section.label}"
          } else {
            "$startStr · Próximo hábito"
          },
          section = section,
          targetRoute = "hoy",
          offsetMin = offset,
        )
      }
    }

    return alerts.sortedBy { it.triggerAtMs }
  }

  private fun parseLocalTime(raw: String?): LocalTime? {
    if (raw.isNullOrBlank()) return null
    val hhmm = raw.trim().take(5)
    return runCatching { LocalTime.parse(hhmm) }.getOrNull()
  }

  private fun deterministicCode(key: String): Int {
    val positive = abs(key.hashCode()) % MAX_REQUEST_SPAN
    return BASE_REQUEST_CODE + positive
  }
}
