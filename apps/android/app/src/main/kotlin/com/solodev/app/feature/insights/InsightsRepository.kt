package com.solodev.app.feature.insights

import com.solodev.app.core.network.AmplifyBackendClient
import com.solodev.app.core.network.ApiResult
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

class InsightsRepository(private val client: AmplifyBackendClient) {
  suspend fun fetchOverview(referenceDate: String, days: Int = 30): ApiResult<CrossModuleOverview> {
    val params = buildJsonObject {
      put("p_reference_date", referenceDate)
      put("p_days", days)
    }
    return when (val res = client.rpc("cross_module_overview", params)) {
      is ApiResult.Success -> {
        try {
          ApiResult.Success(client.json.decodeFromString<CrossModuleOverview>(res.data))
        } catch (e: Exception) {
          ApiResult.Error("No se pudo leer el resumen cruzado: ${e.localizedMessage}")
        }
      }
      is ApiResult.Error -> res
    }
  }

  suspend fun createWeeklyJournalDraft(
    localDate: String,
    overview: CrossModuleOverview,
  ): ApiResult<Unit> {
    val contentMd = buildWeeklyJournalMarkdown(
      review = overview.weeklyReview,
      weekStart = overview.weekStart,
      weekEnd = overview.weekEnd,
    )
    val payload = buildJsonObject {
      put("local_date", localDate)
      put("title", "Revisión semanal (${overview.weekStart} → ${overview.weekEnd})")
      put("template_kind", "weekly_review")
      put("content_md", contentMd)
      put("tags", JsonArray(listOf(JsonPrimitive("revision-semanal"), JsonPrimitive("automatica"))))
    }
    return when (val res = client.restPost("journal_entries", payload)) {
      is ApiResult.Success -> ApiResult.Success(Unit)
      is ApiResult.Error -> res
    }
  }

  suspend fun exportUserDataJson(): ApiResult<String> {
    return client.rpc("export_user_data")
  }
}
