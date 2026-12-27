package com.solodev.app.feature.hoy

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AccountBalanceWallet
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.BarChart
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.FitnessCenter
import androidx.compose.material.icons.outlined.LocalFireDepartment
import androidx.compose.material.icons.automirrored.outlined.MenuBook
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Restaurant
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.Shield
import androidx.compose.material.icons.outlined.WbSunny
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.solodev.app.core.design.CategoryTone
import com.solodev.app.core.design.RadiusMd
import com.solodev.app.core.design.RadiusSm
import com.solodev.app.core.design.SoloAccentButton
import com.solodev.app.core.design.SoloBanner
import com.solodev.app.core.design.SoloCard
import com.solodev.app.core.design.SoloDevTheme
import com.solodev.app.core.design.SoloPageHeader
import com.solodev.app.core.design.SoloPrimaryButton
import com.solodev.app.core.design.SoloScoreBar
import com.solodev.app.core.design.SoloTextField
import com.solodev.app.core.time.LaPazTime
import com.solodev.app.core.time.resolveCurrentActivity
import kotlinx.coroutines.delay
import java.time.LocalDate
import java.time.temporal.ChronoUnit
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HoyScreen(
  viewModel: HoyViewModel,
  openCheckinTrigger: Int,
  onOpenInsights: () -> Unit = {},
  onSessionExpired: () -> Unit,
) {
  val colors = SoloDevTheme.colors
  val haptic = LocalHapticFeedback.current
  val state by viewModel.uiState.collectAsState()
  var checkinSheetOpen by remember { mutableStateOf(false) }
  var nowTick by remember { mutableStateOf(LaPazTime.currentMinutes()) }
  var nowClock by remember { mutableStateOf(LaPazTime.currentTimeHHMM()) }

  LaunchedEffect(Unit) {
    while (true) {
      delay(30_000L)
      val tz = state.overview?.profile?.timezone
      nowTick = LaPazTime.currentMinutes(tz)
      nowClock = LaPazTime.currentTimeHHMM(tz)
    }
  }

  LaunchedEffect(state.sessionExpired) {
    if (state.sessionExpired) onSessionExpired()
  }

  LaunchedEffect(openCheckinTrigger) {
    if (openCheckinTrigger > 0) checkinSheetOpen = true
  }

  if (state.loading && state.overview == null) {
    Box(
      modifier = Modifier
        .fillMaxSize()
        .background(colors.bgCanvas),
      contentAlignment = Alignment.Center,
    ) {
      Column(horizontalAlignment = Alignment.CenterHorizontally) {
        CircularProgressIndicator(color = colors.textPrimary, strokeWidth = 2.dp)
        Spacer(modifier = Modifier.height(12.dp))
        Text(
          text = "Cargando tu día…",
          style = MaterialTheme.typography.bodyMedium,
          color = colors.textSecondary,
        )
      }
    }
    return
  }

  val overview = state.overview
  if (overview == null) {
    Box(
      modifier = Modifier
        .fillMaxSize()
        .background(colors.bgCanvas)
        .padding(20.dp),
      contentAlignment = Alignment.Center,
    ) {
      SoloCard {
        Text(
          text = "No se pudo cargar Hoy",
          style = MaterialTheme.typography.titleMedium,
          color = colors.textPrimary,
        )
        Spacer(modifier = Modifier.height(6.dp))
        Text(
          text = state.error ?: "Verifica tu conexión e intenta nuevamente.",
          style = MaterialTheme.typography.bodyMedium,
          color = colors.textSecondary,
        )
        Spacer(modifier = Modifier.height(14.dp))
        SoloPrimaryButton(
          text = "Reintentar",
          icon = Icons.Outlined.Refresh,
          onClick = { viewModel.load(initial = true) },
        )
      }
    }
    return
  }

  val tz = overview.profile.timezone
  val displayName = overview.profile.displayName.ifBlank { "Edwin" }
  val checkinTimeLabel = overview.profile.checkinTime.take(5).ifBlank { "20:45" }
  val cycleDaySuffix = remember(overview.activeCycle, overview.localDate) {
    val cycle = overview.activeCycle ?: return@remember ""
    try {
      val start = LocalDate.parse(cycle.startsOn)
      val end = LocalDate.parse(cycle.endsOn)
      val cur = LocalDate.parse(overview.localDate.ifBlank { LaPazTime.todayLocalDate(tz) })
      val total = ChronoUnit.DAYS.between(start, end).toInt() + 1
      val day = (ChronoUnit.DAYS.between(start, cur).toInt() + 1).coerceIn(1, total.coerceAtLeast(1))
      " · Día $day/$total"
    } catch (_: Exception) {
      ""
    }
  }

  val activity = remember(overview.agendaBlocks, nowTick) {
    resolveCurrentActivity(overview.agendaBlocks, nowTick)
  }

  val logsByHabit = remember(overview.habitLogsToday) {
    overview.habitLogsToday.associateBy { it.habitId }
  }
  val streaksByHabit = remember(overview.habitStreaks) {
    overview.habitStreaks.associateBy { it.habitId }
  }
  val buildHabits = remember(overview.habits) { overview.habits.filter { it.polarity != "avoid" } }
  val avoidHabits = remember(overview.habits) { overview.habits.filter { it.polarity == "avoid" } }

  PullToRefreshBox(
    isRefreshing = state.refreshing,
    onRefresh = {
      haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
      viewModel.load(initial = false)
    },
    modifier = Modifier
      .fillMaxSize()
      .background(colors.bgCanvas),
  ) {
  LazyColumn(
    modifier = Modifier.fillMaxSize(),
    contentPadding = PaddingValues(horizontal = 16.dp, vertical = 14.dp),
    verticalArrangement = Arrangement.spacedBy(14.dp),
  ) {
    // 1. PageHeader
    item(key = "header") {
      SoloPageHeader(
        title = "${LaPazTime.greeting(tz)}, $displayName",
        icon = Icons.Outlined.WbSunny,
        tone = CategoryTone.ROUTINE,
        eyebrow = "${LaPazTime.formatLongDate(overview.localDate)} · $nowClock$cycleDaySuffix",
        trailing = {
          Row(verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onOpenInsights) {
              Icon(
                imageVector = Icons.Outlined.BarChart,
                contentDescription = "Resumen semanal",
                tint = colors.deepWork.icon,
              )
            }
            IconButton(onClick = { viewModel.load(initial = false) }) {
              if (state.refreshing) {
                CircularProgressIndicator(
                  modifier = Modifier.size(18.dp),
                  strokeWidth = 2.dp,
                  color = colors.textSecondary,
                )
              } else {
                Icon(
                  imageVector = Icons.Outlined.Refresh,
                  contentDescription = "Actualizar",
                  tint = colors.textSecondary,
                )
              }
            }
          }
        },
      )
    }

    // Toast / Error banner
    if (!state.toastMessage.isNullOrBlank()) {
      item(key = "toast") {
        SoloBanner(
          message = state.toastMessage!!,
          color = colors.statusSuccess,
          background = colors.statusSuccessBg,
        )
      }
    } else if (!state.error.isNullOrBlank()) {
      item(key = "error") {
        SoloBanner(
          message = state.error!!,
          color = colors.statusDanger,
          background = colors.statusDangerBg,
        )
      }
    }

    // 2. Score Strip + Check-in CTA
    item(key = "score") {
      SoloCard {
        SoloScoreBar(
          score = overview.checkin?.score ?: overview.score.total,
          subtitle = if (overview.checkin != null) "Check-in cerrado" else "En progreso",
        )
        Spacer(modifier = Modifier.height(12.dp))
        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
          SoloAccentButton(
            text = if (overview.checkin != null) {
              "Editar check-in (${overview.checkin.score}/100)"
            } else {
              "Check-in $checkinTimeLabel"
            },
            tone = CategoryTone.ROUTINE,
            icon = Icons.Outlined.AutoAwesome,
            onClick = { checkinSheetOpen = true },
            modifier = Modifier.fillMaxWidth(),
          )
        }
      }
    }

    // 3. Tarjeta viva "Ahora · En curso"
    item(key = "live-activity") {
      val block = activity.activeBlock
      val next = activity.nextBlock
      SoloCard {
        if (block != null) {
          val cat = colors.categoryBySlug(block.categorySlug)
          Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
          ) {
            Box(
              modifier = Modifier
                .size(8.dp)
                .clip(CircleShape)
                .background(colors.statusSuccess),
            )
            Text(
              text = "Ahora · En curso",
              style = MaterialTheme.typography.labelMedium,
              fontWeight = FontWeight.SemiBold,
              color = colors.statusSuccess,
            )
            Text(
              text = "${block.startTime.take(5)} – ${block.endTime.take(5)}",
              style = MaterialTheme.typography.labelSmall,
              color = colors.textSecondary,
            )
            Spacer(modifier = Modifier.weight(1f))
            Text(
              text = "quedan ${LaPazTime.formatMinutesCompact(activity.remainingMinutes)}",
              style = MaterialTheme.typography.labelSmall,
              color = colors.textMuted,
            )
          }
          Spacer(modifier = Modifier.height(8.dp))
          Text(
            text = block.title,
            style = MaterialTheme.typography.titleMedium,
            color = colors.textPrimary,
          )
          Spacer(modifier = Modifier.height(10.dp))
          Box(
            modifier = Modifier
              .fillMaxWidth()
              .height(5.dp)
              .clip(RoundedCornerShape(999.dp))
              .background(colors.surface3),
          ) {
            Box(
              modifier = Modifier
                .fillMaxWidth(activity.progressFraction)
                .height(5.dp)
                .clip(RoundedCornerShape(999.dp))
                .background(cat.icon),
            )
          }
          if (next != null) {
            Spacer(modifier = Modifier.height(8.dp))
            Text(
              text = "Siguiente: ${next.startTime.take(5)} · ${next.title}",
              style = MaterialTheme.typography.labelMedium,
              color = colors.textMuted,
              maxLines = 1,
              overflow = TextOverflow.Ellipsis,
            )
          }
        } else {
          Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
          ) {
            Icon(
              imageVector = Icons.Outlined.Schedule,
              contentDescription = null,
              tint = colors.textMuted,
              modifier = Modifier.size(18.dp),
            )
            Column(modifier = Modifier.weight(1f)) {
              Text(
                text = "Sin bloque activo ahora",
                style = MaterialTheme.typography.titleMedium,
                color = colors.textPrimary,
              )
              if (next != null) {
                Text(
                  text = "Próximo: ${next.startTime.take(5)} – ${next.endTime.take(5)} · ${next.title}",
                  style = MaterialTheme.typography.bodyMedium,
                  color = colors.textSecondary,
                  maxLines = 1,
                  overflow = TextOverflow.Ellipsis,
                )
              }
            }
          }
        }
      }
    }

    // 4. Hábitos a construir (1 toque)
    item(key = "build-habits") {
      val doneCount = buildHabits.count { logsByHabit[it.id]?.status == "done" }
      SoloCard {
        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.SpaceBetween,
          verticalAlignment = Alignment.CenterVertically,
        ) {
          Text(
            text = "Hábitos de hoy",
            style = MaterialTheme.typography.titleMedium,
            color = colors.textPrimary,
          )
          Text(
            text = "$doneCount / ${buildHabits.size}",
            style = MaterialTheme.typography.labelSmall,
            color = colors.textSecondary,
          )
        }
        Spacer(modifier = Modifier.height(10.dp))
        if (buildHabits.isEmpty()) {
          Text(
            text = "Aún no tienes hábitos configurados. Importa tu horario en Planner.",
            style = MaterialTheme.typography.bodyMedium,
            color = colors.textMuted,
          )
        } else {
          Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            buildHabits.forEach { habit ->
              val done = logsByHabit[habit.id]?.status == "done"
              val streak = streaksByHabit[habit.id]?.currentStreak ?: 0
              HabitRow(
                title = habit.name,
                checked = done,
                statusBadge = null,
                streak = streak,
                accentColor = colors.statusSuccess,
                onClick = {
                  haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                  viewModel.toggleHabit(habit)
                },
              )
            }
          }
        }
      }
    }

    // 5. Anti-hábitos (avoid)
    if (avoidHabits.isNotEmpty()) {
      item(key = "avoid-habits") {
        val cleanCount = avoidHabits.count { logsByHabit[it.id]?.status == "done" }
        SoloCard {
          Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
          ) {
            Row(
              verticalAlignment = Alignment.CenterVertically,
              horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
              Icon(
                imageVector = Icons.Outlined.Shield,
                contentDescription = null,
                tint = colors.routine.icon,
                modifier = Modifier.size(18.dp),
              )
              Text(
                text = "Disciplina · Anti-hábitos",
                style = MaterialTheme.typography.titleMedium,
                color = colors.textPrimary,
              )
            }
            Text(
              text = "$cleanCount / ${avoidHabits.size}",
              style = MaterialTheme.typography.labelSmall,
              color = colors.textSecondary,
            )
          }
          Spacer(modifier = Modifier.height(4.dp))
          Text(
            text = "Toca para confirmar limpio, marcar recaída o dejar en curso hasta el check-in.",
            style = MaterialTheme.typography.labelMedium,
            color = colors.textMuted,
          )
          Spacer(modifier = Modifier.height(10.dp))
          Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            avoidHabits.forEach { habit ->
              val status = logsByHabit[habit.id]?.status
              val streak = streaksByHabit[habit.id]?.currentStreak ?: 0
              val (badgeLabel, badgeColor) = when (status) {
                "done" -> "Limpio" to colors.statusSuccess
                "relapsed" -> "Recaída" to colors.statusDanger
                else -> "En curso" to colors.textMuted
              }
              HabitRow(
                title = habit.name,
                checked = status == "done",
                isRelapsed = status == "relapsed",
                statusBadge = badgeLabel,
                streak = streak,
                accentColor = badgeColor,
                onClick = {
                  haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                  viewModel.toggleHabit(habit)
                },
              )
            }
          }
        }
      }
    }

    // 6. Tareas de hoy
    if (overview.tasksToday.isNotEmpty()) {
      item(key = "tasks-today") {
        SoloCard {
          Text(
            text = "Tareas de hoy (${overview.tasksToday.size})",
            style = MaterialTheme.typography.titleMedium,
            color = colors.textPrimary,
          )
          Spacer(modifier = Modifier.height(10.dp))
          Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            overview.tasksToday.forEach { task ->
              val done = task.completedAt != null || task.columnIsDone
              HabitRow(
                title = task.title,
                checked = done,
                statusBadge = task.columnName.takeIf { it.isNotBlank() && !done },
                streak = 0,
                accentColor = colors.accentFocus,
                onClick = { viewModel.toggleTask(task) },
              )
            }
          }
        }
      }
    }

    // 7. Resumen rápido de módulos (2x2 grid)
    item(key = "module-summary") {
      Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
          SummaryMiniCard(
            title = "Ejercicio",
            value = overview.fitnessToday?.let {
              if (it.sessionsCount > 0) "${it.totalSets} ser" else "Pendiente"
            } ?: "—",
            subtitle = overview.fitnessToday?.let {
              if (it.totalVolumeKg > 0) "${it.totalVolumeKg.toInt()} kg" else "0 sesiones"
            } ?: "",
            icon = Icons.Outlined.FitnessCenter,
            tone = CategoryTone.FITNESS,
            modifier = Modifier.weight(1f),
          )
          SummaryMiniCard(
            title = "Nutrición",
            value = overview.nutritionToday?.let {
              "${it.cleanMealsCount}/${it.cleanMealsTarget} limpias"
            } ?: "—",
            subtitle = overview.nutritionToday?.let {
              "${it.kcal.toInt()} kcal · ${it.waterMl} ml"
            } ?: "",
            icon = Icons.Outlined.Restaurant,
            tone = CategoryTone.NUTRITION,
            modifier = Modifier.weight(1f),
          )
        }
        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
          SummaryMiniCard(
            title = "Mente",
            value = overview.mindToday?.let { "${it.readingMinutes} min" } ?: "—",
            subtitle = overview.mindToday?.let { "Med: ${it.meditationMinutes} min" } ?: "",
            icon = Icons.AutoMirrored.Outlined.MenuBook,
            tone = CategoryTone.STUDY,
            modifier = Modifier.weight(1f),
          )
          SummaryMiniCard(
            title = "Dinero hoy",
            value = overview.moneyToday?.let {
              String.format(Locale.US, "Bs %.2f", it.expenseBob)
            } ?: "—",
            subtitle = overview.moneyToday?.let { "${it.txCount} mov." } ?: "",
            icon = Icons.Outlined.AccountBalanceWallet,
            tone = CategoryTone.MONEY,
            modifier = Modifier.weight(1f),
          )
        }
      }
    }

    item(key = "bottom-spacer") {
      Spacer(modifier = Modifier.height(16.dp))
    }
  }
  }

  // Check-in 20:45 Bottom Sheet
  if (checkinSheetOpen) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    var mood by remember(overview.checkin) { mutableStateOf(overview.checkin?.mood ?: 4) }
    var energy by remember(overview.checkin) { mutableStateOf(overview.checkin?.energy ?: 4) }
    var sleepText by remember(overview.checkin) {
      mutableStateOf(overview.checkin?.sleepHours?.toString() ?: "7.5")
    }
    var wins by remember(overview.checkin) { mutableStateOf(overview.checkin?.winsNote ?: "") }
    var improve by remember(overview.checkin) { mutableStateOf(overview.checkin?.improveNote ?: "") }
    var confirmAvoid by remember { mutableStateOf(true) }

    val pendingAvoidCount = avoidHabits.count { logsByHabit[it.id] == null }

    ModalBottomSheet(
      onDismissRequest = { checkinSheetOpen = false },
      sheetState = sheetState,
      containerColor = colors.surface1,
      contentColor = colors.textPrimary,
    ) {
      Column(
        modifier = Modifier
          .fillMaxWidth()
          .imePadding()
          .navigationBarsPadding()
          .verticalScroll(rememberScrollState())
          .padding(horizontal = 20.dp)
          .padding(bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
      ) {
        Text(
          text = "Check-in nocturno ($checkinTimeLabel)",
          style = MaterialTheme.typography.headlineMedium,
          color = colors.textPrimary,
        )
        Text(
          text = "Cierra tus anti-hábitos, registra cómo te sentiste y congela tu punteo del día.",
          style = MaterialTheme.typography.bodyMedium,
          color = colors.textSecondary,
        )

        if (pendingAvoidCount > 0) {
          Surface(
            onClick = { confirmAvoid = !confirmAvoid },
            shape = RadiusSm,
            color = if (confirmAvoid) colors.statusSuccessBg else colors.surface2,
            border = BorderStroke(
              1.dp,
              if (confirmAvoid) colors.statusSuccess.copy(alpha = 0.45f) else colors.borderDefault,
            ),
          ) {
            Row(
              modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 12.dp),
              verticalAlignment = Alignment.CenterVertically,
              horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
              Icon(
                imageVector = Icons.Outlined.CheckCircle,
                contentDescription = null,
                tint = if (confirmAvoid) colors.statusSuccess else colors.textMuted,
                modifier = Modifier.size(20.dp),
              )
              Text(
                text = "Confirmar los $pendingAvoidCount anti-hábitos pendientes como limpios",
                style = MaterialTheme.typography.bodyMedium,
                color = colors.textPrimary,
                modifier = Modifier.weight(1f),
              )
            }
          }
        }

        RatingRow(label = "Ánimo (1–5)", value = mood, onSelect = { mood = it })
        RatingRow(label = "Energía (1–5)", value = energy, onSelect = { energy = it })

        SoloTextField(
          value = sleepText,
          onValueChange = { sleepText = it },
          label = "Horas de sueño",
          placeholder = "7.5",
          keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
        )

        SoloTextField(
          value = wins,
          onValueChange = { wins = it },
          label = "¿Qué salió bien hoy?",
          placeholder = "Logros concretos del día",
          singleLine = false,
          minLines = 2,
        )

        SoloTextField(
          value = improve,
          onValueChange = { improve = it },
          label = "¿Qué ajustar mañana?",
          placeholder = "Una sola mejora clara",
          singleLine = false,
          minLines = 2,
        )

        SoloPrimaryButton(
          text = "Guardar check-in",
          loading = state.savingCheckin,
          onClick = {
            viewModel.saveCheckin(
              mood = mood,
              energy = energy,
              sleepHours = sleepText.replace(",", ".").toDoubleOrNull(),
              winsNote = wins,
              improveNote = improve,
              confirmAllPendingAvoid = confirmAvoid,
              onSuccess = { checkinSheetOpen = false },
            )
          },
          modifier = Modifier.fillMaxWidth(),
        )
      }
    }
  }
}

