package com.solodev.app.feature.planner

import com.solodev.app.core.network.AmplifyBackendClient
import com.solodev.app.core.network.ApiResult
import com.solodev.app.core.time.LaPazTime
import com.solodev.app.feature.hoy.AgendaBlock
import com.solodev.app.feature.hoy.HabitItem
import com.solodev.app.feature.hoy.HabitLogItem
import com.solodev.app.feature.hoy.HabitStreakItem
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZonedDateTime
import java.util.UUID

data class HabitsBundle(
  val habits: List<HabitItem>,
  val logs: List<HabitLogItem>,
  val streaks: List<HabitStreakItem>,
)

data class CyclesBundle(
  val cycles: List<CycleItem>,
  val goals: List<CycleGoalItem>,
)

class PlannerRepository(
  private val client: AmplifyBackendClient,
) {
  suspend fun fetchCategories(): ApiResult<List<LifeCategoryItem>> {
    return when (val res = client.restGet("life_categories?order=position.asc")) {
      is ApiResult.Error -> res
      is ApiResult.Success -> decodeList(res.data, ListSerializer(LifeCategoryItem.serializer()))
    }
  }

  // ---------------------------------------------------------------------------
  // Schedule / Horario
  // ---------------------------------------------------------------------------
  suspend fun fetchAgendaRange(fromDate: String, toDate: String): ApiResult<List<AgendaBlock>> {
    val params = buildJsonObject {
      put("p_from_date", fromDate)
      put("p_to_date", toDate)
    }
    return when (val res = client.rpc("agenda_range", params)) {
      is ApiResult.Error -> res
      is ApiResult.Success -> decodeList(res.data, ListSerializer(AgendaBlock.serializer()))
    }
  }

  suspend fun createScheduleBlock(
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
  ): ApiResult<Unit> {
    val normStart = normalizeHHMM(startTime)
    val normEnd = normalizeHHMM(endTime)
    val actualCrosses = crossesMidnight || normEnd <= normStart
    val payload = buildJsonObject {
      put("title", title.trim())
      if (!categoryId.isNullOrBlank()) put("category_id", categoryId) else put("category_id", JsonNull)
      put("weekdays", JsonArray(if (isRecurring) weekdays.sorted().map { JsonPrimitive(it) } else emptyList()))
      if (!isRecurring && !localDate.isNullOrBlank()) put("local_date", localDate) else put("local_date", JsonNull)
      put("start_time", normStart)
      put("end_time", normEnd)
      put("crosses_midnight", actualCrosses)
      put("is_key_block", isKeyBlock)
      put("notes", notes.trim())
      put("location", location.trim())
      put("is_flexible", true)
    }
    return when (
      val res = client.restPost("schedule_blocks", payload, prefer = "return=minimal")
    ) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }

  suspend fun updateScheduleBlock(
    blockId: String,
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
  ): ApiResult<Unit> {
    val normStart = normalizeHHMM(startTime)
    val normEnd = normalizeHHMM(endTime)
    val actualCrosses = crossesMidnight || normEnd <= normStart
    val payload = buildJsonObject {
      put("title", title.trim())
      if (!categoryId.isNullOrBlank()) put("category_id", categoryId) else put("category_id", JsonNull)
      put("weekdays", JsonArray(if (isRecurring) weekdays.sorted().map { JsonPrimitive(it) } else emptyList()))
      if (!isRecurring && !localDate.isNullOrBlank()) put("local_date", localDate) else put("local_date", JsonNull)
      put("start_time", normStart)
      put("end_time", normEnd)
      put("crosses_midnight", actualCrosses)
      put("is_key_block", isKeyBlock)
      put("notes", notes.trim())
      put("location", location.trim())
    }
    return when (
      val res = client.restPatch("schedule_blocks?id=eq.$blockId", payload, prefer = "return=minimal")
    ) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }

  suspend fun moveScheduleBlock(
    blockId: String,
    scope: String,
    localDate: String,
    newWeekday: Int,
    newStart: String,
    newEnd: String,
    newDate: String? = null,
  ): ApiResult<Unit> {
    val params = buildJsonObject {
      put("p_block_id", blockId)
      put("p_scope", scope)
      put("p_local_date", localDate)
      put("p_new_weekday", newWeekday)
      put("p_new_start", normalizeHHMM(newStart))
      put("p_new_end", normalizeHHMM(newEnd))
      if (!newDate.isNullOrBlank()) put("p_new_date", newDate) else put("p_new_date", JsonNull)
    }
    return when (val res = client.rpc("move_schedule_block", params)) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }

  suspend fun skipBlockForDay(blockId: String, originalDate: String): ApiResult<Unit> {
    val payload = buildJsonObject {
      put("block_id", blockId)
      put("local_date", originalDate)
      put("kind", "skip")
      put("override_start", JsonNull)
      put("override_end", JsonNull)
      put("override_date", JsonNull)
    }
    return when (
      val res = client.restPost(
        path = "schedule_exceptions?on_conflict=block_id,local_date",
        body = payload,
        prefer = "resolution=merge-duplicates,return=minimal",
      )
    ) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }

  suspend fun toggleBlockCompletion(block: AgendaBlock, completed: Boolean): ApiResult<Unit> {
    val nextVal = if (completed) JsonPrimitive(Instant.now().toString()) else JsonNull
    return if (!block.isRecurring) {
      val payload = buildJsonObject { put("completed_at", nextVal) }
      when (
        val res = client.restPatch("schedule_blocks?id=eq.${block.blockId}", payload, prefer = "return=minimal")
      ) {
        is ApiResult.Error -> res
        is ApiResult.Success -> ApiResult.Success(Unit)
      }
    } else {
      val date = block.originalDate.ifBlank { block.localDate }
      val payload = buildJsonObject {
        put("block_id", block.blockId)
        put("local_date", date)
        put("kind", "override")
        put("completed_at", nextVal)
      }
      when (
        val res = client.restPost(
          path = "schedule_exceptions?on_conflict=block_id,local_date",
          body = payload,
          prefer = "resolution=merge-duplicates,return=minimal",
        )
      ) {
        is ApiResult.Error -> res
        is ApiResult.Success -> ApiResult.Success(Unit)
      }
    }
  }

  suspend fun archiveScheduleBlock(blockId: String): ApiResult<Unit> {
    val payload = buildJsonObject { put("archived_at", Instant.now().toString()) }
    return when (
      val res = client.restPatch("schedule_blocks?id=eq.$blockId", payload, prefer = "return=minimal")
    ) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }

  // ---------------------------------------------------------------------------
  // Kanban
  // ---------------------------------------------------------------------------
  suspend fun ensureDefaultBoards(): ApiResult<List<BoardWithColumns>> {
    return when (val res = client.rpc("ensure_default_board")) {
      is ApiResult.Error -> res
      is ApiResult.Success -> decodeList(res.data, ListSerializer(BoardWithColumns.serializer()))
    }
  }

  suspend fun fetchBoardTasks(boardId: String): ApiResult<List<TaskItem>> {
    return when (
      val res = client.restGet("tasks?board_id=eq.$boardId&archived_at=is.null&order=position.asc")
    ) {
      is ApiResult.Error -> res
      is ApiResult.Success -> decodeList(res.data, ListSerializer(TaskItem.serializer()))
    }
  }

  suspend fun createTask(
    boardId: String,
    columnId: String,
    title: String,
    priority: Int,
    plannedDate: String?,
    notesMd: String,
    isDone: Boolean,
  ): ApiResult<Unit> {
    val payload = buildJsonObject {
      put("board_id", boardId)
      put("column_id", columnId)
      put("title", title.trim())
      put("priority", priority.coerceIn(1, 4))
      if (!plannedDate.isNullOrBlank()) put("planned_date", plannedDate.trim()) else put("planned_date", JsonNull)
      put("notes_md", notesMd.trim())
      put("position", System.currentTimeMillis().toDouble())
      if (isDone) put("completed_at", Instant.now().toString()) else put("completed_at", JsonNull)
    }
    return when (val res = client.restPost("tasks", payload, prefer = "return=minimal")) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }

  suspend fun moveTask(taskId: String, columnId: String, isDone: Boolean): ApiResult<Unit> {
    val payload = buildJsonObject {
      put("column_id", columnId)
      put("completed_at", if (isDone) JsonPrimitive(Instant.now().toString()) else JsonNull)
    }
    return when (
      val res = client.restPatch("tasks?id=eq.$taskId", payload, prefer = "return=minimal")
    ) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }

  suspend fun archiveTask(taskId: String): ApiResult<Unit> {
    val payload = buildJsonObject { put("archived_at", Instant.now().toString()) }
    return when (
      val res = client.restPatch("tasks?id=eq.$taskId", payload, prefer = "return=minimal")
    ) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }

  // ---------------------------------------------------------------------------
  // Habits & Streaks
  // ---------------------------------------------------------------------------
  suspend fun fetchHabitsWithMeta(localDate: String): ApiResult<HabitsBundle> {
    val habitsRes = client.restGet("habits?archived_at=is.null&order=position.asc")
    if (habitsRes is ApiResult.Error) return habitsRes
    val logsRes = client.restGet("habit_logs?local_date=eq.$localDate")
    if (logsRes is ApiResult.Error) return logsRes
    val streaksRes = client.rpc("habit_streaks", buildJsonObject { put("p_reference_date", localDate) })

    val habits = decodeList((habitsRes as ApiResult.Success).data, ListSerializer(HabitItem.serializer()))
    if (habits is ApiResult.Error) return habits
    val logs = decodeList((logsRes as ApiResult.Success).data, ListSerializer(HabitLogItem.serializer()))
    if (logs is ApiResult.Error) return logs
    val streaks = when (streaksRes) {
      is ApiResult.Success -> {
        try {
          client.json.decodeFromString(ListSerializer(HabitStreakItem.serializer()), streaksRes.data)
        } catch (_: Exception) {
          emptyList()
        }
      }
      is ApiResult.Error -> emptyList()
    }

    return ApiResult.Success(
      HabitsBundle(
        habits = (habits as ApiResult.Success).data,
        logs = (logs as ApiResult.Success).data,
        streaks = streaks,
      ),
    )
  }

  suspend fun createHabit(
    name: String,
    categoryId: String?,
    polarity: String,
    kind: String,
    targetValue: Double,
    unit: String,
    pointsWeight: Int,
    startDate: String,
  ): ApiResult<Unit> {
    val payload = buildJsonObject {
      put("name", name.trim())
      if (!categoryId.isNullOrBlank()) put("category_id", categoryId) else put("category_id", JsonNull)
      put("polarity", if (polarity == "avoid") "avoid" else "build")
      put("kind", kind)
      put("target_value", if (targetValue > 0.0) targetValue else 1.0)
      put("unit", unit.trim())
      put("weekdays", JsonArray((1..7).map { JsonPrimitive(it) }))
      put("points_weight", pointsWeight.coerceIn(1, 5))
      put("start_date", startDate)
      put("position", 0)
    }
    return when (val res = client.restPost("habits", payload, prefer = "return=minimal")) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }

  suspend fun archiveHabit(habitId: String): ApiResult<Unit> {
    val payload = buildJsonObject { put("archived_at", Instant.now().toString()) }
    return when (
      val res = client.restPatch("habits?id=eq.$habitId", payload, prefer = "return=minimal")
    ) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }

  suspend fun setHabitLog(
    habitId: String,
    localDate: String,
    status: String?,
    value: Double? = null,
  ): ApiResult<Unit> {
    return if (status == null) {
      when (val res = client.restDelete("habit_logs?habit_id=eq.$habitId&local_date=eq.$localDate")) {
        is ApiResult.Error -> res
        is ApiResult.Success -> ApiResult.Success(Unit)
      }
    } else {
      val payload = buildJsonObject {
        put("habit_id", habitId)
        put("local_date", localDate)
        put("status", status)
        if (value != null) put("value", value)
      }
      when (
        val res = client.restPost(
          path = "habit_logs?on_conflict=habit_id,local_date",
          body = payload,
          prefer = "resolution=merge-duplicates,return=minimal",
        )
      ) {
        is ApiResult.Error -> res
        is ApiResult.Success -> ApiResult.Success(Unit)
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Cycles 60d
  // ---------------------------------------------------------------------------
  suspend fun fetchCyclesWithGoals(): ApiResult<CyclesBundle> {
    val cyclesRes = client.restGet("cycles?archived_at=is.null&order=starts_on.desc")
    if (cyclesRes is ApiResult.Error) return cyclesRes
    val goalsRes = client.restGet("cycle_goals?order=priority.asc")
    if (goalsRes is ApiResult.Error) return goalsRes

    val cycles = decodeList((cyclesRes as ApiResult.Success).data, ListSerializer(CycleItem.serializer()))
    if (cycles is ApiResult.Error) return cycles
    val goals = decodeList((goalsRes as ApiResult.Success).data, ListSerializer(CycleGoalItem.serializer()))
    if (goals is ApiResult.Error) return goals

    return ApiResult.Success(
      CyclesBundle(
        cycles = (cycles as ApiResult.Success).data,
        goals = (goals as ApiResult.Success).data,
      ),
    )
  }

  suspend fun createCycle(name: String, startsOn: String, endsOn: String): ApiResult<Unit> {
    val payload = buildJsonObject {
      put("name", name.trim())
      put("starts_on", startsOn)
      put("ends_on", endsOn)
      put("status", "active")
    }
    return when (val res = client.restPost("cycles", payload, prefer = "return=minimal")) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }

  suspend fun createCycleGoal(
    cycleId: String,
    title: String,
    categoryId: String?,
    priority: Int,
  ): ApiResult<Unit> {
    val payload = buildJsonObject {
      put("cycle_id", cycleId)
      put("title", title.trim())
      if (!categoryId.isNullOrBlank()) put("category_id", categoryId) else put("category_id", JsonNull)
      put("priority", priority.coerceIn(1, 3))
      put("progress_pct", 0)
      put("notes", "")
    }
    return when (val res = client.restPost("cycle_goals", payload, prefer = "return=minimal")) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }

  suspend fun updateGoalProgress(goalId: String, progressPct: Int): ApiResult<Unit> {
    val payload = buildJsonObject { put("progress_pct", progressPct.coerceIn(0, 100)) }
    return when (
      val res = client.restPatch("cycle_goals?id=eq.$goalId", payload, prefer = "return=minimal")
    ) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }

  suspend fun deleteCycleGoal(goalId: String): ApiResult<Unit> {
    return when (val res = client.restDelete("cycle_goals?id=eq.$goalId")) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }

  // ---------------------------------------------------------------------------
  // Reminders (synced to Postgres + scheduled locally on Android)
  // ---------------------------------------------------------------------------
  suspend fun fetchReminders(): ApiResult<List<ReminderItem>> {
    return when (
      val res = client.restGet("reminders?archived_at=is.null&order=created_at.desc")
    ) {
      is ApiResult.Error -> res
      is ApiResult.Success -> decodeList(res.data, ListSerializer(ReminderItem.serializer()))
    }
  }

  suspend fun createReminder(
    title: String,
    body: String,
    localDate: String,
    localTime: String,
    dailyRepeat: Boolean,
  ): ApiResult<ReminderItem> {
    val normTime = normalizeHHMM(localTime)
    val remindAtIso = try {
      val date = LocalDate.parse(localDate)
      val time = LocalTime.parse(normTime)
      ZonedDateTime.of(date, time, LaPazTime.ZONE).toInstant().toString()
    } catch (_: Exception) {
      null
    }
    val schedulerName = "and-" + UUID.randomUUID().toString().replace("-", "").take(24)

    val payload = buildJsonObject {
      put("title", title.trim())
      put("body", body.trim())
      if (remindAtIso != null) put("remind_at", remindAtIso) else put("remind_at", JsonNull)
      put("local_date", localDate)
      put("local_time", normTime)
      put("rrule", if (dailyRepeat) "FREQ=DAILY" else "")
      put("source_type", "manual")
      put("status", "scheduled")
      put("scheduler_name", schedulerName)
      put("target_url", "/hoy")
    }

    return when (
      val res = client.restPost("reminders", payload, prefer = "return=representation")
    ) {
      is ApiResult.Error -> res
      is ApiResult.Success -> {
        when (val list = decodeList(res.data, ListSerializer(ReminderItem.serializer()))) {
          is ApiResult.Error -> list
          is ApiResult.Success -> {
            val first = list.data.firstOrNull()
            if (first != null) ApiResult.Success(first)
            else ApiResult.Error("No se devolvió el recordatorio creado.")
          }
        }
      }
    }
  }

  suspend fun updateReminderStatus(id: String, status: String): ApiResult<Unit> {
    val payload = buildJsonObject { put("status", status) }
    return when (
      val res = client.restPatch("reminders?id=eq.$id", payload, prefer = "return=minimal")
    ) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }

  suspend fun deleteReminder(id: String): ApiResult<Unit> {
    return when (val res = client.restDelete("reminders?id=eq.$id")) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }

  private fun <T> decodeList(raw: String, serializer: kotlinx.serialization.KSerializer<List<T>>): ApiResult<List<T>> {
    return try {
      ApiResult.Success(client.json.decodeFromString(serializer, raw))
    } catch (e: Exception) {
      ApiResult.Error("Error interpretando datos: ${e.localizedMessage ?: "formato inválido"}")
    }
  }

  private fun normalizeHHMM(value: String): String {
    val parts = value.trim().split(":")
    val h = (parts.getOrNull(0)?.toIntOrNull() ?: 9).coerceIn(0, 23)
    val m = (parts.getOrNull(1)?.toIntOrNull() ?: 0).coerceIn(0, 59)
    return "%02d:%02d".format(h, m)
  }
}
