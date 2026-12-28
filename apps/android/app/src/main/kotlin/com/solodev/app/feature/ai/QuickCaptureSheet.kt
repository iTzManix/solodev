package com.solodev.app.feature.ai

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.Mic
import androidx.compose.material.icons.outlined.Stop
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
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
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.solodev.app.core.design.CategoryTone
import com.solodev.app.core.design.RadiusMd
import com.solodev.app.core.design.RadiusSm
import com.solodev.app.core.design.SoloAccentButton
import com.solodev.app.core.design.SoloBanner
import com.solodev.app.core.design.SoloDatePickerField
import com.solodev.app.core.design.SoloDevTheme
import com.solodev.app.core.design.SoloPrimaryButton
import com.solodev.app.core.design.SoloTextField
import com.solodev.app.core.design.SoloTimePickerField
import com.solodev.app.core.network.ApiResult
import com.solodev.app.core.time.LaPazTime
import com.solodev.app.feature.nutrition.MealItemPer100g
import com.solodev.app.feature.nutrition.MealPhotoItem
import com.solodev.app.feature.nutrition.mealSourceBadge
import com.solodev.app.feature.nutrition.recalculateMealDraftTotals
import com.solodev.app.feature.nutrition.rescaleItemByGrams
import com.solodev.app.feature.nutrition.rescaleItemByQuantity
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.Locale
import kotlin.math.roundToInt

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun QuickCaptureSheet(
  repository: QuickCaptureRepository,
  onDismiss: () -> Unit,
  onSaved: (draft: QuickCaptureDraft, message: String) -> Unit,
) {
  val colors = SoloDevTheme.colors
  val context = LocalContext.current
  val scope = rememberCoroutineScope()
  val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
  val recorder = remember { InMemoryWavRecorder() }

  var inputText by remember { mutableStateOf("") }
  var analyzing by remember { mutableStateOf(false) }
  var saving by remember { mutableStateOf(false) }
  var isRecording by remember { mutableStateOf(false) }
  var recordingSeconds by remember { mutableIntStateOf(0) }
  var errorMessage by remember { mutableStateOf<String?>(null) }
  var parsedResult by remember { mutableStateOf<QuickCaptureParsed?>(null) }
  var editableDraft by remember { mutableStateOf<QuickCaptureDraft?>(null) }

  DisposableEffect(Unit) {
    onDispose {
      recorder.cancel()
    }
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

  fun analyzeAudioBytes(wavBytes: ByteArray) {
    if (wavBytes.isEmpty()) {
      errorMessage = "No se detectó audio. Intenta grabar al menos 1 segundo."
      return
    }
    scope.launch {
      analyzing = true
      errorMessage = null
      val res = repository.parseAudio(wavBytes, LaPazTime.todayLocalDate())
      // Discard transient audio bytes immediately
      wavBytes.fill(0)
      analyzing = false
      when (res) {
        is ApiResult.Success -> {
          parsedResult = res.data
          editableDraft = res.data.draft
        }
        is ApiResult.Error -> errorMessage = res.message
      }
    }
  }

  fun startRecordingNow() {
    errorMessage = null
    val result = recorder.start(
      onAutoStopped = { wavBytes ->
        scope.launch {
          isRecording = false
          analyzeAudioBytes(wavBytes)
        }
      },
    )
    result.onSuccess {
      isRecording = true
      recordingSeconds = 0
    }.onFailure { err ->
      errorMessage = err.localizedMessage ?: "No se pudo iniciar el micrófono."
    }
  }

  val audioPermissionLauncher = rememberLauncherForActivityResult(
    contract = ActivityResultContracts.RequestPermission(),
  ) { granted ->
    if (granted) {
      startRecordingNow()
    } else {
      errorMessage = "Permiso de micrófono denegado. Puedes escribir tu captura rápida."
    }
  }

  fun toggleRecording() {
    if (isRecording) {
      isRecording = false
      val wavBytes = recorder.stopAndGetWav()
      analyzeAudioBytes(wavBytes)
    } else {
      val hasPermission = ContextCompat.checkSelfPermission(
        context,
        Manifest.permission.RECORD_AUDIO,
      ) == PackageManager.PERMISSION_GRANTED
      if (hasPermission) {
        startRecordingNow()
      } else {
        audioPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
      }
    }
  }

  fun analyzeText() {
    val clean = inputText.trim()
    if (clean.length < 2) {
      errorMessage = "Escribe al menos 2 caracteres."
      return
    }
    scope.launch {
      analyzing = true
      errorMessage = null
      when (val res = repository.parseText(clean, LaPazTime.todayLocalDate())) {
        is ApiResult.Success -> {
          parsedResult = res.data
          editableDraft = res.data.draft
        }
        is ApiResult.Error -> errorMessage = res.message
      }
      analyzing = false
    }
  }

  ModalBottomSheet(
    onDismissRequest = {
      recorder.cancel()
      onDismiss()
    },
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
      verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
      Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
      ) {
        Box(
          modifier = Modifier
            .size(34.dp)
            .clip(RadiusSm)
            .background(colors.routine.background)
            .border(1.dp, colors.routine.border, RadiusSm),
          contentAlignment = Alignment.Center,
        ) {
          Icon(
            imageVector = Icons.Outlined.AutoAwesome,
            contentDescription = null,
            tint = colors.routine.icon,
            modifier = Modifier.size(18.dp),
          )
        }
        Column {
          Text(
            text = "Captura rápida IA",
            style = MaterialTheme.typography.headlineMedium,
            color = colors.textPrimary,
          )
          Text(
            text = "Audio en memoria (máx. 60 s) o texto. No se guarda audio.",
            style = MaterialTheme.typography.labelSmall,
            color = colors.textMuted,
          )
        }
      }

      if (!errorMessage.isNullOrBlank()) {
        SoloBanner(
          message = errorMessage!!,
          color = colors.statusDanger,
          background = colors.statusDangerBg,
        )
      }

      val draft = editableDraft
      val parsed = parsedResult
      if (draft == null || parsed == null) {
        // Input mode
        SoloTextField(
          value = inputText,
          onValueChange = { inputText = it },
          label = "¿Qué quieres registrar?",
          placeholder = "Ej: Gasté 45 bs en almuerzo / Leer 20 min a las 21:00",
          singleLine = false,
          minLines = 3,
          enabled = !analyzing && !isRecording,
          keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
          keyboardActions = KeyboardActions(onSearch = { analyzeText() }),
        )

        // Mic recording panel
        Surface(
          shape = RadiusMd,
          color = if (isRecording) colors.statusDangerBg else colors.controlBg,
          border = BorderStroke(
            1.dp,
            if (isRecording) colors.statusDanger.copy(alpha = 0.6f) else colors.controlBorder,
          ),
          modifier = Modifier.fillMaxWidth(),
        ) {
          Row(
            modifier = Modifier
              .fillMaxWidth()
              .padding(horizontal = 14.dp, vertical = 12.dp),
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
                  text = if (isRecording) "Grabando en memoria..." else "Dictar por voz",
                  style = MaterialTheme.typography.labelLarge,
                  color = if (isRecording) colors.statusDanger else colors.textPrimary,
                )
                Text(
                  text = if (isRecording) {
                    String.format(Locale.US, "%02d:%02d / 01:00", recordingSeconds / 60, recordingSeconds % 60)
                  } else {
                    "Gasto, comida, tarea, bloque o nota"
                  },
                  fontFamily = if (isRecording) FontFamily.Monospace else FontFamily.Default,
                  style = MaterialTheme.typography.labelSmall,
                  color = colors.textSecondary,
                )
              }
            }
            SoloAccentButton(
              text = if (isRecording) "Detener" else "Grabar",
              tone = if (isRecording) CategoryTone.FITNESS else CategoryTone.ROUTINE,
              icon = if (isRecording) Icons.Outlined.Stop else Icons.Outlined.Mic,
              enabled = !analyzing,
              onClick = { toggleRecording() },
            )
          }
        }

        if (analyzing) {
          Row(
            modifier = Modifier
              .fillMaxWidth()
              .padding(vertical = 8.dp),
            horizontalArrangement = Arrangement.Center,
            verticalAlignment = Alignment.CenterVertically,
          ) {
            CircularProgressIndicator(
              modifier = Modifier.size(18.dp),
              strokeWidth = 2.dp,
              color = colors.routine.icon,
            )
            Spacer(modifier = Modifier.width(10.dp))
            Text(
              text = "Interpretando con Gemini...",
              style = MaterialTheme.typography.bodyMedium,
              color = colors.textSecondary,
            )
          }
        }

        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
          SoloAccentButton(
            text = "Cancelar",
            tone = CategoryTone.ZINC,
            onClick = {
              recorder.cancel()
              onDismiss()
            },
            modifier = Modifier.weight(1f),
          )
          SoloPrimaryButton(
            text = "Analizar texto",
            loading = analyzing,
            enabled = !isRecording && inputText.trim().length >= 2,
            onClick = { analyzeText() },
            modifier = Modifier.weight(1.4f),
          )
        }
      } else {
        // Confirmation / edit mode
        val confidenceLabel = when (parsed.confidence) {
          "high" -> "Alta"
          "low" -> "Baja"
          else -> "Media"
        }
        Surface(
          shape = RadiusSm,
          color = colors.controlBg,
          border = BorderStroke(1.dp, colors.borderSubtle),
          modifier = Modifier.fillMaxWidth(),
        ) {
          Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Row(
              modifier = Modifier.fillMaxWidth(),
              horizontalArrangement = Arrangement.SpaceBetween,
              verticalAlignment = Alignment.CenterVertically,
            ) {
              Text(
                text = "Detectado: ${draft.kindLabel}",
                style = MaterialTheme.typography.labelLarge,
                color = colors.routine.icon,
                fontWeight = FontWeight.SemiBold,
              )
              Text(
                text = "Confianza: $confidenceLabel",
                style = MaterialTheme.typography.labelSmall,
                color = colors.textMuted,
              )
            }
            if (parsed.transcript.isNotBlank()) {
              Text(
                text = "\"${parsed.transcript}\"",
                style = MaterialTheme.typography.bodyMedium,
                color = colors.textSecondary,
              )
            }
          }
        }

        DraftEditorForm(
          draft = draft,
          onDraftChange = { editableDraft = it },
        )

        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
          SoloAccentButton(
            text = "Volver",
            tone = CategoryTone.ZINC,
            enabled = !saving,
            onClick = {
              parsedResult = null
              editableDraft = null
              errorMessage = null
            },
            modifier = Modifier.weight(1f),
          )
          SoloPrimaryButton(
            text = "Guardar",
            icon = Icons.Outlined.Check,
            loading = saving,
            onClick = {
              val toCommit = editableDraft ?: return@SoloPrimaryButton
              scope.launch {
                saving = true
                errorMessage = null
                when (val res = repository.commitDraft(toCommit)) {
                  is ApiResult.Success -> {
                    saving = false
                    onSaved(toCommit, res.data)
                  }
                  is ApiResult.Error -> {
                    saving = false
                    errorMessage = res.message
                  }
                }
              }
            },
            modifier = Modifier.weight(1.4f),
          )
        }
      }
    }
  }
}

