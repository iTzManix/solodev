package com.solodev.app.feature.planner

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class LifeCategoryItem(
  val id: String = "",
  val slug: String = "",
  val name: String = "",
  val icon: String = "",
  @SerialName("color_token") val colorToken: String = "zinc",
  val position: Int = 0,
)

@Serializable
data class BoardColumnItem(
  val id: String = "",
  @SerialName("board_id") val boardId: String = "",
  val name: String = "",
  val position: Int = 0,
  @SerialName("is_done") val isDone: Boolean = false,
)

@Serializable
data class BoardWithColumns(
  val id: String = "",
  val name: String = "",
  @SerialName("category_id") val categoryId: String? = null,
  val position: Int = 0,
  val columns: List<BoardColumnItem> = emptyList(),
)

@Serializable
data class TaskItem(
  val id: String = "",
  @SerialName("board_id") val boardId: String = "",
  @SerialName("column_id") val columnId: String = "",
  @SerialName("cycle_goal_id") val cycleGoalId: String? = null,
  @SerialName("category_id") val categoryId: String? = null,
  val title: String = "",
  @SerialName("notes_md") val notesMd: String = "",
  val priority: Int = 2,
  @SerialName("planned_date") val plannedDate: String? = null,
  @SerialName("estimate_min") val estimateMin: Int? = null,
  val position: Double = 0.0,
  @SerialName("completed_at") val completedAt: String? = null,
)

@Serializable
data class CycleItem(
  val id: String = "",
  val name: String = "",
  @SerialName("starts_on") val startsOn: String = "",
  @SerialName("ends_on") val endsOn: String = "",
  val status: String = "active",
)

@Serializable
data class CycleGoalItem(
  val id: String = "",
  @SerialName("cycle_id") val cycleId: String = "",
  val title: String = "",
  @SerialName("category_id") val categoryId: String? = null,
  val priority: Int = 1,
  @SerialName("progress_pct") val progressPct: Int = 0,
  val notes: String = "",
)

@Serializable
data class ReminderItem(
  val id: String = "",
  val title: String = "",
  val body: String = "",
  @SerialName("remind_at") val remindAt: String? = null,
  @SerialName("local_date") val localDate: String? = null,
  @SerialName("local_time") val localTime: String? = null,
  val rrule: String = "",
  @SerialName("source_type") val sourceType: String = "manual",
  val status: String = "scheduled",
  @SerialName("scheduler_name") val schedulerName: String = "",
  @SerialName("target_url") val targetUrl: String = "/hoy",
)
