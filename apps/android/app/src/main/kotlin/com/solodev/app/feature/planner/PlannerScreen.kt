package com.solodev.app.feature.planner

import android.Manifest
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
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
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.ChevronLeft
import androidx.compose.material.icons.outlined.ChevronRight
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.ExpandLess
import androidx.compose.material.icons.outlined.ExpandMore
import androidx.compose.material.icons.outlined.LocalFireDepartment
import androidx.compose.material.icons.outlined.NotificationsActive
import androidx.compose.material.icons.outlined.Pause
import androidx.compose.material.icons.outlined.PlayArrow
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.TrackChanges
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.solodev.app.core.design.CategoryTone
import com.solodev.app.core.design.RadiusSm
import com.solodev.app.core.design.SoloAccentButton
import com.solodev.app.core.design.SoloBanner
import com.solodev.app.core.design.SoloCard
import com.solodev.app.core.design.SoloDatePickerField
import com.solodev.app.core.design.SoloDevTheme
import com.solodev.app.core.design.SoloPageHeader
import com.solodev.app.core.design.SoloPrimaryButton
import com.solodev.app.core.design.SoloTextField
import com.solodev.app.core.design.SoloTimePickerField
import com.solodev.app.core.time.LaPazTime
import com.solodev.app.feature.hoy.AgendaBlock
import com.solodev.app.feature.hoy.HabitItem
import java.time.LocalDate
import java.time.temporal.ChronoUnit

