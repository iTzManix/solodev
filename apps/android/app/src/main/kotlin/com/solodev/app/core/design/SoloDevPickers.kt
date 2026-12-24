package com.solodev.app.core.design

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Remove
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.solodev.app.core.time.LaPazTime
import java.time.LocalDate
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.util.Locale

private val ES_BO: Locale = Locale.forLanguageTag("es-BO")
private val DATE_LABEL_FMT: DateTimeFormatter = DateTimeFormatter.ofPattern("d MMM yyyy", ES_BO)
private val MONTH_YEAR_FMT: DateTimeFormatter = DateTimeFormatter.ofPattern("MMMM yyyy", ES_BO)
private val WEEKDAY_HEADERS = listOf("Lu", "Ma", "Mi", "Ju", "Vi", "Sá", "Do")

private fun formatReadableDate(iso: String): String? {
  if (iso.isBlank()) return null
  return runCatching {
    LocalDate.parse(iso.trim()).format(DATE_LABEL_FMT).replace(".", "")
  }.getOrNull()
}

private fun parseIsoOrNull(iso: String): LocalDate? =
  if (iso.isBlank()) null else runCatching { LocalDate.parse(iso.trim()) }.getOrNull()

private fun parseTimeOrDefault(raw: String, defaultH: Int = 9, defaultM: Int = 0): Pair<Int, Int> {
  val parts = raw.trim().split(":")
  val h = parts.getOrNull(0)?.toIntOrNull()?.coerceIn(0, 23) ?: defaultH
  val m = parts.getOrNull(1)?.toIntOrNull()?.coerceIn(0, 59) ?: defaultM
  return h to m
}

private fun formatHHMM(h: Int, m: Int): String =
  String.format(Locale.US, "%02d:%02d", h.coerceIn(0, 23), m.coerceIn(0, 59))

