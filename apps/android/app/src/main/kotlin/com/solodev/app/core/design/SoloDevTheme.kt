package com.solodev.app.core.design

import android.app.Activity
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import androidx.core.view.WindowCompat

val LocalSoloDevColors = staticCompositionLocalOf { DarkSoloDevPalette }

object SoloDevTheme {
  val colors: SoloDevColorPalette
    @Composable
    @ReadOnlyComposable
    get() = LocalSoloDevColors.current
}

private val SoloDevTypography = Typography(
  headlineLarge = TextStyle(
    fontFamily = FontFamily.SansSerif,
    fontWeight = FontWeight.Bold,
    fontSize = 28.sp,
    lineHeight = 32.sp,
    letterSpacing = (-0.6).sp,
  ),
  headlineMedium = TextStyle(
    fontFamily = FontFamily.SansSerif,
    fontWeight = FontWeight.SemiBold,
    fontSize = 20.sp,
    lineHeight = 26.sp,
    letterSpacing = (-0.3).sp,
  ),
  titleMedium = TextStyle(
    fontFamily = FontFamily.SansSerif,
    fontWeight = FontWeight.SemiBold,
    fontSize = 17.sp,
    lineHeight = 22.sp,
    letterSpacing = (-0.2).sp,
  ),
  bodyLarge = TextStyle(
    fontFamily = FontFamily.SansSerif,
    fontWeight = FontWeight.Normal,
    fontSize = 15.sp,
    lineHeight = 22.sp,
  ),
  bodyMedium = TextStyle(
    fontFamily = FontFamily.SansSerif,
    fontWeight = FontWeight.Normal,
    fontSize = 14.sp,
    lineHeight = 20.sp,
  ),
  labelLarge = TextStyle(
    fontFamily = FontFamily.SansSerif,
    fontWeight = FontWeight.Medium,
    fontSize = 14.sp,
    lineHeight = 18.sp,
  ),
  labelMedium = TextStyle(
    fontFamily = FontFamily.SansSerif,
    fontWeight = FontWeight.Medium,
    fontSize = 12.sp,
    lineHeight = 16.sp,
  ),
  labelSmall = TextStyle(
    fontFamily = FontFamily.Monospace,
    fontWeight = FontWeight.Medium,
    fontSize = 11.sp,
    lineHeight = 15.sp,
  ),
)

@Composable
fun SoloDevAppTheme(
  darkTheme: Boolean = true,
  content: @Composable () -> Unit,
) {
  val palette = if (darkTheme) DarkSoloDevPalette else LightSoloDevPalette

  val materialScheme = if (darkTheme) {
    darkColorScheme(
      primary = palette.actionPrimaryBg,
      onPrimary = palette.actionPrimaryFg,
      background = palette.bgCanvas,
      onBackground = palette.textPrimary,
      surface = palette.surface1,
      onSurface = palette.textPrimary,
      surfaceVariant = palette.surface2,
      onSurfaceVariant = palette.textSecondary,
      outline = palette.borderDefault,
      error = palette.statusDanger,
      onError = palette.bgCanvas,
    )
  } else {
    lightColorScheme(
      primary = palette.actionPrimaryBg,
      onPrimary = palette.actionPrimaryFg,
      background = palette.bgCanvas,
      onBackground = palette.textPrimary,
      surface = palette.surface1,
      onSurface = palette.textPrimary,
      surfaceVariant = palette.surface2,
      onSurfaceVariant = palette.textSecondary,
      outline = palette.borderDefault,
      error = palette.statusDanger,
      onError = palette.bgCanvas,
    )
  }

  val view = LocalView.current
  if (!view.isInEditMode) {
    SideEffect {
      val window = (view.context as? Activity)?.window ?: return@SideEffect
      val controller = WindowCompat.getInsetsController(window, view)
      controller.isAppearanceLightStatusBars = !darkTheme
      controller.isAppearanceLightNavigationBars = !darkTheme
    }
  }

  CompositionLocalProvider(LocalSoloDevColors provides palette) {
    MaterialTheme(
      colorScheme = materialScheme,
      typography = SoloDevTypography,
      content = content,
    )
  }
}
