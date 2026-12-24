package com.solodev.app.feature.cuerpo

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.FitnessCenter
import androidx.compose.material.icons.outlined.Restaurant
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.solodev.app.core.design.RadiusSm
import com.solodev.app.core.design.SoloDevTheme
import com.solodev.app.feature.fitness.FitnessScreen
import com.solodev.app.feature.fitness.FitnessViewModel
import com.solodev.app.feature.nutrition.NutritionScreen
import com.solodev.app.feature.nutrition.NutritionViewModel

enum class CuerpoTab {
  FITNESS,
  NUTRITION,
}

data class CuerpoLaunchAction(
  val tab: CuerpoTab = CuerpoTab.FITNESS,
  val openScreenshotImport: Boolean = false,
  val openManualWorkout: Boolean = false,
  val openMealPhoto: Boolean = false,
  val openBarcodeScanner: Boolean = false,
  val openQuickMeal: Boolean = false,
  val triggerId: Int = 0,
)

@Composable
fun CuerpoScreen(
  fitnessViewModel: FitnessViewModel,
  nutritionViewModel: NutritionViewModel,
  launchAction: CuerpoLaunchAction = CuerpoLaunchAction(),
  onSessionExpired: () -> Unit = {},
) {
  val colors = SoloDevTheme.colors
  var selectedTab by remember { mutableIntStateOf(0) } // 0=Ejercicio, 1=Nutrición
  var screenshotTrigger by remember { mutableIntStateOf(0) }
  var manualWorkoutTrigger by remember { mutableIntStateOf(0) }
  var mealPhotoTrigger by remember { mutableIntStateOf(0) }
  var barcodeTrigger by remember { mutableIntStateOf(0) }
  var quickMealTrigger by remember { mutableIntStateOf(0) }

  LaunchedEffect(launchAction.triggerId) {
    if (launchAction.triggerId > 0) {
      selectedTab = if (launchAction.tab == CuerpoTab.NUTRITION) 1 else 0
      if (launchAction.openScreenshotImport) screenshotTrigger += 1
      if (launchAction.openManualWorkout) manualWorkoutTrigger += 1
      if (launchAction.openMealPhoto) mealPhotoTrigger += 1
      if (launchAction.openBarcodeScanner) barcodeTrigger += 1
      if (launchAction.openQuickMeal) quickMealTrigger += 1
    }
  }

  Column(
    modifier = Modifier
      .fillMaxSize()
      .background(colors.bgCanvas),
  ) {
    // Segmented top toggle: Ejercicio | Nutrición
    Row(
      modifier = Modifier
        .fillMaxWidth()
        .padding(horizontal = 16.dp, vertical = 6.dp),
      horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
      val fitnessSelected = selectedTab == 0
      Surface(
        onClick = { selectedTab = 0 },
        shape = RadiusSm,
        color = if (fitnessSelected) colors.fitness.background else colors.surface1,
        border = BorderStroke(1.dp, if (fitnessSelected) colors.fitness.border else colors.borderDefault),
        modifier = Modifier.weight(1f),
      ) {
        Row(
          modifier = Modifier.padding(vertical = 10.dp),
          horizontalArrangement = Arrangement.Center,
          verticalAlignment = Alignment.CenterVertically,
        ) {
          Icon(
            Icons.Outlined.FitnessCenter,
            contentDescription = null,
            tint = if (fitnessSelected) colors.fitness.icon else colors.textMuted,
            modifier = Modifier.size(16.dp),
          )
          Spacer(modifier = Modifier.width(6.dp))
          Text(
            text = "Ejercicio",
            style = MaterialTheme.typography.labelLarge,
            fontWeight = if (fitnessSelected) FontWeight.SemiBold else FontWeight.Medium,
            color = if (fitnessSelected) colors.textPrimary else colors.textSecondary,
          )
        }
      }

      val nutritionSelected = selectedTab == 1
      Surface(
        onClick = { selectedTab = 1 },
        shape = RadiusSm,
        color = if (nutritionSelected) colors.nutrition.background else colors.surface1,
        border = BorderStroke(1.dp, if (nutritionSelected) colors.nutrition.border else colors.borderDefault),
        modifier = Modifier.weight(1f),
      ) {
        Row(
          modifier = Modifier.padding(vertical = 10.dp),
          horizontalArrangement = Arrangement.Center,
          verticalAlignment = Alignment.CenterVertically,
        ) {
          Icon(
            Icons.Outlined.Restaurant,
            contentDescription = null,
            tint = if (nutritionSelected) colors.nutrition.icon else colors.textMuted,
            modifier = Modifier.size(16.dp),
          )
          Spacer(modifier = Modifier.width(6.dp))
          Text(
            text = "Nutrición",
            style = MaterialTheme.typography.labelLarge,
            fontWeight = if (nutritionSelected) FontWeight.SemiBold else FontWeight.Medium,
            color = if (nutritionSelected) colors.textPrimary else colors.textSecondary,
          )
        }
      }
    }

    Box(modifier = Modifier.weight(1f)) {
      if (selectedTab == 0) {
        FitnessScreen(
          viewModel = fitnessViewModel,
          openScreenshotTrigger = screenshotTrigger,
          openManualTrigger = manualWorkoutTrigger,
          onSessionExpired = onSessionExpired,
        )
      } else {
        NutritionScreen(
          viewModel = nutritionViewModel,
          openPhotoTrigger = mealPhotoTrigger,
          openBarcodeTrigger = barcodeTrigger,
          openQuickMealTrigger = quickMealTrigger,
          onSessionExpired = onSessionExpired,
        )
      }
    }
  }
}