enum class PlannerQuickAction {
  NEW_BLOCK,
  NEW_TASK,
  NEW_REMINDER,
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PlannerScreen(
  viewModel: PlannerViewModel,
  quickAction: PlannerQuickAction?,
  quickActionTrigger: Int,
  onSessionExpired: () -> Unit,
) {
  val colors = SoloDevTheme.colors
  val state by viewModel.uiState.collectAsState()

  var blockSheetOpen by remember { mutableStateOf(false) }
  var editingBlock by remember { mutableStateOf<AgendaBlock?>(null) }
  var taskSheetOpen by remember { mutableStateOf(false) }
  var habitSheetOpen by remember { mutableStateOf(false) }
  var goalSheetOpen by remember { mutableStateOf(false) }
  var reminderSheetOpen by remember { mutableStateOf(false) }
  var sleepExpanded by remember { mutableStateOf(false) }

  LaunchedEffect(state.sessionExpired) {
    if (state.sessionExpired) onSessionExpired()
  }

  LaunchedEffect(quickActionTrigger) {
    if (quickActionTrigger == 0 || quickAction == null) return@LaunchedEffect
    when (quickAction) {
      PlannerQuickAction.NEW_BLOCK -> {
        viewModel.selectTab(PlannerTab.HORARIO)
        editingBlock = null
        blockSheetOpen = true
      }
      PlannerQuickAction.NEW_TASK -> {
        viewModel.selectTab(PlannerTab.KANBAN)
        taskSheetOpen = true
      }
      PlannerQuickAction.NEW_REMINDER -> {
        viewModel.selectTab(PlannerTab.RECORDATORIOS)
        reminderSheetOpen = true
      }
    }
  }

  var hasNotifPermission by remember { mutableStateOf(viewModel.hasNotificationPermission()) }
  val notifPermissionLauncher = rememberLauncherForActivityResult(
    ActivityResultContracts.RequestPermission(),
  ) { granted ->
    hasNotifPermission = granted
  }

  Column(
    modifier = Modifier
      .fillMaxSize()
      .background(colors.bgCanvas),
  ) {
    // Header + TabBar
    Column(modifier = Modifier.padding(horizontal = 16.dp).padding(top = 14.dp)) {
      SoloPageHeader(
        title = "Planner",
        description = "Horario al minuto, Kanban, hábitos, ciclo 60d y recordatorios nativos.",
        icon = Icons.Outlined.CalendarMonth,
        tone = CategoryTone.DEEP_WORK,
        trailing = {
          IconButton(onClick = { viewModel.refreshCurrentTab() }) {
            Icon(Icons.Outlined.Refresh, contentDescription = "Actualizar", tint = colors.textSecondary)
          }
        },
      )

      Row(
        modifier = Modifier
          .fillMaxWidth()
          .horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(2.dp),
      ) {
        PlannerTab.entries.forEach { tab ->
          val active = tab == state.tab
          Column(
            modifier = Modifier
              .clickable { viewModel.selectTab(tab) }
              .padding(horizontal = 12.dp, vertical = 10.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
          ) {
            Text(
              text = tab.label,
              style = MaterialTheme.typography.labelLarge,
              fontWeight = if (active) FontWeight.SemiBold else FontWeight.Medium,
              color = if (active) colors.textPrimary else colors.textSecondary,
            )
            Spacer(modifier = Modifier.height(6.dp))
            Box(
              modifier = Modifier
                .width(36.dp)
                .height(2.dp)
                .clip(RoundedCornerShape(topStart = 2.dp, topEnd = 2.dp))
                .background(if (active) colors.deepWork.icon else Color.Transparent),
            )
          }
        }
      }
      Box(modifier = Modifier.fillMaxWidth().height(1.dp).background(colors.borderSubtle))
    }

    // Banner feedback
    if (!state.error.isNullOrBlank()) {
      Box(modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
        SoloBanner(state.error!!, colors.statusDanger, colors.statusDangerBg)
      }
    } else if (!state.message.isNullOrBlank()) {
      Box(modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
        SoloBanner(state.message!!, colors.statusSuccess, colors.statusSuccessBg)
      }
    }

    if (state.loading && state.tab != PlannerTab.CICLO) {
      Box(modifier = Modifier.fillMaxWidth().padding(28.dp), contentAlignment = Alignment.Center) {
        CircularProgressIndicator(color = colors.textPrimary, strokeWidth = 2.dp)
      }
    } else {
      when (state.tab) {
        PlannerTab.HORARIO -> ScheduleTabContent(
          state = state,
          sleepExpanded = sleepExpanded,
          onToggleSleep = { sleepExpanded = !sleepExpanded },
          onSelectDate = viewModel::selectDate,
          onShiftWeek = viewModel::shiftWeek,
          onGoToday = viewModel::goToday,
          onToggleBlock = viewModel::toggleBlock,
          onNewBlock = {
            editingBlock = null
            blockSheetOpen = true
          },
          onEditBlock = {
            editingBlock = it
            blockSheetOpen = true
          },
        )

        PlannerTab.KANBAN -> KanbanTabContent(
          state = state,
          onSelectBoard = viewModel::selectBoard,
          onSelectColumn = viewModel::selectColumn,
          onMoveTask = viewModel::moveTaskToColumn,
          onArchiveTask = viewModel::archiveTask,
          onNewTask = { taskSheetOpen = true },
        )

        PlannerTab.HABITOS -> HabitsTabContent(
          state = state,
          onToggleHabit = viewModel::toggleHabit,
          onArchiveHabit = viewModel::archiveHabit,
          onNewHabit = { habitSheetOpen = true },
        )

        PlannerTab.CICLO -> CycleTabContent(
          state = state,
          onCreateCycle60 = viewModel::createDefaultCycle60,
          onNewGoal = { goalSheetOpen = true },
          onUpdateProgress = viewModel::updateGoalProgress,
          onDeleteGoal = viewModel::deleteGoal,
        )

        PlannerTab.RECORDATORIOS -> RemindersTabContent(
          state = state,
          hasPermission = hasNotifPermission,
          onRequestPermission = {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
              notifPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
          },
          onTest = viewModel::sendTestNotification,
          onNew = { reminderSheetOpen = true },
          onToggleStatus = viewModel::toggleReminderStatus,
          onDelete = viewModel::deleteReminder,
        )
      }
    }
  }

  // Sheets
  if (blockSheetOpen) {
    ScheduleBlockSheet(
      editing = editingBlock,
      selectedDate = state.selectedDate,
      categories = state.categories,
      saving = state.saving,
      onDismiss = { blockSheetOpen = false },
      onSave = { title, catId, isRec, days, localDate, start, end, crosses, isKey, notes, loc ->
        viewModel.saveBlock(
          editingBlockId = editingBlock?.blockId,
          title = title,
          categoryId = catId,
          isRecurring = isRec,
          weekdays = days,
          localDate = localDate,
          startTime = start,
          endTime = end,
          crossesMidnight = crosses,
          isKeyBlock = isKey,
          notes = notes,
          location = loc,
          onSaved = { blockSheetOpen = false },
        )
      },
      onMoveOnlyToday = { start, end ->
        editingBlock?.let { viewModel.moveBlockOnlyToday(it, start, end) { blockSheetOpen = false } }
      },
      onSkipToday = {
        editingBlock?.let { viewModel.skipBlockToday(it) { blockSheetOpen = false } }
      },
      onArchive = {
        editingBlock?.let { viewModel.archiveBlock(it.blockId) { blockSheetOpen = false } }
      },
    )
  }

  if (taskSheetOpen) {
    val activeBoard = state.boards.firstOrNull { it.id == state.activeBoardId }
    if (activeBoard != null) {
      NewTaskSheet(
        columns = activeBoard.columns,
        defaultColumnId = state.activeColumnId ?: activeBoard.columns.firstOrNull()?.id.orEmpty(),
        defaultDate = state.selectedDate,
        saving = state.saving,
        onDismiss = { taskSheetOpen = false },
        onSave = { title, colId, priority, date, notes ->
          viewModel.createTask(title, colId, priority, date, notes) { taskSheetOpen = false }
        },
      )
    }
  }

  if (habitSheetOpen) {
    NewHabitSheet(
      categories = state.categories,
      saving = state.saving,
      onDismiss = { habitSheetOpen = false },
      onSave = { name, catId, polarity, kind, target, unit, weight ->
        viewModel.createHabit(name, catId, polarity, kind, target, unit, weight) { habitSheetOpen = false }
      },
    )
  }

  if (goalSheetOpen) {
    val cycle = state.cycles.firstOrNull()
    if (cycle != null) {
      NewGoalSheet(
        saving = state.saving,
        onDismiss = { goalSheetOpen = false },
        onSave = { title, priority ->
          viewModel.addCycleGoal(cycle.id, title, priority) { goalSheetOpen = false }
        },
      )
    }
  }

  if (reminderSheetOpen) {
    NewReminderSheet(
      defaultDate = LaPazTime.todayLocalDate(),
      saving = state.saving,
      onDismiss = { reminderSheetOpen = false },
      onSave = { title, body, date, time, daily ->
        viewModel.createReminder(title, body, date, time, daily) { reminderSheetOpen = false }
      },
    )
  }
}

// =============================================================================
// TAB 1: HORARIO
// =============================================================================
@Composable
private fun ScheduleTabContent(
  state: PlannerUiState,
  sleepExpanded: Boolean,
  onToggleSleep: () -> Unit,
  onSelectDate: (String) -> Unit,
  onShiftWeek: (Long) -> Unit,
  onGoToday: () -> Unit,
  onToggleBlock: (AgendaBlock) -> Unit,
  onNewBlock: () -> Unit,
  onEditBlock: (AgendaBlock) -> Unit,
) {
  val colors = SoloDevTheme.colors
  val today = remember { LaPazTime.todayLocalDate() }
  val dayBlocks = remember(state.agendaBlocks, state.selectedDate) {
    state.agendaBlocks
      .filter { it.localDate == state.selectedDate }
      .sortedBy { LaPazTime.timeToMinutes(it.startTime) }
  }
  val activeBlocks = remember(dayBlocks) { dayBlocks.filter { it.categorySlug != "sleep" } }
  val sleepBlocks = remember(dayBlocks) { dayBlocks.filter { it.categorySlug == "sleep" } }
  val dayLetters = listOf("L", "M", "X", "J", "V", "S", "D")

  LazyColumn(
    modifier = Modifier.fillMaxSize(),
    contentPadding = PaddingValues(16.dp),
    verticalArrangement = Arrangement.spacedBy(10.dp),
  ) {
    item(key = "nav") {
      Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
      ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
          IconButton(onClick = { onShiftWeek(-7) }) {
            Icon(Icons.Outlined.ChevronLeft, contentDescription = "Semana anterior", tint = colors.textSecondary)
          }
          OutlinedButton(
            onClick = onGoToday,
            shape = RadiusSm,
            border = BorderStroke(1.dp, colors.borderDefault),
            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
          ) {
            Text("Hoy", style = MaterialTheme.typography.labelMedium, color = colors.textPrimary)
          }
          IconButton(onClick = { onShiftWeek(7) }) {
            Icon(Icons.Outlined.ChevronRight, contentDescription = "Semana siguiente", tint = colors.textSecondary)
          }
        }

        SoloPrimaryButton(
          text = "Bloque",
          icon = Icons.Outlined.Add,
          onClick = onNewBlock,
        )
      }
    }

    // 7-day selector
    item(key = "week-strip") {
      Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        state.weekDays.forEachIndexed { idx, iso ->
          val selected = iso == state.selectedDate
          val isToday = iso == today
          val dayNum = iso.takeLast(2).toIntOrNull()?.toString() ?: iso
          Surface(
            onClick = { onSelectDate(iso) },
            shape = RadiusSm,
            color = if (selected) colors.deepWork.background else colors.surface1,
            border = BorderStroke(
              1.dp,
              when {
                selected -> colors.deepWork.border
                isToday -> colors.accentFocus
                else -> colors.borderSubtle
              },
            ),
            modifier = Modifier.weight(1f),
          ) {
            Column(
              modifier = Modifier.padding(vertical = 8.dp),
              horizontalAlignment = Alignment.CenterHorizontally,
            ) {
              Text(
                text = dayLetters.getOrElse(idx) { "" },
                style = MaterialTheme.typography.labelMedium,
                color = if (selected) colors.deepWork.icon else colors.textMuted,
              )
              Spacer(modifier = Modifier.height(2.dp))
              Text(
                text = dayNum,
                fontFamily = FontFamily.Monospace,
                fontWeight = if (selected || isToday) FontWeight.Bold else FontWeight.Medium,
                fontSize = 13.sp,
                color = colors.textPrimary,
              )
            }
          }
        }
      }
    }

