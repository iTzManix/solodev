package com.solodev.app.feature.planner

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.solodev.app.core.network.ApiResult
import com.solodev.app.core.notifications.LocalReminderScheduler
import com.solodev.app.core.time.LaPazTime
import com.solodev.app.feature.hoy.AgendaBlock
import com.solodev.app.feature.hoy.HabitItem
import com.solodev.app.feature.hoy.HabitLogItem
import com.solodev.app.feature.hoy.HabitStreakItem
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.temporal.TemporalAdjusters

enum class PlannerTab(val label: String) {
  HORARIO("Horario"),
  KANBAN("Kanban"),
  HABITOS("Hábitos"),
  CICLO("Ciclo 60d"),
  RECORDATORIOS("Recordatorios"),
}

data class PlannerUiState(
  val tab: PlannerTab = PlannerTab.HORARIO,
  val loading: Boolean = false,
  val saving: Boolean = false,
  val error: String? = null,
  val message: String? = null,
  val sessionExpired: Boolean = false,

  val categories: List<LifeCategoryItem> = emptyList(),

  // Horario
  val selectedDate: String = LaPazTime.todayLocalDate(),
  val weekDays: List<String> = computeWeekDays(LaPazTime.todayLocalDate()),
  val agendaBlocks: List<AgendaBlock> = emptyList(),

  // Kanban
  val boards: List<BoardWithColumns> = emptyList(),
  val activeBoardId: String? = null,
  val activeColumnId: String? = null,
  val tasks: List<TaskItem> = emptyList(),

  // Hábitos
  val habits: List<HabitItem> = emptyList(),
  val habitLogs: List<HabitLogItem> = emptyList(),
  val habitStreaks: List<HabitStreakItem> = emptyList(),

  // Ciclo
  val cycles: List<CycleItem> = emptyList(),
  val cycleGoals: List<CycleGoalItem> = emptyList(),

  // Recordatorios
  val reminders: List<ReminderItem> = emptyList(),
)

private fun computeWeekDays(isoDate: String): List<String> {
  val date = try {
    LocalDate.parse(isoDate)
  } catch (_: Exception) {
    LaPazTime.now().toLocalDate()
  }
  val monday = date.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
  return (0..6).map { monday.plusDays(it.toLong()).toString() }
}