@Composable
fun SoloDatePickerField(
  value: String,
  onValueChange: (String) -> Unit,
  label: String,
  modifier: Modifier = Modifier,
  placeholder: String = "Seleccionar fecha",
  allowClear: Boolean = false,
  tone: CategoryTone = CategoryTone.ZINC,
) {
  val colors = SoloDevTheme.colors
  var open by remember { mutableStateOf(false) }
  val display = formatReadableDate(value)

  Column(modifier = modifier.fillMaxWidth()) {
    Text(
      text = label,
      style = MaterialTheme.typography.labelMedium,
      color = colors.textSecondary,
    )
    Spacer(modifier = Modifier.height(6.dp))
    Surface(
      onClick = { open = true },
      shape = RadiusSm,
      color = colors.controlBg,
      border = BorderStroke(1.dp, colors.controlBorder),
      modifier = Modifier
        .fillMaxWidth()
        .height(48.dp),
    ) {
      Row(
        modifier = Modifier
          .fillMaxWidth()
          .padding(horizontal = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
      ) {
        Icon(
          imageVector = Icons.Outlined.CalendarMonth,
          contentDescription = null,
          tint = if (display != null) colors.category(tone).icon else colors.textMuted,
          modifier = Modifier.size(17.dp),
        )
        Text(
          text = display ?: placeholder,
          style = MaterialTheme.typography.bodyMedium,
          color = if (display != null) colors.textPrimary else colors.textMuted,
          modifier = Modifier.weight(1f),
          maxLines = 1,
        )
        if (allowClear && display != null) {
          Icon(
            imageVector = Icons.Outlined.Close,
            contentDescription = "Quitar fecha",
            tint = colors.textMuted,
            modifier = Modifier
              .size(18.dp)
              .clip(RadiusSm)
              .clickable { onValueChange("") },
          )
        }
      }
    }
  }

  if (open) {
    SoloDatePickerDialog(
      initialIso = value,
      allowClear = allowClear,
      tone = tone,
      onConfirm = { picked ->
        onValueChange(picked)
        open = false
      },
      onDismiss = { open = false },
    )
  }
}

@Composable
private fun SoloDatePickerDialog(
  initialIso: String,
  allowClear: Boolean,
  tone: CategoryTone,
  onConfirm: (String) -> Unit,
  onDismiss: () -> Unit,
) {
  val colors = SoloDevTheme.colors
  val cat = colors.category(tone)
  val today = remember { LocalDate.parse(LaPazTime.todayLocalDate()) }
  val initialDate = remember(initialIso) { parseIsoOrNull(initialIso) ?: today }
  var selectedDate by remember { mutableStateOf(initialDate) }
  var displayMonth by remember { mutableStateOf(YearMonth.from(initialDate)) }

  val firstOfMonth = displayMonth.atDay(1)
  val leadingEmpty = firstOfMonth.dayOfWeek.value - 1 // Monday=0 .. Sunday=6
  val daysInMonth = displayMonth.lengthOfMonth()
  val cells = remember(displayMonth) {
    List(leadingEmpty) { null } + (1..daysInMonth).map { displayMonth.atDay(it) }
  }

  Dialog(
    onDismissRequest = onDismiss,
    properties = DialogProperties(usePlatformDefaultWidth = false),
  ) {
    Surface(
      shape = RadiusLg,
      color = colors.surface1,
      border = BorderStroke(1.dp, colors.borderDefault),
      modifier = Modifier
        .fillMaxWidth()
        .padding(horizontal = 20.dp),
    ) {
      Column(
        modifier = Modifier.padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
      ) {
        Text(
          text = "Seleccionar fecha",
          style = MaterialTheme.typography.titleMedium,
          color = colors.textPrimary,
        )

        // Quick chips
        Row(
          modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
          horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
          QuickDateChip("Hoy", selectedDate == today, cat.background, cat.border) {
            selectedDate = today
            displayMonth = YearMonth.from(today)
          }
          val tomorrow = today.plusDays(1)
          QuickDateChip("Mañana", selectedDate == tomorrow, cat.background, cat.border) {
            selectedDate = tomorrow
            displayMonth = YearMonth.from(tomorrow)
          }
          val plus7 = today.plusDays(7)
          QuickDateChip("+7 días", selectedDate == plus7, cat.background, cat.border) {
            selectedDate = plus7
            displayMonth = YearMonth.from(plus7)
          }
          if (allowClear) {
            Surface(
              onClick = { onConfirm("") },
              shape = RadiusSm,
              color = colors.statusDangerBg,
              border = BorderStroke(1.dp, colors.statusDanger.copy(alpha = 0.4f)),
            ) {
              Text(
                text = "Sin fecha",
                style = MaterialTheme.typography.labelSmall,
                color = colors.statusDanger,
                modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
              )
            }
          }
        }

        // Month header
        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.SpaceBetween,
          verticalAlignment = Alignment.CenterVertically,
        ) {
          IconButton(
            onClick = { displayMonth = displayMonth.minusMonths(1) },
            modifier = Modifier
              .size(34.dp)
              .clip(RadiusSm)
              .background(colors.controlBg)
              .border(1.dp, colors.controlBorder, RadiusSm),
          ) {
            Icon(Icons.AutoMirrored.Outlined.KeyboardArrowLeft, contentDescription = "Mes anterior", tint = colors.textPrimary)
          }
          Text(
            text = displayMonth.format(MONTH_YEAR_FMT).replaceFirstChar { it.uppercase(ES_BO) },
            style = MaterialTheme.typography.labelLarge,
            fontWeight = FontWeight.SemiBold,
            color = colors.textPrimary,
          )
          IconButton(
            onClick = { displayMonth = displayMonth.plusMonths(1) },
            modifier = Modifier
              .size(34.dp)
              .clip(RadiusSm)
              .background(colors.controlBg)
              .border(1.dp, colors.controlBorder, RadiusSm),
          ) {
            Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, contentDescription = "Mes siguiente", tint = colors.textPrimary)
          }
        }

        // Weekday headers
        Row(modifier = Modifier.fillMaxWidth()) {
          WEEKDAY_HEADERS.forEach { d ->
            Text(
              text = d,
              style = MaterialTheme.typography.labelSmall,
              color = colors.textMuted,
              textAlign = TextAlign.Center,
              modifier = Modifier.weight(1f),
            )
          }
        }

        // Calendar grid
        LazyVerticalGrid(
          columns = GridCells.Fixed(7),
          userScrollEnabled = false,
          verticalArrangement = Arrangement.spacedBy(4.dp),
          horizontalArrangement = Arrangement.spacedBy(4.dp),
          modifier = Modifier
            .fillMaxWidth()
            .height(256.dp),
        ) {
          items(cells) { date ->
            if (date == null) {
              Box(modifier = Modifier.aspectRatio(1f))
            } else {
              val isSelected = date == selectedDate
              val isToday = date == today
              Box(
                modifier = Modifier
                  .aspectRatio(1f)
                  .clip(RadiusSm)
                  .background(
                    when {
                      isSelected -> colors.actionPrimaryBg
                      isToday -> cat.background
                      else -> colors.bgCanvas.copy(alpha = 0f)
                    },
                  )
                  .border(
                    width = 1.dp,
                    color = when {
                      isSelected -> colors.actionPrimaryBg
                      isToday -> cat.border
                      else -> colors.bgCanvas.copy(alpha = 0f)
                    },
                    shape = RadiusSm,
                  )
                  .clickable { selectedDate = date },
                contentAlignment = Alignment.Center,
              ) {
                Text(
                  text = "${date.dayOfMonth}",
                  fontFamily = FontFamily.Monospace,
                  fontSize = 13.sp,
                  fontWeight = if (isSelected || isToday) FontWeight.Bold else FontWeight.Normal,
                  color = when {
                    isSelected -> colors.actionPrimaryFg
                    isToday -> cat.icon
                    else -> colors.textPrimary
                  },
                )
              }
            }
          }
        }

        // Actions
        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
          SoloAccentButton(
            text = "Cancelar",
            tone = CategoryTone.ZINC,
            onClick = onDismiss,
            modifier = Modifier.weight(1f),
          )
          SoloPrimaryButton(
            text = "Aplicar",
            onClick = { onConfirm(selectedDate.toString()) },
            modifier = Modifier.weight(1.2f),
          )
        }
      }
    }
  }
}

