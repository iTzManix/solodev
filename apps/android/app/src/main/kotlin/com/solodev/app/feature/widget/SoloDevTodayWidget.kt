package com.solodev.app.feature.widget

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.action.ActionParameters
import androidx.glance.action.actionParametersOf
import androidx.glance.action.actionStartActivity
import androidx.glance.action.clickable
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.action.ActionCallback
import androidx.glance.appwidget.action.actionRunCallback
import androidx.glance.appwidget.action.actionStartActivity as widgetActionStartActivity
import androidx.glance.appwidget.cornerRadius
import android.content.Intent
import com.solodev.app.core.cache.OfflineMutation
import com.solodev.app.core.cache.OfflineMutationKind
import com.solodev.app.core.cache.OfflineMutationQueue
import com.solodev.app.core.notifications.ReminderAlarmReceiver
import androidx.glance.appwidget.provideContent
import androidx.glance.appwidget.updateAll
import androidx.glance.background
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.padding
import androidx.glance.layout.width
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider
import com.solodev.app.MainActivity
import com.solodev.app.core.cache.LocalOverviewCache
import com.solodev.app.core.network.AmplifyBackendClient
import com.solodev.app.core.network.ApiResult
import com.solodev.app.core.network.SecureSessionStore
import com.solodev.app.core.time.LaPazTime
import com.solodev.app.core.time.resolveCurrentActivity
import com.solodev.app.feature.hoy.HabitItem
import com.solodev.app.feature.hoy.HabitLogItem
import com.solodev.app.feature.hoy.TodayOverviewPayload
import com.solodev.app.feature.hoy.TodayRepository
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private val WidgetBg = Color(0xFF0A0A0A)
private val WidgetSurface = Color(0xFF141414)
private val WidgetBorder = Color(0xFF262626)
private val WidgetTextPrimary = Color(0xFFFAFAFA)
private val WidgetTextSecondary = Color(0xFFA1A1AA)
private val WidgetTextMuted = Color(0xFF71717A)
private val WidgetGreen = Color(0xFF22C55E)
private val WidgetGreenBg = Color(0xFF142A1C)
private val WidgetAmber = Color(0xFFF59E0B)
private val WidgetAmberBg = Color(0xFF2B200D)
private val WidgetRed = Color(0xFFEF4444)
private val WidgetRedBg = Color(0xFF2C1414)
private val WidgetBlue = Color(0xFF3B82F6)

private val HabitIdKey = ActionParameters.Key<String>("habit_id")
private val HabitPolarityKey = ActionParameters.Key<String>("habit_polarity")
private val HabitTargetKey = ActionParameters.Key<String>("habit_target")

class SoloDevTodayWidget : GlanceAppWidget() {
  override suspend fun provideGlance(context: Context, id: GlanceId) {
    val sessionStore = SecureSessionStore(context)
    val signedIn = sessionStore.hasSession()
    val today = LaPazTime.todayLocalDate()
    val cached = if (signedIn) {
      LocalOverviewCache(context).readTodayOverview(today)
    } else {
      null
    }

    provideContent {
      TodayWidgetContent(
        signedIn = signedIn,
        overview = cached?.overview,
        todayDate = today,
      )
    }
  }
}

class SoloDevTodayWidgetReceiver : GlanceAppWidgetReceiver() {
  override val glanceAppWidget: GlanceAppWidget = SoloDevTodayWidget()
}

object SoloDevWidgetUpdater {
  suspend fun refreshAll(context: Context) {
    runCatching {
      SoloDevTodayWidget().updateAll(context.applicationContext)
    }
  }
}

class RefreshTodayWidgetAction : ActionCallback {
  override suspend fun onAction(
    context: Context,
    glanceId: GlanceId,
    parameters: ActionParameters,
  ) {
    withContext(Dispatchers.IO) {
      val sessionStore = SecureSessionStore(context)
      if (sessionStore.hasSession()) {
        val repo = TodayRepository(AmplifyBackendClient(sessionStore))
        when (val res = repo.fetchTodayOverview(LaPazTime.todayLocalDate())) {
          is ApiResult.Success -> LocalOverviewCache(context).saveTodayOverview(res.data)
          is ApiResult.Error -> Unit
        }
      }
    }
    SoloDevTodayWidget().updateAll(context)
  }
}

