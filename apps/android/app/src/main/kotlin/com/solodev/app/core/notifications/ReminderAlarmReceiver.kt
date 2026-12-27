package com.solodev.app.core.notifications

import android.Manifest
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.solodev.app.MainActivity
import com.solodev.app.R

class ReminderAlarmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val title = intent.getStringExtra(EXTRA_TITLE)?.takeIf { it.isNotBlank() } ?: "Recordatorio · solodev"
    val body = intent.getStringExtra(EXTRA_BODY).orEmpty()
    val sectionSlug = intent.getStringExtra(EXTRA_SECTION_SLUG)
    val targetRoute = intent.getStringExtra(EXTRA_TARGET_ROUTE)
    val notifId = intent.getIntExtra(EXTRA_NOTIF_ID, title.hashCode())
    showNotification(
      context = context,
      id = notifId,
      title = title,
      body = body,
      sectionSlug = sectionSlug,
      targetRoute = targetRoute,
    )
  }

  companion object {
    const val CHANNEL_ID = "solodev_reminders"
    const val EXTRA_TITLE = "extra_title"
    const val EXTRA_BODY = "extra_body"
    const val EXTRA_NOTIF_ID = "extra_notif_id"
    const val EXTRA_SECTION_SLUG = "extra_section_slug"
    const val EXTRA_TARGET_ROUTE = "extra_target_route"

    fun ensureChannel(context: Context) {
      NotificationBranding.ensureSectionChannels(context)
    }

    fun hasNotificationPermission(context: Context): Boolean {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return true
      return ContextCompat.checkSelfPermission(
        context,
        Manifest.permission.POST_NOTIFICATIONS,
      ) == PackageManager.PERMISSION_GRANTED
    }

    fun showNotification(
      context: Context,
      id: Int,
      title: String,
      body: String,
      sectionSlug: String? = null,
      targetRoute: String? = null,
    ): Boolean {
      NotificationBranding.ensureSectionChannels(context)
      if (!hasNotificationPermission(context)) return false

      val section = NotificationBranding.resolveSection(sectionSlug, "$title $body")
      val effectiveRoute = targetRoute?.takeIf { it.isNotBlank() } ?: section.targetRoute
      val safeBody = body.ifBlank { "Toca para abrir ${section.label}" }

      val openIntent = Intent(context, MainActivity::class.java).apply {
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
        putExtra(EXTRA_TARGET_ROUTE, effectiveRoute)
      }
      val openPending = PendingIntent.getActivity(
        context,
        id,
        openIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )

      val snoozeIntent = Intent(context, NotificationActionReceiver::class.java).apply {
        action = NotificationActionReceiver.ACTION_SNOOZE_10M
        putExtra(NotificationActionReceiver.EXTRA_NOTIF_ID, id)
        putExtra(EXTRA_TITLE, title)
        putExtra(EXTRA_BODY, safeBody)
        putExtra(EXTRA_SECTION_SLUG, section.slug)
        putExtra(EXTRA_TARGET_ROUTE, effectiveRoute)
      }
      val snoozePending = PendingIntent.getBroadcast(
        context,
        id + 3100,
        snoozeIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )

      val builder = NotificationCompat.Builder(context, section.channelId)
        .setSmallIcon(R.drawable.ic_stat_solodev)
        .setColor(section.accentColorInt)
        .setSubText(section.label)
        .setContentTitle(title)
        .setContentText(safeBody)
        .setStyle(NotificationCompat.BigTextStyle().bigText(safeBody))
        .setPriority(NotificationCompat.PRIORITY_HIGH)
        .setAutoCancel(true)
        .setContentIntent(openPending)
        .addAction(0, "Posponer 10 min", snoozePending)

      if (section == NotificationSection.NUTRITION || section == NotificationSection.ROUTINE || section == NotificationSection.FITNESS) {
        val waterIntent = Intent(context, NotificationActionReceiver::class.java).apply {
          action = NotificationActionReceiver.ACTION_ADD_WATER_250
          putExtra(NotificationActionReceiver.EXTRA_NOTIF_ID, id)
        }
        val waterPending = PendingIntent.getBroadcast(
          context,
          id + 4200,
          waterIntent,
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        builder.addAction(0, "+250 ml agua", waterPending)
      }

      val badgeBitmap = NotificationBranding.renderSectionBadgeBitmap(context, section)
      if (badgeBitmap != null) {
        builder.setLargeIcon(badgeBitmap)
      }

      return try {
        NotificationManagerCompat.from(context).notify(id, builder.build())
        true
      } catch (_: SecurityException) {
        false
      }
    }
  }
}
