package com.solodev.app.feature.nutrition

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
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
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.CameraAlt
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.History
import androidx.compose.material.icons.outlined.LocalDrink
import androidx.compose.material.icons.outlined.Mic
import androidx.compose.material.icons.outlined.PhotoLibrary
import androidx.compose.material.icons.outlined.QrCodeScanner
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Stop
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.foundation.shape.CircleShape
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.Locale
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
import com.solodev.app.core.design.SoloDevTheme
import com.solodev.app.core.design.SoloPrimaryButton
import com.solodev.app.core.design.SoloTextField
import com.solodev.app.feature.ai.InMemoryWavRecorder
import kotlin.math.roundToInt

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun NutritionScreen(
  viewModel: NutritionViewModel,
  openPhotoTrigger: Int = 0,
  openBarcodeTrigger: Int = 0,
  openQuickMealTrigger: Int = 0,
  onSessionExpired: () -> Unit = {},
) {
  val ui by viewModel.ui.collectAsState()
  val colors = SoloDevTheme.colors
  val context = LocalContext.current

  var activeTab by remember { mutableIntStateOf(0) } // 0=Hoy, 1=Buscar
  var barcodeDialogOpen by remember { mutableStateOf(false) }
  var manualMealSheetOpen by remember { mutableStateOf(false) }
  var manualMealInitialLabel by remember { mutableStateOf("") }
  var photoSourceSheetOpen by remember { mutableStateOf(false) }
  var voiceTextSheetOpen by remember { mutableStateOf(false) }
  var selectedPhotoSlot by remember { mutableStateOf("lunch") }
  var searchQuery by remember { mutableStateOf("") }

  val galleryPicker = rememberLauncherForActivityResult(
    contract = ActivityResultContracts.PickVisualMedia(),
  ) { uri ->
    if (uri != null) {
      viewModel.analyzeMealPhotoUri(context, uri, selectedPhotoSlot)
    }
  }

  val cameraPreviewLauncher = rememberLauncherForActivityResult(
    contract = ActivityResultContracts.TakePicturePreview(),
  ) { bitmap ->
    if (bitmap != null) {
      viewModel.analyzeMealPhotoBitmap(bitmap, selectedPhotoSlot)
    }
  }

  LaunchedEffect(Unit) {
    viewModel.ensureLoaded()
  }

  LaunchedEffect(ui.sessionExpired) {
    if (ui.sessionExpired) onSessionExpired()
  }

  LaunchedEffect(openPhotoTrigger) {
    if (openPhotoTrigger > 0) photoSourceSheetOpen = true
  }

  LaunchedEffect(openBarcodeTrigger) {
    if (openBarcodeTrigger > 0) barcodeDialogOpen = true
  }

  LaunchedEffect(openQuickMealTrigger) {
    if (openQuickMealTrigger > 0) manualMealSheetOpen = true
  }

  Column(
    modifier = Modifier
      .fillMaxSize()
      .background(colors.bgCanvas),
  ) {
    // Sub-tabs
    Row(
      modifier = Modifier
        .fillMaxWidth()
        .padding(horizontal = 16.dp, vertical = 8.dp),
      horizontalArrangement = Arrangement.spacedBy(8.dp),
      verticalAlignment = Alignment.CenterVertically,
    ) {
      listOf("Hoy", "Buscar y Catálogo").forEachIndexed { idx, label ->
        val selected = activeTab == idx
        Surface(
          onClick = { activeTab = idx },
          shape = RadiusSm,
          color = if (selected) colors.nutrition.background else colors.controlBg,
          border = BorderStroke(1.dp, if (selected) colors.nutrition.border else colors.borderSubtle),
          modifier = Modifier.weight(1f),
        ) {
          Box(modifier = Modifier.padding(vertical = 8.dp), contentAlignment = Alignment.Center) {
            Text(
              text = label,
              style = MaterialTheme.typography.labelMedium,
              fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
              color = if (selected) colors.textPrimary else colors.textSecondary,
            )
          }
        }
      }
      IconButton(onClick = { viewModel.load(bootstrap = false) }, modifier = Modifier.size(36.dp)) {
        Icon(Icons.Outlined.Refresh, contentDescription = "Recargar", tint = colors.textSecondary, modifier = Modifier.size(18.dp))
      }
    }

    // Banners
    Column(modifier = Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
      if (ui.analyzingPhoto) {
        SoloBanner(
          message = ui.analyzingAiMessage ?: "Analizando comida en memoria (sin guardar audio ni foto)...",
          color = colors.nutrition.icon,
          background = colors.nutrition.background,
        )
      }
      ui.error?.let { SoloBanner(it, colors.statusDanger, colors.statusDangerBg) }
      ui.message?.let { SoloBanner(it, colors.statusSuccess, colors.statusSuccessBg) }
    }

    if (ui.loading && ui.overview == null) {
      Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        CircularProgressIndicator(color = colors.nutrition.icon)
      }
    } else if (activeTab == 0) {
      NutritionTodayTab(
        ui = ui,
        onOpenVoiceText = { voiceTextSheetOpen = true },
        onOpenPhoto = { photoSourceSheetOpen = true },
        onOpenBarcode = { barcodeDialogOpen = true },
        onOpenManual = { manualMealSheetOpen = true },
        onRepeatYesterday = viewModel::repeatYesterday,
        onQuickTemplate = viewModel::logQuickTemplate,
        onAddWater = viewModel::logWater,
        onResetWater = viewModel::resetWater,
        onDeleteMeal = viewModel::deleteMeal,
      )
    } else {
      NutritionSearchTab(
        ui = ui,
        query = searchQuery,
        onQueryChange = {
          searchQuery = it
          viewModel.updateSearchPreview(it)
        },
        onSearch = { viewModel.searchFoods(searchQuery) },
        onOpenBarcode = { barcodeDialogOpen = true },
        onOpenManualPrefilled = { label ->
          manualMealInitialLabel = label
          manualMealSheetOpen = true
        },
        onSelectCandidate = { viewModel.selectCandidate(it) },
      )
    }
  }

  if (barcodeDialogOpen) {
    BarcodeScannerDialog(
      onBarcodeDetected = { code ->
        barcodeDialogOpen = false
        viewModel.lookupBarcode(code)
      },
      onDismiss = { barcodeDialogOpen = false },
    )
  }

  if (photoSourceSheetOpen) {
    ModalBottomSheet(
      onDismissRequest = { photoSourceSheetOpen = false },
      containerColor = colors.surface1,
      contentColor = colors.textPrimary,
    ) {
      Column(
        modifier = Modifier
          .fillMaxWidth()
          .navigationBarsPadding()
          .padding(horizontal = 20.dp)
          .padding(bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
      ) {
        Text("Foto de plato (IA transitoria)", style = MaterialTheme.typography.headlineMedium, color = colors.textPrimary)
        Text(
          "La foto solo se analiza en memoria y se descarta inmediatamente.",
          style = MaterialTheme.typography.bodySmall,
          color = colors.textSecondary,
        )
        Row(
          modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
          horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
          NutritionLabels.slots.forEach { (key, label) ->
            val selected = selectedPhotoSlot == key
            Surface(
              onClick = { selectedPhotoSlot = key },
              shape = RadiusSm,
              color = if (selected) colors.nutrition.background else colors.controlBg,
              border = BorderStroke(1.dp, if (selected) colors.nutrition.border else colors.borderSubtle),
            ) {
              Text(label, style = MaterialTheme.typography.labelSmall, color = colors.textPrimary, modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp))
            }
          }
        }
        SoloPrimaryButton(
          text = "Tomar foto con cámara",
          icon = Icons.Outlined.CameraAlt,
          onClick = {
            photoSourceSheetOpen = false
            cameraPreviewLauncher.launch(null)
          },
          modifier = Modifier.fillMaxWidth(),
        )
        SoloAccentButton(
          text = "Elegir de galería",
          tone = CategoryTone.NUTRITION,
          icon = Icons.Outlined.PhotoLibrary,
          onClick = {
            photoSourceSheetOpen = false
            galleryPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
          },
          modifier = Modifier.fillMaxWidth(),
        )
      }
    }
  }

  if (voiceTextSheetOpen) {
    MealVoiceTextInputSheet(
      analyzing = ui.analyzingPhoto,
      onDismiss = { voiceTextSheetOpen = false },
      onAnalyzeAudio = { wavBytes, slot ->
        voiceTextSheetOpen = false
        viewModel.analyzeMealAudio(wavBytes, slot)
      },
      onAnalyzeText = { text, slot ->
        voiceTextSheetOpen = false
        viewModel.analyzeMealText(text, slot)
      },
    )
  }

  ui.photoDraft?.let { draft ->
    MealAiDraftSheet(
      draft = draft,
      initialSlot = ui.photoDraftSlot,
      entryMode = ui.photoDraftEntryMode,
      saving = ui.saving,
      onDismiss = viewModel::dismissPhotoDraft,
      onSave = { updatedDraft, slot, entryMode, saveNewFoods ->
        viewModel.saveMealDraft(
          draft = updatedDraft,
          slot = slot,
          entryMode = entryMode,
          saveNewFoodsToCatalog = saveNewFoods,
        )
      },
    )
  }

  ui.selectedCandidate?.let { candidate ->
    CandidateLogSheet(
      candidate = candidate,
      saving = ui.saving,
      onDismiss = { viewModel.selectCandidate(null) },
      onLog = { grams, slot, saveCatalog ->
        viewModel.logCandidateMeal(candidate, grams, slot, saveCatalog)
      },
    )
  }

  if (manualMealSheetOpen) {
    ManualMealSheet(
      initialLabel = manualMealInitialLabel,
      saving = ui.saving,
      onDismiss = {
        manualMealSheetOpen = false
        manualMealInitialLabel = ""
      },
      onSave = { slot, label, kcal, p, c, f, clean, oneThird ->
        manualMealSheetOpen = false
        manualMealInitialLabel = ""
        viewModel.saveMeal(
          slot = slot,
          entryMode = "quick_clean",
          label = label,
          kcal = kcal,
          proteinG = p,
          carbsG = c,
          fatG = f,
          isCleanMeal = clean,
          ruleOneThirdOk = oneThird,
        )
      },
    )
  }
}

