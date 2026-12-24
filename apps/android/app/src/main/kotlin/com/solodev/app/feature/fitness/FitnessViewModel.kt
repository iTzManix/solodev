package com.solodev.app.feature.fitness

import android.content.Context
import android.net.Uri
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.solodev.app.core.network.ApiResult
import com.solodev.app.core.time.LaPazTime
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

data class FitnessUiState(
  val loading: Boolean = false,
  val saving: Boolean = false,
  val error: String? = null,
  val message: String? = null,
  val sessionExpired: Boolean = false,
  val summary: FitnessSummaryPayload? = null,
  val sessions: List<WorkoutSessionRow> = emptyList(),
  val selectedKindFilter: String = "all",
  val selectedSessionDetail: WorkoutSessionDetail? = null,
  val detailLoading: Boolean = false,
  val bodyMetrics: List<BodyMetricRow> = emptyList(),
  val exercises: List<ExerciseRow> = emptyList(),
  val selectedExerciseId: String? = null,
  val progression: List<ExerciseProgressionPoint> = emptyList(),
  val progressionLoading: Boolean = false,
  // Transient screenshot parsing state
  val parsingTileProgress: Pair<Int, Int>? = null,
  val parsingText: Boolean = false,
  val draftSession: WorkoutSessionDraft? = null,
  val draftWarnings: List<CrossValidationWarning> = emptyList(),
)

class FitnessViewModel(private val repo: FitnessRepository) : ViewModel() {

  private val _ui = MutableStateFlow(FitnessUiState())
  val ui: StateFlow<FitnessUiState> = _ui.asStateFlow()

  private var loadedOnce = false

  fun ensureLoaded() {
    if (!loadedOnce) load()
  }

  fun load(initial: Boolean = true) {
    viewModelScope.launch {
      _ui.update { it.copy(loading = initial || it.summary == null, error = null) }
      val today = LaPazTime.todayLocalDate()
      val summaryRes = repo.fetchSummary(today)
      val sessionsRes = repo.listSessions(_ui.value.selectedKindFilter)
      val metricsRes = repo.listBodyMetrics()
      val exRes = repo.listExercises()

      if (summaryRes is ApiResult.Error && summaryRes.unauthorized) {
        _ui.update { it.copy(loading = false, sessionExpired = true, error = summaryRes.message) }
        return@launch
      }

      val err = (summaryRes as? ApiResult.Error)?.message
        ?: (sessionsRes as? ApiResult.Error)?.message

      _ui.update { state ->
        loadedOnce = summaryRes is ApiResult.Success
        state.copy(
          loading = false,
          error = err,
          summary = (summaryRes as? ApiResult.Success)?.data ?: state.summary,
          sessions = (sessionsRes as? ApiResult.Success)?.data ?: state.sessions,
          bodyMetrics = (metricsRes as? ApiResult.Success)?.data ?: state.bodyMetrics,
          exercises = (exRes as? ApiResult.Success)?.data ?: state.exercises,
        )
      }
    }
  }

  fun selectKindFilter(kind: String) {
    _ui.update { it.copy(selectedKindFilter = kind) }
    viewModelScope.launch {
      when (val res = repo.listSessions(kind)) {
        is ApiResult.Success -> _ui.update { it.copy(sessions = res.data) }
        is ApiResult.Error -> _ui.update { it.copy(error = res.message) }
      }
    }
  }

  fun openSessionDetail(sessionId: String) {
    viewModelScope.launch {
      _ui.update { it.copy(detailLoading = true, error = null) }
      when (val res = repo.fetchSessionDetail(sessionId)) {
        is ApiResult.Success -> _ui.update { it.copy(detailLoading = false, selectedSessionDetail = res.data) }
        is ApiResult.Error -> _ui.update { it.copy(detailLoading = false, error = res.message) }
      }
    }
  }

  fun closeSessionDetail() {
    _ui.update { it.copy(selectedSessionDetail = null) }
  }

