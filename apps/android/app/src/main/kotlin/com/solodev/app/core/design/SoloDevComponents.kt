package com.solodev.app.core.design

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

val RadiusSm = RoundedCornerShape(6.dp)
val RadiusMd = RoundedCornerShape(8.dp)
val RadiusLg = RoundedCornerShape(12.dp)

@Composable
fun SoloCard(
  modifier: Modifier = Modifier,
  contentPadding: PaddingValues = PaddingValues(16.dp),
  content: @Composable ColumnScope.() -> Unit,
) {
  val colors = SoloDevTheme.colors
  Surface(
    modifier = modifier.fillMaxWidth(),
    shape = RadiusMd,
    color = colors.surface1,
    border = BorderStroke(1.dp, colors.borderDefault),
  ) {
    Column(modifier = Modifier.padding(contentPadding), content = content)
  }
}

@Composable
fun SoloPageHeader(
  title: String,
  icon: ImageVector,
  tone: CategoryTone,
  modifier: Modifier = Modifier,
  eyebrow: String? = null,
  description: String? = null,
  trailing: (@Composable () -> Unit)? = null,
) {
  val colors = SoloDevTheme.colors
  val cat = colors.category(tone)

  Column(modifier = modifier.fillMaxWidth()) {
    Row(
      modifier = Modifier.fillMaxWidth(),
      horizontalArrangement = Arrangement.SpaceBetween,
      verticalAlignment = Alignment.Top,
    ) {
      Row(
        modifier = Modifier.weight(1f),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.Top,
      ) {
        Box(
          modifier = Modifier
            .padding(top = 2.dp)
            .size(42.dp)
            .clip(RadiusMd)
            .background(cat.background)
            .border(1.dp, cat.border, RadiusMd),
          contentAlignment = Alignment.Center,
        ) {
          Icon(
            imageVector = icon,
            contentDescription = null,
            tint = cat.icon,
            modifier = Modifier.size(20.dp),
          )
        }
        Column(modifier = Modifier.weight(1f)) {
          if (!eyebrow.isNullOrBlank()) {
            Text(
              text = eyebrow,
              style = MaterialTheme.typography.labelMedium,
              color = colors.textSecondary,
            )
            Spacer(modifier = Modifier.height(2.dp))
          }
          Text(
            text = title,
            style = MaterialTheme.typography.headlineLarge,
            color = colors.textPrimary,
          )
          if (!description.isNullOrBlank()) {
            Spacer(modifier = Modifier.height(3.dp))
            Text(
              text = description,
              style = MaterialTheme.typography.bodyMedium,
              color = colors.textSecondary,
            )
          }
        }
      }

      if (trailing != null) {
        Spacer(modifier = Modifier.width(8.dp))
        trailing()
      }
    }
    Spacer(modifier = Modifier.height(14.dp))
    Box(
      modifier = Modifier
        .fillMaxWidth()
        .height(1.dp)
        .background(colors.borderSubtle),
    )
  }
}

@Composable
fun SoloPrimaryButton(
  text: String,
  onClick: () -> Unit,
  modifier: Modifier = Modifier,
  enabled: Boolean = true,
  loading: Boolean = false,
  icon: ImageVector? = null,
) {
  val colors = SoloDevTheme.colors
  Button(
    onClick = onClick,
    enabled = enabled && !loading,
    shape = RadiusSm,
    colors = ButtonDefaults.buttonColors(
      containerColor = colors.actionPrimaryBg,
      contentColor = colors.actionPrimaryFg,
      disabledContainerColor = colors.surface3,
      disabledContentColor = colors.textMuted,
    ),
    contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
    modifier = modifier.heightIn(min = 44.dp),
  ) {
    if (loading) {
      CircularProgressIndicator(
        modifier = Modifier.size(16.dp),
        strokeWidth = 2.dp,
        color = colors.actionPrimaryFg,
      )
      Spacer(modifier = Modifier.width(8.dp))
    } else if (icon != null) {
      Icon(icon, contentDescription = null, modifier = Modifier.size(16.dp))
      Spacer(modifier = Modifier.width(6.dp))
    }
    Text(text = text, style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Medium)
  }
}

@Composable
fun SoloAccentButton(
  text: String,
  tone: CategoryTone,
  onClick: () -> Unit,
  modifier: Modifier = Modifier,
  enabled: Boolean = true,
  loading: Boolean = false,
  icon: ImageVector? = null,
) {
  val colors = SoloDevTheme.colors
  val cat = colors.category(tone)
  OutlinedButton(
    onClick = onClick,
    enabled = enabled && !loading,
    shape = RadiusSm,
    border = BorderStroke(1.dp, cat.border),
    colors = ButtonDefaults.outlinedButtonColors(
      containerColor = cat.background,
      contentColor = colors.textPrimary,
      disabledContainerColor = colors.surface2,
      disabledContentColor = colors.textMuted,
    ),
    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp),
    modifier = modifier.heightIn(min = 44.dp),
  ) {
    if (loading) {
      CircularProgressIndicator(
        modifier = Modifier.size(15.dp),
        strokeWidth = 2.dp,
        color = cat.icon,
      )
      Spacer(modifier = Modifier.width(8.dp))
    } else if (icon != null) {
      Icon(icon, contentDescription = null, tint = cat.icon, modifier = Modifier.size(16.dp))
      Spacer(modifier = Modifier.width(6.dp))
    }
    Text(text = text, style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Medium)
  }
}