    if (activeBlocks.isEmpty()) {
      item(key = "empty") {
        SoloCard {
          Text("Sin bloques para este día", style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
          Spacer(modifier = Modifier.height(4.dp))
          Text("Crea un bloque al minuto o importa tu plantilla desde la web.", style = MaterialTheme.typography.bodyMedium, color = colors.textSecondary)
        }
      }
    } else {
      items(activeBlocks, key = { "${it.blockId}_${it.localDate}_${it.startTime}" }) { block ->
        ScheduleBlockRow(
          block = block,
          onToggle = { onToggleBlock(block) },
          onClick = { onEditBlock(block) },
        )
      }
    }

    if (sleepBlocks.isNotEmpty()) {
      item(key = "sleep-toggle") {
        Surface(
          onClick = onToggleSleep,
          shape = RadiusSm,
          color = colors.sleep.background,
          border = BorderStroke(1.dp, colors.sleep.border),
        ) {
          Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
          ) {
            Text(
              text = "Sueño y descanso (${sleepBlocks.size})",
              style = MaterialTheme.typography.labelLarge,
              color = colors.textPrimary,
            )
            Icon(
              imageVector = if (sleepExpanded) Icons.Outlined.ExpandLess else Icons.Outlined.ExpandMore,
              contentDescription = null,
              tint = colors.sleep.icon,
            )
          }
        }
      }
      if (sleepExpanded) {
        items(sleepBlocks, key = { "sleep_${it.blockId}_${it.localDate}" }) { block ->
          ScheduleBlockRow(
            block = block,
            onToggle = { onToggleBlock(block) },
            onClick = { onEditBlock(block) },
          )
        }
      }
    }

    item(key = "spacer") { Spacer(modifier = Modifier.height(16.dp)) }
  }
}

@Composable
private fun ScheduleBlockRow(
  block: AgendaBlock,
  onToggle: () -> Unit,
  onClick: () -> Unit,
) {
  val colors = SoloDevTheme.colors
  val cat = colors.categoryBySlug(block.categorySlug)
  val done = block.completedAt != null

  Row(
    modifier = Modifier
      .fillMaxWidth()
      .clip(RadiusSm)
      .background(if (done) colors.surface2 else colors.surface1)
      .border(1.dp, if (done) colors.borderSubtle else colors.borderDefault, RadiusSm)
      .clickable(onClick = onClick)
      .padding(end = 12.dp),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    Box(
      modifier = Modifier
        .width(4.dp)
        .height(60.dp)
        .background(cat.icon),
    )
    Spacer(modifier = Modifier.width(10.dp))
    Column(modifier = Modifier.weight(1f).padding(vertical = 10.dp)) {
      Text(
        text = "${block.startTime.take(5)} – ${block.endTime.take(5)}" +
          if (block.isKeyBlock) " · Clave" else "",
        style = MaterialTheme.typography.labelSmall,
        color = cat.icon,
      )
      Spacer(modifier = Modifier.height(2.dp))
      Text(
        text = block.title,
        style = MaterialTheme.typography.bodyMedium,
        fontWeight = FontWeight.Medium,
        color = if (done) colors.textMuted else colors.textPrimary,
        textDecoration = if (done) TextDecoration.LineThrough else TextDecoration.None,
        maxLines = 2,
        overflow = TextOverflow.Ellipsis,
      )
    }
    Box(
      modifier = Modifier
        .size(28.dp)
        .clip(RoundedCornerShape(6.dp))
        .background(if (done) colors.statusSuccess else Color.Transparent)
        .border(1.5.dp, if (done) colors.statusSuccess else colors.borderStrong, RoundedCornerShape(6.dp))
        .clickable(onClick = onToggle),
      contentAlignment = Alignment.Center,
    ) {
      if (done) {
        Icon(Icons.Outlined.Check, contentDescription = null, tint = colors.bgCanvas, modifier = Modifier.size(16.dp))
      }
    }
  }
}