  fun archiveSession(sessionId: String) {
    viewModelScope.launch {
      _ui.update { it.copy(saving = true, error = null) }
      when (val res = repo.archiveWorkoutSession(sessionId)) {
        is ApiResult.Success -> {
          _ui.update {
            it.copy(
              saving = false,
              selectedSessionDetail = null,
              message = "Sesión archivada.",
            )
          }
          load(initial = false)
        }
        is ApiResult.Error -> _ui.update { it.copy(saving = false, error = res.message) }
      }
    }
  }

  fun loadProgression(exerciseId: String) {
    viewModelScope.launch {
      _ui.update { it.copy(selectedExerciseId = exerciseId, progressionLoading = true, progression = emptyList()) }
      when (val res = repo.fetchExerciseProgression(exerciseId)) {
        is ApiResult.Success -> _ui.update { it.copy(progressionLoading = false, progression = res.data) }
        is ApiResult.Error -> _ui.update { it.copy(progressionLoading = false, error = res.message) }
      }
    }
  }

  fun analyzeScrolledScreenshot(context: Context, uri: Uri) {
    viewModelScope.launch {
      _ui.update { it.copy(parsingTileProgress = 0 to 1, error = null, message = null) }
      val tilesBytes = try {
        withContext(Dispatchers.Default) {
          FitnessTilePipeline.sliceUriToJpegTiles(context.applicationContext, uri)
        }
      } catch (e: Exception) {
        _ui.update {
          it.copy(
            parsingTileProgress = null,
            error = e.localizedMessage ?: "No se pudo procesar la captura.",
          )
        }
        return@launch
      }

      if (tilesBytes.isEmpty()) {
        _ui.update { it.copy(parsingTileProgress = null, error = "La imagen no generó franjas válidas.") }
        return@launch
      }

      val total = tilesBytes.size
      val parsedTiles = mutableListOf<ParsedTilePayload>()
      var lastError: String? = null

      for ((idx, bytes) in tilesBytes.withIndex()) {
        _ui.update { it.copy(parsingTileProgress = (idx + 1) to total) }
        when (val res = repo.parseTile(bytes, idx, total)) {
          is ApiResult.Success -> parsedTiles.add(res.data)
          is ApiResult.Error -> lastError = res.message
        }
      }

      // Note: tilesBytes goes out of scope immediately — zero image retention on disk or DB.
      if (parsedTiles.isEmpty()) {
        _ui.update {
          it.copy(
            parsingTileProgress = null,
            error = lastError ?: "No se pudo analizar ninguna franja. Puedes registrar la sesión manualmente.",
          )
        }
        return@launch
      }

      val (draft, warnings) = FitnessTilePipeline.mergeParsedTiles(
        tiles = parsedTiles,
        fallbackLocalDate = LaPazTime.todayLocalDate(),
      )
      _ui.update {
        it.copy(
          parsingTileProgress = null,
          draftSession = draft,
          draftWarnings = warnings,
          message = if (lastError != null) "Se procesaron ${parsedTiles.size}/$total franjas. Revisa el borrador." else null,
        )
      }
    }
  }

  fun parseWorkoutText(rawText: String) {
    val clean = rawText.trim()
    if (clean.isEmpty()) {
      _ui.update { it.copy(error = "Pega un resumen de entrenamiento para analizar.") }
      return
    }
    viewModelScope.launch {
      _ui.update { it.copy(parsingText = true, error = null) }
      when (val res = repo.parseText(clean, LaPazTime.todayLocalDate())) {
        is ApiResult.Success -> {
          val warnings = FitnessTilePipeline.crossValidateWorkoutDraft(res.data)
          _ui.update { it.copy(parsingText = false, draftSession = res.data, draftWarnings = warnings) }
        }
        is ApiResult.Error -> {
          _ui.update { it.copy(parsingText = false, error = res.message) }
        }
      }
    }
  }

  fun openManualDraft() {
    val empty = WorkoutSessionDraft(
      kind = "strength_app",
      title = "Entrenamiento de hoy",
      localDate = LaPazTime.todayLocalDate(),
      durationS = 3600,
      feeling = "good",
      source = "manual",
      exercises = listOf(
        WorkoutExerciseDraft(
          name = "",
          musclePrimary = "chest",
          sets = listOf(WorkoutSetDraft(setNumber = 1, setType = "normal", weightKg = 0.0, reps = 10)),
        ),
      ),
    )
    _ui.update { it.copy(draftSession = empty, draftWarnings = emptyList(), error = null) }
  }

