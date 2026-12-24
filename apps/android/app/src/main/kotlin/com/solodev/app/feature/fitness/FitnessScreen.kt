package com.solodev.app.feature.fitness

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.TrendingUp
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.EmojiEvents
import androidx.compose.material.icons.outlined.FitnessCenter
import androidx.compose.material.icons.outlined.MonitorWeight
import androidx.compose.material.icons.outlined.PhotoLibrary
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Star
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.solodev.app.core.design.CategoryTone
import com.solodev.app.core.design.RadiusMd
import com.solodev.app.core.design.RadiusSm
import com.solodev.app.core.design.SoloAccentButton
import com.solodev.app.core.design.SoloBanner
import com.solodev.app.core.design.SoloCard
import com.solodev.app.core.design.SoloDatePickerField
import com.solodev.app.core.design.SoloDevTheme
import com.solodev.app.core.design.SoloPrimaryButton
import com.solodev.app.core.design.SoloTextField
import com.solodev.app.core.time.LaPazTime
import kotlin.math.max
import kotlin.math.roundToInt

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun FitnessScreen(
  viewModel: FitnessViewModel,
  openScreenshotTrigger: Int = 0,
  openManualTrigger: Int = 0,
  onSessionExpired: () -> Unit = {},
) {
  val ui by viewModel.ui.collectAsState()
  val colors = SoloDevTheme.colors
  val context = LocalContext.current

  var activeTab by remember { mutableIntStateOf(0) } // 0=Resumen, 1=Historial, 2=Cuerpo y Metas
  var textParserSheetOpen by remember { mutableStateOf(false) }
  var bodyMetricSheetOpen by remember { mutableStateOf(false) }
  var goalSheetOpen by remember { mutableStateOf(false) }

  val screenshotPicker = rememberLauncherForActivityResult(
    contract = ActivityResultContracts.PickVisualMedia(),
  ) { uri ->
    if (uri != null) {
      viewModel.analyzeScrolledScreenshot(context, uri)
    }
  }

  LaunchedEffect(Unit) {
    viewModel.ensureLoaded()
  }

  LaunchedEffect(ui.sessionExpired) {
    if (ui.sessionExpired) onSessionExpired()
  }

  LaunchedEffect(openScreenshotTrigger) {
    if (openScreenshotTrigger > 0) {
      screenshotPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
    }
  }

  LaunchedEffect(openManualTrigger) {
    if (openManualTrigger > 0) {
      viewModel.openManualDraft()
    }
  }

  val tabLabels = listOf("Resumen", "Historial", "Cuerpo y Metas")

  Column(
    modifier = Modifier
      .fillMaxSize()
      .background(colors.bgCanvas),
  ) {
    // Sub-tab selector
    Row(
      modifier = Modifier
        .fillMaxWidth()
        .padding(horizontal = 16.dp, vertical = 8.dp),
      horizontalArrangement = Arrangement.spacedBy(8.dp),
      verticalAlignment = Alignment.CenterVertically,
    ) {
      tabLabels.forEachIndexed { idx, label ->
        val selected = activeTab == idx
        Surface(
          onClick = { activeTab = idx },
          shape = RadiusSm,
          color = if (selected) colors.fitness.background else colors.controlBg,
          border = BorderStroke(1.dp, if (selected) colors.fitness.border else colors.borderSubtle),
          modifier = Modifier.weight(1f),
        ) {
          Box(
            modifier = Modifier.padding(vertical = 8.dp),
            contentAlignment = Alignment.Center,
          ) {
            Text(
              text = label,
              style = MaterialTheme.typography.labelMedium,
              fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
              color = if (selected) colors.textPrimary else colors.textSecondary,
              maxLines = 1,
            )
          }
        }
      }
      IconButton(
        onClick = { viewModel.load(initial = false) },
        modifier = Modifier.size(36.dp),
      ) {
        Icon(
          Icons.Outlined.Refresh,
          contentDescription = "Recargar",
          tint = colors.textSecondary,
          modifier = Modifier.size(18.dp),
        )
      }
    }

    // Feedback banners
    Column(
      modifier = Modifier.padding(horizontal = 16.dp),
      verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
      ui.parsingTileProgress?.let { (current, total) ->
        SoloCard(contentPadding = PaddingValues(12.dp)) {
          Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
          ) {
            Text(
              text = "Analizando captura en memoria ($current/$total)...",
              style = MaterialTheme.typography.labelLarge,
              color = colors.textPrimary,
            )
            Text(
              text = "0 KB guardados",
              style = MaterialTheme.typography.labelSmall,
              color = colors.statusSuccess,
            )
          }
          Spacer(modifier = Modifier.height(8.dp))
          LinearProgressIndicator(
            progress = { if (total > 0) current.toFloat() / total.toFloat() else 0f },
            modifier = Modifier
              .fillMaxWidth()
              .height(6.dp)
              .clip(RoundedCornerShape(99.dp)),
            color = colors.fitness.icon,
            trackColor = colors.surface3,
          )
        }
      }

      ui.error?.let {
        SoloBanner(message = it, color = colors.statusDanger, background = colors.statusDangerBg)
      }
      ui.message?.let {
        SoloBanner(message = it, color = colors.statusSuccess, background = colors.statusSuccessBg)
      }
    }

    if (ui.loading && ui.summary == null) {
      Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        CircularProgressIndicator(color = colors.fitness.icon)
      }
    } else {
      when (activeTab) {
        0 -> FitnessSummaryTab(
          ui = ui,
          onPickScreenshot = {
            screenshotPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
          },
          onOpenTextParser = { textParserSheetOpen = true },
          onOpenManual = { viewModel.openManualDraft() },
        )
        1 -> FitnessHistoryTab(
          ui = ui,
          onSelectKind = viewModel::selectKindFilter,
          onOpenSession = viewModel::openSessionDetail,
          onOpenManual = { viewModel.openManualDraft() },
        )
        2 -> FitnessBodyAndGoalsTab(
          ui = ui,
          onOpenBodyMetric = { bodyMetricSheetOpen = true },
          onOpenGoal = { goalSheetOpen = true },
          onArchiveGoal = viewModel::archiveGoal,
          onSelectExercise = viewModel::loadProgression,
        )
      }
    }
  }

  // Detail sheet
  ui.selectedSessionDetail?.let { detail ->
    WorkoutDetailSheet(
      detail = detail,
      saving = ui.saving,
      onDismiss = viewModel::closeSessionDetail,
      onArchive = { viewModel.archiveSession(detail.session.id) },
    )
  }

  // Text parser sheet
  if (textParserSheetOpen) {
    TextWorkoutParserSheet(
      parsing = ui.parsingText,
      onDismiss = { textParserSheetOpen = false },
      onAnalyze = { raw ->
        textParserSheetOpen = false
        viewModel.parseWorkoutText(raw)
      },
    )
  }

  // Draft review & edit sheet
  ui.draftSession?.let { draft ->
    WorkoutDraftSheet(
      draft = draft,
      warnings = ui.draftWarnings,
      saving = ui.saving,
      onChange = viewModel::updateDraft,
      onSave = viewModel::saveDraft,
      onDismiss = viewModel::dismissDraft,
    )
  }

  // Body metric sheet
  if (bodyMetricSheetOpen) {
    BodyMetricSheet(
      saving = ui.saving,
      onDismiss = { bodyMetricSheetOpen = false },
      onSave = { date, w, waist, fat, note ->
        bodyMetricSheetOpen = false
        viewModel.saveBodyMetric(date, w, waist, fat, note)
      },
    )
  }

  // Fitness goal sheet
  if (goalSheetOpen) {
    FitnessGoalSheet(
      saving = ui.saving,
      onDismiss = { goalSheetOpen = false },
      onSave = { title, metric, target, deadline ->
        goalSheetOpen = false
        viewModel.createGoal(title, metric, target, deadline)
      },
    )
  }
}