@Composable
private fun QuickDateChip(
  label: String,
  selected: Boolean,
  selectedBg: androidx.compose.ui.graphics.Color,
  selectedBorder: androidx.compose.ui.graphics.Color,
  onClick: () -> Unit,
) {
  val colors = SoloDevTheme.colors
  Surface(
    onClick = onClick,
    shape = RadiusSm,
    color = if (selected) selectedBg else colors.controlBg,
    border = BorderStroke(1.dp, if (selected) selectedBorder else colors.controlBorder),
  ) {
    Text(
      text = label,
      style = MaterialTheme.typography.labelSmall,
      color = colors.textPrimary,
      modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
    )
  }
}

@Composable
fun SoloTimePickerField(
  value: String,
  onValueChange: (String) -> Unit,
  label: String,
  modifier: Modifier = Modifier,
  tone: CategoryTone = CategoryTone.DEEP_WORK,
) {
  val colors = SoloDevTheme.colors
  val (h, m) = parseTimeOrDefault(value)
  var open by remember { mutableStateOf(false) }

  Column(modifier = modifier.fillMaxWidth()) {
    Text(
      text = label,
      style = MaterialTheme.typography.labelMedium,
      color = colors.textSecondary,
    )
    Spacer(modifier = Modifier.height(6.dp))
    Surface(
      onClick = { open = true },
      shape = RadiusSm,
      color = colors.controlBg,
      border = BorderStroke(1.dp, colors.controlBorder),
      modifier = Modifier
        .fillMaxWidth()
        .height(48.dp),
    ) {
      Row(
        modifier = Modifier
          .fillMaxWidth()
          .padding(horizontal = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
      ) {
        Icon(
          imageVector = Icons.Outlined.Schedule,
          contentDescription = null,
          tint = colors.category(tone).icon,
          modifier = Modifier.size(17.dp),
        )
        Text(
          text = formatHHMM(h, m),
          fontFamily = FontFamily.Monospace,
          fontSize = 15.sp,
          fontWeight = FontWeight.Medium,
          color = colors.textPrimary,
        )
      }
    }
  }

  if (open) {
    SoloTimePickerDialog(
      initialHour = h,
      initialMinute = m,
      tone = tone,
      onConfirm = { newH, newM ->
        onValueChange(formatHHMM(newH, newM))
        open = false
      },
      onDismiss = { open = false },
    )
  }
}

@Composable
private fun SoloTimePickerDialog(
  initialHour: Int,
  initialMinute: Int,
  tone: CategoryTone,
  onConfirm: (hour: Int, minute: Int) -> Unit,
  onDismiss: () -> Unit,
) {
  val colors = SoloDevTheme.colors
  val cat = colors.category(tone)
  var hour by remember { mutableIntStateOf(initialHour) }
  var minute by remember { mutableIntStateOf(initialMinute) }

  val presets = listOf(
    "06:00" to (6 to 0),
    "09:00" to (9 to 0),
    "12:30" to (12 to 30),
    "18:00" to (18 to 0),
    "20:45" to (20 to 45),
    "22:30" to (22 to 30),
  )

  Dialog(
    onDismissRequest = onDismiss,
    properties = DialogProperties(usePlatformDefaultWidth = false),
  ) {
    Surface(
      shape = RadiusLg,
      color = colors.surface1,
      border = BorderStroke(1.dp, colors.borderDefault),
      modifier = Modifier
        .fillMaxWidth()
        .padding(horizontal = 20.dp),
    ) {
      Column(
        modifier = Modifier.padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
      ) {
        Text(
          text = "Seleccionar hora (La Paz)",
          style = MaterialTheme.typography.titleMedium,
          color = colors.textPrimary,
        )

        // Large digital display with fine +/- 1 min steppers
        Row(
          modifier = Modifier
            .fillMaxWidth()
            .clip(RadiusMd)
            .background(colors.controlBg)
            .border(1.dp, colors.controlBorder, RadiusMd)
            .padding(horizontal = 12.dp, vertical = 10.dp),
          horizontalArrangement = Arrangement.SpaceBetween,
          verticalAlignment = Alignment.CenterVertically,
        ) {
          IconButton(
            onClick = {
              val total = (hour * 60 + minute - 1 + 1440) % 1440
              hour = total / 60
              minute = total % 60
            },
            modifier = Modifier
              .size(36.dp)
              .clip(RadiusSm)
              .background(colors.surface2),
          ) {
            Icon(Icons.Outlined.Remove, contentDescription = "-1 minuto", tint = colors.textPrimary, modifier = Modifier.size(18.dp))
          }
          Text(
            text = formatHHMM(hour, minute),
            fontFamily = FontFamily.Monospace,
            fontWeight = FontWeight.Bold,
            fontSize = 32.sp,
            color = colors.textPrimary,
          )
          IconButton(
            onClick = {
              val total = (hour * 60 + minute + 1) % 1440
              hour = total / 60
              minute = total % 60
            },
            modifier = Modifier
              .size(36.dp)
              .clip(RadiusSm)
              .background(colors.surface2),
          ) {
            Icon(Icons.Outlined.Add, contentDescription = "+1 minuto", tint = colors.textPrimary, modifier = Modifier.size(18.dp))
          }
        }

        // Hour chips
        Text("Hora", style = MaterialTheme.typography.labelSmall, color = colors.textSecondary)
        Row(
          modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
          horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
          (0..23).forEach { h ->
            val selected = h == hour
            Surface(
              onClick = { hour = h },
              shape = RadiusSm,
              color = if (selected) colors.actionPrimaryBg else colors.controlBg,
              border = BorderStroke(1.dp, if (selected) colors.actionPrimaryBg else colors.controlBorder),
            ) {
              Text(
                text = String.format(Locale.US, "%02d", h),
                fontFamily = FontFamily.Monospace,
                fontSize = 13.sp,
                fontWeight = if (selected) FontWeight.Bold else FontWeight.Normal,
                color = if (selected) colors.actionPrimaryFg else colors.textPrimary,
                modifier = Modifier.padding(horizontal = 11.dp, vertical = 8.dp),
              )
            }
          }
        }

        // Minute chips (steps of 5 + fine +/- 1 above)
        Text("Minutos (usa -/+ arriba para minuto exacto)", style = MaterialTheme.typography.labelSmall, color = colors.textSecondary)
        Row(
          modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
          horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
          (0..55 step 5).forEach { m ->
            val selected = m == minute
            Surface(
              onClick = { minute = m },
              shape = RadiusSm,
              color = if (selected) cat.background else colors.controlBg,
              border = BorderStroke(1.dp, if (selected) cat.border else colors.controlBorder),
            ) {
              Text(
                text = String.format(Locale.US, "%02d", m),
                fontFamily = FontFamily.Monospace,
                fontSize = 13.sp,
                fontWeight = if (selected) FontWeight.Bold else FontWeight.Normal,
                color = if (selected) cat.icon else colors.textPrimary,
                modifier = Modifier.padding(horizontal = 11.dp, vertical = 8.dp),
              )
            }
          }
        }

        // Presets
        Text("Accesos rápidos", style = MaterialTheme.typography.labelSmall, color = colors.textSecondary)
        Row(
          modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
          horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
          presets.forEach { (label, hm) ->
            val selected = hour == hm.first && minute == hm.second
            Surface(
              onClick = {
                hour = hm.first
                minute = hm.second
              },
              shape = RadiusSm,
              color = if (selected) cat.background else colors.surface2,
              border = BorderStroke(1.dp, if (selected) cat.border else colors.borderSubtle),
            ) {
              Text(
                text = label,
                fontFamily = FontFamily.Monospace,
                fontSize = 11.sp,
                color = colors.textPrimary,
                modifier = Modifier.padding(horizontal = 9.dp, vertical = 6.dp),
              )
            }
          }
        }

        Spacer(modifier = Modifier.height(2.dp))
        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
          SoloAccentButton(
            text = "Cancelar",
            tone = CategoryTone.ZINC,
            onClick = onDismiss,
            modifier = Modifier.weight(1f),
          )
          SoloPrimaryButton(
            text = "Confirmar",
            onClick = { onConfirm(hour, minute) },
            modifier = Modifier.weight(1.2f),
          )
        }
      }
    }
  }
}
