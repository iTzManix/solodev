package com.solodev.app.feature.mind

import com.solodev.app.core.network.AmplifyBackendClient
import com.solodev.app.core.network.ApiResult
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.time.Instant

class MindRepository(private val client: AmplifyBackendClient) {

  suspend fun fetchOverview(referenceDate: String): ApiResult<MindOverviewPayload> {
    val params = buildJsonObject { put("p_reference_date", referenceDate) }
    return when (val res = client.rpc("mind_overview", params)) {
      is ApiResult.Success -> decodeSafe {
        client.json.decodeFromString<MindOverviewPayload>(res.data)
      }
      is ApiResult.Error -> res
    }
  }

  suspend fun createBook(
    title: String,
    author: String,
    totalPages: Int?,
    status: String,
    localDate: String,
  ): ApiResult<Unit> {
    val body = buildJsonObject {
      put("title", title.trim())
      put("author", author.trim())
      if (totalPages != null && totalPages > 0) put("total_pages", totalPages) else put("total_pages", JsonNull)
      put("current_page", 0)
      put("status", status)
      put("position", System.currentTimeMillis())
      if (status == "reading") put("started_on", localDate)
      if (status == "finished") put("finished_on", localDate)
    }
    return when (val res = client.restPost("books", body)) {
      is ApiResult.Success -> ApiResult.Success(Unit)
      is ApiResult.Error -> res
    }
  }

  suspend fun moveBookStatus(
    bookId: String,
    status: String,
    localDate: String,
    totalPages: Int?,
  ): ApiResult<Unit> {
    val body = buildJsonObject {
      put("status", status)
      if (status == "reading") put("started_on", localDate)
      if (status == "finished") {
        put("finished_on", localDate)
        if (totalPages != null && totalPages > 0) put("current_page", totalPages)
      }
    }
    return when (val res = client.restPatch("books?id=eq.$bookId", body)) {
      is ApiResult.Success -> ApiResult.Success(Unit)
      is ApiResult.Error -> res
    }
  }

  suspend fun archiveBook(bookId: String): ApiResult<Unit> {
    val body = buildJsonObject { put("archived_at", Instant.now().toString()) }
    return when (val res = client.restPatch("books?id=eq.$bookId", body)) {
      is ApiResult.Success -> ApiResult.Success(Unit)
      is ApiResult.Error -> res
    }
  }

  suspend fun logReadingSession(
    bookId: String,
    startedAtIso: String,
    localDate: String,
    minutes: Int,
    pageFrom: Int,
    pageTo: Int,
    note: String,
    markFinished: Boolean,
  ): ApiResult<Unit> {
    val params = buildJsonObject {
      put("p_book_id", bookId)
      put("p_started_at", startedAtIso)
      put("p_local_date", localDate)
      put("p_minutes", minutes.coerceAtLeast(1))
      put("p_page_from", pageFrom.coerceAtLeast(0))
      put("p_page_to", pageTo.coerceAtLeast(pageFrom))
      put("p_note", note.trim())
      put("p_mark_finished", markFinished)
    }
    return when (val res = client.rpc("log_reading_session", params)) {
      is ApiResult.Success -> ApiResult.Success(Unit)
      is ApiResult.Error -> res
    }
  }

  suspend fun saveBookNote(
    bookId: String,
    chapter: String,
    page: Int?,
    kind: String,
    contentMd: String,
  ): ApiResult<Unit> {
    val body = buildJsonObject {
      put("book_id", bookId)
      put("chapter", chapter.trim())
      if (page != null && page >= 0) put("page", page) else put("page", JsonNull)
      put("kind", kind)
      put("content_md", contentMd.trim())
    }
    return when (val res = client.restPost("book_notes", body)) {
      is ApiResult.Success -> ApiResult.Success(Unit)
      is ApiResult.Error -> res
    }
  }

  suspend fun listJournalEntries(templateKind: String = "all", limit: Int = 30): ApiResult<List<JournalEntryRow>> {
    val filter = if (templateKind != "all") "&template_kind=eq.$templateKind" else ""
    val path = "journal_entries?select=*&archived_at=is.null$filter&order=local_date.desc,created_at.desc&limit=$limit"
    return when (val res = client.restGet(path)) {
      is ApiResult.Success -> decodeSafe {
        client.json.decodeFromString<List<JournalEntryRow>>(res.data)
      }
      is ApiResult.Error -> res
    }
  }

  suspend fun saveJournalEntry(
    localDate: String,
    title: String,
    templateKind: String,
    contentMd: String,
    mood: Int?,
    energy: Int?,
  ): ApiResult<Unit> {
    val body = buildJsonObject {
      put("local_date", localDate)
      put("title", title.trim())
      put("template_kind", templateKind)
      put("content_md", contentMd.trim())
      if (mood != null) put("mood", mood.coerceIn(1, 5)) else put("mood", JsonNull)
      if (energy != null) put("energy", energy.coerceIn(1, 5)) else put("energy", JsonNull)
      put("tags", JsonArray(emptyList<JsonPrimitive>()))
    }
    return when (val res = client.restPost("journal_entries", body)) {
      is ApiResult.Success -> ApiResult.Success(Unit)
      is ApiResult.Error -> res
    }
  }

  suspend fun archiveJournalEntry(entryId: String): ApiResult<Unit> {
    val body = buildJsonObject { put("archived_at", Instant.now().toString()) }
    return when (val res = client.restPatch("journal_entries?id=eq.$entryId", body)) {
      is ApiResult.Success -> ApiResult.Success(Unit)
      is ApiResult.Error -> res
    }
  }

  suspend fun logMeditationSession(
    startedAtIso: String,
    localDate: String,
    minutes: Int,
    technique: String,
    note: String,
  ): ApiResult<Unit> {
    val params = buildJsonObject {
      put("p_started_at", startedAtIso)
      put("p_local_date", localDate)
      put("p_minutes", minutes.coerceAtLeast(1))
      put("p_technique", technique.trim())
      put("p_note", note.trim())
    }
    return when (val res = client.rpc("log_meditation_session", params)) {
      is ApiResult.Success -> ApiResult.Success(Unit)
      is ApiResult.Error -> res
    }
  }

  private inline fun <T> decodeSafe(block: () -> T): ApiResult<T> {
    return try {
      ApiResult.Success(block())
    } catch (e: Exception) {
      ApiResult.Error("Error procesando datos de Mente: ${e.localizedMessage ?: "formato inválido"}")
    }
  }
}
