package com.solodev.app.feature.insights

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.solodev.app.core.design.SoloCard
import com.solodev.app.core.design.SoloDevTheme
import java.util.Locale

/**
 * Pure normalization helper used by Compose Canvas charts and JVM unit tests.
 */
fun normalizeSeries(values: List<Double>, maxOverride: Double? = null): List<Float> {
  if (values.isEmpty()) return emptyList()
  val maxVal = (maxOverride ?: values.maxOrNull() ?: 1.0).coerceAtLeast(1.0)
  return values.map { (it / maxVal).coerceIn(0.0, 1.0).toFloat() }
}

@Composable
fun CrossTrendMiniCharts(overview: CrossModuleOverview) {
  val colors = SoloDevTheme.colors
  val recent = overview.dailySeries.takeLast(14)
  if (recent.isEmpty()) return

  val scoreSeries = recent.map { it.score }
  val sleepSeries = recent.map { it.sleepHours }
  val activitySeries = recent.map { (it.workoutSessions * 2 + it.cleanMeals).toDouble() }
  val moneySpend = recent.sumOf { it.expenseBob }
  val moneySaved = recent.sumOf { it.cooldownSavedBob }

  Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
    // 1. Score & Sleep trend line chart
    SoloCard {
      Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(
          text = "Tendencia Punteo y Sueño (${recent.size}d)",
          style = MaterialTheme.typography.titleMedium,
          color = colors.textPrimary,
        )
        Text(
          text = "● Punteo  ● Sueño",
          fontSize = 10.sp,
          fontFamily = FontFamily.Monospace,
          color = colors.textMuted,
        )
      }
      Spacer(modifier = Modifier.height(10.dp))
      val gridColor = colors.borderSubtle
      val scoreColor = colors.deepWork.icon
      val sleepColor = colors.sleep.icon
      Canvas(
        modifier = Modifier
          .fillMaxWidth()
          .height(110.dp),
      ) {
        val h = size.height
        val w = size.width
        for (i in 0..2) {
          val y = h * (i / 2f)
          drawLine(gridColor, Offset(0f, y), Offset(w, y), strokeWidth = 1.dp.toPx())
        }
        val step = if (recent.size > 1) w / (recent.size - 1) else w

        val scorePath = Path()
        var startedScore = false
        scoreSeries.forEachIndexed { idx, value ->
          if (value != null) {
            val x = idx * step
            val y = h - ((value / 100.0).coerceIn(0.0, 1.0).toFloat() * (h - 8.dp.toPx()) + 4.dp.toPx())
            if (!startedScore) {
              scorePath.moveTo(x, y)
              startedScore = true
            } else {
              scorePath.lineTo(x, y)
            }
            drawCircle(scoreColor, radius = 2.5.dp.toPx(), center = Offset(x, y))
          }
        }
        if (startedScore) {
          drawPath(scorePath, color = scoreColor, style = Stroke(width = 2.dp.toPx(), cap = StrokeCap.Round))
        }

        val sleepPath = Path()
        var startedSleep = false
        sleepSeries.forEachIndexed { idx, value ->
          if (value != null) {
            val x = idx * step
            val y = h - ((value / 10.0).coerceIn(0.0, 1.0).toFloat() * (h - 8.dp.toPx()) + 4.dp.toPx())
            if (!startedSleep) {
              sleepPath.moveTo(x, y)
              startedSleep = true
            } else {
              sleepPath.lineTo(x, y)
            }
            drawCircle(sleepColor, radius = 2.dp.toPx(), center = Offset(x, y))
          }
        }
        if (startedSleep) {
          drawPath(sleepPath, color = sleepColor, style = Stroke(width = 1.75.dp.toPx(), cap = StrokeCap.Round))
        }
      }
    }

    // 2. Daily activity bars (gym + clean meals)
    SoloCard {
      Text(
        text = "Actividad diaria (Ejercicio + Comidas limpias)",
        style = MaterialTheme.typography.titleMedium,
        color = colors.textPrimary,
      )
      Spacer(modifier = Modifier.height(10.dp))
      val normalized = normalizeSeries(activitySeries, maxOverride = 6.0)
      val barBg = colors.surface2
      val barFill = colors.fitness.icon
      Canvas(
        modifier = Modifier
          .fillMaxWidth()
          .height(74.dp),
      ) {
        val count = normalized.size.coerceAtLeast(1)
        val gap = 4.dp.toPx()
        val barWidth = ((size.width - gap * (count - 1)) / count).coerceAtLeast(2f)
        normalized.forEachIndexed { idx, ratio ->
          val x = idx * (barWidth + gap)
          drawRoundRect(
            color = barBg,
            topLeft = Offset(x, 0f),
            size = Size(barWidth, size.height),
            cornerRadius = CornerRadius(4.dp.toPx(), 4.dp.toPx()),
          )
          if (ratio > 0f) {
            val barH = (size.height * ratio).coerceAtLeast(6.dp.toPx())
            drawRoundRect(
              color = barFill,
              topLeft = Offset(x, size.height - barH),
              size = Size(barWidth, barH),
              cornerRadius = CornerRadius(4.dp.toPx(), 4.dp.toPx()),
            )
          }
        }
      }
    }

    // 3. Expense vs 48h Rule Savings bar comparison
    SoloCard {
      Text(
        text = "Gasto vs Ahorro Regla 48 h (${recent.size}d)",
        style = MaterialTheme.typography.titleMedium,
        color = colors.textPrimary,
      )
      Spacer(modifier = Modifier.height(8.dp))
      val maxMoney = maxOf(moneySpend, moneySaved, 1.0)
      val spendColor = colors.leisure.icon
      val savedColor = colors.money.icon
      val trackColor = colors.surface2
      Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(
          text = String.format(Locale.US, "Gasto: Bs %.0f", moneySpend),
          fontSize = 12.sp,
          fontFamily = FontFamily.Monospace,
          color = spendColor,
        )
        Text(
          text = String.format(Locale.US, "Ahorro 48 h: Bs %.0f", moneySaved),
          fontSize = 12.sp,
          fontFamily = FontFamily.Monospace,
          color = savedColor,
        )
      }
      Spacer(modifier = Modifier.height(8.dp))
      Canvas(
        modifier = Modifier
          .fillMaxWidth()
          .height(26.dp),
      ) {
        val rowH = 9.dp.toPx()
        drawRoundRect(trackColor, Offset(0f, 0f), Size(size.width, rowH), CornerRadius(4.dp.toPx()))
        drawRoundRect(
          spendColor,
          Offset(0f, 0f),
          Size((size.width * (moneySpend / maxMoney).toFloat()).coerceAtLeast(if (moneySpend > 0) 6.dp.toPx() else 0f), rowH),
          CornerRadius(4.dp.toPx()),
        )
        drawRoundRect(trackColor, Offset(0f, rowH + 8.dp.toPx()), Size(size.width, rowH), CornerRadius(4.dp.toPx()))
        drawRoundRect(
          savedColor,
          Offset(0f, rowH + 8.dp.toPx()),
          Size((size.width * (moneySaved / maxMoney).toFloat()).coerceAtLeast(if (moneySaved > 0) 6.dp.toPx() else 0f), rowH),
          CornerRadius(4.dp.toPx()),
        )
      }
    }
  }
}
