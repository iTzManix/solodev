package com.solodev.app.core.notifications

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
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
    val notifId = intent.getIntExtra(EXTRA_NOTIF_ID, title.hashCode())
    showNotification(context, notifId, title, body)
  }

  companion object {
    const val CHANNEL_ID = "solodev_reminders"
    const val EXTRA_TITLE = "extra_title"
    const val EXTRA_BODY = "extra_body"
    const val EXTRA_NOTIF_ID = "extra_notif_id"

    fun ensureChannel(context: Context) {
      val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
      if (manager.getNotificationChannel(CHANNEL_ID) != null) return
      val channel = NotificationChannel(
        CHANNEL_ID,
        "Recordatorios solodev",
        NotificationManager.IMPORTANCE_HIGH,
      ).apply {
        description = "Avisos puntuales de horario, hábitos y recordatorios en America/La_Paz"
        enableVibration(true)
      }
      manager.createNotificationChannel(channel)
    }

    fun hasNotificationPermission(context: Context): Boolean {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return true
      return ContextCompat.checkSelfPermission(
        context,
        Manifest.permission.POST_NOTIFICATIONS,
      ) == PackageManager.PERMISSION_GRANTED
    }

    fun showNotification(context: Context, id: Int, title: String, body: String): Boolean {
      ensureChannel(context)
      if (!hasNotificationPermission(context)) return false

      val openIntent = Intent(context, MainActivity::class.java).apply {
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
      }
      val openPending = PendingIntent.getActivity(
        context,
        id,
        openIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )

      val notification = NotificationCompat.Builder(context, CHANNEL_ID)
        .setSmallIcon(R.mipmap.ic_launcher)
        .setContentTitle(title)
        .setContentText(body.ifBlank { "Toca para abrir solodev" })
        .setStyle(NotificationCompat.BigTextStyle().bigText(body.ifBlank { "Toca para abrir solodev" }))
        .setPriority(NotificationCompat.PRIORITY_HIGH)
        .setAutoCancel(true)
        .setContentIntent(openPending)
        .build()

      return try {
        NotificationManagerCompat.from(context).notify(id, notification)
        true
      } catch (_: SecurityException) {
        false
      }
    }
  }
}