@Composable
private fun DraftEditorForm(
  draft: QuickCaptureDraft,
  onDraftChange: (QuickCaptureDraft) -> Unit,
) {
  val colors = SoloDevTheme.colors
  when (draft) {
    is QuickCaptureDraft.Transaction -> {
      var amountText by remember(draft.amount, draft.description) {
        mutableStateOf(
          if (draft.amount > 0.0) {
            if (draft.amount % 1.0 == 0.0) draft.amount.toInt().toString()
            else String.format(Locale.US, "%.2f", draft.amount)
          } else "",
        )
      }
      Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        ChipSelectorRow(
          options = listOf("expense" to "Gasto", "income" to "Ingreso", "transfer" to "Transf."),
          selected = draft.txKind,
          tone = CategoryTone.MONEY,
          onSelect = { onDraftChange(draft.copy(txKind = it)) },
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
          SoloTextField(
            value = amountText,
            onValueChange = { raw ->
              amountText = raw
              val parsed = raw.replace(",", ".").toDoubleOrNull() ?: 0.0
              onDraftChange(draft.copy(amount = parsed))
            },
            label = "Monto",
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
            modifier = Modifier.weight(1.3f),
          )
          Column(modifier = Modifier.weight(1f)) {
            Text("Moneda", style = MaterialTheme.typography.labelMedium, color = colors.textSecondary)
            Spacer(modifier = Modifier.height(6.dp))
            ChipSelectorRow(
              options = listOf("BOB" to "BOB", "USD" to "USD"),
              selected = draft.currency,
              tone = CategoryTone.MONEY,
              onSelect = { onDraftChange(draft.copy(currency = it)) },
            )
          }
        }
        SoloTextField(
          value = draft.description,
          onValueChange = { onDraftChange(draft.copy(description = it)) },
          label = "Descripción",
        )
        SoloTextField(
          value = draft.merchant,
          onValueChange = { onDraftChange(draft.copy(merchant = it)) },
          label = "Comercio (opcional)",
        )
        SoloDatePickerField(
          value = draft.localDate,
          onValueChange = { onDraftChange(draft.copy(localDate = it)) },
          label = "Fecha",
          tone = CategoryTone.MONEY,
        )
      }
    }

    is QuickCaptureDraft.Meal -> {
      val totals = if (draft.items.isNotEmpty()) recalculateMealDraftTotals(draft.items) else null
      Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        ChipSelectorRow(
          options = listOf(
            "breakfast" to "Desayuno",
            "lunch" to "Almuerzo",
            "dinner" to "Cena",
            "snack" to "Snack",
          ),
          selected = draft.slot,
          tone = CategoryTone.NUTRITION,
          onSelect = { onDraftChange(draft.copy(slot = it)) },
        )
        SoloTextField(
          value = draft.label,
          onValueChange = { onDraftChange(draft.copy(label = it)) },
          label = "Comida",
        )
        if (totals != null) {
          Surface(
            shape = RadiusSm,
            color = colors.nutrition.background,
            border = BorderStroke(1.dp, colors.nutrition.border),
            modifier = Modifier.fillMaxWidth(),
          ) {
            Text(
              text = "${totals.kcal.roundToInt()} kcal · P ${totals.proteinG.roundToInt()}g · C ${totals.carbsG.roundToInt()}g · G ${totals.fatG.roundToInt()}g",
              fontFamily = FontFamily.Monospace,
              fontSize = 12.sp,
              color = colors.textPrimary,
              modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
            )
          }
          Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
          ) {
            Text(
              text = "Alimentos detectados (${draft.items.size})",
              style = MaterialTheme.typography.labelLarge,
              color = colors.textSecondary,
            )
            Surface(
              onClick = {
                val added = draft.items + MealPhotoItem(
                  name = "Nuevo alimento",
                  estGrams = 100.0,
                  quantity = 1.0,
                  unit = "porción",
                  per100g = MealItemPer100g(),
                  gramsPerUnit = 100.0,
                  source = "ai_estimate",
                  sourceLabel = "Manual",
                )
                val t = recalculateMealDraftTotals(added)
                onDraftChange(
                  draft.copy(
                    items = added,
                    kcal = t.kcal,
                    proteinG = t.proteinG,
                    carbsG = t.carbsG,
                    fatG = t.fatG,
                  ),
                )
              },
              shape = RadiusSm,
              color = colors.controlBg,
              border = BorderStroke(1.dp, colors.borderSubtle),
            ) {
              Row(
                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp),
              ) {
                Icon(Icons.Outlined.Add, contentDescription = null, tint = colors.nutrition.icon, modifier = Modifier.size(14.dp))
                Text("Agregar", style = MaterialTheme.typography.labelSmall, color = colors.textPrimary)
              }
            }
          }
          draft.items.forEachIndexed { idx, item ->
            Surface(
              shape = RadiusSm,
              color = colors.controlBg,
              border = BorderStroke(1.dp, colors.borderSubtle),
              modifier = Modifier.fillMaxWidth(),
            ) {
              Column(
                modifier = Modifier.padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
              ) {
                Row(
                  verticalAlignment = Alignment.CenterVertically,
                  horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                  SoloTextField(
                    value = item.name,
                    onValueChange = { newName ->
                      val updated = draft.items.mapIndexed { i, it ->
                        if (i == idx) it.copy(name = newName) else it
                      }
                      onDraftChange(draft.copy(items = updated))
                    },
                    label = "Alimento",
                    modifier = Modifier.weight(1f),
                  )
                  IconButton(
                    onClick = {
                      val updated = draft.items.filterIndexed { i, _ -> i != idx }
                      val t = recalculateMealDraftTotals(updated)
                      onDraftChange(
                        draft.copy(
                          items = updated,
                          kcal = t.kcal,
                          proteinG = t.proteinG,
                          carbsG = t.carbsG,
                          fatG = t.fatG,
                        ),
                      )
                    },
                    modifier = Modifier.size(32.dp),
                  ) {
                    Icon(Icons.Outlined.DeleteOutline, contentDescription = "Quitar", tint = colors.statusDanger, modifier = Modifier.size(16.dp))
                  }
                }
                Text(
                  text = "${item.sourceLabel.ifBlank { mealSourceBadge(item.source) }} · ${item.kcal.roundToInt()} kcal · P${item.proteinG.roundToInt()} C${item.carbsG.roundToInt()} G${item.fatG.roundToInt()}",
                  fontFamily = FontFamily.Monospace,
                  fontSize = 11.sp,
                  color = colors.textMuted,
                )
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                  SoloTextField(
                    value = if (item.quantity % 1.0 == 0.0) item.quantity.toInt().toString() else item.quantity.toString(),
                    onValueChange = { raw ->
                      val q = raw.replace(",", ".").toDoubleOrNull() ?: return@SoloTextField
                      val updated = draft.items.mapIndexed { i, it ->
                        if (i == idx) rescaleItemByQuantity(it, q) else it
                      }
                      val t = recalculateMealDraftTotals(updated)
                      onDraftChange(draft.copy(items = updated, kcal = t.kcal, proteinG = t.proteinG, carbsG = t.carbsG, fatG = t.fatG))
                    },
                    label = item.unit.ifBlank { "Cant." },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    modifier = Modifier.weight(1f),
                  )
                  SoloTextField(
                    value = item.estGrams.roundToInt().toString(),
                    onValueChange = { raw ->
                      val g = raw.replace(",", ".").toDoubleOrNull() ?: return@SoloTextField
                      val updated = draft.items.mapIndexed { i, it ->
                        if (i == idx) rescaleItemByGrams(it, g) else it
                      }
                      val t = recalculateMealDraftTotals(updated)
                      onDraftChange(draft.copy(items = updated, kcal = t.kcal, proteinG = t.proteinG, carbsG = t.carbsG, fatG = t.fatG))
                    },
                    label = "g",
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    modifier = Modifier.weight(1f),
                  )
                }
              }
            }
          }
        } else {
          var kcalText by remember(draft.label) { mutableStateOf(draft.kcal?.toInt()?.toString().orEmpty()) }
          var proteinText by remember(draft.label) { mutableStateOf(draft.proteinG?.toInt()?.toString().orEmpty()) }
          Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            SoloTextField(
              value = kcalText,
              onValueChange = { raw ->
                kcalText = raw
                onDraftChange(draft.copy(kcal = raw.replace(",", ".").toDoubleOrNull()))
              },
              label = "kcal",
              keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
              modifier = Modifier.weight(1f),
            )
            SoloTextField(
              value = proteinText,
              onValueChange = { raw ->
                proteinText = raw
                onDraftChange(draft.copy(proteinG = raw.replace(",", ".").toDoubleOrNull()))
              },
              label = "Proteína (g)",
              keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
              modifier = Modifier.weight(1f),
            )
          }
        }
        Row(verticalAlignment = Alignment.CenterVertically) {
          Checkbox(
            checked = draft.isCleanMeal,
            onCheckedChange = { onDraftChange(draft.copy(isCleanMeal = it)) },
            colors = CheckboxDefaults.colors(checkedColor = colors.nutrition.icon),
          )
          Text("Comida limpia", style = MaterialTheme.typography.bodyMedium, color = colors.textPrimary)
        }
        SoloDatePickerField(
          value = draft.localDate,
          onValueChange = { onDraftChange(draft.copy(localDate = it)) },
          label = "Fecha",
          tone = CategoryTone.NUTRITION,
        )
      }
    }

    is QuickCaptureDraft.Task -> {
      Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        SoloTextField(
          value = draft.title,
          onValueChange = { onDraftChange(draft.copy(title = it)) },
          label = "Título de la tarea",
        )
        ChipSelectorRow(
          options = listOf("1" to "P1 Alta", "2" to "P2 Media", "3" to "P3 Baja", "4" to "P4"),
          selected = draft.priority.toString(),
          tone = CategoryTone.STUDY,
          onSelect = { onDraftChange(draft.copy(priority = it.toIntOrNull() ?: 2)) },
        )
        SoloDatePickerField(
          value = draft.plannedDate.orEmpty(),
          onValueChange = { onDraftChange(draft.copy(plannedDate = it.ifBlank { null })) },
          label = "Fecha planificada",
          allowClear = true,
          tone = CategoryTone.STUDY,
        )
        SoloTextField(
          value = draft.notes,
          onValueChange = { onDraftChange(draft.copy(notes = it)) },
          label = "Notas (opcional)",
          singleLine = false,
          minLines = 2,
        )
      }
    }

    is QuickCaptureDraft.ScheduleBlock -> {
      Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        SoloTextField(
          value = draft.title,
          onValueChange = { onDraftChange(draft.copy(title = it)) },
          label = "Título del bloque",
        )
        SoloDatePickerField(
          value = draft.localDate,
          onValueChange = { onDraftChange(draft.copy(localDate = it)) },
          label = "Fecha",
          tone = CategoryTone.DEEP_WORK,
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
          SoloTimePickerField(
            value = draft.startTime,
            onValueChange = { onDraftChange(draft.copy(startTime = it)) },
            label = "Inicio",
            tone = CategoryTone.DEEP_WORK,
            modifier = Modifier.weight(1f),
          )
          SoloTimePickerField(
            value = draft.endTime,
            onValueChange = { onDraftChange(draft.copy(endTime = it)) },
            label = "Fin",
            tone = CategoryTone.DEEP_WORK,
            modifier = Modifier.weight(1f),
          )
        }
        SoloTextField(
          value = draft.location,
          onValueChange = { onDraftChange(draft.copy(location = it)) },
          label = "Lugar (opcional)",
        )
      }
    }

    is QuickCaptureDraft.JournalNote -> {
      Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        SoloTextField(
          value = draft.title,
          onValueChange = { onDraftChange(draft.copy(title = it)) },
          label = "Título",
        )
        SoloTextField(
          value = draft.contentMd,
          onValueChange = { onDraftChange(draft.copy(contentMd = it)) },
          label = "Contenido",
          singleLine = false,
          minLines = 3,
        )
        SoloDatePickerField(
          value = draft.localDate,
          onValueChange = { onDraftChange(draft.copy(localDate = it)) },
          label = "Fecha",
          tone = CategoryTone.STUDY,
        )
      }
    }
  }
}

@Composable
private fun ChipSelectorRow(
  options: List<Pair<String, String>>,
  selected: String,
  tone: CategoryTone,
  onSelect: (String) -> Unit,
) {
  val colors = SoloDevTheme.colors
  val cat = colors.category(tone)
  Row(
    modifier = Modifier
      .fillMaxWidth()
      .horizontalScroll(rememberScrollState()),
    horizontalArrangement = Arrangement.spacedBy(6.dp),
  ) {
    options.forEach { (value, label) ->
      val active = value == selected
      Surface(
        onClick = { onSelect(value) },
        shape = RadiusSm,
        color = if (active) cat.background else colors.controlBg,
        border = BorderStroke(1.dp, if (active) cat.border else colors.controlBorder),
      ) {
        Text(
          text = label,
          fontSize = 12.sp,
          fontWeight = if (active) FontWeight.SemiBold else FontWeight.Normal,
          color = if (active) cat.icon else colors.textSecondary,
          modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp),
        )
      }
    }
  }
}