@Composable
private fun NutritionTodayTab(
  ui: NutritionUiState,
  onOpenVoiceText: () -> Unit,
  onOpenPhoto: () -> Unit,
  onOpenBarcode: () -> Unit,
  onOpenManual: () -> Unit,
  onRepeatYesterday: () -> Unit,
  onQuickTemplate: (QuickMealTemplate) -> Unit,
  onAddWater: (Int) -> Unit,
  onResetWater: () -> Unit,
  onDeleteMeal: (String) -> Unit,
) {
  val colors = SoloDevTheme.colors
  val ov = ui.overview
  val totals = ov?.todayTotals ?: NutritionTodayTotals()
  val plan = ov?.dietPlan ?: DietPlanRow()

  LazyColumn(
    modifier = Modifier.fillMaxSize(),
    contentPadding = PaddingValues(16.dp),
    verticalArrangement = Arrangement.spacedBy(12.dp),
  ) {
    // KPI Summary
    item {
      SoloCard {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
          Column(modifier = Modifier.weight(1f)) {
            Text("Calorías", style = MaterialTheme.typography.labelSmall, color = colors.textSecondary)
            Text(
              "${totals.kcal.roundToInt()} / ${plan.kcalTarget}",
              fontFamily = FontFamily.Monospace,
              fontWeight = FontWeight.Bold,
              fontSize = 18.sp,
              color = colors.textPrimary,
            )
            MacroProgressBar(
              fraction = (totals.kcal / plan.kcalTarget.coerceAtLeast(1)).toFloat(),
              color = colors.nutrition.icon,
            )
          }
          Column(modifier = Modifier.weight(1f)) {
            Text("Proteína", style = MaterialTheme.typography.labelSmall, color = colors.textSecondary)
            Text(
              "${totals.proteinG.roundToInt()}g / ${plan.proteinG.roundToInt()}g",
              fontFamily = FontFamily.Monospace,
              fontWeight = FontWeight.Bold,
              fontSize = 18.sp,
              color = colors.textPrimary,
            )
            MacroProgressBar(
              fraction = (totals.proteinG / plan.proteinG.coerceAtLeast(1.0)).toFloat(),
              color = colors.deepWork.icon,
            )
          }
        }
        Spacer(modifier = Modifier.height(10.dp))
        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.SpaceBetween,
        ) {
          Text(
            "Limpias: ${totals.cleanMealsCount}/${totals.totalMealsCount} · 1/3: ${totals.ruleOneThirdOkCount}",
            style = MaterialTheme.typography.labelSmall,
            color = colors.textSecondary,
          )
          Text(
            "Racha limpia: ${ov?.cleanStreak?.currentStreak ?: 0} d",
            style = MaterialTheme.typography.labelSmall,
            color = colors.statusSuccess,
          )
        }
      }
    }

    // Water tracker
    item {
      SoloCard(contentPadding = PaddingValues(14.dp)) {
        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.SpaceBetween,
          verticalAlignment = Alignment.CenterVertically,
        ) {
          Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Icon(Icons.Outlined.LocalDrink, contentDescription = null, tint = colors.deepWork.icon, modifier = Modifier.size(18.dp))
            Text(
              "Agua: ${totals.waterMl} / ${plan.waterMlTarget} ml",
              style = MaterialTheme.typography.titleMedium,
              color = colors.textPrimary,
            )
          }
          if (totals.waterMl > 0) {
            Text(
              "Reiniciar",
              style = MaterialTheme.typography.labelSmall,
              color = colors.textMuted,
              modifier = Modifier.clickable(onClick = onResetWater),
            )
          }
        }
        Spacer(modifier = Modifier.height(8.dp))
        MacroProgressBar(
          fraction = (totals.waterMl.toFloat() / plan.waterMlTarget.coerceAtLeast(1).toFloat()),
          color = colors.deepWork.icon,
        )
        Spacer(modifier = Modifier.height(10.dp))
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
          listOf(250, 500, 750).forEach { ml ->
            SoloAccentButton(
              text = "+$ml ml",
              tone = CategoryTone.DEEP_WORK,
              onClick = { onAddWater(ml) },
              modifier = Modifier.weight(1f),
            )
          }
        }
      }
    }

    // Accented actions
    item {
      SoloCard(contentPadding = PaddingValues(14.dp)) {
        Text("Registrar comida", style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
        Spacer(modifier = Modifier.height(10.dp))
        SoloAccentButton(
          text = "Voz / Texto IA (desayuno o plato completo)",
          tone = CategoryTone.NUTRITION,
          icon = Icons.Outlined.Mic,
          onClick = onOpenVoiceText,
          enabled = !ui.analyzingPhoto,
          modifier = Modifier.fillMaxWidth(),
        )
        Spacer(modifier = Modifier.height(8.dp))
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
          SoloAccentButton(
            text = "Foto IA",
            tone = CategoryTone.NUTRITION,
            icon = Icons.Outlined.CameraAlt,
            onClick = onOpenPhoto,
            enabled = !ui.analyzingPhoto,
            modifier = Modifier.weight(1f),
          )
          SoloAccentButton(
            text = "Escáner",
            tone = CategoryTone.STUDY,
            icon = Icons.Outlined.QrCodeScanner,
            onClick = onOpenBarcode,
            modifier = Modifier.weight(1f),
          )
        }
        Spacer(modifier = Modifier.height(8.dp))
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
          SoloPrimaryButton(
            text = "Manual",
            icon = Icons.Outlined.Add,
            onClick = onOpenManual,
            modifier = Modifier.weight(1f),
          )
          SoloAccentButton(
            text = "Repetir ayer",
            tone = CategoryTone.ZINC,
            icon = Icons.Outlined.History,
            onClick = onRepeatYesterday,
            enabled = !ui.saving,
            modifier = Modifier.weight(1f),
          )
        }
      }
    }

    // 1-tap clean templates
    item {
      SoloCard(contentPadding = PaddingValues(14.dp)) {
        Text("Plantillas limpias (1 toque)", style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
        Spacer(modifier = Modifier.height(8.dp))
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
          NutritionLabels.quickTemplates.forEach { tpl ->
            Surface(
              onClick = { onQuickTemplate(tpl) },
              shape = RadiusSm,
              color = colors.controlBg,
              border = BorderStroke(1.dp, colors.borderSubtle),
            ) {
              Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
              ) {
                Column(modifier = Modifier.weight(1f)) {
                  Text(tpl.label, style = MaterialTheme.typography.bodyMedium, color = colors.textPrimary)
                  Text(
                    "${NutritionLabels.slotLabel(tpl.slot)} · ${tpl.kcal.toInt()} kcal · ${tpl.proteinG.toInt()}g prot",
                    style = MaterialTheme.typography.labelSmall,
                    color = colors.textSecondary,
                  )
                }
                Icon(Icons.Outlined.Add, contentDescription = "Añadir", tint = colors.nutrition.icon, modifier = Modifier.size(18.dp))
              }
            }
          }
        }
      }
    }

    // Today's logged meals
    item {
      Text("Comidas de hoy (${ov?.todayMeals?.size ?: 0})", style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
    }

    val meals = ov?.todayMeals.orEmpty()
    if (meals.isEmpty()) {
      item {
        Text("Aún no registraste comidas hoy.", style = MaterialTheme.typography.bodyMedium, color = colors.textSecondary)
      }
    } else {
      items(meals, key = { it.id }) { meal ->
        Surface(
          shape = RadiusMd,
          color = colors.surface1,
          border = BorderStroke(1.dp, colors.borderDefault),
        ) {
          Row(
            modifier = Modifier.fillMaxWidth().padding(12.dp),
            verticalAlignment = Alignment.CenterVertically,
          ) {
            Column(modifier = Modifier.weight(1f)) {
              Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(meal.label, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium, color = colors.textPrimary)
                if (meal.isCleanMeal) {
                  Icon(Icons.Outlined.CheckCircle, contentDescription = "Limpia", tint = colors.statusSuccess, modifier = Modifier.size(14.dp))
                }
              }
              Text(
                "${NutritionLabels.slotLabel(meal.slot)} · ${meal.kcal.roundToInt()} kcal · P${meal.proteinG.roundToInt()} C${meal.carbsG.roundToInt()} G${meal.fatG.roundToInt()}" +
                  (if (meal.ruleOneThirdOk) " · 1/3 ✓" else "") +
                  (if (meal.aiItems.isNotEmpty()) " · ${meal.aiItems.size} alimentos" else ""),
                fontFamily = FontFamily.Monospace,
                fontSize = 11.sp,
                color = colors.textSecondary,
              )
            }
            IconButton(onClick = { onDeleteMeal(meal.id) }, modifier = Modifier.size(32.dp)) {
              Icon(Icons.Outlined.DeleteOutline, contentDescription = "Eliminar", tint = colors.textMuted, modifier = Modifier.size(16.dp))
            }
          }
        }
      }
    }
  }
}