// =============================================================================
// TAB 2: KANBAN
// =============================================================================
@Composable
private fun KanbanTabContent(
  state: PlannerUiState,
  onSelectBoard: (String) -> Unit,
  onSelectColumn: (String) -> Unit,
  onMoveTask: (TaskItem, BoardColumnItem) -> Unit,
  onArchiveTask: (String) -> Unit,
  onNewTask: () -> Unit,
) {
  val colors = SoloDevTheme.colors
  val activeBoard = state.boards.firstOrNull { it.id == state.activeBoardId }
  val columns = activeBoard?.columns?.sortedBy { it.position } ?: emptyList()
  val activeColId = state.activeColumnId ?: columns.firstOrNull()?.id
  val colTasks = state.tasks.filter { it.columnId == activeColId }

  LazyColumn(
    modifier = Modifier.fillMaxSize(),
    contentPadding = PaddingValues(16.dp),
    verticalArrangement = Arrangement.spacedBy(10.dp),
  ) {
    item(key = "header-actions") {
      Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
      ) {
        Row(
          modifier = Modifier.weight(1f).horizontalScroll(rememberScrollState()),
          horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
          state.boards.forEach { board ->
            val selected = board.id == state.activeBoardId
            Surface(
              onClick = { onSelectBoard(board.id) },
              shape = RadiusSm,
              color = if (selected) colors.surface3 else colors.surface1,
              border = BorderStroke(1.dp, if (selected) colors.borderStrong else colors.borderSubtle),
            ) {
              Text(
                text = board.name,
                style = MaterialTheme.typography.labelMedium,
                color = if (selected) colors.textPrimary else colors.textSecondary,
                modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp),
              )
            }
          }
        }
        Spacer(modifier = Modifier.width(8.dp))
        SoloPrimaryButton(text = "Tarea", icon = Icons.Outlined.Add, onClick = onNewTask)
      }
    }

    if (columns.isNotEmpty()) {
      item(key = "cols") {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
          columns.forEach { col ->
            val count = state.tasks.count { it.columnId == col.id }
            val active = col.id == activeColId
            Surface(
              onClick = { onSelectColumn(col.id) },
              shape = RadiusSm,
              color = if (active) colors.deepWork.background else colors.surface1,
              border = BorderStroke(1.dp, if (active) colors.deepWork.border else colors.borderDefault),
              modifier = Modifier.weight(1f),
            ) {
              Column(
                modifier = Modifier.padding(vertical = 8.dp, horizontal = 6.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
              ) {
                Text(
                  text = col.name,
                  style = MaterialTheme.typography.labelMedium,
                  color = if (active) colors.textPrimary else colors.textSecondary,
                  maxLines = 1,
                  overflow = TextOverflow.Ellipsis,
                )
                Text(
                  text = "$count",
                  style = MaterialTheme.typography.labelSmall,
                  color = if (active) colors.deepWork.icon else colors.textMuted,
                )
              }
            }
          }
        }
      }
    }

    if (colTasks.isEmpty()) {
      item(key = "empty") {
        SoloCard {
          Text("Columna vacía", style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
          Text("Agrega una tarea o mueve una desde otra columna.", style = MaterialTheme.typography.bodyMedium, color = colors.textSecondary)
        }
      }
    } else {
      items(colTasks, key = { it.id }) { task ->
        val pColor = when (task.priority) {
          1 -> colors.statusDanger
          2 -> colors.statusWarning
          3 -> colors.deepWork.icon
          else -> colors.textMuted
        }
        SoloCard(contentPadding = PaddingValues(12.dp)) {
          Row(verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.SpaceBetween) {
            Column(modifier = Modifier.weight(1f)) {
              Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("P${task.priority}", style = MaterialTheme.typography.labelSmall, color = pColor)
                if (!task.plannedDate.isNullOrBlank()) {
                  Text(task.plannedDate, style = MaterialTheme.typography.labelSmall, color = colors.textMuted)
                }
              }
              Spacer(modifier = Modifier.height(4.dp))
              Text(task.title, style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.Medium, color = colors.textPrimary)
            }
            IconButton(onClick = { onArchiveTask(task.id) }, modifier = Modifier.size(32.dp)) {
              Icon(Icons.Outlined.DeleteOutline, contentDescription = "Eliminar", tint = colors.textMuted, modifier = Modifier.size(18.dp))
            }
          }
          Spacer(modifier = Modifier.height(8.dp))
          Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            columns.filter { it.id != task.columnId }.forEach { dest ->
              Surface(
                onClick = { onMoveTask(task, dest) },
                shape = RadiusSm,
                color = colors.controlBg,
                border = BorderStroke(1.dp, colors.controlBorder),
              ) {
                Text(
                  text = "→ ${dest.name}",
                  style = MaterialTheme.typography.labelSmall,
                  color = colors.textSecondary,
                  modifier = Modifier.padding(horizontal = 8.dp, vertical = 5.dp),
                )
              }
            }
          }
        }
      }
    }
    item(key = "spacer") { Spacer(modifier = Modifier.height(16.dp)) }
  }
}

// =============================================================================
// TAB 3: HÁBITOS
// =============================================================================
@Composable
private fun HabitsTabContent(
  state: PlannerUiState,
  onToggleHabit: (HabitItem) -> Unit,
  onArchiveHabit: (String) -> Unit,
  onNewHabit: () -> Unit,
) {
  val colors = SoloDevTheme.colors
  val logsMap = remember(state.habitLogs) { state.habitLogs.associateBy { it.habitId } }
  val streaksMap = remember(state.habitStreaks) { state.habitStreaks.associateBy { it.habitId } }
  val build = remember(state.habits) { state.habits.filter { it.polarity != "avoid" } }
  val avoid = remember(state.habits) { state.habits.filter { it.polarity == "avoid" } }

  LazyColumn(
    modifier = Modifier.fillMaxSize(),
    contentPadding = PaddingValues(16.dp),
    verticalArrangement = Arrangement.spacedBy(10.dp),
  ) {
    item(key = "top") {
      Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        Text("Tus hábitos (${state.habits.size})", style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
        SoloPrimaryButton(text = "Hábito", icon = Icons.Outlined.Add, onClick = onNewHabit)
      }
    }

    item(key = "build-title") {
      Text("A construir (${build.size})", style = MaterialTheme.typography.labelMedium, color = colors.statusSuccess)
    }
    items(build, key = { it.id }) { habit ->
      val done = logsMap[habit.id]?.status == "done"
      val st = streaksMap[habit.id]
      HabitManageRow(
        habit = habit,
        checked = done,
        relapsed = false,
        subtitle = "Racha ${st?.currentStreak ?: 0}d · Mejor ${st?.bestStreak ?: 0}d · 30d ${(st?.rate30d ?: 0.0).toInt()}%",
        accent = colors.statusSuccess,
        onToggle = { onToggleHabit(habit) },
        onArchive = { onArchiveHabit(habit.id) },
      )
    }

    item(key = "avoid-title") {
      Spacer(modifier = Modifier.height(6.dp))
      Text("A eliminar (${avoid.size})", style = MaterialTheme.typography.labelMedium, color = colors.routine.icon)
    }
    items(avoid, key = { it.id }) { habit ->
      val status = logsMap[habit.id]?.status
      val st = streaksMap[habit.id]
      HabitManageRow(
        habit = habit,
        checked = status == "done",
        relapsed = status == "relapsed",
        subtitle = (if (status == "done") "Limpio · " else if (status == "relapsed") "Recaída · " else "En curso · ") +
          "Racha ${st?.currentStreak ?: 0}d · 30d ${(st?.rate30d ?: 0.0).toInt()}%",
        accent = if (status == "relapsed") colors.statusDanger else colors.statusSuccess,
        onToggle = { onToggleHabit(habit) },
        onArchive = { onArchiveHabit(habit.id) },
      )
    }

    item(key = "spacer") { Spacer(modifier = Modifier.height(16.dp)) }
  }
}

