package com.solodev.app.core.design

import androidx.compose.runtime.Immutable
import androidx.compose.ui.graphics.Color

enum class CategoryTone {
  DEEP_WORK,
  FITNESS,
  NUTRITION,
  STUDY,
  ROUTINE,
  MONEY,
  LEISURE,
  SLEEP,
  ZINC,
}

@Immutable
data class CategoryColors(
  val icon: Color,
  val background: Color,
  val border: Color,
)

@Immutable
data class SoloDevColorPalette(
  val isDark: Boolean,
  val bgCanvas: Color,
  val bgSubtle: Color,
  val surface1: Color,
  val surface2: Color,
  val surface3: Color,
  val controlBg: Color,
  val controlBorder: Color,
  val borderSubtle: Color,
  val borderDefault: Color,
  val borderStrong: Color,
  val textPrimary: Color,
  val textSecondary: Color,
  val textMuted: Color,
  val actionPrimaryBg: Color,
  val actionPrimaryFg: Color,
  val accentFocus: Color,
  val statusSuccess: Color,
  val statusSuccessBg: Color,
  val statusWarning: Color,
  val statusWarningBg: Color,
  val statusDanger: Color,
  val statusDangerBg: Color,
  val deepWork: CategoryColors,
  val fitness: CategoryColors,
  val nutrition: CategoryColors,
  val study: CategoryColors,
  val routine: CategoryColors,
  val money: CategoryColors,
  val leisure: CategoryColors,
  val sleep: CategoryColors,
  val zinc: CategoryColors,
) {
  fun category(tone: CategoryTone): CategoryColors = when (tone) {
    CategoryTone.DEEP_WORK -> deepWork
    CategoryTone.FITNESS -> fitness
    CategoryTone.NUTRITION -> nutrition
    CategoryTone.STUDY -> study
    CategoryTone.ROUTINE -> routine
    CategoryTone.MONEY -> money
    CategoryTone.LEISURE -> leisure
    CategoryTone.SLEEP -> sleep
    CategoryTone.ZINC -> zinc
  }

  fun categoryBySlug(slug: String?): CategoryColors = when (slug) {
    "deep_work" -> deepWork
    "fitness" -> fitness
    "nutrition" -> nutrition
    "study" -> study
    "routine" -> routine
    "money" -> money
    "leisure" -> leisure
    "sleep" -> sleep
    else -> zinc
  }
}

private fun catPair(icon: Color, isDark: Boolean): CategoryColors = CategoryColors(
  icon = icon,
  background = icon.copy(alpha = if (isDark) 0.14f else 0.11f),
  border = icon.copy(alpha = if (isDark) 0.36f else 0.32f),
)

val DarkSoloDevPalette = SoloDevColorPalette(
  isDark = true,
  bgCanvas = Color(0xFF0A0A0A),
  bgSubtle = Color(0xFF111111),
  surface1 = Color(0xFF141414),
  surface2 = Color(0xFF1C1C1C),
  surface3 = Color(0xFF242424),
  controlBg = Color(0xFF101012),
  controlBorder = Color(0xFF2C2C31),
  borderSubtle = Color(0xFF222222),
  borderDefault = Color(0xFF2E2E2E),
  borderStrong = Color(0xFF424242),
  textPrimary = Color(0xFFEDEDED),
  textSecondary = Color(0xFFA1A1AA),
  textMuted = Color(0xFF71717A),
  actionPrimaryBg = Color(0xFFFAFAFA),
  actionPrimaryFg = Color(0xFF0A0A0A),
  accentFocus = Color(0xFF3B82F6),
  statusSuccess = Color(0xFF34D399),
  statusSuccessBg = Color(0xFF34D399).copy(alpha = 0.12f),
  statusWarning = Color(0xFFFBBF24),
  statusWarningBg = Color(0xFFFBBF24).copy(alpha = 0.12f),
  statusDanger = Color(0xFFF87171),
  statusDangerBg = Color(0xFFF87171).copy(alpha = 0.12f),
  deepWork = catPair(Color(0xFF60A5FA), true),
  fitness = catPair(Color(0xFF34D399), true),
  nutrition = catPair(Color(0xFFFBBF24), true),
  study = catPair(Color(0xFFA78BFA), true),
  routine = catPair(Color(0xFF22D3EE), true),
  money = catPair(Color(0xFF4ADE80), true),
  leisure = catPair(Color(0xFFFB7185), true),
  sleep = catPair(Color(0xFF818CF8), true),
  zinc = catPair(Color(0xFFA1A1AA), true),
)

val LightSoloDevPalette = SoloDevColorPalette(
  isDark = false,
  bgCanvas = Color(0xFFFFFFFF),
  bgSubtle = Color(0xFFFAFAFA),
  surface1 = Color(0xFFFFFFFF),
  surface2 = Color(0xFFF4F4F5),
  surface3 = Color(0xFFE4E4E7),
  controlBg = Color(0xFFFAFAFA),
  controlBorder = Color(0xFFD4D4D8),
  borderSubtle = Color(0xFFEBEBEF),
  borderDefault = Color(0xFFD4D4D8),
  borderStrong = Color(0xFFA1A1AA),
  textPrimary = Color(0xFF171717),
  textSecondary = Color(0xFF52525B),
  textMuted = Color(0xFF71717A),
  actionPrimaryBg = Color(0xFF171717),
  actionPrimaryFg = Color(0xFFFFFFFF),
  accentFocus = Color(0xFF2563EB),
  statusSuccess = Color(0xFF16A34A),
  statusSuccessBg = Color(0xFF16A34A).copy(alpha = 0.10f),
  statusWarning = Color(0xFFD97706),
  statusWarningBg = Color(0xFFD97706).copy(alpha = 0.10f),
  statusDanger = Color(0xFFDC2626),
  statusDangerBg = Color(0xFFDC2626).copy(alpha = 0.10f),
  deepWork = catPair(Color(0xFF2563EB), false),
  fitness = catPair(Color(0xFF059669), false),
  nutrition = catPair(Color(0xFFB45309), false),
  study = catPair(Color(0xFF7C3AED), false),
  routine = catPair(Color(0xFF0891B2), false),
  money = catPair(Color(0xFF15803D), false),
  leisure = catPair(Color(0xFFE11D48), false),
  sleep = catPair(Color(0xFF4F46E5), false),
  zinc = catPair(Color(0xFF52525B), false),
)
