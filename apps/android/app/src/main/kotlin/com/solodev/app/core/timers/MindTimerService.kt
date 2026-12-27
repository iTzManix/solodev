package com.solodev.app.core.timers

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.SystemClock
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import com.solodev.app.MainActivity
import com.solodev.app.R
import com.solodev.app.core.notifications.NotificationBranding
import com.solodev.app.core.notifications.NotificationSection
import com.solodev.app.core.notifications.ReminderAlarmReceiver
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import java.time.Instant
import java.util.Locale

enum class MindTimerMode {
  IDLE,
  READING,
  MEDITATION,
}

data class MindTimerSnapshot(
  val mode: MindTimerMode = MindTimerMode.IDLE,
  val running: Boolean = false,
  val bookId: String? = null,
  val bookTitle: String? = null,
  val bookStartPage: Int = 0,
  val technique: String = "Respiración",
  val elapsedSeconds: Int = 0,
  val targetSeconds: Int = 600,
  val completed: Boolean = false,
  val startedAtIso: String? = null,
)

fun formatTimerClock(totalSeconds: Int): String {
  val safe = totalSeconds.coerceAtLeast(0)
  val h = safe / 3600
  val m = (safe % 3600) / 60
  val s = safe % 60
  return if (h > 0) {
    String.format(Locale.US, "%d:%02d:%02d", h, m, s)
  } else {
    String.format(Locale.US, "%02d:%02d", m, s)
  }
}

object MindTimerBus {
  private val _state = MutableStateFlow(MindTimerSnapshot())
  val state: StateFlow<MindTimerSnapshot> = _state.asStateFlow()

  internal fun update(snapshot: MindTimerSnapshot) {
    _state.value = snapshot
  }

  fun clearCompletedFlag() {
    val current = _state.value
    if (current.completed) {
      _state.value = MindTimerSnapshot()
    }
  }
}

