package com.solodev.app.feature.mind

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.MenuBook
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.Pause
import androidx.compose.material.icons.outlined.PlayArrow
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.SelfImprovement
import androidx.compose.material.icons.outlined.Stop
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
import com.solodev.app.core.design.SoloPageHeader
import com.solodev.app.core.design.SoloPrimaryButton
import com.solodev.app.core.design.SoloTextField
import com.solodev.app.core.timers.MindTimerBus
import com.solodev.app.core.timers.MindTimerMode
import com.solodev.app.core.timers.MindTimerService
import com.solodev.app.core.timers.MindTimerSnapshot
import com.solodev.app.core.timers.formatTimerClock

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MindScreen(
  viewModel: MindViewModel,
  onBack: () -> Unit,
  onSessionExpired: () -> Unit = {},
) {
  val ui by viewModel.ui.collectAsState()
  val timer by MindTimerBus.state.collectAsState()
  val colors = SoloDevTheme.colors
  val context = LocalContext.current

  var activeTab by remember { mutableIntStateOf(0) } // 0=Libros, 1=Diario, 2=Meditación
  var bookStatusFilter by remember { mutableStateOf("reading") }
  var newBookSheetOpen by remember { mutableStateOf(false) }
  var readingSheetBook by remember { mutableStateOf<BookWithStats?>(null) }
  var readingSheetPrefillMin by remember { mutableIntStateOf(20) }
  var readingSheetStartedAt by remember { mutableStateOf<String?>(null) }
  var noteBookTarget by remember { mutableStateOf<BookWithStats?>(null) }
  var journalSheetOpen by remember { mutableStateOf(false) }

  LaunchedEffect(Unit) {
    viewModel.ensureLoaded()
  }

  LaunchedEffect(ui.sessionExpired) {
    if (ui.sessionExpired) onSessionExpired()
  }

  Column(
    modifier = Modifier
      .fillMaxSize()
      .background(colors.bgCanvas),
  ) {
    Box(modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp)) {
      SoloPageHeader(
        title = "Mente",
        description = "Libros, diario y meditación con timers en segundo plano.",
        icon = Icons.AutoMirrored.Outlined.MenuBook,
        tone = CategoryTone.STUDY,
        trailing = {
          Row {
            IconButton(onClick = { viewModel.load() }, modifier = Modifier.size(36.dp)) {
              Icon(Icons.Outlined.Refresh, contentDescription = "Recargar", tint = colors.textSecondary, modifier = Modifier.size(18.dp))
            }
            IconButton(onClick = onBack, modifier = Modifier.size(36.dp)) {
              Icon(Icons.AutoMirrored.Outlined.ArrowBack, contentDescription = "Volver", tint = colors.textPrimary, modifier = Modifier.size(20.dp))
            }
          }
        },
      )
    }

    // Tabs
    Row(
      modifier = Modifier
        .fillMaxWidth()
        .padding(horizontal = 16.dp, vertical = 4.dp),
      horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
      listOf("Libros", "Diario", "Meditación").forEachIndexed { idx, label ->
        val selected = activeTab == idx
        Surface(
          onClick = { activeTab = idx },
          shape = RadiusSm,
          color = if (selected) colors.study.background else colors.controlBg,
          border = BorderStroke(1.dp, if (selected) colors.study.border else colors.borderSubtle),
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
    }

    Column(modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
      ui.error?.let { SoloBanner(it, colors.statusDanger, colors.statusDangerBg) }
      ui.message?.let { SoloBanner(it, colors.statusSuccess, colors.statusSuccessBg) }
    }

    if (ui.loading && ui.overview == null) {
      Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        CircularProgressIndicator(color = colors.study.icon)
      }
    } else {
      when (activeTab) {
        0 -> BooksTab(
          ui = ui,
          timer = timer,
          statusFilter = bookStatusFilter,
          onFilterChange = { bookStatusFilter = it },
          onNewBook = { newBookSheetOpen = true },
          onStartReadingTimer = { book ->
            MindTimerService.startReading(context, book.id, book.title, book.currentPage)
          },
          onPauseResumeTimer = {
            val action = if (timer.running) MindTimerService.ACTION_PAUSE else MindTimerService.ACTION_RESUME
            MindTimerService.sendAction(context, action)
          },
          onFinishReadingTimer = {
            val elapsedMin = (timer.elapsedSeconds / 60).coerceAtLeast(1)
            val target = ui.overview?.books?.firstOrNull { it.id == timer.bookId }
            readingSheetStartedAt = timer.startedAtIso
            readingSheetPrefillMin = elapsedMin
            MindTimerService.sendAction(context, MindTimerService.ACTION_STOP)
            MindTimerBus.clearCompletedFlag()
            if (target != null) readingSheetBook = target
          },
          onLogSession = { book ->
            readingSheetStartedAt = null
            readingSheetPrefillMin = 20
            readingSheetBook = book
          },
          onAddNote = { book -> noteBookTarget = book },
          onMoveStatus = viewModel::moveBookStatus,
        )
        1 -> JournalTab(
          ui = ui,
          onFilter = viewModel::filterJournal,
          onNewEntry = { journalSheetOpen = true },
          onArchive = viewModel::archiveJournalEntry,
        )
        2 -> MeditationTab(
          ui = ui,
          timer = timer,
          onStartTimer = { mins, tech -> MindTimerService.startMeditation(context, mins, tech) },
          onPauseResume = {
            val action = if (timer.running) MindTimerService.ACTION_PAUSE else MindTimerService.ACTION_RESUME
            MindTimerService.sendAction(context, action)
          },
          onStopAndDiscard = {
            MindTimerService.sendAction(context, MindTimerService.ACTION_STOP)
            MindTimerBus.clearCompletedFlag()
          },
          onSaveSession = { mins, tech, note ->
            val started = timer.startedAtIso
            MindTimerService.sendAction(context, MindTimerService.ACTION_STOP)
            MindTimerBus.clearCompletedFlag()
            viewModel.logMeditationSession(started, mins, tech, note)
          },
        )
      }
    }
  }

  if (newBookSheetOpen) {
    NewBookSheet(
      saving = ui.saving,
      onDismiss = { newBookSheetOpen = false },
      onCreate = { title, author, pages, status ->
        newBookSheetOpen = false
        viewModel.createBook(title, author, pages, status)
      },
    )
  }

  readingSheetBook?.let { book ->
    LogReadingSheet(
      book = book,
      initialMinutes = readingSheetPrefillMin,
      saving = ui.saving,
      onDismiss = { readingSheetBook = null },
      onSave = { mins, pageFrom, pageTo, note, markFinished ->
        val startedAt = readingSheetStartedAt
        readingSheetBook = null
        viewModel.logReadingSession(book.id, startedAt, mins, pageFrom, pageTo, note, markFinished)
      },
    )
  }

  noteBookTarget?.let { book ->
    BookNoteSheet(
      book = book,
      saving = ui.saving,
      onDismiss = { noteBookTarget = null },
      onSave = { chapter, page, content ->
        noteBookTarget = null
        viewModel.saveBookNote(book.id, chapter, page, content)
      },
    )
  }

  if (journalSheetOpen) {
    NewJournalSheet(
      saving = ui.saving,
      onDismiss = { journalSheetOpen = false },
      onSave = { title, template, content, mood, energy ->
        journalSheetOpen = false
        viewModel.saveJournalEntry(title, template, content, mood, energy)
      },
    )
  }
}