@Composable
private fun HabitRow(
  title: String,
  checked: Boolean,
  statusBadge: String?,
  streak: Int,
  accentColor: Color,
  onClick: () -> Unit,
  isRelapsed: Boolean = false,
) {
  val colors = SoloDevTheme.colors
  val borderColor = when {
    checked -> accentColor.copy(alpha = 0.45f)
    isRelapsed -> colors.statusDanger.copy(alpha = 0.45f)
    else -> colors.borderSubtle
  }
  val bgColor = when {
    checked -> accentColor.copy(alpha = 0.08f)
    isRelapsed -> colors.statusDangerBg
    else -> colors.controlBg
  }

  Row(
    modifier = Modifier
      .fillMaxWidth()
      .clip(RadiusSm)
      .background(bgColor)
      .border(1.dp, borderColor, RadiusSm)
      .clickable(onClick = onClick)
      .padding(horizontal = 12.dp, vertical = 11.dp),
    verticalAlignment = Alignment.CenterVertically,
    horizontalArrangement = Arrangement.spacedBy(10.dp),
  ) {
    Box(
      modifier = Modifier
        .size(22.dp)
        .clip(RoundedCornerShape(5.dp))
        .background(
          when {
            checked -> accentColor
            isRelapsed -> colors.statusDanger
            else -> Color.Transparent
          },
        )
        .border(
          1.5.dp,
          when {
            checked -> accentColor
            isRelapsed -> colors.statusDanger
            else -> colors.borderStrong
          },
          RoundedCornerShape(5.dp),
        ),
      contentAlignment = Alignment.Center,
    ) {
      if (checked) {
        Icon(Icons.Outlined.Check, contentDescription = null, tint = colors.bgCanvas, modifier = Modifier.size(14.dp))
      } else if (isRelapsed) {
        Icon(Icons.Outlined.Close, contentDescription = null, tint = colors.bgCanvas, modifier = Modifier.size(14.dp))
      }
    }

    Text(
      text = title,
      style = MaterialTheme.typography.bodyMedium,
      color = if (checked) colors.textSecondary else colors.textPrimary,
      textDecoration = if (checked) TextDecoration.LineThrough else TextDecoration.None,
      modifier = Modifier.weight(1f),
    )

    if (!statusBadge.isNullOrBlank()) {
      Text(
        text = statusBadge,
        style = MaterialTheme.typography.labelSmall,
        color = accentColor,
      )
    }

    if (streak > 0) {
      Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(2.dp),
      ) {
        Icon(
          imageVector = Icons.Outlined.LocalFireDepartment,
          contentDescription = null,
          tint = colors.nutrition.icon,
          modifier = Modifier.size(14.dp),
        )
        Text(
          text = "${streak}d",
          style = MaterialTheme.typography.labelSmall,
          color = colors.textSecondary,
        )
      }
    }
  }
}

