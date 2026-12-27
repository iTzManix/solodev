package com.solodev.app.core.notifications

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.solodev.app.core.cache.LocalOverviewCache
import com.solodev.app.core.network.SecureSessionStore
import com.solodev.app.core.time.LaPazTime
import com.solodev.app.feature.hoy.ProactiveNotificationPrefs

class BootRescheduleReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != Intent.ACTION_BOOT_COMPLETED &&
      intent.action != Intent.ACTION_MY_PACKAGE_REPLACED
    ) {
      return
    }

    val sessionStore = SecureSessionStore(context)
    if (!sessionStore.hasSession()) return

    val cached = LocalOverviewCache(context).readTodayOverview(LaPazTime.todayLocalDate()) ?: return
    val prefs = loadEffectiveNotificationPrefs(sessionStore, cached.overview.profile.notificationPrefs)
    LocalReminderScheduler(context).syncProactiveDayAlerts(cached.overview, prefs)
  }
}

fun loadEffectiveNotificationPrefs(
  sessionStore: SecureSessionStore,
  remotePrefs: ProactiveNotificationPrefs?,
): ProactiveNotificationPrefs {
  val rawLocal = sessionStore.getNotificationPrefsJson()
  if (!rawLocal.isNullOrBlank()) {
    val decoded = runCatching {
      LocalOverviewCache.cacheJson.decodeFromString(ProactiveNotificationPrefs.serializer(), rawLocal)
    }.getOrNull()
    if (decoded != null) return decoded
  }
  return remotePrefs ?: ProactiveNotificationPrefs()
}
