package com.solodev.app.feature.nutrition

import android.content.Context
import android.graphics.Bitmap
import android.net.Uri
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.solodev.app.core.network.ApiResult
import com.solodev.app.core.time.LaPazTime
import com.solodev.app.feature.fitness.FitnessTilePipeline
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

data class NutritionUiState(
  val loading: Boolean = false,
  val saving: Boolean = false,
  val error: String? = null,
  val message: String? = null,
  val sessionExpired: Boolean = false,
  val overview: NutritionOverviewPayload? = null,
  // Search & Barcode
  val searching: Boolean = false,
  val searchPerformed: Boolean = false,
  val searchResults: List<NormalizedFoodCandidate> = emptyList(),
  val selectedCandidate: NormalizedFoodCandidate? = null,
  // Transient Meal Photo AI
  val analyzingPhoto: Boolean = false,
  val photoDraft: MealPhotoDraft? = null,
  val photoDraftSlot: String = "lunch",
)

class NutritionViewModel(private val repo: NutritionRepository) : ViewModel() {

  private val _ui = MutableStateFlow(NutritionUiState())
  val ui: StateFlow<NutritionUiState> = _ui.asStateFlow()

  private var loadedOnce = false

  fun ensureLoaded() {
    if (!loadedOnce) load(bootstrap = true)
  }

  fun load(bootstrap: Boolean = false) {
    viewModelScope.launch {
      _ui.update { it.copy(loading = it.overview == null, error = null) }
      if (bootstrap) {
        repo.ensureBootstrap()
      }
      val res = repo.fetchOverview(LaPazTime.todayLocalDate())
      when (res) {
        is ApiResult.Success -> {
          loadedOnce = true
          _ui.update { it.copy(loading = false, overview = res.data) }
        }
        is ApiResult.Error -> {
          _ui.update {
            it.copy(
              loading = false,
              sessionExpired = res.unauthorized,
              error = res.message,
            )
          }
        }
      }
    }
  }

  fun logWater(amountMl: Int) {
    viewModelScope.launch {
      when (val res = repo.logWater(LaPazTime.todayLocalDate(), amountMl)) {
        is ApiResult.Success -> {
          _ui.update { it.copy(message = "+$amountMl ml registrados.") }
          load(bootstrap = false)
        }
        is ApiResult.Error -> _ui.update { it.copy(error = res.message) }
      }
    }
  }

  fun resetWater() {
    viewModelScope.launch {
      when (val res = repo.resetTodayWater(LaPazTime.todayLocalDate())) {
        is ApiResult.Success -> {
          _ui.update { it.copy(message = "Agua de hoy reiniciada.") }
          load(bootstrap = false)
        }
        is ApiResult.Error -> _ui.update { it.copy(error = res.message) }
      }
    }
  }

  fun logQuickTemplate(tpl: QuickMealTemplate) {
    saveMeal(
      slot = tpl.slot,
      entryMode = "quick",
      label = tpl.label,
      kcal = tpl.kcal,
      proteinG = tpl.proteinG,
      carbsG = tpl.carbsG,
      fatG = tpl.fatG,
      isCleanMeal = tpl.isClean,
      ruleOneThirdOk = tpl.ruleOneThirdOk,
    )
  }

  fun saveMeal(
    slot: String,
    entryMode: String,
    label: String,
    kcal: Double,
    proteinG: Double,
    carbsG: Double,
    fatG: Double,
    isCleanMeal: Boolean,
    ruleOneThirdOk: Boolean,
    foodId: String? = null,
    grams: Double? = null,
    notes: String = "",
  ) {
    if (label.isBlank()) {
      _ui.update { it.copy(error = "Escribe un nombre para la comida.") }
      return
    }
    viewModelScope.launch {
      _ui.update { it.copy(saving = true, error = null) }
      val res = repo.saveMealLog(
        localDate = LaPazTime.todayLocalDate(),
        slot = slot,
        entryMode = entryMode,
        label = label,
        kcal = kcal,
        proteinG = proteinG,
        carbsG = carbsG,
        fatG = fatG,
        isCleanMeal = isCleanMeal,
        ruleOneThirdOk = ruleOneThirdOk,
        foodId = foodId,
        grams = grams,
        notes = notes,
      )
      when (res) {
        is ApiResult.Success -> {
          _ui.update {
            it.copy(
              saving = false,
              photoDraft = null,
              selectedCandidate = null,
              message = "Comida registrada.",
            )
          }
          load(bootstrap = false)
        }
        is ApiResult.Error -> _ui.update { it.copy(saving = false, error = res.message) }
      }
    }
  }