@Composable
private fun HabitManageRow(
  habit: HabitItem,
  checked: Boolean,
  relapsed: Boolean,
  subtitle: String,
  accent: Color,
  onToggle: () -> Unit,
  onArchive: () -> Unit,
) {
  val colors = SoloDevTheme.colors
  Row(
    modifier = Modifier
      .fillMaxWidth()
      .clip(RadiusSm)
      .background(if (relapsed) colors.statusDangerBg else colors.surface1)
      .border(1.dp, if (checked || relapsed) accent.copy(alpha = 0.45f) else colors.borderDefault, RadiusSm)
      .clickable(onClick = onToggle)
      .padding(horizontal = 12.dp, vertical = 10.dp),
    verticalAlignment = Alignment.CenterVertically,
    horizontalArrangement = Arrangement.spacedBy(10.dp),
  ) {
    Box(
      modifier = Modifier
        .size(22.dp)
        .clip(RoundedCornerShape(5.dp))
        .background(when { checked -> accent; relapsed -> colors.statusDanger; else -> Color.Transparent })
        .border(1.5.dp, when { checked -> accent; relapsed -> colors.statusDanger; else -> colors.borderStrong }, RoundedCornerShape(5.dp)),
      contentAlignment = Alignment.Center,
    ) {
      if (checked) Icon(Icons.Outlined.Check, null, tint = colors.bgCanvas, modifier = Modifier.size(14.dp))
      else if (relapsed) Icon(Icons.Outlined.Close, null, tint = colors.bgCanvas, modifier = Modifier.size(14.dp))
    }
    Column(modifier = Modifier.weight(1f)) {
      Text(habit.name, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium, color = colors.textPrimary)
      Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        Icon(Icons.Outlined.LocalFireDepartment, null, tint = colors.nutrition.icon, modifier = Modifier.size(13.dp))
        Text(subtitle, style = MaterialTheme.typography.labelSmall, color = colors.textMuted)
      }
    }
    IconButton(onClick = onArchive, modifier = Modifier.size(32.dp)) {
      Icon(Icons.Outlined.DeleteOutline, contentDescription = "Archivar", tint = colors.textMuted, modifier = Modifier.size(17.dp))
    }
  }
}

// =============================================================================
// TAB 4: CICLO 60D
// =============================================================================
@Composable
private fun CycleTabContent(
  state: PlannerUiState,
  onCreateCycle60: () -> Unit,
  onNewGoal: () -> Unit,
  onUpdateProgress: (String, Int) -> Unit,
  onDeleteGoal: (String) -> Unit,
) {
  val colors = SoloDevTheme.colors
  val activeCycle = state.cycles.firstOrNull()
  val goals = state.cycleGoals.filter { activeCycle == null || it.cycleId == activeCycle.id }

  LazyColumn(
    modifier = Modifier.fillMaxSize(),
    contentPadding = PaddingValues(16.dp),
    verticalArrangement = Arrangement.spacedBy(12.dp),
  ) {
    if (activeCycle == null) {
      item(key = "no-cycle") {
        SoloCard {
          Icon(Icons.Outlined.TrackChanges, null, tint = colors.deepWork.icon, modifier = Modifier.size(28.dp))
          Spacer(modifier = Modifier.height(8.dp))
          Text("Sin ciclo activo", style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
          Text("Crea tu Plan 60 Días para rastrear tu Top 3 profesional.", style = MaterialTheme.typography.bodyMedium, color = colors.textSecondary)
          Spacer(modifier = Modifier.height(12.dp))
          SoloPrimaryButton(text = "Crear Plan 60 Días", loading = state.saving, onClick = onCreateCycle60)
        }
      }
    } else {
      item(key = "active-cycle") {
        val dayInfo = try {
          val s = LocalDate.parse(activeCycle.startsOn)
          val e = LocalDate.parse(activeCycle.endsOn)
          val today = LaPazTime.now().toLocalDate()
          val total = ChronoUnit.DAYS.between(s, e).toInt() + 1
          val day = (ChronoUnit.DAYS.between(s, today).toInt() + 1).coerceIn(1, total.coerceAtLeast(1))
          "Día $day de $total"
        } catch (_: Exception) {
          ""
        }
        SoloCard {
          Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Column(modifier = Modifier.weight(1f)) {
              Text(activeCycle.name, style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
              Text("${activeCycle.startsOn} → ${activeCycle.endsOn} · $dayInfo", style = MaterialTheme.typography.labelSmall, color = colors.textSecondary)
            }
            SoloPrimaryButton(text = "Meta", icon = Icons.Outlined.Add, onClick = onNewGoal)
          }
        }
      }

      items(goals, key = { it.id }) { goal ->
        SoloCard(contentPadding = PaddingValues(14.dp)) {
          Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
            Column(modifier = Modifier.weight(1f)) {
              Text("Top ${goal.priority}", style = MaterialTheme.typography.labelSmall, color = colors.deepWork.icon)
              Text(goal.title, style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.Medium, color = colors.textPrimary)
            }
            Text("${goal.progressPct}%", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, color = colors.textPrimary)
            IconButton(onClick = { onDeleteGoal(goal.id) }, modifier = Modifier.size(32.dp)) {
              Icon(Icons.Outlined.DeleteOutline, contentDescription = "Eliminar", tint = colors.textMuted, modifier = Modifier.size(17.dp))
            }
          }
          Slider(
            value = goal.progressPct.toFloat(),
            onValueChange = { onUpdateProgress(goal.id, ((it / 5f).toInt() * 5).coerceIn(0, 100)) },
            valueRange = 0f..100f,
            steps = 19,
            colors = SliderDefaults.colors(
              thumbColor = colors.actionPrimaryBg,
              activeTrackColor = colors.deepWork.icon,
              inactiveTrackColor = colors.surface3,
            ),
          )
        }
      }
    }
    item(key = "spacer") { Spacer(modifier = Modifier.height(16.dp)) }
  }
}

