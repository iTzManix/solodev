package com.solodev.app.feature.hoy

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.solodev.app.core.cache.LocalOverviewCache
import com.solodev.app.core.cache.OfflineMutation
import com.solodev.app.core.cache.OfflineMutationKind
import com.solodev.app.core.cache.OfflineMutationQueue
import com.solodev.app.core.cache.OfflineQueueLogic
import com.solodev.app.core.network.ApiResult
import com.solodev.app.core.time.LaPazTime
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class HoyUiState(
  val loading: Boolean = true,
  val refreshing: Boolean = false,
  val savingCheckin: Boolean = false,
  val overview: TodayOverviewPayload? = null,
  val error: String? = null,
  val toastMessage: String? = null,
  val sessionExpired: Boolean = false,
)

class HoyViewModel(
  private val repository: TodayRepository,
  private val cache: LocalOverviewCache? = null,
  private val offlineQueue: OfflineMutationQueue? = null,
  private val onOverviewChanged: (() -> Unit)? = null,
) : ViewModel() {

  private val _uiState = MutableStateFlow(HoyUiState())
  val uiState: StateFlow<HoyUiState> = _uiState.asStateFlow()

  init {
    val cached = cache?.readTodayOverview(LaPazTime.todayLocalDate())
    if (cached != null) {
      _uiState.update {
        it.copy(
          loading = false,
          refreshing = true,
          overview = cached.overview,
        )
      }
      load(initial = false)
    } else {
      load(initial = true)
    }
  }

  fun load(initial: Boolean = false) {
    viewModelScope.launch {
      _uiState.update {
        it.copy(
          loading = initial && it.overview == null,
          refreshing = !initial,
          error = null,
        )
      }
      val syncedCount = offlineQueue?.flush(repository) ?: 0
      val today = LaPazTime.todayLocalDate()
      when (val res = repository.fetchTodayOverview(today)) {
        is ApiResult.Success -> {
          cache?.saveTodayOverview(res.data)
          onOverviewChanged?.invoke()
          _uiState.update {
            it.copy(
              loading = false,
              refreshing = false,
              overview = res.data,
              error = null,
              toastMessage = if (syncedCount > 0) "$syncedCount cambio(s) offline sincronizado(s)" else it.toastMessage,
              sessionExpired = false,
            )
          }
        }
        is ApiResult.Error -> {
          _uiState.update {
            it.copy(
              loading = false,
              refreshing = false,
              error = res.message,
              sessionExpired = res.unauthorized,
            )
          }
        }
      }
    }
  }

  fun toggleHabit(habit: HabitItem) {
    val current = _uiState.value.overview ?: return
    val localDate = current.localDate.ifBlank { LaPazTime.todayLocalDate() }
    val existing = current.habitLogsToday.firstOrNull { it.habitId == habit.id }

    val nextStatus: String? = when (habit.polarity) {
      "avoid" -> when (existing?.status) {
        null -> "done"
        "done" -> "relapsed"
        else -> null
      }
      else -> if (existing?.status == "done") null else "done"
    }

    // Optimistic update
    val updatedLogs = current.habitLogsToday.filterNot { it.habitId == habit.id }.let { base ->
      if (nextStatus != null) {
        base + HabitLogItem(
          habitId = habit.id,
          localDate = localDate,
          status = nextStatus,
          value = if (nextStatus == "done") habit.targetValue else null,
        )
      } else {
        base
      }
    }
    val updatedOverview = current.copy(habitLogsToday = updatedLogs)
    _uiState.update { it.copy(overview = updatedOverview) }
    cache?.saveTodayOverview(updatedOverview)
    onOverviewChanged?.invoke()

    viewModelScope.launch {
      val res = if (nextStatus == null) {
        repository.deleteHabitLog(habit.id, localDate)
      } else {
        repository.upsertHabitLog(
          habitId = habit.id,
          localDate = localDate,
          status = nextStatus,
          value = if (nextStatus == "done") habit.targetValue else null,
        )
      }

      if (res is ApiResult.Error) {
        if (!res.unauthorized && (res.code == null || res.code >= 500) && offlineQueue != null) {
          offlineQueue.enqueue(
            OfflineMutation(
              dedupeKey = OfflineQueueLogic.habitDedupeKey(habit.id, localDate),
              kind = if (nextStatus == null) OfflineMutationKind.HABIT_DELETE else OfflineMutationKind.HABIT_UPSERT,
              localDate = localDate,
              habitId = habit.id,
              status = nextStatus,
              value = if (nextStatus == "done") habit.targetValue else null,
            ),
          )
          _uiState.update {
            it.copy(toastMessage = "Guardado offline · se sincronizará al volver internet")
          }
        } else {
          _uiState.update {
            it.copy(
              overview = current,
              toastMessage = res.message,
              sessionExpired = res.unauthorized,
            )
          }
        }
      } else {
        // Revalidate score in background
        load(initial = false)
      }
    }
  }

  fun toggleTask(task: TodayTaskItem) {
    val current = _uiState.value.overview ?: return
    val isDone = task.completedAt != null || task.columnIsDone
    val markDone = !isDone

    val updatedTasks = current.tasksToday.map { t ->
      if (t.id == task.id) {
        t.copy(completedAt = if (markDone) "now" else null, columnIsDone = markDone)
      } else {
        t
      }
    }
    _uiState.update { it.copy(overview = current.copy(tasksToday = updatedTasks)) }

    viewModelScope.launch {
      val res = repository.toggleTaskCompletion(task.id, markDone)
      if (res is ApiResult.Error) {
        _uiState.update {
          it.copy(
            overview = current,
            toastMessage = res.message,
            sessionExpired = res.unauthorized,
          )
        }
      } else {
        load(initial = false)
      }
    }
  }

  fun saveCheckin(
    mood: Int?,
    energy: Int?,
    sleepHours: Double?,
    winsNote: String,
    improveNote: String,
    confirmAllPendingAvoid: Boolean,
    onSuccess: () -> Unit,
  ) {
    val current = _uiState.value.overview ?: return
    val localDate = current.localDate.ifBlank { LaPazTime.todayLocalDate() }
    val pendingAvoidIds = if (confirmAllPendingAvoid) {
      val loggedIds = current.habitLogsToday.map { it.habitId }.toSet()
      current.habits
        .filter { it.polarity == "avoid" && it.id !in loggedIds }
        .map { it.id }
    } else {
      emptyList()
    }

    viewModelScope.launch {
      _uiState.update { it.copy(savingCheckin = true) }
      val res = repository.saveCheckin(
        localDate = localDate,
        score = current.score.total,
        mood = mood,
        energy = energy,
        sleepHours = sleepHours,
        winsNote = winsNote,
        improveNote = improveNote,
        confirmAvoidHabitIds = pendingAvoidIds,
      )
      _uiState.update { it.copy(savingCheckin = false) }
      when (res) {
        is ApiResult.Success -> {
          _uiState.update { it.copy(toastMessage = "Check-in guardado") }
          load(initial = false)
          onSuccess()
        }
        is ApiResult.Error -> {
          _uiState.update {
            it.copy(
              toastMessage = res.message,
              sessionExpired = res.unauthorized,
            )
          }
        }
      }
    }
  }

  fun clearToast() {
    _uiState.update { it.copy(toastMessage = null) }
  }
}
