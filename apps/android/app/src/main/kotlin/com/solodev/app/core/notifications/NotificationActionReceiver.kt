package com.solodev.app.core.notifications

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.app.NotificationManagerCompat
import com.solodev.app.core.cache.OfflineMutation
import com.solodev.app.core.cache.OfflineMutationKind
import com.solodev.app.core.cache.OfflineMutationQueue
import com.solodev.app.core.network.AmplifyBackendClient
import com.solodev.app.core.network.ApiResult
import com.solodev.app.core.network.SecureSessionStore
import com.solodev.app.core.time.LaPazTime
import com.solodev.app.feature.hoy.TodayRepository
import com.solodev.app.feature.widget.SoloDevWidgetUpdater
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

class NotificationActionReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val action = intent.action ?: return
    val notifId = intent.getIntExtra(EXTRA_NOTIF_ID, 0)
    val manager = NotificationManagerCompat.from(context)

    when (action) {
      ACTION_SNOOZE_10M -> {
        val title = intent.getStringExtra(ReminderAlarmReceiver.EXTRA_TITLE) ?: "Recordatorio · solodev"
        val body = intent.getStringExtra(ReminderAlarmReceiver.EXTRA_BODY).orEmpty()
        val sectionSlug = intent.getStringExtra(ReminderAlarmReceiver.EXTRA_SECTION_SLUG)
        val targetRoute = intent.getStringExtra(ReminderAlarmReceiver.EXTRA_TARGET_ROUTE)
        val triggerMs = computeSnoozeTriggerMs(System.currentTimeMillis(), SNOOZE_MINUTES)

        val alarmIntent = Intent(context, ReminderAlarmReceiver::class.java).apply {
          putExtra(ReminderAlarmReceiver.EXTRA_NOTIF_ID, notifId)
          putExtra(ReminderAlarmReceiver.EXTRA_TITLE, title)
          putExtra(ReminderAlarmReceiver.EXTRA_BODY, body)
          putExtra(ReminderAlarmReceiver.EXTRA_SECTION_SLUG, sectionSlug)
          putExtra(ReminderAlarmReceiver.EXTRA_TARGET_ROUTE, targetRoute)
        }
        val pi = PendingIntent.getBroadcast(
          context,
          notifId + 7000,
          alarmIntent,
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        runCatching {
          alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerMs, pi)
        }
        if (notifId != 0) manager.cancel(notifId)
      }

      ACTION_ADD_WATER_250 -> {
        val pendingResult = goAsync()
        if (notifId != 0) manager.cancel(notifId)
        CoroutineScope(Dispatchers.IO).launch {
          try {
            val sessionStore = SecureSessionStore(context.applicationContext)
            if (sessionStore.hasSession()) {
              val today = LaPazTime.todayLocalDate()
              val repo = TodayRepository(AmplifyBackendClient(sessionStore))
              val res = repo.addWaterLog(today, 250)
              if (res is ApiResult.Error && (res.code == null || res.code >= 500)) {
                OfflineMutationQueue(context.applicationContext).enqueue(
                  OfflineMutation(
                    dedupeKey = "water|${System.currentTimeMillis()}",
                    kind = OfflineMutationKind.WATER_ADD,
                    localDate = today,
                    waterMl = 250,
                  ),
                )
              }
              SoloDevWidgetUpdater.refreshAll(context.applicationContext)
            }
          } finally {
            pendingResult.finish()
          }
        }
      }
    }
  }

  companion object {
    const val ACTION_ADD_WATER_250 = "com.solodev.app.action.ADD_WATER_250"
    const val ACTION_SNOOZE_10M = "com.solodev.app.action.SNOOZE_10M"
    const val EXTRA_NOTIF_ID = "extra_notif_id"
    const val SNOOZE_MINUTES = 10

    fun computeSnoozeTriggerMs(nowMs: Long, minutes: Int): Long {
      return nowMs + minutes.coerceAtLeast(1) * 60_000L
    }
  }
}
