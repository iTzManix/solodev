package com.solodev.app.feature.insights

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.solodev.app.core.network.ApiResult
import com.solodev.app.core.time.LaPazTime
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class InsightsUiState(
  val loading: Boolean = false,
  val savingDraft: Boolean = false,
  val exporting: Boolean = false,
  val days: Int = 30,
  val overview: CrossModuleOverview? = null,
  val error: String? = null,
  val feedback: String? = null,
  val sessionExpired: Boolean = false,
)

class InsightsViewModel(
  private val repository: InsightsRepository,
) : ViewModel() {
  private val _uiState = MutableStateFlow(InsightsUiState())
  val uiState: StateFlow<InsightsUiState> = _uiState.asStateFlow()

  fun load(days: Int = _uiState.value.days) {
    viewModelScope.launch {
      _uiState.update { it.copy(loading = true, days = days, error = null, feedback = null) }
      val today = LaPazTime.todayLocalDate()
      when (val res = repository.fetchOverview(today, days)) {
        is ApiResult.Success -> {
          _uiState.update { it.copy(loading = false, overview = res.data, error = null) }
        }
        is ApiResult.Error -> {
          _uiState.update {
            it.copy(
              loading = false,
              error = res.message,
              sessionExpired = res.unauthorized,
            )
          }
        }
      }
    }
  }

  fun saveWeeklyDraft() {
    val overview = _uiState.value.overview ?: return
    viewModelScope.launch {
      _uiState.update { it.copy(savingDraft = true, feedback = null, error = null) }
      val today = LaPazTime.todayLocalDate()
      when (val res = repository.createWeeklyJournalDraft(today, overview)) {
        is ApiResult.Success -> {
          _uiState.update {
            it.copy(
              savingDraft = false,
              feedback = "Borrador semanal guardado en Diario",
            )
          }
          load(overview.days)
        }
        is ApiResult.Error -> {
          _uiState.update { it.copy(savingDraft = false, error = res.message) }
        }
      }
    }
  }

  fun exportBackupJson(onReady: (String) -> Unit) {
    viewModelScope.launch {
      _uiState.update { it.copy(exporting = true, error = null, feedback = null) }
      when (val res = repository.exportUserDataJson()) {
        is ApiResult.Success -> {
          _uiState.update { it.copy(exporting = false) }
          onReady(res.data)
        }
        is ApiResult.Error -> {
          _uiState.update { it.copy(exporting = false, error = res.message) }
        }
      }
    }
  }

  fun clearFeedback() {
    _uiState.update { it.copy(feedback = null, error = null) }
  }
}
