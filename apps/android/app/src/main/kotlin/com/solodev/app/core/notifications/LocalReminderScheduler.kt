package com.solodev.app.core.notifications

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import com.solodev.app.core.time.LaPazTime
import com.solodev.app.feature.hoy.ProactiveNotificationPrefs
import com.solodev.app.feature.hoy.TodayOverviewPayload
import com.solodev.app.feature.planner.ReminderItem
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZonedDateTime

class LocalReminderScheduler(private val context: Context) {

  private val proactivePrefs = context.getSharedPreferences(PREFS_PROACTIVE_ALARMS, Context.MODE_PRIVATE)

  fun hasPermission(): Boolean = ReminderAlarmReceiver.hasNotificationPermission(context)

  fun sendTestNotification(): Boolean {
    return ReminderAlarmReceiver.showNotification(
      context = context,
      id = 99001,
      title = "solodev · Notificaciones activas",
      body = "Tus recordatorios nativos en Android (America/La_Paz) funcionan correctamente.",
      sectionSlug = NotificationSection.ROUTINE.slug,
      targetRoute = "hoy",
    )
  }

  fun sendSectionPreviewNotification(section: NotificationSection): Boolean {
    val previewTitle = when (section) {
      NotificationSection.SLEEP -> "${section.label} en 15 min"
      else -> "${section.label} en 15 min"
    }
    val previewBody = when (section) {
      NotificationSection.FITNESS -> "18:30–20:00 · Prepárate para tu entrenamiento"
      NotificationSection.DEEP_WORK -> "09:00–11:00 · Bloque de foco sin distracciones"
      NotificationSection.NUTRITION -> "12:30–13:15 · Almuerzo limpio y agua"
      NotificationSection.MIND -> "21:00–21:45 · Lectura o meditación"
      NotificationSection.MONEY -> "Regla 48 h · Revisa tu decisión pendiente"
      NotificationSection.SLEEP -> "22:00 · Prepara tu descanso y deja el celular"
      else -> "Vista previa de alerta personalizada · ${section.label}"
    }
    return ReminderAlarmReceiver.showNotification(
      context = context,
      id = 99100 + section.ordinal,
      title = previewTitle,
      body = previewBody,
      sectionSlug = section.slug,
      targetRoute = section.targetRoute,
    )
  }

  fun syncProactiveDayAlerts(
    overview: TodayOverviewPayload,
    prefs: ProactiveNotificationPrefs,
  ): Int {
    NotificationBranding.ensureSectionChannels(context)
    cancelAllProactiveAlerts()
    if (!prefs.enabled) return 0

    val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return 0
    val alerts = DayCountdownPlanner.buildDayProactiveAlerts(
      overview = overview,
      prefs = prefs,
      nowZoned = LaPazTime.now(overview.profile.timezone.ifBlank { null }),
    )

    val scheduledCodes = mutableSetOf<String>()
    for (alert in alerts) {
      val intent = Intent(context, ReminderAlarmReceiver::class.java).apply {
        putExtra(ReminderAlarmReceiver.EXTRA_TITLE, alert.title)
        putExtra(ReminderAlarmReceiver.EXTRA_BODY, alert.body)
        putExtra(ReminderAlarmReceiver.EXTRA_NOTIF_ID, alert.requestCode)
        putExtra(ReminderAlarmReceiver.EXTRA_SECTION_SLUG, alert.section.slug)
        putExtra(ReminderAlarmReceiver.EXTRA_TARGET_ROUTE, alert.targetRoute)
      }
      val pending = PendingIntent.getBroadcast(
        context,
        alert.requestCode,
        intent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
      try {
        alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, alert.triggerAtMs, pending)
        scheduledCodes.add(alert.requestCode.toString())
      } catch (_: SecurityException) {
        // Ignore if alarm scheduling is restricted
      }
    }

    proactivePrefs.edit().putStringSet(KEY_SCHEDULED_CODES, scheduledCodes).apply()
    return scheduledCodes.size
  }