  fun deleteMeal(id: String) {
    viewModelScope.launch {
      when (val res = repo.deleteMealLog(id)) {
        is ApiResult.Success -> {
          _ui.update { it.copy(message = "Comida eliminada.") }
          load(bootstrap = false)
        }
        is ApiResult.Error -> _ui.update { it.copy(error = res.message) }
      }
    }
  }

  fun repeatYesterday() {
    viewModelScope.launch {
      _ui.update { it.copy(saving = true, error = null) }
      when (val res = repo.repeatYesterdayMeals(LaPazTime.todayLocalDate())) {
        is ApiResult.Success -> {
          _ui.update { it.copy(saving = false, message = "Se copiaron ${res.data} comidas de ayer.") }
          load(bootstrap = false)
        }
        is ApiResult.Error -> _ui.update { it.copy(saving = false, error = res.message) }
      }
    }
  }

  fun updateSearchPreview(query: String) {
    val clean = query.trim()
    if (clean.length < 2) {
      _ui.update { it.copy(searchResults = emptyList(), searchPerformed = false) }
      return
    }
    val local = instantLocalMatches(clean)
    _ui.update { it.copy(searchResults = local, searchPerformed = false) }
  }

  private fun instantLocalMatches(query: String): List<NormalizedFoodCandidate> {
    val qLow = query.lowercase().trim()
    val userCatalog = _ui.value.overview?.foods.orEmpty()
      .filter {
        it.name.lowercase().contains(qLow) ||
          it.nameEs.lowercase().contains(qLow) ||
          it.brand.lowercase().contains(qLow)
      }
      .map { food ->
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
        )
      }
    val common = CommonFoodsCatalog.search(query)
    val seen = mutableSetOf<String>()
    val merged = mutableListOf<NormalizedFoodCandidate>()
    for (item in userCatalog + common) {
      val key = (item.nameEs.ifBlank { item.name }).lowercase().trim()
      if (seen.add(key)) merged.add(item)
    }
    return merged
  }

  fun searchFoods(query: String) {
    val clean = query.trim()
    if (clean.length < 2) {
      _ui.update { it.copy(error = "Escribe al menos 2 caracteres para buscar.") }
      return
    }
    val localMatches = instantLocalMatches(clean)
    viewModelScope.launch {
      _ui.update { it.copy(searching = true, searchResults = localMatches, error = null, searchPerformed = false) }
      when (val res = repo.searchFoods(clean)) {
        is ApiResult.Success -> {
          val seen = localMatches.mapTo(mutableSetOf()) { (it.nameEs.ifBlank { it.name }).lowercase().trim() }
          val extras = res.data.filter { seen.add((it.nameEs.ifBlank { it.name }).lowercase().trim()) }
          _ui.update {
            it.copy(
              searching = false,
              searchPerformed = true,
              searchResults = localMatches + extras,
            )
          }
        }
        is ApiResult.Error -> {
          _ui.update {
            it.copy(
              searching = false,
              searchPerformed = true,
              searchResults = localMatches,
              error = if (localMatches.isEmpty()) res.message else null,
              message = if (localMatches.isNotEmpty()) "Mostrando catálogo popular/local (sin respuesta externa)." else null,
            )
          }
        }
      }
    }
  }

  fun lookupBarcode(code: String) {
    viewModelScope.launch {
      _ui.update { it.copy(searching = true, error = null, message = "Buscando código $code...") }
      when (val res = repo.lookupBarcode(code)) {
        is ApiResult.Success -> {
          _ui.update {
            it.copy(
              searching = false,
              selectedCandidate = res.data,
              message = null,
            )
          }
        }
        is ApiResult.Error -> _ui.update { it.copy(searching = false, error = res.message, message = null) }
      }
    }
  }

  fun selectCandidate(candidate: NormalizedFoodCandidate?) {
    _ui.update { it.copy(selectedCandidate = candidate) }
  }

  fun logCandidateMeal(candidate: NormalizedFoodCandidate, grams: Double, slot: String, saveToCatalog: Boolean) {
    viewModelScope.launch {
      _ui.update { it.copy(saving = true, error = null) }
      val foodId = if (saveToCatalog) {
        when (val saved = repo.saveFoodToCatalog(candidate)) {
          is ApiResult.Success -> saved.data
          is ApiResult.Error -> null
        }
      } else {
        candidate.localId
      }
      val scaled = scaleMacrosPer100g(
        candidate.kcal100g,
        candidate.protein100g,
        candidate.carbs100g,
        candidate.fat100g,
        grams,
      )
      val res = repo.saveMealLog(
        localDate = LaPazTime.todayLocalDate(),
        slot = slot,
        entryMode = if (candidate.barcode != null) "barcode" else "search",
        label = candidate.nameEs.ifBlank { candidate.name },
        kcal = scaled.kcal,
        proteinG = scaled.proteinG,
        carbsG = scaled.carbsG,
        fatG = scaled.fatG,
        isCleanMeal = candidate.isClean,
        ruleOneThirdOk = candidate.isClean,
        foodId = foodId,
        grams = grams,
      )
      when (res) {
        is ApiResult.Success -> {
          _ui.update {
            it.copy(
              saving = false,
              selectedCandidate = null,
              message = "Alimento registrado (${grams.toInt()} g).",
            )
          }
          load(bootstrap = false)
        }
        is ApiResult.Error -> _ui.update { it.copy(saving = false, error = res.message) }
      }
    }
  }

  fun analyzeMealPhotoUri(context: Context, uri: Uri, slot: String) {
    viewModelScope.launch {
      _ui.update { it.copy(analyzingPhoto = true, error = null, photoDraftSlot = slot) }
      val bytes = try {
        withContext(Dispatchers.Default) {
          FitnessTilePipeline.encodePhotoUriToJpeg(context.applicationContext, uri)
        }
      } catch (e: Exception) {
        _ui.update { it.copy(analyzingPhoto = false, error = e.localizedMessage ?: "No se pudo leer la foto.") }
        return@launch
      }
      sendMealPhotoBytes(bytes, slot)
    }
  }

  fun analyzeMealPhotoBitmap(bitmap: Bitmap, slot: String) {
    viewModelScope.launch {
      _ui.update { it.copy(analyzingPhoto = true, error = null, photoDraftSlot = slot) }
      val bytes = try {
        withContext(Dispatchers.Default) {
          FitnessTilePipeline.encodeBitmapToJpegInMemory(bitmap, recycleInput = true)
        }
      } catch (e: Exception) {
        _ui.update { it.copy(analyzingPhoto = false, error = e.localizedMessage ?: "No se pudo procesar la foto.") }
        return@launch
      }
      sendMealPhotoBytes(bytes, slot)
    }
  }

  private suspend fun sendMealPhotoBytes(bytes: ByteArray, slot: String) {
    // Bytes discarded immediately after HTTP request — zero persistence
    when (val res = repo.parseMealPhoto(bytes, slot)) {
      is ApiResult.Success -> _ui.update { it.copy(analyzingPhoto = false, photoDraft = res.data) }
      is ApiResult.Error -> _ui.update { it.copy(analyzingPhoto = false, error = res.message) }
    }
  }

  fun dismissPhotoDraft() {
    _ui.update { it.copy(photoDraft = null) }
  }
}