@Composable
private fun BooksTab(
  ui: MindUiState,
  timer: MindTimerSnapshot,
  statusFilter: String,
  onFilterChange: (String) -> Unit,
  onNewBook: () -> Unit,
  onStartReadingTimer: (BookWithStats) -> Unit,
  onPauseResumeTimer: () -> Unit,
  onFinishReadingTimer: () -> Unit,
  onLogSession: (BookWithStats) -> Unit,
  onAddNote: (BookWithStats) -> Unit,
  onMoveStatus: (BookWithStats, String) -> Unit,
) {
  val colors = SoloDevTheme.colors
  val rs = ui.overview?.readingSummary
  val filtered = ui.overview?.books.orEmpty().filter { it.status == statusFilter }

  LazyColumn(
    modifier = Modifier.fillMaxSize(),
    contentPadding = PaddingValues(16.dp),
    verticalArrangement = Arrangement.spacedBy(10.dp),
  ) {
    // Active Reading Timer Banner
    if (timer.mode == MindTimerMode.READING) {
      item {
        SoloCard(contentPadding = PaddingValues(14.dp)) {
          Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
          ) {
            Column(modifier = Modifier.weight(1f)) {
              Text("Cronómetro activo (segundo plano)", style = MaterialTheme.typography.labelSmall, color = colors.study.icon)
              Text(timer.bookTitle ?: "Lectura", style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
            }
            Text(
              text = formatTimerClock(timer.elapsedSeconds),
              fontFamily = FontFamily.Monospace,
              fontWeight = FontWeight.Bold,
              fontSize = 22.sp,
              color = colors.textPrimary,
            )
          }
          Spacer(modifier = Modifier.height(10.dp))
          Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            SoloAccentButton(
              text = if (timer.running) "Pausar" else "Reanudar",
              tone = CategoryTone.STUDY,
              icon = if (timer.running) Icons.Outlined.Pause else Icons.Outlined.PlayArrow,
              onClick = onPauseResumeTimer,
              modifier = Modifier.weight(1f),
            )
            SoloPrimaryButton(
              text = "Terminar y guardar",
              icon = Icons.Outlined.Stop,
              onClick = onFinishReadingTimer,
              modifier = Modifier.weight(1.2f),
            )
          }
        }
      }
    }

    // KPIs
    item {
      Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        MindKpiCard("Hoy", "${rs?.todayMinutes ?: 0} min", "${rs?.todayPages ?: 0} págs", Modifier.weight(1f))
        MindKpiCard("7 días", "${rs?.minutes7d ?: 0} min", "${rs?.pages30d ?: 0} págs/30d", Modifier.weight(1f))
        MindKpiCard("Racha", "${rs?.currentStreak ?: 0} d", "Mejor: ${rs?.bestStreak ?: 0} d", Modifier.weight(1f))
      }
    }

    // Status filter + New button
    item {
      Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically,
      ) {
        MindLabels.bookStatuses.forEach { (key, label) ->
          val selected = statusFilter == key
          Surface(
            onClick = { onFilterChange(key) },
            shape = RadiusSm,
            color = if (selected) colors.study.background else colors.controlBg,
            border = BorderStroke(1.dp, if (selected) colors.study.border else colors.borderSubtle),
          ) {
            Text(label, style = MaterialTheme.typography.labelSmall, color = colors.textPrimary, modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp))
          }
        }
        Spacer(modifier = Modifier.weight(1f))
        SoloAccentButton(text = "Libro", tone = CategoryTone.STUDY, icon = Icons.Outlined.Add, onClick = onNewBook)
      }
    }

    if (filtered.isEmpty()) {
      item {
        Text("No hay libros en \"${MindLabels.bookStatusLabel(statusFilter)}\".", style = MaterialTheme.typography.bodyMedium, color = colors.textSecondary)
      }
    } else {
      items(filtered, key = { it.id }) { book ->
        SoloCard(contentPadding = PaddingValues(14.dp)) {
          Text(book.title, style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
          if (book.author.isNotBlank()) {
            Text(book.author, style = MaterialTheme.typography.labelSmall, color = colors.textSecondary)
          }
          val total = book.totalPages ?: 0
          if (total > 0) {
            val pct = (book.currentPage.toFloat() / total.toFloat()).coerceIn(0f, 1f)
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
                  .fillMaxWidth(pct)
                  .height(6.dp)
                  .clip(RoundedCornerShape(99.dp))
                  .background(colors.study.icon),
              )
            }
            Spacer(modifier = Modifier.height(3.dp))
            Text("Página ${book.currentPage} / $total (${(pct * 100).toInt()}%)", fontFamily = FontFamily.Monospace, fontSize = 11.sp, color = colors.textMuted)
          }
          Spacer(modifier = Modifier.height(8.dp))
          Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            if (book.status == "reading") {
              SoloAccentButton(
                text = "Timer",
                tone = CategoryTone.STUDY,
                icon = Icons.Outlined.PlayArrow,
                onClick = { onStartReadingTimer(book) },
                modifier = Modifier.weight(1f),
              )
              SoloAccentButton(
                text = "+ Sesión",
                tone = CategoryTone.ZINC,
                onClick = { onLogSession(book) },
                modifier = Modifier.weight(1f),
              )
              SoloAccentButton(
                text = "+ Nota",
                tone = CategoryTone.ZINC,
                onClick = { onAddNote(book) },
                modifier = Modifier.weight(1f),
              )
            } else if (book.status == "to_read") {
              SoloPrimaryButton(text = "Empezar", onClick = { onMoveStatus(book, "reading") }, modifier = Modifier.weight(1f))
            } else {
              SoloAccentButton(text = "+ Nota", tone = CategoryTone.ZINC, onClick = { onAddNote(book) }, modifier = Modifier.weight(1f))
            }
          }
        }
      }
    }
  }
}