class LogWaterWidgetAction : ActionCallback {
  override suspend fun onAction(
    context: Context,
    glanceId: GlanceId,
    parameters: ActionParameters,
  ) {
    withContext(Dispatchers.IO) {
      val sessionStore = SecureSessionStore(context)
      if (!sessionStore.hasSession()) return@withContext
      val today = LaPazTime.todayLocalDate()
      val repo = TodayRepository(AmplifyBackendClient(sessionStore))
      val res = repo.addWaterLog(today, 250)
      if (res is ApiResult.Error && (res.code == null || res.code >= 500)) {
        OfflineMutationQueue(context).enqueue(
          OfflineMutation(
            dedupeKey = "water|${System.currentTimeMillis()}",
            kind = OfflineMutationKind.WATER_ADD,
            localDate = today,
            waterMl = 250,
          ),
        )
      } else if (res is ApiResult.Success) {
        val refreshed = repo.fetchTodayOverview(today)
        if (refreshed is ApiResult.Success) {
          LocalOverviewCache(context).saveTodayOverview(refreshed.data)
        }
      }
    }
    SoloDevTodayWidget().updateAll(context)
  }
}

class ToggleHabitWidgetAction : ActionCallback {
  override suspend fun onAction(
    context: Context,
    glanceId: GlanceId,
    parameters: ActionParameters,
  ) {
    val habitId = parameters[HabitIdKey] ?: return
    val polarity = parameters[HabitPolarityKey] ?: "build"
    val targetValue = parameters[HabitTargetKey]?.toDoubleOrNull() ?: 1.0

    withContext(Dispatchers.IO) {
      val sessionStore = SecureSessionStore(context)
      if (!sessionStore.hasSession()) return@withContext
      val cache = LocalOverviewCache(context)
      val today = LaPazTime.todayLocalDate()
      val cached = cache.readTodayOverview(today) ?: return@withContext
      val overview = cached.overview
      val existing = overview.habitLogsToday.firstOrNull { it.habitId == habitId }
      val nextStatus: String? = when (polarity) {
        "avoid" -> when (existing?.status) {
          null -> "done"
          "done" -> "relapsed"
          else -> null
        }
        else -> if (existing?.status == "done") null else "done"
      }

      // Optimistically persist to cache so widget responds immediately
      val updatedLogs = overview.habitLogsToday.filterNot { it.habitId == habitId }.let { base ->
        if (nextStatus != null) {
          base + HabitLogItem(
            habitId = habitId,
            localDate = today,
            status = nextStatus,
            value = if (nextStatus == "done") targetValue else null,
          )
        } else {
          base
        }
      }
      cache.saveTodayOverview(overview.copy(habitLogsToday = updatedLogs))

      val repo = TodayRepository(AmplifyBackendClient(sessionStore))
      val res = if (nextStatus == null) {
        repo.deleteHabitLog(habitId, today)
      } else {
        repo.upsertHabitLog(
          habitId = habitId,
          localDate = today,
          status = nextStatus,
          value = if (nextStatus == "done") targetValue else null,
        )
      }
      if (res is ApiResult.Success) {
        val refreshed = repo.fetchTodayOverview(today)
        if (refreshed is ApiResult.Success) {
          cache.saveTodayOverview(refreshed.data)
        }
      } else {
        // Revert optimistic update on failure
        cache.saveTodayOverview(overview)
      }
    }

    SoloDevTodayWidget().updateAll(context)
  }
}