  fun updateDraft(draft: WorkoutSessionDraft) {
    _ui.update {
      it.copy(
        draftSession = draft,
        draftWarnings = FitnessTilePipeline.crossValidateWorkoutDraft(draft),
      )
    }
  }

  fun dismissDraft() {
    _ui.update { it.copy(draftSession = null, draftWarnings = emptyList()) }
  }

  fun saveDraft() {
    val draft = _ui.value.draftSession ?: return
    val cleanExercises = draft.exercises
      .filter { it.name.isNotBlank() }
      .map { ex ->
        ex.copy(
          name = ex.name.trim(),
          sets = ex.sets.mapIndexed { idx, s -> s.copy(setNumber = idx + 1) },
        )
      }
    if (draft.title.isBlank()) {
      _ui.update { it.copy(error = "Escribe un título para la sesión.") }
      return
    }
    val totals = FitnessTilePipeline.computeWorkoutTotals(cleanExercises)
    val finalDraft = draft.copy(
      title = draft.title.trim(),
      totalSets = totals.totalSets,
      totalVolumeKg = totals.totalVolumeKg,
      recordsCount = totals.recordsCount,
      exercises = cleanExercises,
    )

    viewModelScope.launch {
      _ui.update { it.copy(saving = true, error = null) }
      when (val res = repo.saveWorkoutSession(finalDraft)) {
        is ApiResult.Success -> {
          _ui.update {
            it.copy(
              saving = false,
              draftSession = null,
              draftWarnings = emptyList(),
              message = "Sesión guardada (${totals.totalSets} series).",
            )
          }
          load(initial = false)
        }
        is ApiResult.Error -> _ui.update { it.copy(saving = false, error = res.message) }
      }
    }
  }

  fun saveBodyMetric(
    localDate: String,
    weightStr: String,
    waistStr: String,
    fatStr: String,
    note: String,
  ) {
    val weight = weightStr.replace(",", ".").toDoubleOrNull()
    val waist = waistStr.replace(",", ".").toDoubleOrNull()
    val fat = fatStr.replace(",", ".").toDoubleOrNull()
    if (weight == null && waist == null && fat == null) {
      _ui.update { it.copy(error = "Ingresa al menos peso, cintura o % grasa.") }
      return
    }
    viewModelScope.launch {
      _ui.update { it.copy(saving = true, error = null) }
      when (val res = repo.upsertBodyMetric(localDate, weight, waist, fat, note)) {
        is ApiResult.Success -> {
          _ui.update { it.copy(saving = false, message = "Medida corporal guardada.") }
          load(initial = false)
        }
        is ApiResult.Error -> _ui.update { it.copy(saving = false, error = res.message) }
      }
    }
  }

  fun createGoal(title: String, metric: String, targetStr: String, deadline: String?) {
    val target = targetStr.replace(",", ".").toDoubleOrNull()
    if (title.isBlank() || target == null || target <= 0.0) {
      _ui.update { it.copy(error = "Completa título y valor objetivo.") }
      return
    }
    viewModelScope.launch {
      _ui.update { it.copy(saving = true, error = null) }
      when (val res = repo.createGoal(title, metric, target, deadline)) {
        is ApiResult.Success -> {
          _ui.update { it.copy(saving = false, message = "Meta creada.") }
          load(initial = false)
        }
        is ApiResult.Error -> _ui.update { it.copy(saving = false, error = res.message) }
      }
    }
  }

  fun archiveGoal(goalId: String) {
    viewModelScope.launch {
      when (val res = repo.archiveGoal(goalId)) {
        is ApiResult.Success -> {
          _ui.update { it.copy(message = "Meta archivada.") }
          load(initial = false)
        }
        is ApiResult.Error -> _ui.update { it.copy(error = res.message) }
      }
    }
  }

  fun clearMessage() {
    _ui.update { it.copy(message = null, error = null) }
  }
}