class PlannerViewModel(
  private val repository: PlannerRepository,
  private val reminderScheduler: LocalReminderScheduler,
) : ViewModel() {

  private val _uiState = MutableStateFlow(PlannerUiState())
  val uiState: StateFlow<PlannerUiState> = _uiState.asStateFlow()

  private var loadedTabs = mutableSetOf<PlannerTab>()

  init {
    loadCategories()
    loadAgenda(_uiState.value.selectedDate)
  }

  fun selectTab(tab: PlannerTab) {
    _uiState.update { it.copy(tab = tab, error = null, message = null) }
    if (tab !in loadedTabs) {
      refreshTab(tab)
    }
  }

  fun refreshCurrentTab() {
    refreshTab(_uiState.value.tab)
  }

  private fun refreshTab(tab: PlannerTab) {
    when (tab) {
      PlannerTab.HORARIO -> loadAgenda(_uiState.value.selectedDate)
      PlannerTab.KANBAN -> loadKanban()
      PlannerTab.HABITOS -> loadHabits()
      PlannerTab.CICLO -> loadCycles()
      PlannerTab.RECORDATORIOS -> loadReminders()
    }
  }

  private fun loadCategories() {
    viewModelScope.launch {
      when (val res = repository.fetchCategories()) {
        is ApiResult.Success -> _uiState.update { it.copy(categories = res.data) }
        is ApiResult.Error -> if (res.unauthorized) _uiState.update { it.copy(sessionExpired = true) }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Horario
  // ---------------------------------------------------------------------------
  fun selectDate(isoDate: String) {
    val week = computeWeekDays(isoDate)
    _uiState.update { it.copy(selectedDate = isoDate, weekDays = week) }
    loadAgenda(isoDate)
  }

  fun shiftWeek(deltaDays: Long) {
    val current = try {
      LocalDate.parse(_uiState.value.selectedDate)
    } catch (_: Exception) {
      LaPazTime.now().toLocalDate()
    }
    selectDate(current.plusDays(deltaDays).toString())
  }

  fun goToday() {
    selectDate(LaPazTime.todayLocalDate())
  }

  fun loadAgenda(isoDate: String) {
    viewModelScope.launch {
      _uiState.update { it.copy(loading = true, error = null) }
      val week = computeWeekDays(isoDate)
      when (val res = repository.fetchAgendaRange(week.first(), week.last())) {
        is ApiResult.Success -> {
          loadedTabs.add(PlannerTab.HORARIO)
          _uiState.update {
            it.copy(
              loading = false,
              weekDays = week,
              agendaBlocks = res.data,
            )
          }
        }
        is ApiResult.Error -> handleError(res)
      }
    }
  }

  fun toggleBlock(block: AgendaBlock) {
    val willComplete = block.completedAt == null
    viewModelScope.launch {
      when (val res = repository.toggleBlockCompletion(block, willComplete)) {
        is ApiResult.Success -> {
          loadAgenda(_uiState.value.selectedDate)
        }
        is ApiResult.Error -> handleError(res)
      }
    }
  }

  fun saveBlock(
    editingBlockId: String?,
    title: String,
    categoryId: String?,
    isRecurring: Boolean,
    weekdays: List<Int>,
    localDate: String?,
    startTime: String,
    endTime: String,
    crossesMidnight: Boolean,
    isKeyBlock: Boolean,
    notes: String,
    location: String,
    onSaved: () -> Unit,
  ) {
    if (title.isBlank()) {
      _uiState.update { it.copy(error = "Escribe un título para el bloque.") }
      return
    }
    viewModelScope.launch {
      _uiState.update { it.copy(saving = true, error = null) }
      val res = if (editingBlockId == null) {
        repository.createScheduleBlock(
          title = title,
          categoryId = categoryId,
          isRecurring = isRecurring,
          weekdays = weekdays,
          localDate = localDate,
          startTime = startTime,
          endTime = endTime,
          crossesMidnight = crossesMidnight,
          isKeyBlock = isKeyBlock,
          notes = notes,
          location = location,
        )
      } else {
        repository.updateScheduleBlock(
          blockId = editingBlockId,
          title = title,
          categoryId = categoryId,
          isRecurring = isRecurring,
          weekdays = weekdays,
          localDate = localDate,
          startTime = startTime,
          endTime = endTime,
          crossesMidnight = crossesMidnight,
          isKeyBlock = isKeyBlock,
          notes = notes,
          location = location,
        )
      }
      _uiState.update { it.copy(saving = false) }
      when (res) {
        is ApiResult.Success -> {
          _uiState.update {
            it.copy(message = if (editingBlockId == null) "Bloque creado" else "Bloque actualizado")
          }
          loadAgenda(_uiState.value.selectedDate)
          onSaved()
        }
        is ApiResult.Error -> handleError(res)
      }
    }
  }

  fun moveBlockOnlyToday(
    block: AgendaBlock,
    newStart: String,
    newEnd: String,
    onDone: () -> Unit,
  ) {
    val date = block.localDate.ifBlank { _uiState.value.selectedDate }
    val weekday = try {
      LocalDate.parse(date).dayOfWeek.value
    } catch (_: Exception) {
      1
    }
    viewModelScope.launch {
      _uiState.update { it.copy(saving = true, error = null) }
      val res = repository.moveScheduleBlock(
        blockId = block.blockId,
        scope = "day",
        localDate = block.originalDate.ifBlank { date },
        newWeekday = weekday,
        newStart = newStart,
        newEnd = newEnd,
        newDate = date,
      )
      _uiState.update { it.copy(saving = false) }
      when (res) {
        is ApiResult.Success -> {
          _uiState.update { it.copy(message = "Bloque movido solo por hoy") }
          loadAgenda(_uiState.value.selectedDate)
          onDone()
        }
        is ApiResult.Error -> handleError(res)
      }
    }
  }

  fun skipBlockToday(block: AgendaBlock, onDone: () -> Unit) {
    viewModelScope.launch {
      val date = block.originalDate.ifBlank { block.localDate }
      when (val res = repository.skipBlockForDay(block.blockId, date)) {
        is ApiResult.Success -> {
          _uiState.update { it.copy(message = "Bloque omitido por hoy") }
          loadAgenda(_uiState.value.selectedDate)
          onDone()
        }
        is ApiResult.Error -> handleError(res)
      }
    }
  }

  fun archiveBlock(blockId: String, onDone: () -> Unit) {
    viewModelScope.launch {
      when (val res = repository.archiveScheduleBlock(blockId)) {
        is ApiResult.Success -> {
          _uiState.update { it.copy(message = "Bloque eliminado") }
          loadAgenda(_uiState.value.selectedDate)
          onDone()
        }
        is ApiResult.Error -> handleError(res)
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Kanban
  // ---------------------------------------------------------------------------
  fun loadKanban() {
    viewModelScope.launch {
      _uiState.update { it.copy(loading = true, error = null) }
      when (val boardsRes = repository.ensureDefaultBoards()) {
        is ApiResult.Error -> handleError(boardsRes)
        is ApiResult.Success -> {
          val boards = boardsRes.data
          val boardId = _uiState.value.activeBoardId?.takeIf { id -> boards.any { it.id == id } }
            ?: boards.firstOrNull()?.id
          val board = boards.firstOrNull { it.id == boardId }
          val colId = _uiState.value.activeColumnId?.takeIf { cid ->
            board?.columns?.any { it.id == cid } == true
          } ?: board?.columns?.firstOrNull()?.id

          if (boardId == null) {
            loadedTabs.add(PlannerTab.KANBAN)
            _uiState.update { it.copy(loading = false, boards = boards, tasks = emptyList()) }
            return@launch
          }

          when (val tasksRes = repository.fetchBoardTasks(boardId)) {
            is ApiResult.Error -> handleError(tasksRes)
            is ApiResult.Success -> {
              loadedTabs.add(PlannerTab.KANBAN)
              _uiState.update {
                it.copy(
                  loading = false,
                  boards = boards,
                  activeBoardId = boardId,
                  activeColumnId = colId,
                  tasks = tasksRes.data,
                )
              }
            }
          }
        }
      }
    }
  }

  fun selectBoard(boardId: String) {
    val board = _uiState.value.boards.firstOrNull { it.id == boardId }
    _uiState.update {
      it.copy(activeBoardId = boardId, activeColumnId = board?.columns?.firstOrNull()?.id)
    }
    viewModelScope.launch {
      when (val res = repository.fetchBoardTasks(boardId)) {
        is ApiResult.Success -> _uiState.update { it.copy(tasks = res.data) }
        is ApiResult.Error -> handleError(res)
      }
    }
  }

  fun selectColumn(columnId: String) {
    _uiState.update { it.copy(activeColumnId = columnId) }
  }

  fun createTask(
    title: String,
    columnId: String,
    priority: Int,
    plannedDate: String?,
    notesMd: String,
    onSaved: () -> Unit,
  ) {
    val board = _uiState.value.boards.firstOrNull { it.id == _uiState.value.activeBoardId } ?: return
    if (title.isBlank()) {
      _uiState.update { it.copy(error = "Escribe un título para la tarea.") }
      return
    }
    val isDone = board.columns.firstOrNull { it.id == columnId }?.isDone == true
    viewModelScope.launch {
      _uiState.update { it.copy(saving = true, error = null) }
      val res = repository.createTask(
        boardId = board.id,
        columnId = columnId,
        title = title,
        priority = priority,
        plannedDate = plannedDate,
        notesMd = notesMd,
        isDone = isDone,
      )
      _uiState.update { it.copy(saving = false) }
      when (res) {
        is ApiResult.Success -> {
          _uiState.update { it.copy(message = "Tarea creada") }
          loadKanban()
          onSaved()
        }
        is ApiResult.Error -> handleError(res)
      }
    }
  }

  fun moveTaskToColumn(task: TaskItem, column: BoardColumnItem) {
    viewModelScope.launch {
      val res = repository.moveTask(task.id, column.id, column.isDone)
      when (res) {
        is ApiResult.Success -> {
          _uiState.update {
            it.copy(
              tasks = it.tasks.map { t ->
                if (t.id == task.id) t.copy(columnId = column.id, completedAt = if (column.isDone) "done" else null)
                else t
              },
              message = "Movida a ${column.name}",
            )
          }
        }
        is ApiResult.Error -> handleError(res)
      }
    }
  }

  fun archiveTask(taskId: String) {
    viewModelScope.launch {
      when (val res = repository.archiveTask(taskId)) {
        is ApiResult.Success -> {
          _uiState.update {
            it.copy(tasks = it.tasks.filterNot { t -> t.id == taskId }, message = "Tarea eliminada")
          }
        }
        is ApiResult.Error -> handleError(res)
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Hábitos
  // ---------------------------------------------------------------------------
  fun loadHabits() {
    val today = LaPazTime.todayLocalDate()
    viewModelScope.launch {
      _uiState.update { it.copy(loading = true, error = null) }
      when (val res = repository.fetchHabitsWithMeta(today)) {
        is ApiResult.Success -> {
          loadedTabs.add(PlannerTab.HABITOS)
          _uiState.update {
            it.copy(
              loading = false,
              habits = res.data.habits,
              habitLogs = res.data.logs,
              habitStreaks = res.data.streaks,
            )
          }
        }
        is ApiResult.Error -> handleError(res)
      }
    }
  }

  fun toggleHabit(habit: HabitItem) {
    val today = LaPazTime.todayLocalDate()
    val existing = _uiState.value.habitLogs.firstOrNull { it.habitId == habit.id }
    val nextStatus = when (habit.polarity) {
      "avoid" -> when (existing?.status) {
        null -> "done"
        "done" -> "relapsed"
        else -> null
      }
      else -> if (existing?.status == "done") null else "done"
    }

    viewModelScope.launch {
      val res = repository.setHabitLog(
        habitId = habit.id,
        localDate = today,
        status = nextStatus,
        value = if (nextStatus == "done") habit.targetValue else null,
      )
      when (res) {
        is ApiResult.Success -> loadHabits()
        is ApiResult.Error -> handleError(res)
      }
    }
  }

  fun createHabit(
    name: String,
    categoryId: String?,
    polarity: String,
    kind: String,
    targetValue: Double,
    unit: String,
    pointsWeight: Int,
    onSaved: () -> Unit,
  ) {
    if (name.isBlank()) {
      _uiState.update { it.copy(error = "Escribe un nombre para el hábito.") }
      return
    }
    viewModelScope.launch {
      _uiState.update { it.copy(saving = true, error = null) }
      val res = repository.createHabit(
        name = name,
        categoryId = categoryId,
        polarity = polarity,
        kind = kind,
        targetValue = targetValue,
        unit = unit,
        pointsWeight = pointsWeight,
        startDate = LaPazTime.todayLocalDate(),
      )
      _uiState.update { it.copy(saving = false) }
      when (res) {
        is ApiResult.Success -> {
          _uiState.update { it.copy(message = "Hábito creado") }
          loadHabits()
          onSaved()
        }
        is ApiResult.Error -> handleError(res)
      }
    }
  }

  fun archiveHabit(habitId: String) {
    viewModelScope.launch {
      when (val res = repository.archiveHabit(habitId)) {
        is ApiResult.Success -> {
          _uiState.update { it.copy(message = "Hábito archivado") }
          loadHabits()
        }
        is ApiResult.Error -> handleError(res)
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Ciclo 60 días
  // ---------------------------------------------------------------------------
  fun loadCycles() {
    viewModelScope.launch {
      _uiState.update { it.copy(loading = true, error = null) }
      when (val res = repository.fetchCyclesWithGoals()) {
        is ApiResult.Success -> {
          loadedTabs.add(PlannerTab.CICLO)
          _uiState.update {
            it.copy(loading = false, cycles = res.data.cycles, cycleGoals = res.data.goals)
          }
        }
        is ApiResult.Error -> handleError(res)
      }
    }
  }

  fun createDefaultCycle60() {
    val start = LaPazTime.now().toLocalDate()
    val end = start.plusDays(59)
    viewModelScope.launch {
      _uiState.update { it.copy(saving = true, error = null) }
      val res = repository.createCycle("Plan 60 Días", start.toString(), end.toString())
      _uiState.update { it.copy(saving = false) }
      when (res) {
        is ApiResult.Success -> {
          _uiState.update { it.copy(message = "Ciclo de 60 días creado") }
          loadCycles()
        }
        is ApiResult.Error -> handleError(res)
      }
    }
  }

  fun addCycleGoal(cycleId: String, title: String, priority: Int, onSaved: () -> Unit) {
    if (title.isBlank()) {
      _uiState.update { it.copy(error = "Escribe el título de la meta.") }
      return
    }
    viewModelScope.launch {
      _uiState.update { it.copy(saving = true, error = null) }
      val res = repository.createCycleGoal(cycleId, title, null, priority)
      _uiState.update { it.copy(saving = false) }
      when (res) {
        is ApiResult.Success -> {
          _uiState.update { it.copy(message = "Meta agregada") }
          loadCycles()
          onSaved()
        }
        is ApiResult.Error -> handleError(res)
      }
    }
  }

  fun updateGoalProgress(goalId: String, pct: Int) {
    _uiState.update { state ->
      state.copy(
        cycleGoals = state.cycleGoals.map { g ->
          if (g.id == goalId) g.copy(progressPct = pct) else g
        },
      )
    }
    viewModelScope.launch {
      val res = repository.updateGoalProgress(goalId, pct)
      if (res is ApiResult.Error) handleError(res)
    }
  }

  fun deleteGoal(goalId: String) {
    viewModelScope.launch {
      when (val res = repository.deleteCycleGoal(goalId)) {
        is ApiResult.Success -> {
          _uiState.update {
            it.copy(
              cycleGoals = it.cycleGoals.filterNot { g -> g.id == goalId },
              message = "Meta eliminada",
            )
          }
        }
        is ApiResult.Error -> handleError(res)
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Recordatorios nativos Android
  // ---------------------------------------------------------------------------
  fun loadReminders() {
    viewModelScope.launch {
      _uiState.update { it.copy(loading = true, error = null) }
      when (val res = repository.fetchReminders()) {
        is ApiResult.Success -> {
          loadedTabs.add(PlannerTab.RECORDATORIOS)
          reminderScheduler.syncReminders(res.data)
          _uiState.update { it.copy(loading = false, reminders = res.data) }
        }
        is ApiResult.Error -> handleError(res)
      }
    }
  }

  fun createReminder(
    title: String,
    body: String,
    localDate: String,
    localTime: String,
    dailyRepeat: Boolean,
    onSaved: () -> Unit,
  ) {
    if (title.isBlank()) {
      _uiState.update { it.copy(error = "Escribe un título para el recordatorio.") }
      return
    }
    viewModelScope.launch {
      _uiState.update { it.copy(saving = true, error = null) }
      val res = repository.createReminder(title, body, localDate, localTime, dailyRepeat)
      _uiState.update { it.copy(saving = false) }
      when (res) {
        is ApiResult.Success -> {
          reminderScheduler.scheduleReminder(res.data)
          _uiState.update { it.copy(message = "Recordatorio programado en este Android") }
          loadReminders()
          onSaved()
        }
        is ApiResult.Error -> handleError(res)
      }
    }
  }

  fun toggleReminderStatus(reminder: ReminderItem) {
    val nextStatus = if (reminder.status == "scheduled") "paused" else "scheduled"
    viewModelScope.launch {
      when (val res = repository.updateReminderStatus(reminder.id, nextStatus)) {
        is ApiResult.Success -> {
          if (nextStatus == "paused") {
            reminderScheduler.cancelReminder(reminder.id)
          } else {
            reminderScheduler.scheduleReminder(reminder.copy(status = nextStatus))
          }
          loadReminders()
        }
        is ApiResult.Error -> handleError(res)
      }
    }
  }

  fun deleteReminder(reminderId: String) {
    viewModelScope.launch {
      when (val res = repository.deleteReminder(reminderId)) {
        is ApiResult.Success -> {
          reminderScheduler.cancelReminder(reminderId)
          _uiState.update {
            it.copy(
              reminders = it.reminders.filterNot { r -> r.id == reminderId },
              message = "Recordatorio eliminado",
            )
          }
        }
        is ApiResult.Error -> handleError(res)
      }
    }
  }

  fun sendTestNotification() {
    val sent = reminderScheduler.sendTestNotification()
    _uiState.update {
      if (sent) it.copy(message = "Notificación de prueba enviada", error = null)
      else it.copy(error = "Activa el permiso de notificaciones para probar avisos.")
    }
  }

  fun hasNotificationPermission(): Boolean = reminderScheduler.hasPermission()

  fun clearBanner() {
    _uiState.update { it.copy(error = null, message = null) }
  }

  private fun handleError(err: ApiResult.Error) {
    _uiState.update {
      it.copy(
        loading = false,
        saving = false,
        error = err.message,
        sessionExpired = err.unauthorized,
      )
    }
  }
}