@Composable
private fun TodayWidgetContent(
  signedIn: Boolean,
  overview: TodayOverviewPayload?,
  todayDate: String,
) {
  Column(
    modifier = GlanceModifier
      .fillMaxSize()
      .background(WidgetBg)
      .cornerRadius(16.dp)
      .clickable(actionStartActivity<MainActivity>())
      .padding(12.dp),
    verticalAlignment = Alignment.Top,
  ) {
    // Header row
    Row(
      modifier = GlanceModifier.fillMaxWidth(),
      verticalAlignment = Alignment.CenterVertically,
    ) {
      Column(modifier = GlanceModifier.defaultWeight()) {
        Text(
          text = "solodev",
          style = TextStyle(
            color = ColorProvider(WidgetTextPrimary),
            fontSize = 13.sp,
            fontWeight = FontWeight.Bold,
          ),
        )
        Text(
          text = LaPazTime.formatLongDate(overview?.localDate?.ifBlank { todayDate } ?: todayDate),
          style = TextStyle(
            color = ColorProvider(WidgetTextMuted),
            fontSize = 10.sp,
          ),
          maxLines = 1,
        )
      }

      if (overview != null) {
        val score = overview.score.total.coerceIn(0, 100)
        val (badgeFg, badgeBg) = when {
          score >= 80 -> WidgetGreen to WidgetGreenBg
          score >= 50 -> WidgetAmber to WidgetAmberBg
          else -> WidgetTextSecondary to WidgetSurface
        }
        Box(
          modifier = GlanceModifier
            .background(badgeBg)
            .cornerRadius(8.dp)
            .padding(horizontal = 8.dp, vertical = 4.dp),
        ) {
          Text(
            text = "$score/100",
            style = TextStyle(
              color = ColorProvider(badgeFg),
              fontSize = 12.sp,
              fontWeight = FontWeight.Bold,
            ),
          )
        }
        Spacer(modifier = GlanceModifier.width(6.dp))
      }

      Box(
        modifier = GlanceModifier
          .background(WidgetSurface)
          .cornerRadius(8.dp)
          .clickable(actionRunCallback<RefreshTodayWidgetAction>())
          .padding(horizontal = 8.dp, vertical = 4.dp),
      ) {
        Text(
          text = "↻",
          style = TextStyle(
            color = ColorProvider(WidgetTextSecondary),
            fontSize = 12.sp,
            fontWeight = FontWeight.Bold,
          ),
        )
      }
    }

    Spacer(modifier = GlanceModifier.height(8.dp))

    if (!signedIn || overview == null) {
      Box(
        modifier = GlanceModifier
          .fillMaxWidth()
          .background(WidgetSurface)
          .cornerRadius(10.dp)
          .padding(10.dp),
      ) {
        Text(
          text = if (!signedIn) {
            "Inicia sesión en solodev para ver tu día"
          } else {
            "Abre solodev para sincronizar hoy"
          },
          style = TextStyle(
            color = ColorProvider(WidgetTextSecondary),
            fontSize = 11.sp,
          ),
        )
      }
      return@Column
    }

    // Active / next block card
    val activity = resolveCurrentActivity(overview.agendaBlocks, LaPazTime.currentMinutes())
    val blockTitle: String
    val blockMeta: String
    val isLive: Boolean
    when {
      activity.activeBlock != null -> {
        isLive = true
        blockTitle = "Ahora · ${activity.activeBlock.title}"
        blockMeta = "${activity.activeBlock.startTime.take(5)}–${activity.activeBlock.endTime.take(5)} · quedan ${LaPazTime.formatMinutesCompact(activity.remainingMinutes)}"
      }
      activity.nextBlock != null -> {
        isLive = false
        blockTitle = "Próximo · ${activity.nextBlock.title}"
        blockMeta = "Empieza ${activity.nextBlock.startTime.take(5)}–${activity.nextBlock.endTime.take(5)}"
      }
      else -> {
        isLive = false
        blockTitle = "Sin bloques pendientes"
        blockMeta = "Toca para planificar tu jornada"
      }
    }

    Column(
      modifier = GlanceModifier
        .fillMaxWidth()
        .background(WidgetSurface)
        .cornerRadius(10.dp)
        .padding(horizontal = 10.dp, vertical = 7.dp),
    ) {
      Text(
        text = blockTitle,
        style = TextStyle(
          color = ColorProvider(if (isLive) WidgetBlue else WidgetTextPrimary),
          fontSize = 12.sp,
          fontWeight = FontWeight.Medium,
        ),
        maxLines = 1,
      )
      Text(
        text = blockMeta,
        style = TextStyle(
          color = ColorProvider(WidgetTextMuted),
          fontSize = 10.sp,
        ),
        maxLines = 1,
      )
    }

    Spacer(modifier = GlanceModifier.height(8.dp))

    // Habits summary + top 3 interactive habits
    val logsByHabit = overview.habitLogsToday.associateBy { it.habitId }
    val doneCount = overview.habits.count { logsByHabit[it.id]?.status == "done" }
    val totalHabits = overview.habits.size

    Text(
      text = "Hábitos · $doneCount/$totalHabits",
      style = TextStyle(
        color = ColorProvider(WidgetTextSecondary),
        fontSize = 10.sp,
        fontWeight = FontWeight.Medium,
      ),
    )
    Spacer(modifier = GlanceModifier.height(4.dp))

    val displayHabits = selectKeyHabits(overview.habits, logsByHabit)
    if (displayHabits.isEmpty()) {
      Text(
        text = "Sin hábitos activos",
        style = TextStyle(color = ColorProvider(WidgetTextMuted), fontSize = 10.sp),
      )
    } else {
      displayHabits.forEachIndexed { idx, habit ->
        if (idx > 0) Spacer(modifier = GlanceModifier.height(3.dp))
        val status = logsByHabit[habit.id]?.status
        val (marker, markerColor, rowBg) = when (status) {
          "done" -> Triple("✓", WidgetGreen, WidgetGreenBg)
          "relapsed" -> Triple("✕", WidgetRed, WidgetRedBg)
          else -> Triple(if (habit.polarity == "avoid") "○" else "·", WidgetTextMuted, WidgetBorder)
        }
        Row(
          modifier = GlanceModifier
            .fillMaxWidth()
            .background(rowBg)
            .cornerRadius(7.dp)
            .clickable(
              actionRunCallback<ToggleHabitWidgetAction>(
                actionParametersOf(
                  HabitIdKey to habit.id,
                  HabitPolarityKey to habit.polarity,
                  HabitTargetKey to habit.targetValue.toString(),
                ),
              ),
            )
            .padding(horizontal = 8.dp, vertical = 4.dp),
          verticalAlignment = Alignment.CenterVertically,
        ) {
          Text(
            text = marker,
            style = TextStyle(
              color = ColorProvider(markerColor),
              fontSize = 11.sp,
              fontWeight = FontWeight.Bold,
            ),
          )
          Spacer(modifier = GlanceModifier.width(6.dp))
          Text(
            text = habit.name,
            style = TextStyle(
              color = ColorProvider(
                if (status == "done") WidgetTextSecondary else WidgetTextPrimary,
              ),
              fontSize = 11.sp,
            ),
            maxLines = 1,
            modifier = GlanceModifier.defaultWeight(),
          )
        }
      }
    }

    Spacer(modifier = GlanceModifier.height(6.dp))
    val context = androidx.glance.LocalContext.current
    val voiceIntent = Intent(context, MainActivity::class.java).apply {
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
      putExtra(ReminderAlarmReceiver.EXTRA_TARGET_ROUTE, "quick_capture")
    }
    Row(modifier = GlanceModifier.fillMaxWidth()) {
      Box(
        modifier = GlanceModifier
          .defaultWeight()
          .background(WidgetSurface)
          .cornerRadius(7.dp)
          .clickable(actionRunCallback<LogWaterWidgetAction>())
          .padding(vertical = 5.dp),
        contentAlignment = Alignment.Center,
      ) {
        Text(
          text = "+250 ml agua",
          style = TextStyle(color = ColorProvider(WidgetBlue), fontSize = 10.sp, fontWeight = FontWeight.Medium),
        )
      }
      Spacer(modifier = GlanceModifier.width(6.dp))
      Box(
        modifier = GlanceModifier
          .defaultWeight()
          .background(WidgetSurface)
          .cornerRadius(7.dp)
          .clickable(widgetActionStartActivity(voiceIntent))
          .padding(vertical = 5.dp),
        contentAlignment = Alignment.Center,
      ) {
        Text(
          text = "Voz IA",
          style = TextStyle(color = ColorProvider(WidgetGreen), fontSize = 10.sp, fontWeight = FontWeight.Medium),
        )
      }
    }
  }
}

private fun selectKeyHabits(
  habits: List<HabitItem>,
  logsByHabit: Map<String, HabitLogItem>,
): List<HabitItem> {
  val pending = habits.filter { logsByHabit[it.id]?.status != "done" }
  val done = habits.filter { logsByHabit[it.id]?.status == "done" }
  return (pending + done).take(3)
}