// =============================================================================
// TAB 5: RECORDATORIOS NATIVOS ANDROID
// =============================================================================
@Composable
private fun RemindersTabContent(
  state: PlannerUiState,
  hasPermission: Boolean,
  onRequestPermission: () -> Unit,
  onTest: () -> Unit,
  onNew: () -> Unit,
  onToggleStatus: (ReminderItem) -> Unit,
  onDelete: (String) -> Unit,
) {
  val colors = SoloDevTheme.colors
  LazyColumn(
    modifier = Modifier.fillMaxSize(),
    contentPadding = PaddingValues(16.dp),
    verticalArrangement = Arrangement.spacedBy(10.dp),
  ) {
    if (!hasPermission && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      item(key = "perm") {
        SoloCard {
          Text("Permiso de notificaciones", style = MaterialTheme.typography.titleMedium, color = colors.statusWarning)
          Spacer(modifier = Modifier.height(4.dp))
          Text("Actívalo para recibir alarmas nativas puntuales en tu celular.", style = MaterialTheme.typography.bodyMedium, color = colors.textSecondary)
          Spacer(modifier = Modifier.height(10.dp))
          SoloAccentButton(
            text = "Permitir notificaciones",
            tone = CategoryTone.ROUTINE,
            icon = Icons.Outlined.NotificationsActive,
            onClick = onRequestPermission,
          )
        }
      }
    }

    item(key = "actions") {
      Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        SoloAccentButton(
          text = "Probar aviso",
          tone = CategoryTone.ROUTINE,
          icon = Icons.Outlined.NotificationsActive,
          onClick = onTest,
          modifier = Modifier.weight(1f),
        )
        SoloPrimaryButton(
          text = "Recordatorio",
          icon = Icons.Outlined.Add,
          onClick = onNew,
          modifier = Modifier.weight(1f),
        )
      }
    }

    if (state.reminders.isEmpty()) {
      item(key = "empty") {
        SoloCard {
          Text("Sin recordatorios", style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
          Text("Los recordatorios se guardan en Postgres y también se programan como alarmas nativas en este Android.", style = MaterialTheme.typography.bodyMedium, color = colors.textSecondary)
        }
      }
    } else {
      items(state.reminders, key = { it.id }) { rem ->
        val active = rem.status == "scheduled"
        SoloCard(contentPadding = PaddingValues(12.dp)) {
          Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Column(modifier = Modifier.weight(1f)) {
              Text(rem.title, style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.Medium, color = colors.textPrimary)
              if (rem.body.isNotBlank()) {
                Text(rem.body, style = MaterialTheme.typography.bodyMedium, color = colors.textSecondary, maxLines = 2)
              }
              Spacer(modifier = Modifier.height(4.dp))
              val sched = buildString {
                rem.localDate?.let { append("$it ") }
                rem.localTime?.take(5)?.let { append(it) }
                if (rem.rrule.contains("DAILY", true)) append(" · Diario")
                append(if (active) " · Activo" else " · Pausado")
              }
              Text(sched, style = MaterialTheme.typography.labelSmall, color = if (active) colors.routine.icon else colors.textMuted)
            }
            IconButton(onClick = { onToggleStatus(rem) }) {
              Icon(
                imageVector = if (active) Icons.Outlined.Pause else Icons.Outlined.PlayArrow,
                contentDescription = if (active) "Pausar" else "Reanudar",
                tint = colors.textSecondary,
              )
            }
            IconButton(onClick = { onDelete(rem.id) }) {
              Icon(Icons.Outlined.DeleteOutline, contentDescription = "Eliminar", tint = colors.textMuted)
            }
          }
        }
      }
    }

    item(key = "spacer") { Spacer(modifier = Modifier.height(16.dp)) }
  }
}

