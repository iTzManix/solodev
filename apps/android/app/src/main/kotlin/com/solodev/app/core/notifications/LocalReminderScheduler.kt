package com.solodev.app.core.notifications

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import com.solodev.app.core.time.LaPazTime
import com.solodev.app.feature.planner.ReminderItem
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZonedDateTime

class LocalReminderScheduler(private val context: Context) {

  fun hasPermission(): Boolean = ReminderAlarmReceiver.hasNotificationPermission(context)

  fun sendTestNotification(): Boolean {
    return ReminderAlarmReceiver.showNotification(
      context = context,
      id = 99001,
      title = "solodev · Notificaciones activas",
      body = "Tus recordatorios nativos en Android (America/La_Paz) funcionan correctamente.",
    )
  }

  fun syncReminders(reminders: List<ReminderItem>) {
    ReminderAlarmReceiver.ensureChannel(context)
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
    val intent = Intent(context, ReminderAlarmReceiver::class.java).apply {
      putExtra(ReminderAlarmReceiver.EXTRA_TITLE, reminder.title)
      putExtra(ReminderAlarmReceiver.EXTRA_BODY, reminder.body)
      putExtra(ReminderAlarmReceiver.EXTRA_NOTIF_ID, requestCode)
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
}