@Composable
private fun FitnessSummaryTab(
  ui: FitnessUiState,
  onPickScreenshot: () -> Unit,
  onOpenTextParser: () -> Unit,
  onOpenManual: () -> Unit,
) {
  val colors = SoloDevTheme.colors
  val s = ui.summary

  LazyColumn(
    modifier = Modifier.fillMaxSize(),
    contentPadding = PaddingValues(16.dp),
    verticalArrangement = Arrangement.spacedBy(12.dp),
  ) {
    // Domain-accented quick entry buttons
    item {
      SoloCard(contentPadding = PaddingValues(14.dp)) {
        Text(
          text = "Registrar entrenamiento",
          style = MaterialTheme.typography.titleMedium,
          color = colors.textPrimary,
        )
        Spacer(modifier = Modifier.height(4.dp))
        Text(
          text = "Capturas desplazadas se procesan en memoria y se descartan al terminar.",
          style = MaterialTheme.typography.bodySmall,
          color = colors.textSecondary,
        )
        Spacer(modifier = Modifier.height(10.dp))
        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
          SoloAccentButton(
            text = "Captura IA",
            tone = CategoryTone.FITNESS,
            icon = Icons.Outlined.PhotoLibrary,
            onClick = onPickScreenshot,
            modifier = Modifier.weight(1f),
            enabled = ui.parsingTileProgress == null,
          )
          SoloAccentButton(
            text = "Texto",
            tone = CategoryTone.STUDY,
            icon = Icons.Outlined.Description,
            onClick = onOpenTextParser,
            modifier = Modifier.weight(1f),
          )
        }
        Spacer(modifier = Modifier.height(8.dp))
        SoloPrimaryButton(
          text = "Sesión manual",
          icon = Icons.Outlined.Add,
          onClick = onOpenManual,
          modifier = Modifier.fillMaxWidth(),
        )
      }
    }

    // KPI 2x2 grid
    item {
      Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
      ) {
        FitnessKpiCard(
          label = "Racha semanal",
          value = "${s?.weeklyStreak?.currentWeeks ?: 0} sem",
          meta = "${s?.weeklyStreak?.currentWeekSessions ?: 0}/${s?.weeklyStreak?.targetSessions ?: 4} esta sem",
          modifier = Modifier.weight(1f),
        )
        FitnessKpiCard(
          label = "Sesiones (30 d)",
          value = "${s?.sessions30d ?: 0}",
          meta = "PRs semana: ${s?.currentWeek?.recordsCount ?: 0}",
          modifier = Modifier.weight(1f),
        )
      }
      Spacer(modifier = Modifier.height(10.dp))
      Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
      ) {
        FitnessKpiCard(
          label = "Volumen semana",
          value = FitnessLabels.formatVolume(s?.currentWeek?.volumeKg ?: 0.0),
          meta = "${s?.currentWeek?.totalSets ?: 0} series",
          modifier = Modifier.weight(1f),
        )
        FitnessKpiCard(
          label = "Tiempo semana",
          value = "${s?.currentWeek?.durationMin ?: 0} min",
          meta = s?.latestBodyMetric?.weightKg?.let { "Peso: $it kg" } ?: "Sin peso aún",
          modifier = Modifier.weight(1f),
        )
      }
    }

    // Weekly volume bars
    val weeklyPoints = s?.weeklyVolume.orEmpty()
    if (weeklyPoints.isNotEmpty()) {
      item {
        SoloCard {
          Text(
            text = "Volumen semanal",
            style = MaterialTheme.typography.titleMedium,
            color = colors.textPrimary,
          )
          Spacer(modifier = Modifier.height(12.dp))
          val maxVol = max(1.0, weeklyPoints.maxOfOrNull { it.volumeKg } ?: 1.0)
          Row(
            modifier = Modifier
              .fillMaxWidth()
              .height(110.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.Bottom,
          ) {
            weeklyPoints.takeLast(8).forEach { pt ->
              val frac = (pt.volumeKg / maxVol).toFloat().coerceIn(0.06f, 1f)
              Column(
                modifier = Modifier.weight(1f),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Bottom,
              ) {
                Text(
                  text = "${pt.sessionsCount}",
                  fontFamily = FontFamily.Monospace,
                  fontSize = 10.sp,
                  color = colors.textMuted,
                )
                Spacer(modifier = Modifier.height(4.dp))
                Box(
                  modifier = Modifier
                    .fillMaxWidth()
                    .height((72 * frac).dp)
                    .clip(RoundedCornerShape(topStart = 4.dp, topEnd = 4.dp))
                    .background(if (pt.volumeKg > 0) colors.fitness.icon else colors.surface3),
                )
                Spacer(modifier = Modifier.height(4.dp))
                Text(
                  text = pt.weekStart.takeLast(5),
                  fontFamily = FontFamily.Monospace,
                  fontSize = 9.sp,
                  color = colors.textMuted,
                  maxLines = 1,
                )
              }
            }
          }
        }
      }
    }

    // Muscle load 30d
    val muscleLoad = s?.muscleLoad30d.orEmpty().entries.sortedByDescending { it.value }.take(8)
    if (muscleLoad.isNotEmpty()) {
      item {
        SoloCard {
          Text(
            text = "Carga muscular (30 d)",
            style = MaterialTheme.typography.titleMedium,
            color = colors.textPrimary,
          )
          Spacer(modifier = Modifier.height(10.dp))
          val maxLoad = max(1.0, muscleLoad.maxOf { it.value })
          Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            muscleLoad.forEach { (muscle, value) ->
              val frac = (value / maxLoad).toFloat().coerceIn(0.04f, 1f)
              Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
              ) {
                Text(
                  text = FitnessLabels.muscleLabel(muscle),
                  style = MaterialTheme.typography.bodySmall,
                  color = colors.textSecondary,
                  modifier = Modifier.width(86.dp),
                )
                Box(
                  modifier = Modifier
                    .weight(1f)
                    .height(8.dp)
                    .clip(RoundedCornerShape(99.dp))
                    .background(colors.surface3),
                ) {
                  Box(
                    modifier = Modifier
                      .fillMaxWidth(frac)
                      .height(8.dp)
                      .clip(RoundedCornerShape(99.dp))
                      .background(colors.fitness.icon),
                  )
                }
                Text(
                  text = "${value.roundToInt()}",
                  fontFamily = FontFamily.Monospace,
                  fontSize = 11.sp,
                  color = colors.textMuted,
                  modifier = Modifier.width(34.dp),
                )
              }
            }
          }
        }
      }
    }
  }
}