@Composable
private fun JournalTab(
  ui: MindUiState,
  onFilter: (String) -> Unit,
  onNewEntry: () -> Unit,
  onArchive: (String) -> Unit,
) {
  val colors = SoloDevTheme.colors

  LazyColumn(
    modifier = Modifier.fillMaxSize(),
    contentPadding = PaddingValues(16.dp),
    verticalArrangement = Arrangement.spacedBy(10.dp),
  ) {
    item {
      SoloPrimaryButton(text = "Nueva entrada de diario", icon = Icons.Outlined.Add, onClick = onNewEntry, modifier = Modifier.fillMaxWidth())
    }
    item {
      Row(
        modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
      ) {
        (listOf("all" to "Todas") + MindLabels.journalTemplates).forEach { (key, label) ->
          val selected = ui.selectedJournalFilter == key
          Surface(
            onClick = { onFilter(key) },
            shape = RadiusSm,
            color = if (selected) colors.study.background else colors.controlBg,
            border = BorderStroke(1.dp, if (selected) colors.study.border else colors.borderSubtle),
          ) {
            Text(label, style = MaterialTheme.typography.labelSmall, color = colors.textPrimary, modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp))
          }
        }
      }
    }

    if (ui.journalEntries.isEmpty()) {
      item {
        Text("Aún no tienes entradas de diario en esta categoría.", style = MaterialTheme.typography.bodyMedium, color = colors.textSecondary)
      }
    } else {
      items(ui.journalEntries, key = { it.id }) { entry ->
        SoloCard(contentPadding = PaddingValues(14.dp)) {
          Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Column(modifier = Modifier.weight(1f)) {
              Text(entry.title, style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
              Text(
                "${entry.localDate} · ${MindLabels.journalTemplateLabel(entry.templateKind)}" +
                  (entry.mood?.let { " · Ánimo $it/5" } ?: "") +
                  (entry.energy?.let { " · Energía $it/5" } ?: ""),
                style = MaterialTheme.typography.labelSmall,
                color = colors.textMuted,
              )
            }
            IconButton(onClick = { onArchive(entry.id) }, modifier = Modifier.size(32.dp)) {
              Icon(Icons.Outlined.DeleteOutline, contentDescription = "Eliminar", tint = colors.textMuted, modifier = Modifier.size(16.dp))
            }
          }
          Spacer(modifier = Modifier.height(6.dp))
          Text(entry.contentMd, style = MaterialTheme.typography.bodyMedium, color = colors.textSecondary)
        }
      }
    }
  }
}

