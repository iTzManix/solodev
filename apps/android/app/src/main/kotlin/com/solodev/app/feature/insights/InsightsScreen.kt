package com.solodev.app.feature.insights

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.MenuBook
import androidx.compose.material.icons.outlined.BarChart
import androidx.compose.material.icons.outlined.LocalFireDepartment
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.solodev.app.core.design.CategoryTone
import com.solodev.app.core.design.RadiusSm
import com.solodev.app.core.design.SoloAccentButton
import com.solodev.app.core.design.SoloBanner
import com.solodev.app.core.design.SoloCard
import com.solodev.app.core.design.SoloDevTheme
import com.solodev.app.core.design.SoloPageHeader
import java.util.Locale
import kotlin.math.roundToInt

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun InsightsScreen(
  viewModel: InsightsViewModel,
  onBack: () -> Unit,
  onSessionExpired: () -> Unit,
) {
  val colors = SoloDevTheme.colors
  val state by viewModel.uiState.collectAsState()
  var selectedTab by remember { mutableIntStateOf(0) } // 0 = Semanal, 1 = Cruzado

  LaunchedEffect(Unit) {
    if (state.overview == null) viewModel.load()
  }

  LaunchedEffect(state.sessionExpired) {
    if (state.sessionExpired) onSessionExpired()
  }

  PullToRefreshBox(
    isRefreshing = state.loading && state.overview != null,
    onRefresh = { viewModel.load() },
    modifier = Modifier
      .fillMaxSize()
      .background(colors.bgCanvas),
  ) {
  Column(
    modifier = Modifier
      .fillMaxSize()
      .verticalScroll(rememberScrollState())
      .padding(horizontal = 16.dp, vertical = 14.dp),
    verticalArrangement = Arrangement.spacedBy(12.dp),
  ) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
      IconButton(onClick = onBack) {
        Icon(Icons.AutoMirrored.Outlined.ArrowBack, contentDescription = "Volver", tint = colors.textPrimary)
      }
      Box(modifier = Modifier.weight(1f)) {
        SoloPageHeader(
          title = "Resumen y Revisión",
          description = state.overview?.let { "${it.weekStart} → ${it.weekEnd}" } ?: "Últimos 7 días",
          icon = Icons.Outlined.BarChart,
          tone = CategoryTone.DEEP_WORK,
        )
      }
      IconButton(onClick = { viewModel.load() }) {
        Icon(Icons.Outlined.Refresh, contentDescription = "Actualizar", tint = colors.textSecondary)
      }
    }

    // Tabs + Range
    Row(
      modifier = Modifier.fillMaxWidth(),
      verticalAlignment = Alignment.CenterVertically,
      horizontalArrangement = Arrangement.SpaceBetween,
    ) {
      Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        listOf(0 to "Semanal", 1 to "Cruzado").forEach { (idx, label) ->
          val active = selectedTab == idx
          Surface(
            onClick = { selectedTab = idx },
            shape = RadiusSm,
            color = if (active) colors.deepWork.background else colors.controlBg,
            border = BorderStroke(1.dp, if (active) colors.deepWork.border else colors.controlBorder),
          ) {
            Text(
              text = label,
              fontSize = 12.sp,
              fontWeight = if (active) FontWeight.SemiBold else FontWeight.Medium,
              color = if (active) colors.deepWork.icon else colors.textSecondary,
              modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp),
            )
          }
        }
      }

      Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        listOf(14, 30, 60).forEach { opt ->
          val active = state.days == opt
          Surface(
            onClick = { viewModel.load(opt) },
            shape = RadiusSm,
            color = if (active) colors.surface3 else colors.controlBg,
            border = BorderStroke(1.dp, if (active) colors.borderStrong else colors.borderSubtle),
          ) {
            Text(
              text = "${opt}d",
              fontSize = 11.sp,
              fontFamily = FontFamily.Monospace,
              color = if (active) colors.textPrimary else colors.textMuted,
              modifier = Modifier.padding(horizontal = 8.dp, vertical = 6.dp),
            )
          }
        }
      }
    }

    state.feedback?.let {
      SoloBanner(
        message = it,
        color = colors.statusSuccess,
        background = colors.statusSuccessBg,
      )
    }
    state.error?.let {
      SoloBanner(
        message = it,
        color = colors.statusDanger,
        background = colors.statusDangerBg,
      )
    }

    if (state.loading && state.overview == null) {
      Box(
        modifier = Modifier.fillMaxWidth().height(200.dp),
        contentAlignment = Alignment.Center,
      ) {
        CircularProgressIndicator(color = colors.textPrimary, strokeWidth = 2.dp)
      }
      return@Column
    }

    val overview = state.overview ?: return@Column
    val rev = overview.weeklyReview

    if (selectedTab == 0) {
      // KPIs 2x2 + Money strip
      Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        KpiTile(
          label = "Punteo prom.",
          value = rev.avgScore?.let { "${it.roundToInt()}/100" } ?: "—",
          sub = "${rev.checkinsCount}/7 check-ins",
          tone = CategoryTone.ROUTINE,
          modifier = Modifier.weight(1f),
        )
        KpiTile(
          label = "Ejercicio",
          value = "${rev.workoutSessions} ses.",
          sub = "${rev.workoutVolumeKg.roundToInt()} kg",
          tone = CategoryTone.FITNESS,
          modifier = Modifier.weight(1f),
        )
      }
      Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        KpiTile(
          label = "Nutrición",
          value = "${rev.cleanMealsTotal} limp.",
          sub = "Agua ${rev.avgWaterMl} ml/d",
          tone = CategoryTone.NUTRITION,
          modifier = Modifier.weight(1f),
        )
        KpiTile(
          label = "Mente",
          value = "${rev.readingMinutes + rev.meditationMinutes} min",
          sub = "${rev.readingMinutes}m leer · ${rev.meditationMinutes}m med",
          tone = CategoryTone.STUDY,
          modifier = Modifier.weight(1f),
        )
      }
      KpiTile(
        label = "Dinero (7 días · BOB)",
        value = String.format(Locale.US, "Bs %.0f", rev.expenseBob),
        sub = String.format(Locale.US, "Ahorro Regla 48 h: Bs %.0f", rev.cooldownSavedBob),
        tone = CategoryTone.MONEY,
        modifier = Modifier.fillMaxWidth(),
      )

      // Top 3 goals
      if (rev.cycleGoals.isNotEmpty()) {
        SoloCard {
          Text(
            text = rev.activeCycle?.let { "Top 3 · ${it.name}" } ?: "Metas del ciclo",
            style = MaterialTheme.typography.titleMedium,
            color = colors.textPrimary,
          )
          Spacer(modifier = Modifier.height(10.dp))
          Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            rev.cycleGoals.forEach { goal ->
              Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row(
                  modifier = Modifier.fillMaxWidth(),
                  horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                  Text(
                    text = goal.title,
                    style = MaterialTheme.typography.bodyMedium,
                    color = colors.textPrimary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f),
                  )
                  Text(
                    text = "${goal.progressPct}%",
                    fontSize = 12.sp,
                    fontFamily = FontFamily.Monospace,
                    color = colors.textSecondary,
                  )
                }
                Box(
                  modifier = Modifier
                    .fillMaxWidth()
                    .height(6.dp)
                    .clip(RadiusSm)
                    .background(colors.surface2),
                ) {
                  Box(
                    modifier = Modifier
                      .fillMaxWidth((goal.progressPct.coerceIn(2, 100) / 100f))
                      .height(6.dp)
                      .clip(RadiusSm)
                      .background(colors.deepWork.icon),
                  )
                }
              }
            }
          }
        }
      }

      // Weekly Journal Draft + Wins
      SoloCard {
        Text(
          text = "Victorias y cierre en Diario",
          style = MaterialTheme.typography.titleMedium,
          color = colors.textPrimary,
        )
        Spacer(modifier = Modifier.height(8.dp))
        if (rev.weeklyJournalExists) {
          Text(
            text = "Ya existe una revisión semanal guardada en tu Diario para esta semana.",
            style = MaterialTheme.typography.bodySmall,
            color = colors.statusSuccess,
          )
        } else {
          SoloAccentButton(
            text = if (state.savingDraft) "Guardando…" else "Guardar borrador semanal en Diario",
            tone = CategoryTone.STUDY,
            icon = Icons.AutoMirrored.Outlined.MenuBook,
            loading = state.savingDraft,
            onClick = { viewModel.saveWeeklyDraft() },
          )
        }
        if (rev.wins.isNotEmpty()) {
          Spacer(modifier = Modifier.height(10.dp))
          Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            rev.wins.forEach { w ->
              Column(
                modifier = Modifier
                  .fillMaxWidth()
                  .clip(RadiusSm)
                  .background(colors.controlBg)
                  .border(1.dp, colors.borderSubtle, RadiusSm)
                  .padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(3.dp),
              ) {
                Row(
                  modifier = Modifier.fillMaxWidth(),
                  horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                  Text(w.localDate, fontSize = 11.sp, fontFamily = FontFamily.Monospace, color = colors.textMuted)
                  Text("${w.score}/100", fontSize = 11.sp, fontFamily = FontFamily.Monospace, color = colors.textSecondary)
                }
                if (w.winsNote.isNotBlank()) {
                  Text(w.winsNote, style = MaterialTheme.typography.bodySmall, color = colors.textPrimary)
                }
                if (w.improveNote.isNotBlank()) {
                  Text("Ajuste: ${w.improveNote}", style = MaterialTheme.typography.labelSmall, color = colors.textSecondary)
                }
              }
            }
          }
        }
      }

      // Habits performance
      val scheduled = rev.habitsPerformance.filter { it.expected7d > 0 }
      if (scheduled.isNotEmpty()) {
        SoloCard {
          Text(
            text = "Hábitos (7 días)",
            style = MaterialTheme.typography.titleMedium,
            color = colors.textPrimary,
          )
          Spacer(modifier = Modifier.height(8.dp))
          Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            scheduled.take(8).forEach { h ->
              Row(
                modifier = Modifier
                  .fillMaxWidth()
                  .clip(RadiusSm)
                  .background(colors.controlBg)
                  .border(1.dp, colors.borderSubtle, RadiusSm)
                  .padding(horizontal = 12.dp, vertical = 9.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
              ) {
                Column(modifier = Modifier.weight(1f)) {
                  Text(h.name, style = MaterialTheme.typography.bodyMedium, color = colors.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                  Text(
                    "${h.done7d}/${h.expected7d}${if (h.relapsed7d > 0) " · ${h.relapsed7d} recaída(s)" else ""}",
                    fontSize = 11.sp,
                    fontFamily = FontFamily.Monospace,
                    color = colors.textMuted,
                  )
                }
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                  if (h.currentStreak > 0) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(2.dp)) {
                      Icon(Icons.Outlined.LocalFireDepartment, contentDescription = null, tint = colors.statusWarning, modifier = Modifier.size(14.dp))
                      Text("${h.currentStreak}d", fontSize = 11.sp, fontFamily = FontFamily.Monospace, color = colors.statusWarning)
                    }
                  }
                  Text(
                    text = "${h.rate7d}%",
                    fontSize = 13.sp,
                    fontFamily = FontFamily.Monospace,
                    fontWeight = FontWeight.SemiBold,
                    color = if (h.rate7d >= 85) colors.statusSuccess else colors.statusWarning,
                  )
                }
              }
            }
          }
        }
      }
    } else {
      // Cross-module deterministic correlation cards + native Compose Canvas charts
      val correlations = remember(overview) { computeCorrelations(overview) }
      Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        correlations.forEach { card ->
          val cat = colors.category(card.tone)
          SoloCard {
            Row(
              modifier = Modifier.fillMaxWidth(),
              horizontalArrangement = Arrangement.SpaceBetween,
              verticalAlignment = Alignment.CenterVertically,
            ) {
              Text(
                text = card.title,
                style = MaterialTheme.typography.labelSmall,
                color = cat.icon,
                fontWeight = FontWeight.SemiBold,
              )
              Text(
                text = card.sampleLabel + (card.correlationR?.let { " · r=$it" } ?: ""),
                fontSize = 11.sp,
                fontFamily = FontFamily.Monospace,
                color = colors.textMuted,
              )
            }
            Spacer(modifier = Modifier.height(6.dp))
            Text(
              text = card.headline,
              style = MaterialTheme.typography.titleMedium,
              color = if (card.positive) colors.statusSuccess else colors.textPrimary,
            )
            Spacer(modifier = Modifier.height(4.dp))
            Text(
              text = card.detail,
              style = MaterialTheme.typography.bodySmall,
              color = colors.textSecondary,
            )
          }
        }
        CrossTrendMiniCharts(overview = overview)
      }
    }

    Spacer(modifier = Modifier.height(16.dp))
  }
  }
}

@Composable
private fun KpiTile(
  label: String,
  value: String,
  sub: String,
  tone: CategoryTone,
  modifier: Modifier = Modifier,
) {
  val colors = SoloDevTheme.colors
  val cat = colors.category(tone)
  Column(
    modifier = modifier
      .clip(RadiusSm)
      .background(colors.surface1)
      .border(1.dp, colors.borderDefault, RadiusSm)
      .padding(12.dp),
    verticalArrangement = Arrangement.spacedBy(2.dp),
  ) {
    Text(label, fontSize = 11.sp, color = cat.icon, fontWeight = FontWeight.Medium)
    Text(value, fontSize = 19.sp, fontFamily = FontFamily.Monospace, fontWeight = FontWeight.SemiBold, color = colors.textPrimary)
    Text(sub, fontSize = 11.sp, color = colors.textMuted, maxLines = 1, overflow = TextOverflow.Ellipsis)
  }
}