class MindTimerService : Service() {

  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
  private var tickerJob: Job? = null
  private var runStartedRealtimeMs: Long = 0L
  private var accumulatedSeconds: Int = 0

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    ensureChannels(this)
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_START_READING -> {
        val bookId = intent.getStringExtra(EXTRA_BOOK_ID)
        val bookTitle = intent.getStringExtra(EXTRA_BOOK_TITLE) ?: "Lectura"
        val startPage = intent.getIntExtra(EXTRA_START_PAGE, 0)
        startReading(bookId, bookTitle, startPage)
      }
      ACTION_START_MEDITATION -> {
        val targetSec = intent.getIntExtra(EXTRA_TARGET_SECONDS, 600).coerceAtLeast(60)
        val technique = intent.getStringExtra(EXTRA_TECHNIQUE) ?: "Respiración"
        startMeditation(targetSec, technique)
      }
      ACTION_PAUSE -> pauseTimer()
      ACTION_RESUME -> resumeTimer()
      ACTION_STOP -> stopTimer()
    }
    return START_NOT_STICKY
  }

  private fun startReading(bookId: String?, bookTitle: String, startPage: Int) {
    accumulatedSeconds = 0
    runStartedRealtimeMs = SystemClock.elapsedRealtime()
    val snap = MindTimerSnapshot(
      mode = MindTimerMode.READING,
      running = true,
      bookId = bookId,
      bookTitle = bookTitle,
      bookStartPage = startPage,
      elapsedSeconds = 0,
      targetSeconds = 0,
      completed = false,
      startedAtIso = Instant.now().toString(),
    )
    MindTimerBus.update(snap)
    promoteForeground(snap)
    startTicker()
  }

  private fun startMeditation(targetSeconds: Int, technique: String) {
    accumulatedSeconds = 0
    runStartedRealtimeMs = SystemClock.elapsedRealtime()
    val snap = MindTimerSnapshot(
      mode = MindTimerMode.MEDITATION,
      running = true,
      technique = technique,
      elapsedSeconds = 0,
      targetSeconds = targetSeconds,
      completed = false,
      startedAtIso = Instant.now().toString(),
    )
    MindTimerBus.update(snap)
    promoteForeground(snap)
    startTicker()
  }

  private fun pauseTimer() {
    val cur = MindTimerBus.state.value
    if (cur.mode == MindTimerMode.IDLE || !cur.running) return
    val deltaSec = ((SystemClock.elapsedRealtime() - runStartedRealtimeMs) / 1000L).toInt().coerceAtLeast(0)
    accumulatedSeconds += deltaSec
    tickerJob?.cancel()
    val updated = cur.copy(running = false, elapsedSeconds = accumulatedSeconds)
    MindTimerBus.update(updated)
    notifyUpdate(updated)
  }

  private fun resumeTimer() {
    val cur = MindTimerBus.state.value
    if (cur.mode == MindTimerMode.IDLE || cur.running || cur.completed) return
    runStartedRealtimeMs = SystemClock.elapsedRealtime()
    val updated = cur.copy(running = true)
    MindTimerBus.update(updated)
    notifyUpdate(updated)
    startTicker()
  }

  private fun stopTimer() {
    tickerJob?.cancel()
    val cur = MindTimerBus.state.value
    val finalElapsed = if (cur.running) {
      accumulatedSeconds + ((SystemClock.elapsedRealtime() - runStartedRealtimeMs) / 1000L).toInt().coerceAtLeast(0)
    } else {
      cur.elapsedSeconds
    }
    accumulatedSeconds = finalElapsed
    // Keep snapshot briefly if reading/meditation had meaningful time so UI can pre-fill save sheet
    if (cur.mode != MindTimerMode.IDLE && finalElapsed >= 10) {
      MindTimerBus.update(cur.copy(running = false, elapsedSeconds = finalElapsed, completed = true))
    } else {
      MindTimerBus.update(MindTimerSnapshot())
    }
    ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
    stopSelf()
  }

  private fun startTicker() {
    tickerJob?.cancel()
    tickerJob = scope.launch {
      while (true) {
        delay(1000L)
        val cur = MindTimerBus.state.value
        if (!cur.running || cur.mode == MindTimerMode.IDLE) break
        val delta = ((SystemClock.elapsedRealtime() - runStartedRealtimeMs) / 1000L).toInt().coerceAtLeast(0)
        val elapsed = accumulatedSeconds + delta

        if (cur.mode == MindTimerMode.MEDITATION && elapsed >= cur.targetSeconds) {
          val done = cur.copy(running = false, elapsedSeconds = cur.targetSeconds, completed = true)
          MindTimerBus.update(done)
          vibrateAndNotifyCompleted(done)
          ServiceCompat.stopForeground(this@MindTimerService, ServiceCompat.STOP_FOREGROUND_REMOVE)
          stopSelf()
          break
        } else {
          val updated = cur.copy(elapsedSeconds = elapsed)
          MindTimerBus.update(updated)
          notifyUpdate(updated)
        }
      }
    }
  }

  private fun promoteForeground(snap: MindTimerSnapshot) {
    val notification = buildOngoingNotification(snap)
    val fgsType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
    } else {
      0
    }
    ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, fgsType)
  }

  private fun notifyUpdate(snap: MindTimerSnapshot) {
    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    nm.notify(NOTIFICATION_ID, buildOngoingNotification(snap))
  }

  private fun buildOngoingNotification(snap: MindTimerSnapshot): Notification {
    val openIntent = PendingIntent.getActivity(
      this,
      0,
      Intent(this, MainActivity::class.java).apply {
        flags = Intent.FLAG_ACTIVITY_SINGLE_TOP
        putExtra(ReminderAlarmReceiver.EXTRA_TARGET_ROUTE, "mind")
      },
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )

    val toggleAction = if (snap.running) ACTION_PAUSE else ACTION_RESUME
    val toggleLabel = if (snap.running) "Pausar" else "Reanudar"
    val togglePi = PendingIntent.getService(
      this,
      1,
      Intent(this, MindTimerService::class.java).apply { action = toggleAction },
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
    val stopPi = PendingIntent.getService(
      this,
      2,
      Intent(this, MindTimerService::class.java).apply { action = ACTION_STOP },
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )

    val title = when (snap.mode) {
      MindTimerMode.READING -> "Leyendo: ${snap.bookTitle ?: "Libro"}"
      MindTimerMode.MEDITATION -> "Meditación: ${snap.technique}"
      MindTimerMode.IDLE -> "Solodev"
    }
    val clock = when (snap.mode) {
      MindTimerMode.MEDITATION -> formatTimerClock((snap.targetSeconds - snap.elapsedSeconds).coerceAtLeast(0))
      else -> formatTimerClock(snap.elapsedSeconds)
    }
    val statusSuffix = if (snap.running) "" else " (pausa)"

    val mindSection = NotificationSection.MIND
    val builder = NotificationCompat.Builder(this, CHANNEL_ONGOING)
      .setSmallIcon(R.drawable.ic_stat_solodev)
      .setColor(mindSection.accentColorInt)
      .setSubText(mindSection.label)
      .setContentTitle(title)
      .setContentText("$clock$statusSuffix")
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setContentIntent(openIntent)
      .addAction(0, toggleLabel, togglePi)
      .addAction(0, "Finalizar", stopPi)
      .setPriority(NotificationCompat.PRIORITY_LOW)
    NotificationBranding.renderSectionBadgeBitmap(this, mindSection)?.let { builder.setLargeIcon(it) }
    return builder.build()
  }

  private fun vibrateAndNotifyCompleted(snap: MindTimerSnapshot) {
    try {
      val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        val vm = getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
        vm.defaultVibrator
      } else {
        @Suppress("DEPRECATION")
        getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        vibrator.vibrate(VibrationEffect.createWaveform(longArrayOf(0, 350, 200, 350), -1))
      } else {
        @Suppress("DEPRECATION")
        vibrator.vibrate(500)
      }
    } catch (_: Exception) {
      // Vibration optional
    }

    val openIntent = PendingIntent.getActivity(
      this,
      10,
      Intent(this, MainActivity::class.java).apply {
        flags = Intent.FLAG_ACTIVITY_SINGLE_TOP
        putExtra(ReminderAlarmReceiver.EXTRA_TARGET_ROUTE, "mind")
      },
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    val mindSection = NotificationSection.MIND
    val builder = NotificationCompat.Builder(this, CHANNEL_ALERTS)
      .setSmallIcon(R.drawable.ic_stat_solodev)
      .setColor(mindSection.accentColorInt)
      .setSubText(mindSection.label)
      .setContentTitle("Meditación completada")
      .setContentText("${snap.targetSeconds / 60} min · ${snap.technique}. Toca para guardar.")
      .setAutoCancel(true)
      .setContentIntent(openIntent)
      .setPriority(NotificationCompat.PRIORITY_HIGH)
    NotificationBranding.renderSectionBadgeBitmap(this, mindSection)?.let { builder.setLargeIcon(it) }
    nm.notify(ALERT_NOTIFICATION_ID, builder.build())
  }

  override fun onDestroy() {
    tickerJob?.cancel()
    scope.cancel()
    super.onDestroy()
  }

  companion object {
    const val CHANNEL_ONGOING = "solodev_mind_timers"
    const val CHANNEL_ALERTS = "solodev_mind_alerts"
    private const val NOTIFICATION_ID = 4101
    private const val ALERT_NOTIFICATION_ID = 4102

    const val ACTION_START_READING = "com.solodev.app.timer.START_READING"
    const val ACTION_START_MEDITATION = "com.solodev.app.timer.START_MEDITATION"
    const val ACTION_PAUSE = "com.solodev.app.timer.PAUSE"
    const val ACTION_RESUME = "com.solodev.app.timer.RESUME"
    const val ACTION_STOP = "com.solodev.app.timer.STOP"

    const val EXTRA_BOOK_ID = "book_id"
    const val EXTRA_BOOK_TITLE = "book_title"
    const val EXTRA_START_PAGE = "start_page"
    const val EXTRA_TARGET_SECONDS = "target_seconds"
    const val EXTRA_TECHNIQUE = "technique"

    fun ensureChannels(context: Context) {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val ongoing = NotificationChannel(
          CHANNEL_ONGOING,
          "Temporizadores de Mente",
          NotificationManager.IMPORTANCE_LOW,
        ).apply {
          description = "Cronómetro persistente de lectura y meditación"
          setShowBadge(false)
        }
        val alerts = NotificationChannel(
          CHANNEL_ALERTS,
          "Alertas de Meditación",
          NotificationManager.IMPORTANCE_HIGH,
        ).apply {
          description = "Aviso al completar una sesión de meditación"
          enableVibration(true)
        }
        nm.createNotificationChannel(ongoing)
        nm.createNotificationChannel(alerts)
      }
    }

    fun startReading(context: Context, bookId: String, bookTitle: String, startPage: Int) {
      val intent = Intent(context, MindTimerService::class.java).apply {
        action = ACTION_START_READING
        putExtra(EXTRA_BOOK_ID, bookId)
        putExtra(EXTRA_BOOK_TITLE, bookTitle)
        putExtra(EXTRA_START_PAGE, startPage)
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        context.startForegroundService(intent)
      } else {
        context.startService(intent)
      }
    }

    fun startMeditation(context: Context, targetMinutes: Int, technique: String) {
      val intent = Intent(context, MindTimerService::class.java).apply {
        action = ACTION_START_MEDITATION
        putExtra(EXTRA_TARGET_SECONDS, targetMinutes * 60)
        putExtra(EXTRA_TECHNIQUE, technique)
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        context.startForegroundService(intent)
      } else {
        context.startService(intent)
      }
    }

    fun sendAction(context: Context, action: String) {
      context.startService(Intent(context, MindTimerService::class.java).apply { this.action = action })
    }
  }
}