@Composable
private fun MeditationTab(
  ui: MindUiState,
  timer: MindTimerSnapshot,
  onStartTimer: (Int, String) -> Unit,
  onPauseResume: () -> Unit,
  onStopAndDiscard: () -> Unit,
  onSaveSession: (Int, String, String) -> Unit,
) {
  val colors = SoloDevTheme.colors
  val ms = ui.overview?.meditationSummary
  var selectedMinutes by remember { mutableIntStateOf(10) }
  var customMinutesText by remember { mutableStateOf("10") }
  var selectedTechnique by remember { mutableStateOf("Respiración") }
  var note by remember { mutableStateOf("") }

  val isMedActive = timer.mode == MindTimerMode.MEDITATION
  val displaySeconds = if (isMedActive) {
    (timer.targetSeconds - timer.elapsedSeconds).coerceAtLeast(0)
  } else {
    selectedMinutes * 60
  }

  LazyColumn(
    modifier = Modifier.fillMaxSize(),
    contentPadding = PaddingValues(16.dp),
    verticalArrangement = Arrangement.spacedBy(12.dp),
  ) {
    item {
      Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        MindKpiCard("Hoy", "${ms?.todayMinutes ?: 0} min", "Sesiones: ${ms?.totalSessions ?: 0}", Modifier.weight(1f))
        MindKpiCard("Semana", "${ms?.weekMinutes ?: 0} min", "Mes: ${ms?.monthMinutes ?: 0} min", Modifier.weight(1f))
        MindKpiCard("Racha", "${ms?.currentStreak ?: 0} d", "En vivo", Modifier.weight(1f))
      }
    }

    item {
      SoloCard {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
          Icon(Icons.Outlined.SelfImprovement, contentDescription = null, tint = colors.study.icon, modifier = Modifier.size(20.dp))
          Text(
            text = if (isMedActive && timer.completed) "¡Sesión completada!" else "Temporizador (funciona con pantalla bloqueada)",
            style = MaterialTheme.typography.titleMedium,
            color = colors.textPrimary,
          )
        }
        Spacer(modifier = Modifier.height(14.dp))
        Box(modifier = Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
          Text(
            text = formatTimerClock(displaySeconds),
            fontFamily = FontFamily.Monospace,
            fontWeight = FontWeight.Bold,
            fontSize = 48.sp,
            color = if (isMedActive && timer.completed) colors.statusSuccess else colors.textPrimary,
          )
        }
        Spacer(modifier = Modifier.height(14.dp))

        if (!isMedActive) {
          Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            MindLabels.meditationPresets.forEach { m ->
              val selected = selectedMinutes == m
              Surface(
                onClick = {
                  selectedMinutes = m
                  customMinutesText = m.toString()
                },
                shape = RadiusSm,
                color = if (selected) colors.study.background else colors.controlBg,
                border = BorderStroke(1.dp, if (selected) colors.study.border else colors.borderSubtle),
                modifier = Modifier.weight(1f),
              ) {
                Box(modifier = Modifier.padding(vertical = 8.dp), contentAlignment = Alignment.Center) {
                  Text("${m}m", fontFamily = FontFamily.Monospace, fontSize = 12.sp, color = colors.textPrimary)
                }
              }
            }
          }
          Spacer(modifier = Modifier.height(10.dp))
          Text("Duración personalizada (1–180 min)", style = MaterialTheme.typography.labelSmall, color = colors.textSecondary)
          Spacer(modifier = Modifier.height(6.dp))
          Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
          ) {
            listOf("-5" to -5, "-1" to -1).forEach { (lbl, delta) ->
              Surface(
                onClick = {
                  val next = (selectedMinutes + delta).coerceIn(1, 180)
                  selectedMinutes = next
                  customMinutesText = next.toString()
                },
                shape = RadiusSm,
                color = colors.controlBg,
                border = BorderStroke(1.dp, colors.controlBorder),
              ) {
                Text(lbl, fontFamily = FontFamily.Monospace, fontSize = 12.sp, color = colors.textPrimary, modifier = Modifier.padding(horizontal = 10.dp, vertical = 10.dp))
              }
            }
            SoloTextField(
              value = customMinutesText,
              onValueChange = { raw ->
                val digits = raw.filter(Char::isDigit).take(3)
                customMinutesText = digits
                val parsed = digits.toIntOrNull()
                if (parsed != null && parsed in 1..180) {
                  selectedMinutes = parsed
                }
              },
              label = "Minutos",
              keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number, imeAction = ImeAction.Done),
              keyboardActions = KeyboardActions(
                onDone = {
                  val clamped = (customMinutesText.toIntOrNull() ?: selectedMinutes).coerceIn(1, 180)
                  selectedMinutes = clamped
                  customMinutesText = clamped.toString()
                },
              ),
              modifier = Modifier.weight(1f),
            )
            listOf("+1" to 1, "+5" to 5).forEach { (lbl, delta) ->
              Surface(
                onClick = {
                  val next = (selectedMinutes + delta).coerceIn(1, 180)
                  selectedMinutes = next
                  customMinutesText = next.toString()
                },
                shape = RadiusSm,
                color = colors.controlBg,
                border = BorderStroke(1.dp, colors.controlBorder),
              ) {
                Text(lbl, fontFamily = FontFamily.Monospace, fontSize = 12.sp, color = colors.textPrimary, modifier = Modifier.padding(horizontal = 10.dp, vertical = 10.dp))
              }
            }
          }
          Spacer(modifier = Modifier.height(8.dp))
          Row(
            modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
          ) {
            MindLabels.meditationTechniques.forEach { tech ->
              val selected = selectedTechnique == tech
              Surface(
                onClick = { selectedTechnique = tech },
                shape = RadiusSm,
                color = if (selected) colors.routine.background else colors.controlBg,
                border = BorderStroke(1.dp, if (selected) colors.routine.border else colors.borderSubtle),
              ) {
                Text(tech, style = MaterialTheme.typography.labelSmall, color = colors.textPrimary, modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp))
              }
            }
          }
          Spacer(modifier = Modifier.height(12.dp))
          SoloPrimaryButton(
            text = "Iniciar ($selectedMinutes min)",
            icon = Icons.Outlined.PlayArrow,
            onClick = { onStartTimer(selectedMinutes, selectedTechnique) },
            modifier = Modifier.fillMaxWidth(),
          )
        } else if (timer.completed) {
          SoloTextField(value = note, onValueChange = { note = it }, label = "Nota breve (opcional)")
          Spacer(modifier = Modifier.height(8.dp))
          Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            SoloAccentButton(text = "Descartar", tone = CategoryTone.ZINC, onClick = onStopAndDiscard, modifier = Modifier.weight(1f))
            SoloPrimaryButton(
              text = "Guardar sesión",
              loading = ui.saving,
              onClick = {
                val mins = (timer.elapsedSeconds / 60).coerceAtLeast(1)
                onSaveSession(mins, timer.technique, note)
                note = ""
              },
              modifier = Modifier.weight(1.3f),
            )
          }
        } else {
          Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            SoloAccentButton(
              text = if (timer.running) "Pausar" else "Reanudar",
              tone = CategoryTone.STUDY,
              icon = if (timer.running) Icons.Outlined.Pause else Icons.Outlined.PlayArrow,
              onClick = onPauseResume,
              modifier = Modifier.weight(1f),
            )
            SoloPrimaryButton(
              text = "Finalizar y guardar",
              icon = Icons.Outlined.Stop,
              onClick = {
                val mins = (timer.elapsedSeconds / 60).coerceAtLeast(1)
                onSaveSession(mins, timer.technique, note)
                note = ""
              },
              modifier = Modifier.weight(1.2f),
            )
          }
        }
      }
    }

    val recent = ms?.recentSessions.orEmpty()
    if (recent.isNotEmpty()) {
      item {
        Text("Sesiones recientes", style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
      }
      items(recent.take(10), key = { it.id }) { s ->
        Row(
          modifier = Modifier
            .fillMaxWidth()
            .clip(RadiusSm)
            .background(colors.controlBg)
            .border(1.dp, colors.borderSubtle, RadiusSm)
            .padding(horizontal = 12.dp, vertical = 10.dp),
          horizontalArrangement = Arrangement.SpaceBetween,
        ) {
          Column {
            Text(s.technique, style = MaterialTheme.typography.bodyMedium, color = colors.textPrimary)
            Text(s.localDate, style = MaterialTheme.typography.labelSmall, color = colors.textMuted)
          }
          Text("${s.minutes} min", fontFamily = FontFamily.Monospace, fontSize = 13.sp, color = colors.study.icon)
        }
      }
    }
  }
}

