package com.solodev.app.core.time

import com.solodev.app.feature.hoy.AgendaBlock
import java.time.LocalDate
import java.time.ZoneId
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale

object LaPazTime {
  val ZONE: ZoneId = ZoneId.of("America/La_Paz")
  val LOCALE_BO: Locale = Locale.forLanguageTag("es-BO")

  fun now(zoneId: String? = null): ZonedDateTime {
    val zone = try {
      if (!zoneId.isNullOrBlank()) ZoneId.of(zoneId) else ZONE
    } catch (_: Exception) {
      ZONE
    }
    return ZonedDateTime.now(zone)
  }

  fun todayLocalDate(zoneId: String? = null): String =
    now(zoneId).toLocalDate().format(DateTimeFormatter.ISO_LOCAL_DATE)

  fun currentTimeHHMM(zoneId: String? = null): String =
    now(zoneId).format(DateTimeFormatter.ofPattern("HH:mm"))

  fun currentMinutes(zoneId: String? = null): Int {
    val t = now(zoneId)
    return t.hour * 60 + t.minute
  }

  fun greeting(zoneId: String? = null): String {
    val h = now(zoneId).hour
    return when {
      h in 5..11 -> "Buenos días"
      h in 12..18 -> "Buenas tardes"
      else -> "Buenas noches"
    }
  }

  fun formatLongDate(isoDate: String): String {
    return try {
      val d = LocalDate.parse(isoDate)
      val formatted = d.format(DateTimeFormatter.ofPattern("EEEE, d MMM", LOCALE_BO))
      formatted.replaceFirstChar { it.uppercase(LOCALE_BO) }.replace(".", "")
    } catch (_: Exception) {
      isoDate
    }
  }

  fun timeToMinutes(hhmm: String): Int {
    val parts = hhmm.trim().split(":")
    val h = parts.getOrNull(0)?.toIntOrNull() ?: 0
    val m = parts.getOrNull(1)?.toIntOrNull() ?: 0
    return (h * 60 + m).coerceIn(0, 1439)
  }

  fun formatMinutesCompact(minutes: Int): String {
    if (minutes <= 0) return "0 m"
    val h = minutes / 60
    val m = minutes % 60
    return when {
      h == 0 -> "$m m"
      m == 0 -> "$h h"
      else -> "$h h $m m"
    }
  }
}

data class CurrentActivityState(
  val activeBlock: AgendaBlock?,
  val nextBlock: AgendaBlock?,
  val progressFraction: Float,
  val remainingMinutes: Int,
)

fun resolveCurrentActivity(blocks: List<AgendaBlock>, nowMin: Int): CurrentActivityState {
  val active = blocks.filter { b ->
    val s = LaPazTime.timeToMinutes(b.startTime)
    val e = LaPazTime.timeToMinutes(b.endTime)
    if (b.crossesMidnight || e <= s) {
      nowMin >= s || nowMin < e
    } else {
      nowMin in s until e
    }
  }

  val chosen = active.firstOrNull { it.categorySlug != "sleep" } ?: active.firstOrNull()
  val upcoming = blocks
    .filter { it.categorySlug != "sleep" && LaPazTime.timeToMinutes(it.startTime) > nowMin }
    .minByOrNull { LaPazTime.timeToMinutes(it.startTime) }

  if (chosen == null) {
    return CurrentActivityState(null, upcoming, 0f, 0)
  }

  val s = LaPazTime.timeToMinutes(chosen.startTime)
  val e = LaPazTime.timeToMinutes(chosen.endTime)
  val duration = if (chosen.crossesMidnight || e <= s) (1440 - s + e) else (e - s)
  val elapsed = if (chosen.crossesMidnight || e <= s) {
    if (nowMin >= s) nowMin - s else (1440 - s + nowMin)
  } else {
    nowMin - s
  }
  val safeDuration = duration.coerceAtLeast(1)
  val remaining = (safeDuration - elapsed).coerceAtLeast(0)
  val progress = (elapsed.toFloat() / safeDuration.toFloat()).coerceIn(0f, 1f)

  return CurrentActivityState(chosen, upcoming, progress, remaining)
}
