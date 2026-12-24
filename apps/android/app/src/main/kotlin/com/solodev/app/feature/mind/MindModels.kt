package com.solodev.app.feature.mind

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class MindOverviewPayload(
  @SerialName("reference_date") val referenceDate: String = "",
  val books: List<BookWithStats> = emptyList(),
  @SerialName("recent_reading_sessions") val recentReadingSessions: List<ReadingSessionWithBook> = emptyList(),
  @SerialName("recent_book_notes") val recentBookNotes: List<BookNoteWithBook> = emptyList(),
  @SerialName("reading_summary") val readingSummary: MindReadingSummary = MindReadingSummary(),
  @SerialName("meditation_summary") val meditationSummary: MindMeditationSummary = MindMeditationSummary(),
  @SerialName("journal_summary") val journalSummary: MindJournalSummary = MindJournalSummary(),
)

@Serializable
data class BookWithStats(
  val id: String = "",
  val title: String = "",
  val author: String = "",
  @SerialName("total_pages") val totalPages: Int? = null,
  @SerialName("current_page") val currentPage: Int = 0,
  val status: String = "to_read",
  @SerialName("reading_order") val readingOrder: Int? = null,
  val rating: Int? = null,
  val notes: String = "",
  @SerialName("sessions_count") val sessionsCount: Int = 0,
  @SerialName("total_minutes") val totalMinutes: Int = 0,
  @SerialName("notes_count") val notesCount: Int = 0,
)

@Serializable
data class ReadingSessionWithBook(
  val id: String = "",
  @SerialName("book_id") val bookId: String = "",
  @SerialName("book_title") val bookTitle: String = "",
  @SerialName("local_date") val localDate: String = "",
  val minutes: Int = 0,
  @SerialName("page_from") val pageFrom: Int = 0,
  @SerialName("page_to") val pageTo: Int = 0,
  val note: String = "",
)

@Serializable
data class BookNoteWithBook(
  val id: String = "",
  @SerialName("book_id") val bookId: String = "",
  @SerialName("book_title") val bookTitle: String = "",
  val chapter: String = "",
  val page: Int? = null,
  val kind: String = "insight",
  @SerialName("content_md") val contentMd: String = "",
)

@Serializable
data class MindReadingSummary(
  @SerialName("today_minutes") val todayMinutes: Int = 0,
  @SerialName("today_pages") val todayPages: Int = 0,
  @SerialName("minutes_7d") val minutes7d: Int = 0,
  @SerialName("minutes_30d") val minutes30d: Int = 0,
  @SerialName("pages_30d") val pages30d: Int = 0,
  @SerialName("current_streak") val currentStreak: Int = 0,
  @SerialName("best_streak") val bestStreak: Int = 0,
)

@Serializable
data class MindMeditationSummary(
  @SerialName("today_minutes") val todayMinutes: Int = 0,
  @SerialName("week_minutes") val weekMinutes: Int = 0,
  @SerialName("month_minutes") val monthMinutes: Int = 0,
  @SerialName("current_streak") val currentStreak: Int = 0,
  @SerialName("total_sessions") val totalSessions: Int = 0,
  @SerialName("recent_sessions") val recentSessions: List<MeditationSessionRow> = emptyList(),
)

@Serializable
data class MeditationSessionRow(
  val id: String = "",
  @SerialName("local_date") val localDate: String = "",
  val minutes: Int = 0,
  val technique: String = "Respiración",
  val note: String = "",
)

@Serializable
data class MindJournalSummary(
  @SerialName("total_entries") val totalEntries: Int = 0,
  @SerialName("entries_30d") val entries30d: Int = 0,
  @SerialName("last_entry_date") val lastEntryDate: String? = null,
)

@Serializable
data class JournalEntryRow(
  val id: String = "",
  @SerialName("local_date") val localDate: String = "",
  val title: String = "",
  @SerialName("template_kind") val templateKind: String = "free",
  @SerialName("content_md") val contentMd: String = "",
  val mood: Int? = null,
  val energy: Int? = null,
  val tags: List<String> = emptyList(),
)

object MindLabels {
  val bookStatuses = listOf(
    "reading" to "Leyendo",
    "to_read" to "Por leer",
    "finished" to "Terminados",
  )

  fun bookStatusLabel(status: String): String = when (status) {
    "reading" -> "Leyendo"
    "finished" -> "Terminado"
    else -> "Por leer"
  }

  val journalTemplates = listOf(
    "free" to "Libre",
    "morning" to "Mañana",
    "evening" to "Noche",
    "gratitude" to "Gratitud",
    "weekly_review" to "Revisión semanal",
  )

  fun journalTemplateLabel(kind: String): String = when (kind) {
    "morning" -> "Mañana"
    "evening" -> "Noche"
    "gratitude" -> "Gratitud"
    "weekly_review" -> "Revisión"
    else -> "Libre"
  }

  val meditationTechniques = listOf(
    "Respiración",
    "Mindfulness",
    "Escaneo corporal",
    "Enfoque",
  )

  val meditationPresets = listOf(5, 10, 15, 20, 30)
}