@Composable
private fun NutritionSearchTab(
  ui: NutritionUiState,
  query: String,
  onQueryChange: (String) -> Unit,
  onSearch: () -> Unit,
  onOpenBarcode: () -> Unit,
  onOpenManualPrefilled: (String) -> Unit,
  onSelectCandidate: (NormalizedFoodCandidate) -> Unit,
) {
  val colors = SoloDevTheme.colors
  val focusManager = LocalFocusManager.current
  val keyboardController = LocalSoftwareKeyboardController.current

  fun triggerSearch() {
    focusManager.clearFocus()
    keyboardController?.hide()
    onSearch()
  }

  LazyColumn(
    modifier = Modifier.fillMaxSize(),
    contentPadding = PaddingValues(16.dp),
    verticalArrangement = Arrangement.spacedBy(10.dp),
  ) {
    item {
      SoloCard(contentPadding = PaddingValues(14.dp)) {
        SoloTextField(
          value = query,
          onValueChange = onQueryChange,
          label = "Buscar plato o ingrediente",
          placeholder = "Ej. pique macho, papas fritas, carne molida…",
          keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
          keyboardActions = KeyboardActions(onSearch = { triggerSearch() }),
          trailingIcon = {
            Row(verticalAlignment = Alignment.CenterVertically) {
              if (query.isNotEmpty()) {
                IconButton(onClick = { onQueryChange("") }, modifier = Modifier.size(34.dp)) {
                  Icon(Icons.Outlined.Close, contentDescription = "Limpiar", tint = colors.textMuted, modifier = Modifier.size(16.dp))
                }
              }
              IconButton(onClick = { triggerSearch() }, modifier = Modifier.size(34.dp)) {
                Icon(Icons.Outlined.Search, contentDescription = "Buscar", tint = colors.nutrition.icon, modifier = Modifier.size(18.dp))
              }
            }
          },
        )
        Spacer(modifier = Modifier.height(8.dp))
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
          SoloPrimaryButton(
            text = "Buscar",
            icon = Icons.Outlined.Search,
            loading = ui.searching,
            onClick = { triggerSearch() },
            modifier = Modifier.weight(1f),
          )
          SoloAccentButton(
            text = "Escanear",
            tone = CategoryTone.STUDY,
            icon = Icons.Outlined.QrCodeScanner,
            onClick = onOpenBarcode,
            modifier = Modifier.weight(1f),
          )
        }
      }
    }

    if (ui.searchResults.isNotEmpty()) {
      item {
        Text("Resultados (${ui.searchResults.size})", style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
      }
      items(ui.searchResults) { item ->
        Surface(
          onClick = { onSelectCandidate(item) },
          shape = RadiusMd,
          color = colors.surface1,
          border = BorderStroke(1.dp, colors.borderDefault),
        ) {
          Row(
            modifier = Modifier.fillMaxWidth().padding(12.dp),
            verticalAlignment = Alignment.CenterVertically,
          ) {
            Column(modifier = Modifier.weight(1f)) {
              Text(item.nameEs.ifBlank { item.name }, style = MaterialTheme.typography.bodyMedium, color = colors.textPrimary)
              val defaultServing = item.servings.firstOrNull { it.isDefault }
              if (defaultServing != null && defaultServing.grams != 100.0) {
                Text(
                  "Porción típica: ${defaultServing.label}",
                  style = MaterialTheme.typography.labelSmall,
                  color = colors.textMuted,
                )
              } else if (item.brand.isNotBlank() && item.externalSource != "local_catalog") {
                Text(item.brand, style = MaterialTheme.typography.labelSmall, color = colors.textMuted)
              }
              Text(
                "${item.kcal100g.roundToInt()} kcal · P${item.protein100g.roundToInt()} C${item.carbs100g.roundToInt()} G${item.fat100g.roundToInt()} / 100g",
                fontFamily = FontFamily.Monospace,
                fontSize = 11.sp,
                color = colors.textSecondary,
              )
            }
            Text(
              text = NutritionLabels.sourceBadge(item.externalSource),
              style = MaterialTheme.typography.labelSmall,
              color = colors.nutrition.icon,
              modifier = Modifier
                .clip(RadiusSm)
                .background(colors.nutrition.background)
                .border(1.dp, colors.nutrition.border, RadiusSm)
                .padding(horizontal = 6.dp, vertical = 3.dp),
            )
          }
        }
      }
    } else if (ui.searchPerformed && !ui.searching && query.trim().length >= 2) {
      item {
        SoloCard(contentPadding = PaddingValues(14.dp)) {
          Text("No se encontró \"${query.trim()}\"", style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
          Spacer(modifier = Modifier.height(6.dp))
          Text("Puedes registrarlo manualmente o tomar una foto al plato con IA.", style = MaterialTheme.typography.bodySmall, color = colors.textSecondary)
          Spacer(modifier = Modifier.height(10.dp))
          SoloPrimaryButton(
            text = "Registrar \"${query.trim()}\" manualmente",
            icon = Icons.Outlined.Add,
            onClick = { onOpenManualPrefilled(query.trim()) },
            modifier = Modifier.fillMaxWidth(),
          )
        }
      }
    }

    val localFoods = ui.overview?.foods.orEmpty()
    if (localFoods.isNotEmpty()) {
      item {
        Spacer(modifier = Modifier.height(6.dp))
        Text("Tu catálogo local (${localFoods.size})", style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
      }
      items(localFoods.take(20), key = { it.id }) { food ->
        Surface(
          onClick = {
            onSelectCandidate(
              NormalizedFoodCandidate(
                localId = food.id,
                externalSource = food.externalSource,
                barcode = food.barcode,
                name = food.name,
                nameEs = food.nameEs,
                brand = food.brand,
                kcal100g = food.kcal100g,
                protein100g = food.protein100g,
                carbs100g = food.carbs100g,
                fat100g = food.fat100g,
                isClean = food.isClean,
              ),
            )
          },
          shape = RadiusSm,
          color = colors.controlBg,
          border = BorderStroke(1.dp, colors.borderSubtle),
        ) {
          Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
          ) {
            Column(modifier = Modifier.weight(1f)) {
              Text(food.nameEs.ifBlank { food.name }, style = MaterialTheme.typography.bodyMedium, color = colors.textPrimary)
              Text(
                "${food.kcal100g.roundToInt()} kcal / 100g · P${food.protein100g.roundToInt()}g",
                fontFamily = FontFamily.Monospace,
                fontSize = 11.sp,
                color = colors.textSecondary,
              )
            }
            Icon(Icons.Outlined.Add, contentDescription = "Registrar", tint = colors.nutrition.icon, modifier = Modifier.size(18.dp))
          }
        }
      }
    }
  }
}

@Composable
private fun MacroProgressBar(fraction: Float, color: androidx.compose.ui.graphics.Color) {
  val colors = SoloDevTheme.colors
  Spacer(modifier = Modifier.height(6.dp))
  Box(
    modifier = Modifier
      .fillMaxWidth()
      .height(6.dp)
      .clip(RoundedCornerShape(99.dp))
      .background(colors.surface3),
  ) {
    Box(
      modifier = Modifier
        .fillMaxWidth(fraction.coerceIn(0f, 1f))
        .height(6.dp)
        .clip(RoundedCornerShape(99.dp))
        .background(color),
    )
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun CandidateLogSheet(
  candidate: NormalizedFoodCandidate,
  saving: Boolean,
  onDismiss: () -> Unit,
  onLog: (grams: Double, slot: String, saveToCatalog: Boolean) -> Unit,
) {
  val colors = SoloDevTheme.colors
  var gramsStr by remember(candidate) {
    mutableStateOf((candidate.servings.firstOrNull { it.isDefault }?.grams ?: 100.0).roundToInt().toString())
  }
  var slot by remember { mutableStateOf("lunch") }
  var saveToCatalog by remember { mutableStateOf(candidate.localId == null) }
  val grams = gramsStr.replace(",", ".").toDoubleOrNull() ?: 100.0
  val macros = scaleMacrosPer100g(candidate.kcal100g, candidate.protein100g, candidate.carbs100g, candidate.fat100g, grams)

  ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = colors.surface1, contentColor = colors.textPrimary) {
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
      Text(candidate.nameEs.ifBlank { candidate.name }, style = MaterialTheme.typography.headlineMedium, color = colors.textPrimary)
      if (candidate.brand.isNotBlank()) {
        Text(candidate.brand, style = MaterialTheme.typography.bodySmall, color = colors.textSecondary)
      }
      Row(
        modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
      ) {
        candidate.servings.forEach { serv ->
          Surface(
            onClick = { gramsStr = serv.grams.roundToInt().toString() },
            shape = RadiusSm,
            color = colors.nutrition.background,
            border = BorderStroke(1.dp, colors.nutrition.border),
          ) {
            Text(serv.label, style = MaterialTheme.typography.labelSmall, color = colors.textPrimary, modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp))
          }
        }
        listOf(50, 100, 150, 200).forEach { g ->
          Surface(
            onClick = { gramsStr = g.toString() },
            shape = RadiusSm,
            color = colors.controlBg,
            border = BorderStroke(1.dp, colors.borderSubtle),
          ) {
            Text("${g}g", style = MaterialTheme.typography.labelSmall, color = colors.textPrimary, modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp))
          }
        }
      }
      SoloTextField(
        value = gramsStr,
        onValueChange = { gramsStr = it },
        label = "Gramos",
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
      )
      Row(modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        NutritionLabels.slots.forEach { (key, label) ->
          val selected = slot == key
          Surface(
            onClick = { slot = key },
            shape = RadiusSm,
            color = if (selected) colors.nutrition.background else colors.controlBg,
            border = BorderStroke(1.dp, if (selected) colors.nutrition.border else colors.borderSubtle),
          ) {
            Text(label, style = MaterialTheme.typography.labelSmall, color = colors.textPrimary, modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp))
          }
        }
      }
      Text(
        "Total: ${macros.kcal.roundToInt()} kcal · P${macros.proteinG}g · C${macros.carbsG}g · G${macros.fatG}g",
        fontFamily = FontFamily.Monospace,
        fontSize = 13.sp,
        color = colors.nutrition.icon,
      )
      if (candidate.localId == null) {
        Row(verticalAlignment = Alignment.CenterVertically) {
          Checkbox(checked = saveToCatalog, onCheckedChange = { saveToCatalog = it })
          Text("Guardar en catálogo local", style = MaterialTheme.typography.bodySmall, color = colors.textSecondary)
        }
      }
      SoloPrimaryButton(
        text = "Registrar comida",
        loading = saving,
        onClick = { onLog(grams, slot, saveToCatalog) },
        modifier = Modifier.fillMaxWidth(),
      )
    }
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun MealVoiceTextInputSheet(
  analyzing: Boolean,
  onDismiss: () -> Unit,
  onAnalyzeAudio: (wavBytes: ByteArray, slot: String?) -> Unit,
  onAnalyzeText: (text: String, slot: String?) -> Unit,
) {
  val colors = SoloDevTheme.colors
  val context = LocalContext.current
  val scope = rememberCoroutineScope()
  val recorder = remember { InMemoryWavRecorder() }

  var selectedSlot by remember { mutableStateOf<String?>(null) }
  var textInput by remember { mutableStateOf("") }
  var isRecording by remember { mutableStateOf(false) }
  var recordingSeconds by remember { mutableIntStateOf(0) }
  var localError by remember { mutableStateOf<String?>(null) }

  DisposableEffect(Unit) {
    onDispose { recorder.cancel() }
  }

  LaunchedEffect(isRecording) {
    if (!isRecording) {
      recordingSeconds = 0
      return@LaunchedEffect
    }
    while (isRecording && recordingSeconds < 60) {
      delay(1000)
      recordingSeconds += 1
    }
  }

  fun startRec() {
    localError = null
    recorder.start(
      onAutoStopped = { wavBytes ->
        scope.launch {
          isRecording = false
          if (wavBytes.isNotEmpty()) {
            onAnalyzeAudio(wavBytes, selectedSlot)
          } else {
            localError = "No se detectó audio. Intenta de nuevo."
          }
        }
      },
    ).onSuccess {
      isRecording = true
      recordingSeconds = 0
    }.onFailure { err ->
      localError = err.localizedMessage ?: "No se pudo iniciar el micrófono."
    }
  }

  val permissionLauncher = rememberLauncherForActivityResult(
    contract = ActivityResultContracts.RequestPermission(),
  ) { granted ->
    if (granted) startRec() else localError = "Permiso de micrófono denegado. Puedes escribir tu comida abajo."
  }

  fun toggleRec() {
    if (isRecording) {
      isRecording = false
      val bytes = recorder.stopAndGetWav()
      if (bytes.isEmpty()) {
        localError = "No se detectó audio. Mantén la grabación al menos 1 segundo."
      } else {
        onAnalyzeAudio(bytes, selectedSlot)
      }
    } else {
      val hasPerm = ContextCompat.checkSelfPermission(
        context,
        Manifest.permission.RECORD_AUDIO,
      ) == PackageManager.PERMISSION_GRANTED
      if (hasPerm) startRec() else permissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
    }
  }

  ModalBottomSheet(
    onDismissRequest = {
      recorder.cancel()
      onDismiss()
    },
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
      Text("Dictar o describir comida (IA)", style = MaterialTheme.typography.headlineMedium, color = colors.textPrimary)
      Text(
        "Audio procesado en memoria (no se guarda). Separa todos los alimentos, porciones y busca macros en tu catálogo, Catálogo BO, USDA, OFF e Internet.",
        style = MaterialTheme.typography.bodySmall,
        color = colors.textSecondary,
      )

      localError?.let { SoloBanner(it, colors.statusDanger, colors.statusDangerBg) }

      // Optional slot selector (Auto or explicit)
      Row(
        modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
      ) {
        val options = listOf(null to "Auto") + NutritionLabels.slots
        options.forEach { (key, label) ->
          val selected = selectedSlot == key
          Surface(
            onClick = { selectedSlot = key },
            shape = RadiusSm,
            color = if (selected) colors.nutrition.background else colors.controlBg,
            border = BorderStroke(1.dp, if (selected) colors.nutrition.border else colors.borderSubtle),
          ) {
            Text(label, style = MaterialTheme.typography.labelSmall, color = colors.textPrimary, modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp))
          }
        }
      }

      // Mic recording card
      Surface(
        shape = RadiusMd,
        color = if (isRecording) colors.statusDangerBg else colors.controlBg,
        border = BorderStroke(1.dp, if (isRecording) colors.statusDanger else colors.borderSubtle),
        modifier = Modifier.fillMaxWidth(),
      ) {
        Row(
          modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 12.dp),
          verticalAlignment = Alignment.CenterVertically,
          horizontalArrangement = Arrangement.SpaceBetween,
        ) {
          Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            modifier = Modifier.weight(1f),
          ) {
            Box(
              modifier = Modifier
                .size(10.dp)
                .clip(CircleShape)
                .background(if (isRecording) colors.statusDanger else colors.textMuted),
            )
            Column {
              Text(
                text = if (isRecording) "Grabando en memoria..." else "Dictar comida completa",
                style = MaterialTheme.typography.labelLarge,
                color = if (isRecording) colors.statusDanger else colors.textPrimary,
              )
              Text(
                text = if (isRecording) {
                  String.format(Locale.US, "%02d:%02d / 01:00", recordingSeconds / 60, recordingSeconds % 60)
                } else {
                  "Ej. 2 marraquetas con queso y café"
                },
                fontFamily = if (isRecording) FontFamily.Monospace else FontFamily.Default,
                style = MaterialTheme.typography.labelSmall,
                color = colors.textSecondary,
              )
            }
          }
          SoloAccentButton(
            text = if (isRecording) "Detener" else "Grabar",
            tone = if (isRecording) CategoryTone.FITNESS else CategoryTone.NUTRITION,
            icon = if (isRecording) Icons.Outlined.Stop else Icons.Outlined.Mic,
            enabled = !analyzing,
            onClick = { toggleRec() },
          )
        }
      }

      // Text fallback
      SoloTextField(
        value = textInput,
        onValueChange = { textInput = it },
        label = "O escribe toda tu comida",
        placeholder = "Ej. 2 panes marraqueta con queso criollo, 2 huevos revueltos y una taza de café con leche",
        singleLine = false,
        minLines = 3,
        enabled = !isRecording && !analyzing,
      )
      SoloPrimaryButton(
        text = "Analizar comida",
        loading = analyzing,
        enabled = !isRecording && textInput.trim().length >= 2,
        onClick = { onAnalyzeText(textInput.trim(), selectedSlot) },
        modifier = Modifier.fillMaxWidth(),
      )
    }
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun MealAiDraftSheet(
  draft: MealPhotoDraft,
  initialSlot: String,
  entryMode: String,
  saving: Boolean,
  onDismiss: () -> Unit,
  onSave: (draft: MealPhotoDraft, slot: String, entryMode: String, saveNewFoods: Boolean) -> Unit,
) {
  val colors = SoloDevTheme.colors
  var slot by remember(draft) { mutableStateOf(draft.slot ?: initialSlot) }
  var label by remember(draft) { mutableStateOf(draft.mealLabel) }
  var items by remember(draft) { mutableStateOf(draft.items) }
  var isClean by remember(draft) { mutableStateOf(draft.isCleanMeal) }
  var oneThird by remember(draft) { mutableStateOf(draft.ruleOneThirdOk) }
  var saveNewFoods by remember(draft) { mutableStateOf(false) }

  val totals = recalculateMealDraftTotals(items)
  val totalGrams = items.sumOf { it.estGrams.coerceAtLeast(0.0) }.roundToInt()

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
        .verticalScroll(rememberScrollState())
        .navigationBarsPadding()
        .padding(horizontal = 20.dp)
        .padding(bottom = 24.dp),
      verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
      Text(
        text = if (entryMode == "photo_vision") "Preliminar desde foto IA" else "Preliminar de comida IA",
        style = MaterialTheme.typography.headlineMedium,
        color = colors.textPrimary,
      )

      if (draft.transcript.isNotBlank()) {
        Surface(
          shape = RadiusSm,
          color = colors.controlBg,
          border = BorderStroke(1.dp, colors.borderSubtle),
          modifier = Modifier.fillMaxWidth(),
        ) {
          Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text("Interpretado de:", style = MaterialTheme.typography.labelSmall, color = colors.textMuted)
            Text("\"${draft.transcript}\"", style = MaterialTheme.typography.bodySmall, color = colors.textSecondary)
          }
        }
      }

      // Live Totals & sources
      Surface(
        shape = RadiusSm,
        color = colors.nutrition.background,
        border = BorderStroke(1.dp, colors.nutrition.border),
        modifier = Modifier.fillMaxWidth(),
      ) {
        Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
          Text(
            "${totals.kcal.roundToInt()} kcal · P ${totals.proteinG.roundToInt()}g · C ${totals.carbsG.roundToInt()}g · G ${totals.fatG.roundToInt()}g · $totalGrams g",
            fontFamily = FontFamily.Monospace,
            fontWeight = FontWeight.SemiBold,
            fontSize = 12.sp,
            color = colors.textPrimary,
          )
          if (draft.sourcesUsed.isNotEmpty()) {
            Text(
              "Fuentes: " + draft.sourcesUsed.joinToString(" · ") { mealSourceBadge(it) },
              style = MaterialTheme.typography.labelSmall,
              color = colors.textSecondary,
            )
          }
        }
      }

      SoloTextField(value = label, onValueChange = { label = it }, label = "Nombre de la comida")

      Row(modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        NutritionLabels.slots.forEach { (key, text) ->
          val selected = slot == key
          Surface(
            onClick = { slot = key },
            shape = RadiusSm,
            color = if (selected) colors.nutrition.background else colors.controlBg,
            border = BorderStroke(1.dp, if (selected) colors.nutrition.border else colors.borderSubtle),
          ) {
            Text(text, style = MaterialTheme.typography.labelSmall, color = colors.textPrimary, modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp))
          }
        }
      }

      Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
      ) {
        Text("Alimentos (${items.size})", style = MaterialTheme.typography.titleSmall, color = colors.textPrimary)
        Surface(
          onClick = {
            items = items + MealPhotoItem(
              name = "Nuevo alimento",
              estGrams = 100.0,
              quantity = 1.0,
              unit = "porción",
              per100g = MealItemPer100g(),
              gramsPerUnit = 100.0,
              source = "ai_estimate",
              sourceLabel = "Manual",
              isClean = isClean,
            )
          },
          shape = RadiusSm,
          color = colors.controlBg,
          border = BorderStroke(1.dp, colors.borderSubtle),
        ) {
          Row(
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp),
          ) {
            Icon(Icons.Outlined.Add, contentDescription = null, tint = colors.nutrition.icon, modifier = Modifier.size(14.dp))
            Text("Agregar alimento", style = MaterialTheme.typography.labelSmall, color = colors.textPrimary)
          }
        }
      }

      items.forEachIndexed { idx, item ->
        SoloCard(contentPadding = PaddingValues(10.dp)) {
          Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
          ) {
            SoloTextField(
              value = item.name,
              onValueChange = { newName ->
                items = items.mapIndexed { i, it -> if (i == idx) it.copy(name = newName) else it }
              },
              label = "Alimento",
              modifier = Modifier.weight(1f),
            )
            IconButton(
              onClick = { items = items.filterIndexed { i, _ -> i != idx } },
              modifier = Modifier.size(34.dp),
            ) {
              Icon(Icons.Outlined.DeleteOutline, contentDescription = "Quitar", tint = colors.statusDanger, modifier = Modifier.size(18.dp))
            }
          }
          Spacer(modifier = Modifier.height(6.dp))
          Text(
            text = item.sourceLabel.ifBlank { mealSourceBadge(item.source) },
            style = MaterialTheme.typography.labelSmall,
            color = colors.nutrition.icon,
          )
          Spacer(modifier = Modifier.height(6.dp))
          Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            SoloTextField(
              value = if (item.quantity % 1.0 == 0.0) item.quantity.toInt().toString() else item.quantity.toString(),
              onValueChange = { raw ->
                val q = raw.replace(",", ".").toDoubleOrNull() ?: return@SoloTextField
                items = items.mapIndexed { i, it -> if (i == idx) rescaleItemByQuantity(it, q) else it }
              },
              label = "Cant.",
              keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
              modifier = Modifier.weight(1f),
            )
            SoloTextField(
              value = item.unit,
              onValueChange = { raw ->
                items = items.mapIndexed { i, it -> if (i == idx) it.copy(unit = raw) else it }
              },
              label = "Unidad",
              modifier = Modifier.weight(1.2f),
            )
            SoloTextField(
              value = item.estGrams.roundToInt().toString(),
              onValueChange = { raw ->
                val g = raw.replace(",", ".").toDoubleOrNull() ?: return@SoloTextField
                items = items.mapIndexed { i, it -> if (i == idx) rescaleItemByGrams(it, g) else it }
              },
              label = "Gramos",
              keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
              modifier = Modifier.weight(1f),
            )
          }
          Spacer(modifier = Modifier.height(6.dp))
          Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            SoloTextField(
              value = item.kcal.roundToInt().toString(),
              onValueChange = { raw ->
                val v = raw.replace(",", ".").toDoubleOrNull() ?: 0.0
                items = items.mapIndexed { i, it -> if (i == idx) it.copy(kcal = v) else it }
              },
              label = "kcal",
              keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
              modifier = Modifier.weight(1f),
            )
            SoloTextField(
              value = item.proteinG.roundToInt().toString(),
              onValueChange = { raw ->
                val v = raw.replace(",", ".").toDoubleOrNull() ?: 0.0
                items = items.mapIndexed { i, it -> if (i == idx) it.copy(proteinG = v) else it }
              },
              label = "Prot",
              keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
              modifier = Modifier.weight(1f),
            )
            SoloTextField(
              value = item.carbsG.roundToInt().toString(),
              onValueChange = { raw ->
                val v = raw.replace(",", ".").toDoubleOrNull() ?: 0.0
                items = items.mapIndexed { i, it -> if (i == idx) it.copy(carbsG = v) else it }
              },
              label = "Carb",
              keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
              modifier = Modifier.weight(1f),
            )
            SoloTextField(
              value = item.fatG.roundToInt().toString(),
              onValueChange = { raw ->
                val v = raw.replace(",", ".").toDoubleOrNull() ?: 0.0
                items = items.mapIndexed { i, it -> if (i == idx) it.copy(fatG = v) else it }
              },
              label = "Grasa",
              keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
              modifier = Modifier.weight(1f),
            )
          }
        }
      }

      Row(verticalAlignment = Alignment.CenterVertically) {
        Checkbox(checked = isClean, onCheckedChange = { isClean = it })
        Text("Comida limpia", style = MaterialTheme.typography.bodySmall, color = colors.textPrimary)
        Spacer(modifier = Modifier.width(12.dp))
        Checkbox(checked = oneThird, onCheckedChange = { oneThird = it })
        Text("Regla 1/3", style = MaterialTheme.typography.bodySmall, color = colors.textPrimary)
      }
      Row(verticalAlignment = Alignment.CenterVertically) {
        Checkbox(checked = saveNewFoods, onCheckedChange = { saveNewFoods = it })
        Text("Guardar alimentos nuevos en mi catálogo", style = MaterialTheme.typography.bodySmall, color = colors.textSecondary)
      }

      SoloPrimaryButton(
        text = "Guardar comida",
        loading = saving,
        enabled = items.isNotEmpty(),
        onClick = {
          onSave(
            draft.copy(
              mealLabel = label,
              slot = slot,
              items = items,
              totalKcal = totals.kcal,
              totalProteinG = totals.proteinG,
              totalCarbsG = totals.carbsG,
              totalFatG = totals.fatG,
              isCleanMeal = isClean,
              ruleOneThirdOk = oneThird,
            ),
            slot,
            entryMode,
            saveNewFoods,
          )
        },
        modifier = Modifier.fillMaxWidth(),
      )
    }
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ManualMealSheet(
  initialLabel: String = "",
  saving: Boolean,
  onDismiss: () -> Unit,
  onSave: (slot: String, label: String, kcal: Double, p: Double, c: Double, f: Double, clean: Boolean, oneThird: Boolean) -> Unit,
) {
  val colors = SoloDevTheme.colors
  var slot by remember { mutableStateOf("lunch") }
  var label by remember(initialLabel) { mutableStateOf(initialLabel) }
  var kcalStr by remember { mutableStateOf("500") }
  var pStr by remember { mutableStateOf("35") }
  var cStr by remember { mutableStateOf("50") }
  var fStr by remember { mutableStateOf("15") }
  var isClean by remember { mutableStateOf(true) }
  var oneThird by remember { mutableStateOf(true) }

  ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = colors.surface1, contentColor = colors.textPrimary) {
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
      Text("Comida manual rápida", style = MaterialTheme.typography.headlineMedium, color = colors.textPrimary)
      SoloTextField(value = label, onValueChange = { label = it }, label = "Descripción", placeholder = "Ej. Bowl de pollo y quinua")
      Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        SoloTextField(kcalStr, { kcalStr = it }, "kcal", keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.weight(1f))
        SoloTextField(pStr, { pStr = it }, "Prot", keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.weight(1f))
        SoloTextField(cStr, { cStr = it }, "Carb", keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.weight(1f))
        SoloTextField(fStr, { fStr = it }, "Grasa", keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.weight(1f))
      }
      Row(modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        NutritionLabels.slots.forEach { (key, text) ->
          val selected = slot == key
          Surface(
            onClick = { slot = key },
            shape = RadiusSm,
            color = if (selected) colors.nutrition.background else colors.controlBg,
            border = BorderStroke(1.dp, if (selected) colors.nutrition.border else colors.borderSubtle),
          ) {
            Text(text, style = MaterialTheme.typography.labelSmall, color = colors.textPrimary, modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp))
          }
        }
      }
      Row(verticalAlignment = Alignment.CenterVertically) {
        Checkbox(checked = isClean, onCheckedChange = { isClean = it })
        Text("Comida limpia", style = MaterialTheme.typography.bodySmall, color = colors.textPrimary)
        Spacer(modifier = Modifier.width(12.dp))
        Checkbox(checked = oneThird, onCheckedChange = { oneThird = it })
        Text("Regla 1/3", style = MaterialTheme.typography.bodySmall, color = colors.textPrimary)
      }
      SoloPrimaryButton(
        text = "Registrar comida",
        loading = saving,
        onClick = {
          onSave(
            slot,
            label,
            kcalStr.toDoubleOrNull() ?: 0.0,
            pStr.toDoubleOrNull() ?: 0.0,
            cStr.toDoubleOrNull() ?: 0.0,
            fStr.toDoubleOrNull() ?: 0.0,
            isClean,
            oneThird,
          )
        },
        modifier = Modifier.fillMaxWidth(),
      )
    }
  }
}