// =============================================================================
// BOTTOM SHEETS DE PLANNER
// =============================================================================
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ScheduleBlockSheet(
  editing: AgendaBlock?,
  selectedDate: String,
  categories: List<LifeCategoryItem>,
  saving: Boolean,
  onDismiss: () -> Unit,
  onSave: (
    title: String,
    catId: String?,
    isRecurring: Boolean,
    weekdays: List<Int>,
    localDate: String?,
    startTime: String,
    endTime: String,
    crossesMidnight: Boolean,
    isKeyBlock: Boolean,
    notes: String,
    location: String,
  ) -> Unit,
  onMoveOnlyToday: (start: String, end: String) -> Unit,
  onSkipToday: () -> Unit,
  onArchive: () -> Unit,
) {
  val colors = SoloDevTheme.colors
  val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
  var title by remember(editing) { mutableStateOf(editing?.title ?: "") }
  var startTime by remember(editing) { mutableStateOf(editing?.startTime?.take(5) ?: "09:00") }
  var endTime by remember(editing) { mutableStateOf(editing?.endTime?.take(5) ?: "10:00") }
  var isRecurring by remember(editing) { mutableStateOf(editing?.isRecurring ?: false) }
  var selectedCatId by remember(editing) { mutableStateOf(editing?.categoryId) }
  var isKey by remember(editing) { mutableStateOf(editing?.isKeyBlock ?: true) }
  var crosses by remember(editing) { mutableStateOf(editing?.crossesMidnight ?: false) }
  var location by remember(editing) { mutableStateOf(editing?.location ?: "") }
  var notes by remember(editing) { mutableStateOf(editing?.notes ?: "") }
  val defaultWeekday = remember(selectedDate) {
    try { LocalDate.parse(selectedDate).dayOfWeek.value } catch (_: Exception) { 1 }
  }
  var weekdays by remember(editing) { mutableStateOf(editing?.weekdays?.takeIf { it.isNotEmpty() } ?: listOf(defaultWeekday)) }

  ModalBottomSheet(onDismissRequest = onDismiss, sheetState = sheetState, containerColor = colors.surface1, contentColor = colors.textPrimary) {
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
      Text(if (editing == null) "Nuevo bloque horario" else "Editar bloque", style = MaterialTheme.typography.headlineMedium, color = colors.textPrimary)
      SoloTextField(value = title, onValueChange = { title = it }, label = "Título", placeholder = "Ej: Deep Work Go")
      Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        SoloTimePickerField(
          value = startTime,
          onValueChange = { startTime = it },
          label = "Inicio",
          tone = CategoryTone.DEEP_WORK,
          modifier = Modifier.weight(1f),
        )
        SoloTimePickerField(
          value = endTime,
          onValueChange = { endTime = it },
          label = "Fin",
          tone = CategoryTone.DEEP_WORK,
          modifier = Modifier.weight(1f),
        )
      }

      if (categories.isNotEmpty()) {
        Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
          categories.forEach { cat ->
            val sel = selectedCatId == cat.id
            val tone = colors.categoryBySlug(cat.slug)
            Surface(
              onClick = { selectedCatId = cat.id },
              shape = RadiusSm,
              color = if (sel) tone.background else colors.controlBg,
              border = BorderStroke(1.dp, if (sel) tone.border else colors.controlBorder),
            ) {
              Text(cat.name, style = MaterialTheme.typography.labelMedium, color = if (sel) tone.icon else colors.textSecondary, modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp))
            }
          }
        }
      }

      Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        Text("Repetir semanalmente", style = MaterialTheme.typography.bodyMedium, color = colors.textPrimary)
        Switch(checked = isRecurring, onCheckedChange = { isRecurring = it })
      }
      if (isRecurring) {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
          listOf(1 to "L", 2 to "M", 3 to "X", 4 to "J", 5 to "V", 6 to "S", 7 to "D").forEach { (num, lbl) ->
            val sel = num in weekdays
            Surface(
              onClick = { weekdays = if (sel && weekdays.size > 1) weekdays - num else (weekdays + num).distinct() },
              shape = RadiusSm,
              color = if (sel) colors.deepWork.background else colors.controlBg,
              border = BorderStroke(1.dp, if (sel) colors.deepWork.border else colors.controlBorder),
              modifier = Modifier.weight(1f).height(38.dp),
            ) {
              Box(contentAlignment = Alignment.Center) {
                Text(lbl, style = MaterialTheme.typography.labelMedium, color = if (sel) colors.deepWork.icon else colors.textSecondary)
              }
            }
          }
        }
      }

      Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        Text("Bloque clave (punteo diario)", style = MaterialTheme.typography.bodyMedium, color = colors.textPrimary)
        Switch(checked = isKey, onCheckedChange = { isKey = it })
      }
      Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        Text("Cruza medianoche", style = MaterialTheme.typography.bodyMedium, color = colors.textSecondary)
        Switch(checked = crosses, onCheckedChange = { crosses = it })
      }

      SoloTextField(value = location, onValueChange = { location = it }, label = "Lugar (opc.)", placeholder = "Casa, Gym…")
      SoloTextField(value = notes, onValueChange = { notes = it }, label = "Notas (opc.)", singleLine = false, minLines = 2)

      SoloPrimaryButton(
        text = if (editing == null) "Crear bloque" else "Guardar cambios",
        loading = saving,
        onClick = { onSave(title, selectedCatId, isRecurring, weekdays, if (isRecurring) null else selectedDate, startTime, endTime, crosses, isKey, notes, location) },
        modifier = Modifier.fillMaxWidth(),
      )

      if (editing != null) {
        if (editing.isRecurring) {
          SoloAccentButton(
            text = "Mover horario solo hoy ($selectedDate)",
            tone = CategoryTone.DEEP_WORK,
            onClick = { onMoveOnlyToday(startTime, endTime) },
            modifier = Modifier.fillMaxWidth(),
          )
          OutlinedButton(
            onClick = onSkipToday,
            shape = RadiusSm,
            border = BorderStroke(1.dp, colors.borderDefault),
            modifier = Modifier.fillMaxWidth(),
          ) {
            Text("Omitir solo hoy", color = colors.textSecondary)
          }
        }
        OutlinedButton(
          onClick = onArchive,
          shape = RadiusSm,
          border = BorderStroke(1.dp, colors.statusDanger.copy(alpha = 0.45f)),
          modifier = Modifier.fillMaxWidth(),
        ) {
          Text("Eliminar bloque", color = colors.statusDanger)
        }
      }
    }
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun NewTaskSheet(
  columns: List<BoardColumnItem>,
  defaultColumnId: String,
  defaultDate: String,
  saving: Boolean,
  onDismiss: () -> Unit,
  onSave: (title: String, colId: String, priority: Int, date: String?, notes: String) -> Unit,
) {
  val colors = SoloDevTheme.colors
  var title by remember { mutableStateOf("") }
  var colId by remember { mutableStateOf(defaultColumnId) }
  var priority by remember { mutableIntStateOf(2) }
  var date by remember { mutableStateOf(defaultDate) }
  var notes by remember { mutableStateOf("") }

  ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = colors.surface1, contentColor = colors.textPrimary) {
    Column(
      modifier = Modifier.fillMaxWidth().imePadding().navigationBarsPadding().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).padding(bottom = 24.dp),
      verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
      Text("Nueva tarea Kanban", style = MaterialTheme.typography.headlineMedium, color = colors.textPrimary)
      SoloTextField(value = title, onValueChange = { title = it }, label = "Título", placeholder = "Ej: Postular a 3 vacantes Go")
      Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        columns.forEach { c ->
          val sel = c.id == colId
          Surface(
            onClick = { colId = c.id },
            shape = RadiusSm,
            color = if (sel) colors.deepWork.background else colors.controlBg,
            border = BorderStroke(1.dp, if (sel) colors.deepWork.border else colors.controlBorder),
            modifier = Modifier.weight(1f),
          ) {
            Text(c.name, style = MaterialTheme.typography.labelMedium, color = colors.textPrimary, modifier = Modifier.padding(vertical = 8.dp, horizontal = 6.dp), maxLines = 1)
          }
        }
      }
      Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        (1..4).forEach { p ->
          val sel = p == priority
          Surface(
            onClick = { priority = p },
            shape = RadiusSm,
            color = if (sel) colors.actionPrimaryBg else colors.controlBg,
            border = BorderStroke(1.dp, if (sel) colors.actionPrimaryBg else colors.controlBorder),
            modifier = Modifier.weight(1f),
          ) {
            Box(contentAlignment = Alignment.Center, modifier = Modifier.padding(vertical = 8.dp)) {
              Text("P$p", style = MaterialTheme.typography.labelMedium, color = if (sel) colors.actionPrimaryFg else colors.textPrimary)
            }
          }
        }
      }
      SoloDatePickerField(
        value = date,
        onValueChange = { date = it },
        label = "Fecha planificada (opc.)",
        placeholder = "Sin fecha",
        allowClear = true,
        tone = CategoryTone.STUDY,
      )
      SoloTextField(value = notes, onValueChange = { notes = it }, label = "Notas (opc.)", singleLine = false, minLines = 2)
      SoloPrimaryButton(
        text = "Crear tarea",
        loading = saving,
        onClick = { onSave(title, colId, priority, date.takeIf { it.isNotBlank() }, notes) },
        modifier = Modifier.fillMaxWidth(),
      )
    }
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun NewHabitSheet(
  categories: List<LifeCategoryItem>,
  saving: Boolean,
  onDismiss: () -> Unit,
  onSave: (name: String, catId: String?, polarity: String, kind: String, target: Double, unit: String, weight: Int) -> Unit,
) {
  val colors = SoloDevTheme.colors
  var name by remember { mutableStateOf("") }
  var polarity by remember { mutableStateOf("build") }
  var target by remember { mutableStateOf("1") }
  var unit by remember { mutableStateOf("") }
  var weight by remember { mutableIntStateOf(3) }
  var catId by remember { mutableStateOf(categories.firstOrNull()?.id) }

  ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = colors.surface1, contentColor = colors.textPrimary) {
    Column(
      modifier = Modifier.fillMaxWidth().imePadding().navigationBarsPadding().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).padding(bottom = 24.dp),
      verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
      Text("Nuevo hábito", style = MaterialTheme.typography.headlineMedium, color = colors.textPrimary)
      SoloTextField(value = name, onValueChange = { name = it }, label = "Nombre", placeholder = "Ej: Agua 3 L / 0 Shorts")
      Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        listOf("build" to "A construir", "avoid" to "A eliminar").forEach { (id, lbl) ->
          val sel = polarity == id
          Surface(
            onClick = { polarity = id },
            shape = RadiusSm,
            color = if (sel) colors.actionPrimaryBg else colors.controlBg,
            border = BorderStroke(1.dp, if (sel) colors.actionPrimaryBg else colors.controlBorder),
            modifier = Modifier.weight(1f),
          ) {
            Box(contentAlignment = Alignment.Center, modifier = Modifier.padding(vertical = 10.dp)) {
              Text(lbl, style = MaterialTheme.typography.labelLarge, color = if (sel) colors.actionPrimaryFg else colors.textPrimary)
            }
          }
        }
      }
      Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        SoloTextField(value = target, onValueChange = { target = it }, label = "Meta", keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.weight(1f))
        SoloTextField(value = unit, onValueChange = { unit = it }, label = "Unidad (opc.)", placeholder = "L / min", modifier = Modifier.weight(1f))
      }
      SoloTextField(value = weight.toString(), onValueChange = { weight = (it.toIntOrNull() ?: 3).coerceIn(1, 5) }, label = "Peso en punteo (1–5)", keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number))
      SoloPrimaryButton(
        text = "Guardar hábito",
        loading = saving,
        onClick = {
          onSave(name, catId, polarity, "check", target.replace(",", ".").toDoubleOrNull() ?: 1.0, unit, weight)
        },
        modifier = Modifier.fillMaxWidth(),
      )
    }
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun NewGoalSheet(
  saving: Boolean,
  onDismiss: () -> Unit,
  onSave: (title: String, priority: Int) -> Unit,
) {
  val colors = SoloDevTheme.colors
  var title by remember { mutableStateOf("") }
  var priority by remember { mutableIntStateOf(1) }

  ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = colors.surface1, contentColor = colors.textPrimary) {
    Column(
      modifier = Modifier.fillMaxWidth().imePadding().navigationBarsPadding().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).padding(bottom = 24.dp),
      verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
      Text("Nueva meta del ciclo", style = MaterialTheme.typography.headlineMedium, color = colors.textPrimary)
      SoloTextField(value = title, onValueChange = { title = it }, label = "Meta", placeholder = "Ej: Startup MVP en Go")
      Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        (1..3).forEach { p ->
          val sel = p == priority
          Surface(
            onClick = { priority = p },
            shape = RadiusSm,
            color = if (sel) colors.deepWork.background else colors.controlBg,
            border = BorderStroke(1.dp, if (sel) colors.deepWork.border else colors.controlBorder),
            modifier = Modifier.weight(1f),
          ) {
            Box(contentAlignment = Alignment.Center, modifier = Modifier.padding(vertical = 10.dp)) {
              Text("Top $p", style = MaterialTheme.typography.labelLarge, color = colors.textPrimary)
            }
          }
        }
      }
      SoloPrimaryButton(text = "Agregar meta", loading = saving, onClick = { onSave(title, priority) }, modifier = Modifier.fillMaxWidth())
    }
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun NewReminderSheet(
  defaultDate: String,
  saving: Boolean,
  onDismiss: () -> Unit,
  onSave: (title: String, body: String, date: String, time: String, daily: Boolean) -> Unit,
) {
  val colors = SoloDevTheme.colors
  var title by remember { mutableStateOf("") }
  var body by remember { mutableStateOf("") }
  var date by remember { mutableStateOf(defaultDate) }
  var time by remember { mutableStateOf("20:45") }
  var daily by remember { mutableStateOf(false) }

  ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = colors.surface1, contentColor = colors.textPrimary) {
    Column(
      modifier = Modifier.fillMaxWidth().imePadding().navigationBarsPadding().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).padding(bottom = 24.dp),
      verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
      Text("Nuevo recordatorio", style = MaterialTheme.typography.headlineMedium, color = colors.textPrimary)
      SoloTextField(value = title, onValueChange = { title = it }, label = "Título", placeholder = "Ej: Check-in nocturno")
      SoloTextField(value = body, onValueChange = { body = it }, label = "Mensaje (opc.)", placeholder = "Ej: Revisa hábitos y punteo")
      Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        SoloDatePickerField(
          value = date,
          onValueChange = { date = it },
          label = "Fecha",
          tone = CategoryTone.ROUTINE,
          modifier = Modifier.weight(1.3f),
        )
        SoloTimePickerField(
          value = time,
          onValueChange = { time = it },
          label = "Hora (La Paz)",
          tone = CategoryTone.ROUTINE,
          modifier = Modifier.weight(1f),
        )
      }
      Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        Text("Repetir todos los días", style = MaterialTheme.typography.bodyMedium, color = colors.textPrimary)
        Switch(checked = daily, onCheckedChange = { daily = it })
      }
      SoloPrimaryButton(text = "Programar recordatorio", loading = saving, onClick = { onSave(title, body, date, time, daily) }, modifier = Modifier.fillMaxWidth())
    }
  }
}