@Composable
private fun SummaryMiniCard(
  title: String,
  value: String,
  subtitle: String,
  icon: ImageVector,
  tone: CategoryTone,
  modifier: Modifier = Modifier,
) {
  val colors = SoloDevTheme.colors
  val cat = colors.category(tone)
  SoloCard(modifier = modifier, contentPadding = PaddingValues(12.dp)) {
    Row(
      verticalAlignment = Alignment.CenterVertically,
      horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
      Icon(icon, contentDescription = null, tint = cat.icon, modifier = Modifier.size(15.dp))
      Text(title, style = MaterialTheme.typography.labelMedium, color = colors.textSecondary)
    }
    Spacer(modifier = Modifier.height(6.dp))
    Text(
      text = value,
      fontFamily = FontFamily.Monospace,
      fontWeight = FontWeight.SemiBold,
      fontSize = 16.sp,
      color = colors.textPrimary,
      maxLines = 1,
      overflow = TextOverflow.Ellipsis,
    )
    if (subtitle.isNotBlank()) {
      Text(
        text = subtitle,
        style = MaterialTheme.typography.labelSmall,
        color = colors.textMuted,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis,
      )
    }
  }
}

@Composable
private fun RatingRow(
  label: String,
  value: Int,
  onSelect: (Int) -> Unit,
) {
  val colors = SoloDevTheme.colors
  Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
    Text(label, style = MaterialTheme.typography.labelMedium, color = colors.textSecondary)
    Row(
      modifier = Modifier.fillMaxWidth(),
      horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
      (1..5).forEach { score ->
        val selected = score == value
        Surface(
          onClick = { onSelect(score) },
          shape = RadiusSm,
          color = if (selected) colors.actionPrimaryBg else colors.controlBg,
          border = BorderStroke(1.dp, if (selected) colors.actionPrimaryBg else colors.controlBorder),
          modifier = Modifier
            .weight(1f)
            .height(42.dp),
        ) {
          Box(contentAlignment = Alignment.Center) {
            Text(
              text = "$score",
              fontFamily = FontFamily.Monospace,
              fontWeight = FontWeight.SemiBold,
              color = if (selected) colors.actionPrimaryFg else colors.textPrimary,
            )
          }
        }
      }
    }
  }
}
