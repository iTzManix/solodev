package com.solodev.app.feature.mind

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.solodev.app.core.network.ApiResult
import com.solodev.app.core.time.LaPazTime
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.time.Instant

data class MindUiState(
  val loading: Boolean = false,
  val saving: Boolean = false,
  val error: String? = null,
  val message: String? = null,
  val sessionExpired: Boolean = false,
  val overview: MindOverviewPayload? = null,
  val journalEntries: List<JournalEntryRow> = emptyList(),
  val selectedJournalFilter: String = "all",
)

class MindViewModel(private val repo: MindRepository) : ViewModel() {

  private val _ui = MutableStateFlow(MindUiState())
  val ui: StateFlow<MindUiState> = _ui.asStateFlow()

  private var loadedOnce = false

  fun ensureLoaded() {
    if (!loadedOnce) load()
  }

  fun load() {
    viewModelScope.launch {
      _ui.update { it.copy(loading = it.overview == null, error = null) }
      val ovRes = repo.fetchOverview(LaPazTime.todayLocalDate())
      val journalRes = repo.listJournalEntries(_ui.value.selectedJournalFilter)

      if (ovRes is ApiResult.Error && ovRes.unauthorized) {
        _ui.update { it.copy(loading = false, sessionExpired = true, error = ovRes.message) }
        return@launch
      }

      _ui.update { state ->
        loadedOnce = ovRes is ApiResult.Success
        state.copy(
          loading = false,
          error = (ovRes as? ApiResult.Error)?.message ?: (journalRes as? ApiResult.Error)?.message,
          overview = (ovRes as? ApiResult.Success)?.data ?: state.overview,
          journalEntries = (journalRes as? ApiResult.Success)?.data ?: state.journalEntries,
        )
      }
    }
  }

  fun createBook(title: String, author: String, pagesStr: String, status: String) {
    if (title.isBlank()) {
      _ui.update { it.copy(error = "Escribe el título del libro.") }
      return
    }
    viewModelScope.launch {
      _ui.update { it.copy(saving = true, error = null) }
      val res = repo.createBook(
        title = title,
        author = author,
        totalPages = pagesStr.toIntOrNull(),
        status = status,
        localDate = LaPazTime.todayLocalDate(),
      )
      when (res) {
        is ApiResult.Success -> {
          _ui.update { it.copy(saving = false, message = "Libro guardado.") }
          load()
        }
        is ApiResult.Error -> _ui.update { it.copy(saving = false, error = res.message) }
      }
    }
  }

  fun moveBookStatus(book: BookWithStats, newStatus: String) {
    viewModelScope.launch {
      when (val res = repo.moveBookStatus(book.id, newStatus, LaPazTime.todayLocalDate(), book.totalPages)) {
        is ApiResult.Success -> {
          _ui.update { it.copy(message = "Movido a ${MindLabels.bookStatusLabel(newStatus)}.") }
          load()
        }
        is ApiResult.Error -> _ui.update { it.copy(error = res.message) }
      }
    }
  }

  fun logReadingSession(
    bookId: String,
    startedAtIso: String?,
    minutes: Int,
    pageFrom: Int,
    pageTo: Int,
    note: String,
    markFinished: Boolean,
  ) {
    viewModelScope.launch {
      _ui.update { it.copy(saving = true, error = null) }
      val res = repo.logReadingSession(
        bookId = bookId,
        startedAtIso = startedAtIso ?: Instant.now().toString(),
        localDate = LaPazTime.todayLocalDate(),
        minutes = minutes,
        pageFrom = pageFrom,
        pageTo = pageTo,
        note = note,
        markFinished = markFinished,
      )
      when (res) {
        is ApiResult.Success -> {
          _ui.update { it.copy(saving = false, message = "Sesión de lectura guardada.") }
          load()
        }
        is ApiResult.Error -> _ui.update { it.copy(saving = false, error = res.message) }
      }
    }
  }

  fun saveBookNote(bookId: String, chapter: String, pageStr: String, content: String) {
    if (content.isBlank()) {
      _ui.update { it.copy(error = "Escribe la nota o cita del libro.") }
      return
    }
    viewModelScope.launch {
      _ui.update { it.copy(saving = true, error = null) }
      val res = repo.saveBookNote(bookId, chapter, pageStr.toIntOrNull(), "insight", content)
      when (res) {
        is ApiResult.Success -> {
          _ui.update { it.copy(saving = false, message = "Nota guardada.") }
          load()
        }
        is ApiResult.Error -> _ui.update { it.copy(saving = false, error = res.message) }
      }
    }
  }

  fun filterJournal(templateKind: String) {
    _ui.update { it.copy(selectedJournalFilter = templateKind) }
    viewModelScope.launch {
      when (val res = repo.listJournalEntries(templateKind)) {
        is ApiResult.Success -> _ui.update { it.copy(journalEntries = res.data) }
        is ApiResult.Error -> _ui.update { it.copy(error = res.message) }
      }
    }
  }

  fun saveJournalEntry(
    title: String,
    templateKind: String,
    content: String,
    mood: Int?,
    energy: Int?,
  ) {
    if (content.isBlank()) {
      _ui.update { it.copy(error = "Escribe tu entrada antes de guardar.") }
      return
    }
    viewModelScope.launch {
      _ui.update { it.copy(saving = true, error = null) }
      val res = repo.saveJournalEntry(
        localDate = LaPazTime.todayLocalDate(),
        title = title.ifBlank { MindLabels.journalTemplateLabel(templateKind) },
        templateKind = templateKind,
        contentMd = content,
        mood = mood,
        energy = energy,
      )
      when (res) {
        is ApiResult.Success -> {
          _ui.update { it.copy(saving = false, message = "Entrada guardada en tu diario.") }
          load()
        }
        is ApiResult.Error -> _ui.update { it.copy(saving = false, error = res.message) }
      }
    }
  }

  fun archiveJournalEntry(entryId: String) {
    viewModelScope.launch {
      when (val res = repo.archiveJournalEntry(entryId)) {
        is ApiResult.Success -> {
          _ui.update { it.copy(message = "Entrada eliminada.") }
          load()
        }
        is ApiResult.Error -> _ui.update { it.copy(error = res.message) }
      }
    }
  }

  fun logMeditationSession(
    startedAtIso: String?,
    minutes: Int,
    technique: String,
    note: String,
  ) {
    viewModelScope.launch {
      _ui.update { it.copy(saving = true, error = null) }
      val res = repo.logMeditationSession(
        startedAtIso = startedAtIso ?: Instant.now().toString(),
        localDate = LaPazTime.todayLocalDate(),
        minutes = minutes,
        technique = technique,
        note = note,
      )
      when (res) {
        is ApiResult.Success -> {
          _ui.update { it.copy(saving = false, message = "Meditación guardada ($minutes min).") }
          load()
        }
        is ApiResult.Error -> _ui.update { it.copy(saving = false, error = res.message) }
      }
    }
  }
}