@Composable
fun SoloTextField(
  value: String,
  onValueChange: (String) -> Unit,
  label: String,
  modifier: Modifier = Modifier,
  placeholder: String = "",
  singleLine: Boolean = true,
  minLines: Int = 1,
  isError: Boolean = false,
  enabled: Boolean = true,
  visualTransformation: VisualTransformation = VisualTransformation.None,
  keyboardOptions: KeyboardOptions = KeyboardOptions.Default,
  keyboardActions: KeyboardActions = KeyboardActions.Default,
  trailingIcon: (@Composable () -> Unit)? = null,
) {
  val colors = SoloDevTheme.colors
  Column(modifier = modifier.fillMaxWidth()) {
    Text(
      text = label,
      style = MaterialTheme.typography.labelMedium,
      color = colors.textSecondary,
    )
    Spacer(modifier = Modifier.height(6.dp))
    OutlinedTextField(
      value = value,
      onValueChange = onValueChange,
      modifier = Modifier.fillMaxWidth(),
      enabled = enabled,
      singleLine = singleLine,
      minLines = minLines,
      isError = isError,
      placeholder = if (placeholder.isNotEmpty()) {
        { Text(placeholder, color = colors.textMuted, style = MaterialTheme.typography.bodyMedium) }
      } else null,
      trailingIcon = trailingIcon,
      visualTransformation = visualTransformation,
      keyboardOptions = keyboardOptions,
      keyboardActions = keyboardActions,
      shape = RadiusSm,
      textStyle = MaterialTheme.typography.bodyLarge.copy(color = colors.textPrimary),
      colors = OutlinedTextFieldDefaults.colors(
        focusedContainerColor = colors.surface1,
        unfocusedContainerColor = colors.controlBg,
        disabledContainerColor = colors.surface2,
        focusedBorderColor = colors.accentFocus,
        unfocusedBorderColor = colors.controlBorder,
        errorBorderColor = colors.statusDanger,
        cursorColor = colors.accentFocus,
      ),
    )
  }
}

@Composable
fun SoloScoreBar(
  score: Int,
  modifier: Modifier = Modifier,
  subtitle: String? = null,
) {
  val colors = SoloDevTheme.colors
  val clamped = score.coerceIn(0, 100)
  val barColor = when {
    clamped >= 75 -> colors.statusSuccess
    clamped >= 45 -> colors.statusWarning
    else -> colors.statusDanger
  }

  Column(modifier = modifier.fillMaxWidth()) {
    Row(
      modifier = Modifier.fillMaxWidth(),
      horizontalArrangement = Arrangement.SpaceBetween,
      verticalAlignment = Alignment.Bottom,
    ) {
      Column {
        Text(
          text = "Punteo de hoy",
          style = MaterialTheme.typography.labelMedium,
          color = colors.textSecondary,
        )
        if (!subtitle.isNullOrBlank()) {
          Text(
            text = subtitle,
            style = MaterialTheme.typography.labelSmall,
            color = colors.textMuted,
          )
        }
      }
      Row(verticalAlignment = Alignment.Bottom) {
        Text(
          text = "$clamped",
          fontFamily = FontFamily.Monospace,
          fontWeight = FontWeight.Bold,
          fontSize = 26.sp,
          color = colors.textPrimary,
        )
        Text(
          text = " / 100",
          fontFamily = FontFamily.Monospace,
          fontSize = 13.sp,
          color = colors.textMuted,
          modifier = Modifier.padding(bottom = 3.dp),
        )
      }
    }
    Spacer(modifier = Modifier.height(10.dp))
    Box(
      modifier = Modifier
        .fillMaxWidth()
        .height(8.dp)
        .clip(RoundedCornerShape(999.dp))
        .background(colors.surface3),
    ) {
      Box(
        modifier = Modifier
          .fillMaxWidth(clamped / 100f)
          .height(8.dp)
          .clip(RoundedCornerShape(999.dp))
          .background(barColor),
      )
    }
  }
}

@Composable
fun SoloBanner(
  message: String,
  color: Color,
  background: Color,
  modifier: Modifier = Modifier,
) {
  Box(
    modifier = modifier
      .fillMaxWidth()
      .clip(RadiusSm)
      .background(background)
      .border(1.dp, color.copy(alpha = 0.45f), RadiusSm)
      .padding(horizontal = 12.dp, vertical = 10.dp),
  ) {
    Text(text = message, style = MaterialTheme.typography.bodyMedium, color = color)
  }
}