  fun cancelAllProactiveAlerts() {
    val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
    val previous = proactivePrefs.getStringSet(KEY_SCHEDULED_CODES, emptySet()).orEmpty()
    for (codeStr in previous) {
      val code = codeStr.toIntOrNull() ?: continue
      val intent = Intent(context, ReminderAlarmReceiver::class.java)
      val pending = PendingIntent.getBroadcast(
        context,
        code,
        intent,
        PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE,
      )
      if (pending != null) {
        alarmManager.cancel(pending)
        pending.cancel()
      }
    }
    proactivePrefs.edit().remove(KEY_SCHEDULED_CODES).apply()
  }

  fun syncReminders(reminders: List<ReminderItem>) {
    NotificationBranding.ensureSectionChannels(context)
    reminders.forEach { reminder ->
      if (reminder.status == "scheduled") {
        scheduleReminder(reminder)
      } else {
        cancelReminder(reminder.id)
      }
    }
  }

  fun scheduleReminder(reminder: ReminderItem) {
    val triggerMs = computeNextTriggerMillis(reminder) ?: return
    val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
    val requestCode = reminder.id.hashCode()
    val section = NotificationBranding.resolveSection(
      categorySlug = when (reminder.sourceType) {
        "cooldown", "subscription" -> NotificationSection.MONEY.slug
        else -> null
      },
      titleHint = "${reminder.title} ${reminder.body}",
    )
    val intent = Intent(context, ReminderAlarmReceiver::class.java).apply {
      putExtra(ReminderAlarmReceiver.EXTRA_TITLE, reminder.title)
      putExtra(ReminderAlarmReceiver.EXTRA_BODY, reminder.body)
      putExtra(ReminderAlarmReceiver.EXTRA_NOTIF_ID, requestCode)
      putExtra(ReminderAlarmReceiver.EXTRA_SECTION_SLUG, section.slug)
      putExtra(ReminderAlarmReceiver.EXTRA_TARGET_ROUTE, section.targetRoute)
    }
    val pending = PendingIntent.getBroadcast(
      context,
      requestCode,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
    try {
      alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerMs, pending)
    } catch (_: SecurityException) {
      // Fallback safely without crashing
    }
  }

  fun cancelReminder(reminderId: String) {
    val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
    val intent = Intent(context, ReminderAlarmReceiver::class.java)
    val pending = PendingIntent.getBroadcast(
      context,
      reminderId.hashCode(),
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
    alarmManager.cancel(pending)
  }

  private fun computeNextTriggerMillis(reminder: ReminderItem): Long? {
    val nowMs = System.currentTimeMillis()
    if (!reminder.remindAt.isNullOrBlank()) {
      try {
        val instantMs = Instant.parse(reminder.remindAt).toEpochMilli()
        if (instantMs > nowMs) return instantMs
      } catch (_: Exception) {
        // Fall through to local_date / local_time
      }
    }

    val timeStr = reminder.localTime?.take(5) ?: return null
    val localTime = try {
      LocalTime.parse(timeStr)
    } catch (_: Exception) {
      return null
    }

    val nowZoned = LaPazTime.now()
    val targetDate = if (!reminder.localDate.isNullOrBlank()) {
      try {
        LocalDate.parse(reminder.localDate)
      } catch (_: Exception) {
        nowZoned.toLocalDate()
      }
    } else {
      nowZoned.toLocalDate()
    }

    var zdt = ZonedDateTime.of(targetDate, localTime, LaPazTime.ZONE)
    if (zdt.toInstant().toEpochMilli() <= nowMs && reminder.rrule.contains("DAILY", ignoreCase = true)) {
      zdt = ZonedDateTime.of(nowZoned.toLocalDate(), localTime, LaPazTime.ZONE)
      if (zdt.toInstant().toEpochMilli() <= nowMs) {
        zdt = zdt.plusDays(1)
      }
    }

    val ms = zdt.toInstant().toEpochMilli()
    return if (ms > nowMs) ms else null
  }

  companion object {
    private const val PREFS_PROACTIVE_ALARMS = "solodev_proactive_alarms"
    private const val KEY_SCHEDULED_CODES = "scheduled_request_codes"
  }
}