@Composable
private fun FitnessKpiCard(
  label: String,
  value: String,
  meta: String,
  modifier: Modifier = Modifier,
) {
  val colors = SoloDevTheme.colors
  SoloCard(modifier = modifier, contentPadding = PaddingValues(12.dp)) {
    Text(label, style = MaterialTheme.typography.labelSmall, color = colors.textSecondary)
    Spacer(modifier = Modifier.height(4.dp))
    Text(
      text = value,
      fontFamily = FontFamily.Monospace,
      fontWeight = FontWeight.Bold,
      fontSize = 18.sp,
      color = colors.textPrimary,
    )
    Spacer(modifier = Modifier.height(2.dp))
    Text(meta, style = MaterialTheme.typography.labelSmall, color = colors.textMuted)
  }
}

@Composable
private fun FitnessHistoryTab(
  ui: FitnessUiState,
  onSelectKind: (String) -> Unit,
  onOpenSession: (String) -> Unit,
  onOpenManual: () -> Unit,
) {
  val colors = SoloDevTheme.colors

  LazyColumn(
    modifier = Modifier.fillMaxSize(),
    contentPadding = PaddingValues(16.dp),
    verticalArrangement = Arrangement.spacedBy(10.dp),
  ) {
    item {
      Row(
        modifier = Modifier
          .fillMaxWidth()
          .horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
      ) {
        FitnessLabels.kindOptions.forEach { (key, label) ->
          val selected = ui.selectedKindFilter == key
          Surface(
            onClick = { onSelectKind(key) },
            shape = RadiusSm,
            color = if (selected) colors.fitness.background else colors.controlBg,
            border = BorderStroke(1.dp, if (selected) colors.fitness.border else colors.borderSubtle),
          ) {
            Text(
              text = label,
              style = MaterialTheme.typography.labelMedium,
              color = if (selected) colors.textPrimary else colors.textSecondary,
              modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
            )
          }
        }
      }
    }

    if (ui.sessions.isEmpty()) {
      item {
        SoloCard {
          Text("Aún no hay sesiones", style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
          Spacer(modifier = Modifier.height(6.dp))
          Text(
            "Registra tu primer entrenamiento con captura IA, texto o modo manual.",
            style = MaterialTheme.typography.bodyMedium,
            color = colors.textSecondary,
          )
          Spacer(modifier = Modifier.height(10.dp))
          SoloPrimaryButton(text = "Crear sesión", icon = Icons.Outlined.Add, onClick = onOpenManual)
        }
      }
    } else {
      items(ui.sessions, key = { it.id }) { session ->
        Surface(
          onClick = { onOpenSession(session.id) },
          shape = RadiusMd,
          color = colors.surface1,
          border = BorderStroke(1.dp, colors.borderDefault),
        ) {
          Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
            Row(
              modifier = Modifier.fillMaxWidth(),
              horizontalArrangement = Arrangement.SpaceBetween,
              verticalAlignment = Alignment.CenterVertically,
            ) {
              Text(
                text = session.title.ifBlank { FitnessLabels.kindLabel(session.kind) },
                style = MaterialTheme.typography.titleMedium,
                color = colors.textPrimary,
                modifier = Modifier.weight(1f),
              )
              if (session.recordsCount > 0) {
                Row(
                  verticalAlignment = Alignment.CenterVertically,
                  horizontalArrangement = Arrangement.spacedBy(3.dp),
                  modifier = Modifier
                    .clip(RadiusSm)
                    .background(colors.statusWarningBg)
                    .padding(horizontal = 6.dp, vertical = 2.dp),
                ) {
                  Icon(Icons.Outlined.EmojiEvents, contentDescription = null, tint = colors.statusWarning, modifier = Modifier.size(12.dp))
                  Text("${session.recordsCount} PR", fontSize = 10.sp, color = colors.statusWarning, fontWeight = FontWeight.SemiBold)
                }
              }
            }
            Spacer(modifier = Modifier.height(4.dp))
            Text(
              text = "${session.localDate} · ${FitnessLabels.kindLabel(session.kind)} · ${LaPazTime.formatMinutesCompact(session.durationS / 60)}",
              style = MaterialTheme.typography.labelSmall,
              color = colors.textSecondary,
            )
            Spacer(modifier = Modifier.height(6.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
              Text(
                text = "${session.totalSets} series",
                fontFamily = FontFamily.Monospace,
                fontSize = 12.sp,
                color = colors.textPrimary,
              )
              if (session.totalVolumeKg > 0) {
                Text(
                  text = FitnessLabels.formatVolume(session.totalVolumeKg),
                  fontFamily = FontFamily.Monospace,
                  fontSize = 12.sp,
                  color = colors.fitness.icon,
                )
              }
              session.feeling?.let {
                Text(
                  text = FitnessLabels.feelingLabel(it),
                  style = MaterialTheme.typography.labelSmall,
                  color = colors.textMuted,
                )
              }
            }
          }
        }
      }
    }
  }
}

@Composable
private fun FitnessBodyAndGoalsTab(
  ui: FitnessUiState,
  onOpenBodyMetric: () -> Unit,
  onOpenGoal: () -> Unit,
  onArchiveGoal: (String) -> Unit,
  onSelectExercise: (String) -> Unit,
) {
  val colors = SoloDevTheme.colors

  LazyColumn(
    modifier = Modifier.fillMaxSize(),
    contentPadding = PaddingValues(16.dp),
    verticalArrangement = Arrangement.spacedBy(12.dp),
  ) {
    // Body metrics card
    item {
      val latest = ui.bodyMetrics.firstOrNull() ?: ui.summary?.latestBodyMetric
      SoloCard {
        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.SpaceBetween,
          verticalAlignment = Alignment.CenterVertically,
        ) {
          Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Icon(Icons.Outlined.MonitorWeight, contentDescription = null, tint = colors.fitness.icon, modifier = Modifier.size(18.dp))
            Text("Medidas corporales", style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
          }
          SoloAccentButton(text = "Registrar", tone = CategoryTone.FITNESS, onClick = onOpenBodyMetric)
        }
        Spacer(modifier = Modifier.height(10.dp))
        if (latest == null) {
          Text("Sin registros aún.", style = MaterialTheme.typography.bodyMedium, color = colors.textSecondary)
        } else {
          Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            FitnessKpiCard("Peso", latest.weightKg?.let { "$it kg" } ?: "—", latest.localDate, Modifier.weight(1f))
            FitnessKpiCard("Cintura", latest.waistCm?.let { "$it cm" } ?: "—", latest.localDate, Modifier.weight(1f))
            FitnessKpiCard("Grasa", latest.bodyFatPct?.let { "$it%" } ?: "—", latest.localDate, Modifier.weight(1f))
          }
        }
      }
    }

    // Active goals
    item {
      SoloCard {
        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.SpaceBetween,
          verticalAlignment = Alignment.CenterVertically,
        ) {
          Text("Metas activas", style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
          SoloAccentButton(text = "Nueva", tone = CategoryTone.ROUTINE, onClick = onOpenGoal)
        }
        Spacer(modifier = Modifier.height(10.dp))
        val goals = ui.summary?.activeGoals.orEmpty()
        if (goals.isEmpty()) {
          Text("Define metas semanales o de 1RM para seguir tu progreso.", style = MaterialTheme.typography.bodyMedium, color = colors.textSecondary)
        } else {
          Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            goals.forEach { goal ->
              Row(
                modifier = Modifier
                  .fillMaxWidth()
                  .clip(RadiusSm)
                  .background(colors.controlBg)
                  .border(1.dp, colors.borderSubtle, RadiusSm)
                  .padding(horizontal = 12.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
              ) {
                Column(modifier = Modifier.weight(1f)) {
                  Text(goal.title, style = MaterialTheme.typography.bodyMedium, color = colors.textPrimary)
                  Text(
                    text = "Objetivo: ${goal.targetValue} ${FitnessLabels.goalMetricLabel(goal.metric)}" +
                      (goal.deadline?.let { " · $it" } ?: ""),
                    style = MaterialTheme.typography.labelSmall,
                    color = colors.textSecondary,
                  )
                }
                IconButton(onClick = { onArchiveGoal(goal.id) }, modifier = Modifier.size(32.dp)) {
                  Icon(Icons.Outlined.DeleteOutline, contentDescription = "Archivar", tint = colors.textMuted, modifier = Modifier.size(16.dp))
                }
              }
            }
          }
        }
      }
    }

    // Exercise progression lookup
    item {
      SoloCard {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
          Icon(Icons.AutoMirrored.Outlined.TrendingUp, contentDescription = null, tint = colors.deepWork.icon, modifier = Modifier.size(18.dp))
          Text("Progresión por ejercicio", style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
        }
        Spacer(modifier = Modifier.height(10.dp))
        if (ui.exercises.isEmpty()) {
          Text("Guarda sesiones con ejercicios para ver tu progresión.", style = MaterialTheme.typography.bodyMedium, color = colors.textSecondary)
        } else {
          Row(
            modifier = Modifier
              .fillMaxWidth()
              .horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
          ) {
            ui.exercises.take(20).forEach { ex ->
              val selected = ui.selectedExerciseId == ex.id
              Surface(
                onClick = { onSelectExercise(ex.id) },
                shape = RadiusSm,
                color = if (selected) colors.deepWork.background else colors.controlBg,
                border = BorderStroke(1.dp, if (selected) colors.deepWork.border else colors.borderSubtle),
              ) {
                Text(
                  text = ex.nameEs.ifBlank { ex.name },
                  style = MaterialTheme.typography.labelSmall,
                  color = if (selected) colors.textPrimary else colors.textSecondary,
                  modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                )
              }
            }
          }
          Spacer(modifier = Modifier.height(10.dp))
          if (ui.progressionLoading) {
            CircularProgressIndicator(modifier = Modifier.size(20.dp), strokeWidth = 2.dp, color = colors.deepWork.icon)
          } else if (ui.progression.isNotEmpty()) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
              ui.progression.takeLast(8).reversed().forEach { pt ->
                Row(
                  modifier = Modifier
                    .fillMaxWidth()
                    .clip(RadiusSm)
                    .background(colors.controlBg)
                    .padding(horizontal = 10.dp, vertical = 8.dp),
                  horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                  Text(pt.localDate, fontFamily = FontFamily.Monospace, fontSize = 11.sp, color = colors.textSecondary)
                  Text(
                    "Max ${pt.maxWeightKg} kg · e1RM ${pt.bestE1rmKg} kg",
                    fontFamily = FontFamily.Monospace,
                    fontSize = 11.sp,
                    color = if (pt.hasPr) colors.statusWarning else colors.textPrimary,
                  )
                }
              }
            }
          } else if (ui.selectedExerciseId != null) {
            Text("Sin datos suficientes para este ejercicio.", style = MaterialTheme.typography.bodySmall, color = colors.textMuted)
          } else {
            Text("Toca un ejercicio para ver su evolución de peso y e1RM.", style = MaterialTheme.typography.bodySmall, color = colors.textMuted)
          }
        }
      }
    }
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun WorkoutDetailSheet(
  detail: WorkoutSessionDetail,
  saving: Boolean,
  onDismiss: () -> Unit,
  onArchive: () -> Unit,
) {
  val colors = SoloDevTheme.colors
  val session = detail.session
  ModalBottomSheet(
    onDismissRequest = onDismiss,
    containerColor = colors.surface1,
    contentColor = colors.textPrimary,
  ) {
    Column(
      modifier = Modifier
        .fillMaxWidth()
        .verticalScroll(rememberScrollState())
        .navigationBarsPadding()
        .padding(horizontal = 20.dp)
        .padding(bottom = 24.dp),
      verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
      Text(session.title.ifBlank { FitnessLabels.kindLabel(session.kind) }, style = MaterialTheme.typography.headlineMedium, color = colors.textPrimary)
      Text(
        "${session.localDate} · ${LaPazTime.formatMinutesCompact(session.durationS / 60)} · ${session.totalSets} series · ${FitnessLabels.formatVolume(session.totalVolumeKg)}",
        style = MaterialTheme.typography.bodySmall,
        color = colors.textSecondary,
      )
      detail.exercises.forEach { ex ->
        SoloCard(contentPadding = PaddingValues(12.dp)) {
          Text(ex.name, style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
          Text(FitnessLabels.muscleLabel(ex.musclePrimary), style = MaterialTheme.typography.labelSmall, color = colors.textMuted)
          Spacer(modifier = Modifier.height(6.dp))
          ex.sets.forEach { set ->
            Row(
              modifier = Modifier.fillMaxWidth().padding(vertical = 2.dp),
              horizontalArrangement = Arrangement.SpaceBetween,
              verticalAlignment = Alignment.CenterVertically,
            ) {
              val badge = FitnessLabels.setRowBadge(set.setType, set.setNumber)
              val badgeColor = when (set.setType) {
                "failure" -> colors.statusDanger
                "warmup" -> colors.statusWarning
                "dropset", "drop" -> colors.study.icon
                else -> colors.textSecondary
              }
              Text(
                text = "$badge · ${FitnessLabels.setTypeLabel(set.setType)}",
                style = MaterialTheme.typography.bodySmall,
                color = badgeColor,
              )
              Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                  text = "${set.weightKg ?: 0.0} kg × ${set.reps ?: 0}",
                  fontFamily = FontFamily.Monospace,
                  fontSize = 12.sp,
                  color = colors.textPrimary,
                )
                if (set.isPr) {
                  Icon(Icons.Outlined.Star, contentDescription = "PR", tint = colors.statusWarning, modifier = Modifier.size(14.dp))
                }
              }
            }
          }
        }
      }
      if (session.notes.isNotBlank()) {
        Text("Notas: ${session.notes}", style = MaterialTheme.typography.bodyMedium, color = colors.textSecondary)
      }
      Surface(
        onClick = onArchive,
        enabled = !saving,
        shape = RadiusSm,
        color = colors.statusDangerBg,
        border = BorderStroke(1.dp, colors.statusDanger.copy(alpha = 0.45f)),
        modifier = Modifier.fillMaxWidth(),
      ) {
        Row(
          modifier = Modifier.padding(vertical = 12.dp),
          horizontalArrangement = Arrangement.Center,
          verticalAlignment = Alignment.CenterVertically,
        ) {
          Icon(Icons.Outlined.DeleteOutline, contentDescription = null, tint = colors.statusDanger, modifier = Modifier.size(16.dp))
          Spacer(modifier = Modifier.width(6.dp))
          Text("Archivar sesión", style = MaterialTheme.typography.labelLarge, color = colors.statusDanger)
        }
      }
    }
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun TextWorkoutParserSheet(
  parsing: Boolean,
  onDismiss: () -> Unit,
  onAnalyze: (String) -> Unit,
) {
  val colors = SoloDevTheme.colors
  var text by remember { mutableStateOf("") }
  ModalBottomSheet(
    onDismissRequest = onDismiss,
    sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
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
      verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
      Text("Pegar resumen de entrenamiento", style = MaterialTheme.typography.headlineMedium, color = colors.textPrimary)
      SoloTextField(
        value = text,
        onValueChange = { text = it },
        label = "Resumen (ej. Press banca 3x8 80kg)",
        placeholder = "Pega aquí el texto exportado de tu app de gym...",
        singleLine = false,
        minLines = 5,
      )
      SoloPrimaryButton(
        text = "Analizar texto",
        loading = parsing,
        onClick = { onAnalyze(text) },
        modifier = Modifier.fillMaxWidth(),
      )
    }
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun WorkoutDraftSheet(
  draft: WorkoutSessionDraft,
  warnings: List<CrossValidationWarning>,
  saving: Boolean,
  onChange: (WorkoutSessionDraft) -> Unit,
  onSave: () -> Unit,
  onDismiss: () -> Unit,
) {
  val colors = SoloDevTheme.colors
  val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
  var durationMinText by remember(draft.durationS) { mutableStateOf((draft.durationS / 60).coerceAtLeast(1).toString()) }

  ModalBottomSheet(
    onDismissRequest = onDismiss,
    sheetState = sheetState,
    containerColor = colors.surface1,
    contentColor = colors.textPrimary,
  ) {
    Column(
      modifier = Modifier
        .fillMaxWidth()
        .imePadding()
        .verticalScroll(rememberScrollState())
        .navigationBarsPadding()
        .padding(horizontal = 18.dp)
        .padding(bottom = 24.dp),
      verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
      Text("Revisar sesión", style = MaterialTheme.typography.headlineMedium, color = colors.textPrimary)
      warnings.forEach { w ->
        SoloBanner(message = w.message, color = colors.statusWarning, background = colors.statusWarningBg)
      }
      SoloTextField(
        value = draft.title,
        onValueChange = { onChange(draft.copy(title = it)) },
        label = "Título",
      )
      Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        SoloDatePickerField(
          value = draft.localDate,
          onValueChange = { onChange(draft.copy(localDate = it)) },
          label = "Fecha",
          tone = CategoryTone.FITNESS,
          modifier = Modifier.weight(1.2f),
        )
        SoloTextField(
          value = durationMinText,
          onValueChange = { v ->
            durationMinText = v
            val mins = v.toIntOrNull()
            if (mins != null && mins > 0) onChange(draft.copy(durationS = mins * 60))
          },
          label = "Minutos",
          keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
          modifier = Modifier.weight(0.8f),
        )
      }

      // Feeling selector
      Text("Sentimiento", style = MaterialTheme.typography.labelMedium, color = colors.textSecondary)
      Row(
        modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
      ) {
        FitnessLabels.feelingOptions.forEach { (key, label) ->
          val selected = draft.feeling == key
          Surface(
            onClick = { onChange(draft.copy(feeling = if (selected) null else key)) },
            shape = RadiusSm,
            color = if (selected) colors.fitness.background else colors.controlBg,
            border = BorderStroke(1.dp, if (selected) colors.fitness.border else colors.borderSubtle),
          ) {
            Text(
              text = label,
              style = MaterialTheme.typography.labelSmall,
              color = if (selected) colors.textPrimary else colors.textSecondary,
              modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
            )
          }
        }
      }

      // Extracted muscle load chips
      if (draft.muscleLoad.isNotEmpty()) {
        Text("Mapa de carga detectado", style = MaterialTheme.typography.labelMedium, color = colors.textSecondary)
        Row(
          modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
          horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
          draft.muscleLoad.entries.sortedByDescending { it.value }.forEach { (muscle, pct) ->
            Surface(
              shape = RadiusSm,
              color = colors.surface2,
              border = BorderStroke(1.dp, colors.borderSubtle),
            ) {
              Text(
                text = "${FitnessLabels.muscleLabel(muscle)} ${pct.roundToInt()}%",
                fontFamily = FontFamily.Monospace,
                fontSize = 11.sp,
                color = colors.fitness.icon,
                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
              )
            }
          }
        }
      }

      // Exercises list editor
      Text("Ejercicios (${draft.exercises.size})", style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
      draft.exercises.forEachIndexed { exIdx, ex ->
        SoloCard(contentPadding = PaddingValues(12.dp)) {
          Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            SoloTextField(
              value = ex.name,
              onValueChange = { newName ->
                val updated = draft.exercises.toMutableList()
                updated[exIdx] = ex.copy(name = newName)
                onChange(draft.copy(exercises = updated))
              },
              label = "Ejercicio #${exIdx + 1}",
              modifier = Modifier.weight(1f),
            )
            IconButton(
              onClick = {
                val updated = draft.exercises.toMutableList().apply { removeAt(exIdx) }
                onChange(draft.copy(exercises = updated))
              },
            ) {
              Icon(Icons.Outlined.DeleteOutline, contentDescription = "Quitar", tint = colors.textMuted)
            }
          }
          Spacer(modifier = Modifier.height(6.dp))
          ex.sets.forEachIndexed { setIdx, set ->
            Row(
              modifier = Modifier.fillMaxWidth().padding(vertical = 3.dp),
              verticalAlignment = Alignment.CenterVertically,
              horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
              // Set type toggle chip
                val badgeBg = when (set.setType) {
                  "failure" -> colors.statusDangerBg
                  "warmup" -> colors.statusWarningBg
                  "dropset", "drop" -> colors.study.background
                  else -> colors.controlBg
                }
                val badgeBorder = when (set.setType) {
                  "failure" -> colors.statusDanger
                  "warmup" -> colors.statusWarning
                  "dropset", "drop" -> colors.study.border
                  else -> colors.borderSubtle
                }
                val badgeFg = when (set.setType) {
                  "failure" -> colors.statusDanger
                  "warmup" -> colors.statusWarning
                  "dropset", "drop" -> colors.study.icon
                  else -> colors.textPrimary
                }
                Surface(
                  onClick = {
                    val cycle = listOf("normal", "warmup", "dropset", "failure")
                    val normalizedCur = when (set.setType) {
                      "working" -> "normal"
                      "drop" -> "dropset"
                      else -> set.setType
                    }
                    val next = cycle[(cycle.indexOf(normalizedCur) + 1) % cycle.size]
                    val newSets = ex.sets.toMutableList()
                    newSets[setIdx] = set.copy(setType = next)
                    val newEx = draft.exercises.toMutableList()
                    newEx[exIdx] = ex.copy(sets = newSets)
                    onChange(draft.copy(exercises = newEx))
                  },
                  shape = RadiusSm,
                  color = badgeBg,
                  border = BorderStroke(1.dp, badgeBorder),
                ) {
                  Text(
                    text = FitnessLabels.setRowBadge(set.setType, set.setNumber),
                    fontFamily = FontFamily.Monospace,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = badgeFg,
                    modifier = Modifier.padding(horizontal = 9.dp, vertical = 8.dp),
                  )
                }
              var wText by remember(exIdx, setIdx, set.weightKg) { mutableStateOf(set.weightKg?.toString() ?: "") }
              SoloTextField(
                value = wText,
                onValueChange = { v ->
                  wText = v
                  val newSets = ex.sets.toMutableList()
                  newSets[setIdx] = set.copy(weightKg = v.replace(",", ".").toDoubleOrNull())
                  val newEx = draft.exercises.toMutableList()
                  newEx[exIdx] = ex.copy(sets = newSets)
                  onChange(draft.copy(exercises = newEx))
                },
                label = "kg",
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                modifier = Modifier.weight(1f),
              )
              var rText by remember(exIdx, setIdx, set.reps) { mutableStateOf(set.reps?.toString() ?: "") }
              SoloTextField(
                value = rText,
                onValueChange = { v ->
                  rText = v
                  val newSets = ex.sets.toMutableList()
                  newSets[setIdx] = set.copy(reps = v.toIntOrNull())
                  val newEx = draft.exercises.toMutableList()
                  newEx[exIdx] = ex.copy(sets = newSets)
                  onChange(draft.copy(exercises = newEx))
                },
                label = "reps",
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                modifier = Modifier.weight(0.9f),
              )
              IconButton(
                onClick = {
                  val newSets = ex.sets.toMutableList().apply { removeAt(setIdx) }
                  val newEx = draft.exercises.toMutableList()
                  newEx[exIdx] = ex.copy(sets = newSets)
                  onChange(draft.copy(exercises = newEx))
                },
                modifier = Modifier.size(30.dp),
              ) {
                Icon(Icons.Outlined.DeleteOutline, contentDescription = "Quitar serie", tint = colors.textMuted, modifier = Modifier.size(16.dp))
              }
            }
          }
          Spacer(modifier = Modifier.height(6.dp))
          SoloAccentButton(
            text = "Añadir serie",
            tone = CategoryTone.FITNESS,
            onClick = {
              val last = ex.sets.lastOrNull()
              val newSet = WorkoutSetDraft(
                setNumber = ex.sets.size + 1,
                setType = "normal",
                weightKg = last?.weightKg ?: 0.0,
                reps = last?.reps ?: 10,
              )
              val newEx = draft.exercises.toMutableList()
              newEx[exIdx] = ex.copy(sets = ex.sets + newSet)
              onChange(draft.copy(exercises = newEx))
            },
            modifier = Modifier.fillMaxWidth(),
          )
        }
      }

      SoloAccentButton(
        text = "Añadir ejercicio",
        tone = CategoryTone.ZINC,
        icon = Icons.Outlined.Add,
        onClick = {
          onChange(
            draft.copy(
              exercises = draft.exercises + WorkoutExerciseDraft(
                name = "",
                musclePrimary = "other",
                sets = listOf(WorkoutSetDraft(setNumber = 1, weightKg = 0.0, reps = 10)),
              ),
            ),
          )
        },
        modifier = Modifier.fillMaxWidth(),
      )

      SoloTextField(
        value = draft.notes,
        onValueChange = { onChange(draft.copy(notes = it)) },
        label = "Notas",
        singleLine = false,
        minLines = 2,
      )

      val totals = FitnessTilePipeline.computeWorkoutTotals(draft.exercises)
      Text(
        text = "Total estimado: ${totals.totalSets} series · ${FitnessLabels.formatVolume(totals.totalVolumeKg)}",
        fontFamily = FontFamily.Monospace,
        fontSize = 12.sp,
        color = colors.textSecondary,
      )

      Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        SoloAccentButton(text = "Cancelar", tone = CategoryTone.ZINC, onClick = onDismiss, modifier = Modifier.weight(1f))
        SoloPrimaryButton(text = "Guardar sesión", loading = saving, onClick = onSave, modifier = Modifier.weight(1.4f))
      }
    }
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun BodyMetricSheet(
  saving: Boolean,
  onDismiss: () -> Unit,
  onSave: (date: String, weight: String, waist: String, fat: String, note: String) -> Unit,
) {
  val colors = SoloDevTheme.colors
  var date by remember { mutableStateOf(LaPazTime.todayLocalDate()) }
  var weight by remember { mutableStateOf("") }
  var waist by remember { mutableStateOf("") }
  var fat by remember { mutableStateOf("") }
  var note by remember { mutableStateOf("") }

  ModalBottomSheet(
    onDismissRequest = onDismiss,
    sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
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
      verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
      Text("Registrar medida corporal", style = MaterialTheme.typography.headlineMedium, color = colors.textPrimary)
      SoloDatePickerField(
        value = date,
        onValueChange = { date = it },
        label = "Fecha",
        tone = CategoryTone.FITNESS,
      )
      Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        SoloTextField(
          value = weight,
          onValueChange = { weight = it },
          label = "Peso (kg)",
          keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
          modifier = Modifier.weight(1f),
        )
        SoloTextField(
          value = waist,
          onValueChange = { waist = it },
          label = "Cintura (cm)",
          keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
          modifier = Modifier.weight(1f),
        )
        SoloTextField(
          value = fat,
          onValueChange = { fat = it },
          label = "% Grasa",
          keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
          modifier = Modifier.weight(1f),
        )
      }
      SoloTextField(value = note, onValueChange = { note = it }, label = "Nota (opcional)")
      SoloPrimaryButton(
        text = "Guardar medida",
        loading = saving,
        onClick = { onSave(date, weight, waist, fat, note) },
        modifier = Modifier.fillMaxWidth(),
      )
    }
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun FitnessGoalSheet(
  saving: Boolean,
  onDismiss: () -> Unit,
  onSave: (title: String, metric: String, target: String, deadline: String?) -> Unit,
) {
  val colors = SoloDevTheme.colors
  var title by remember { mutableStateOf("") }
  var metric by remember { mutableStateOf("sessions_per_week") }
  var target by remember { mutableStateOf("4") }
  var deadline by remember { mutableStateOf("") }

  ModalBottomSheet(
    onDismissRequest = onDismiss,
    sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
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
      verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
      Text("Nueva meta de ejercicio", style = MaterialTheme.typography.headlineMedium, color = colors.textPrimary)
      SoloTextField(value = title, onValueChange = { title = it }, label = "Título", placeholder = "Ej. 5 sesiones por semana")
      Row(
        modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
      ) {
        FitnessLabels.goalMetrics.forEach { (key, label) ->
          val selected = metric == key
          Surface(
            onClick = { metric = key },
            shape = RadiusSm,
            color = if (selected) colors.fitness.background else colors.controlBg,
            border = BorderStroke(1.dp, if (selected) colors.fitness.border else colors.borderSubtle),
          ) {
            Text(label, style = MaterialTheme.typography.labelSmall, color = colors.textPrimary, modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp))
          }
        }
      }
      Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        SoloTextField(
          value = target,
          onValueChange = { target = it },
          label = "Objetivo",
          keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
          modifier = Modifier.weight(1f),
        )
        SoloDatePickerField(
          value = deadline,
          onValueChange = { deadline = it },
          label = "Fecha límite (opc.)",
          placeholder = "Sin límite",
          allowClear = true,
          tone = CategoryTone.FITNESS,
          modifier = Modifier.weight(1f),
        )
      }
      SoloPrimaryButton(
        text = "Crear meta",
        loading = saving,
        onClick = { onSave(title, metric, target, deadline.ifBlank { null }) },
        modifier = Modifier.fillMaxWidth(),
      )
    }
  }
}