@Composable
private fun MindKpiCard(label: String, value: String, meta: String, modifier: Modifier = Modifier) {
  val colors = SoloDevTheme.colors
  SoloCard(modifier = modifier, contentPadding = PaddingValues(10.dp)) {
    Text(label, style = MaterialTheme.typography.labelSmall, color = colors.textSecondary)
    Text(value, fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold, fontSize = 16.sp, color = colors.textPrimary)
    Text(meta, style = MaterialTheme.typography.labelSmall, color = colors.textMuted, maxLines = 1)
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun NewBookSheet(
  saving: Boolean,
  onDismiss: () -> Unit,
  onCreate: (title: String, author: String, pages: String, status: String) -> Unit,
) {
  val colors = SoloDevTheme.colors
  var title by remember { mutableStateOf("") }
  var author by remember { mutableStateOf("") }
  var pages by remember { mutableStateOf("") }
  var status by remember { mutableStateOf("reading") }

  ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = colors.surface1, contentColor = colors.textPrimary) {
    Column(
      modifier = Modifier.fillMaxWidth().imePadding().navigationBarsPadding().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).padding(bottom = 24.dp),
      verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
      Text("Nuevo libro", style = MaterialTheme.typography.headlineMedium, color = colors.textPrimary)
      SoloTextField(title, { title = it }, "Título")
      SoloTextField(author, { author = it }, "Autor")
      SoloTextField(pages, { pages = it.filter(Char::isDigit) }, "Páginas totales (opcional)", keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number))
      Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        MindLabels.bookStatuses.forEach { (key, label) ->
          val selected = status == key
          Surface(
            onClick = { status = key },
            shape = RadiusSm,
            color = if (selected) colors.study.background else colors.controlBg,
            border = BorderStroke(1.dp, if (selected) colors.study.border else colors.borderSubtle),
          ) {
            Text(label, style = MaterialTheme.typography.labelSmall, color = colors.textPrimary, modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp))
          }
        }
      }
      SoloPrimaryButton(text = "Guardar libro", loading = saving, onClick = { onCreate(title, author, pages, status) }, modifier = Modifier.fillMaxWidth())
    }
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun LogReadingSheet(
  book: BookWithStats,
  initialMinutes: Int,
  saving: Boolean,
  onDismiss: () -> Unit,
  onSave: (mins: Int, pageFrom: Int, pageTo: Int, note: String, markFinished: Boolean) -> Unit,
) {
  val colors = SoloDevTheme.colors
  var minsStr by remember { mutableStateOf(initialMinutes.coerceAtLeast(1).toString()) }
  var fromStr by remember { mutableStateOf(book.currentPage.toString()) }
  var toStr by remember { mutableStateOf((book.currentPage + 10).toString()) }
  var note by remember { mutableStateOf("") }
  var markFinished by remember { mutableStateOf(false) }

  ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = colors.surface1, contentColor = colors.textPrimary) {
    Column(
      modifier = Modifier.fillMaxWidth().imePadding().navigationBarsPadding().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).padding(bottom = 24.dp),
      verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
      Text("Registrar lectura", style = MaterialTheme.typography.headlineMedium, color = colors.textPrimary)
      Text(book.title, style = MaterialTheme.typography.bodyMedium, color = colors.textSecondary)
      Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        SoloTextField(minsStr, { minsStr = it.filter(Char::isDigit) }, "Minutos", keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.weight(1f))
        SoloTextField(fromStr, { fromStr = it.filter(Char::isDigit) }, "Desde pág.", keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.weight(1f))
        SoloTextField(toStr, { toStr = it.filter(Char::isDigit) }, "Hasta pág.", keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.weight(1f))
      }
      SoloTextField(note, { note = it }, "Nota / idea clave (opcional)", singleLine = false, minLines = 2)
      Row(verticalAlignment = Alignment.CenterVertically) {
        Checkbox(checked = markFinished, onCheckedChange = { markFinished = it })
        Text("Marcar libro como terminado", style = MaterialTheme.typography.bodySmall, color = colors.textPrimary)
      }
      SoloPrimaryButton(
        text = "Guardar sesión",
        loading = saving,
        onClick = {
          onSave(
            minsStr.toIntOrNull() ?: 1,
            fromStr.toIntOrNull() ?: 0,
            toStr.toIntOrNull() ?: 0,
            note,
            markFinished,
          )
        },
        modifier = Modifier.fillMaxWidth(),
      )
    }
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun BookNoteSheet(
  book: BookWithStats,
  saving: Boolean,
  onDismiss: () -> Unit,
  onSave: (chapter: String, page: String, content: String) -> Unit,
) {
  val colors = SoloDevTheme.colors
  var chapter by remember { mutableStateOf("") }
  var page by remember { mutableStateOf(book.currentPage.toString()) }
  var content by remember { mutableStateOf("") }

  ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = colors.surface1, contentColor = colors.textPrimary) {
    Column(
      modifier = Modifier.fillMaxWidth().imePadding().navigationBarsPadding().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).padding(bottom = 24.dp),
      verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
      Text("Nota de libro", style = MaterialTheme.typography.headlineMedium, color = colors.textPrimary)
      Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        SoloTextField(chapter, { chapter = it }, "Capítulo (opc.)", modifier = Modifier.weight(1.3f))
        SoloTextField(page, { page = it.filter(Char::isDigit) }, "Página", keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.weight(0.7f))
      }
      SoloTextField(content, { content = it }, "Idea, resumen o cita", singleLine = false, minLines = 4)
      SoloPrimaryButton(text = "Guardar nota", loading = saving, onClick = { onSave(chapter, page, content) }, modifier = Modifier.fillMaxWidth())
    }
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun NewJournalSheet(
  saving: Boolean,
  onDismiss: () -> Unit,
  onSave: (title: String, template: String, content: String, mood: Int?, energy: Int?) -> Unit,
) {
  val colors = SoloDevTheme.colors
  var title by remember { mutableStateOf("") }
  var template by remember { mutableStateOf("free") }
  var content by remember { mutableStateOf("") }
  var mood by remember { mutableStateOf("4") }
  var energy by remember { mutableStateOf("4") }

  ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = colors.surface1, contentColor = colors.textPrimary) {
    Column(
      modifier = Modifier.fillMaxWidth().imePadding().navigationBarsPadding().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).padding(bottom = 24.dp),
      verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
      Text("Nueva entrada de diario", style = MaterialTheme.typography.headlineMedium, color = colors.textPrimary)
      Row(
        modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
      ) {
        MindLabels.journalTemplates.forEach { (key, label) ->
          val selected = template == key
          Surface(
            onClick = { template = key },
            shape = RadiusSm,
            color = if (selected) colors.study.background else colors.controlBg,
            border = BorderStroke(1.dp, if (selected) colors.study.border else colors.borderSubtle),
          ) {
            Text(label, style = MaterialTheme.typography.labelSmall, color = colors.textPrimary, modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp))
          }
        }
      }
      SoloTextField(title, { title = it }, "Título (opcional)")
      SoloTextField(content, { content = it }, "Escribe tus pensamientos", singleLine = false, minLines = 5)
      Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        SoloTextField(mood, { mood = it.filter(Char::isDigit).take(1) }, "Ánimo (1-5)", keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.weight(1f))
        SoloTextField(energy, { energy = it.filter(Char::isDigit).take(1) }, "Energía (1-5)", keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.weight(1f))
      }
      SoloPrimaryButton(
        text = "Guardar entrada",
        loading = saving,
        onClick = { onSave(title, template, content, mood.toIntOrNull(), energy.toIntOrNull()) },
        modifier = Modifier.fillMaxWidth(),
      )
    }
  }
}
