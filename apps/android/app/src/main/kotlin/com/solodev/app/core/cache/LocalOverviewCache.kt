package com.solodev.app.core.cache

import android.content.Context
import com.solodev.app.feature.hoy.TodayOverviewPayload
import kotlinx.serialization.json.Json

data class CachedOverview(
  val overview: TodayOverviewPayload,
  val savedAtMs: Long,
  val isSameDay: Boolean,
)

/**
 * Local persistent snapshot cache for instant app startup and home widget rendering.
 * Never stores secrets; cleared on sign-out.
 */
class LocalOverviewCache(context: Context) {
  private val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

  fun saveTodayOverview(
    overview: TodayOverviewPayload,
    savedAtMs: Long = System.currentTimeMillis(),
  ) {
    val encoded = encodeOverview(cacheJson, overview)
    prefs.edit()
      .putString(KEY_TODAY_JSON, encoded)
      .putString(KEY_TODAY_DATE, overview.localDate)
      .putLong(KEY_SAVED_AT_MS, savedAtMs)
      .apply()
  }

  fun readTodayOverview(expectedLocalDate: String? = null): CachedOverview? {
    val raw = prefs.getString(KEY_TODAY_JSON, null) ?: return null
    val savedAtMs = prefs.getLong(KEY_SAVED_AT_MS, 0L)
    val cachedDate = prefs.getString(KEY_TODAY_DATE, null)
    val decoded = decodeOverview(cacheJson, raw) ?: return null
    val effectiveDate = cachedDate?.takeIf { it.isNotBlank() } ?: decoded.localDate
    val isSameDay = expectedLocalDate == null || effectiveDate == expectedLocalDate
    return CachedOverview(
      overview = decoded,
      savedAtMs = savedAtMs,
      isSameDay = isSameDay,
    )
  }

  fun clearAll() {
    prefs.edit().clear().apply()
  }

  companion object {
    private const val PREFS_NAME = "solodev_local_cache"
    private const val KEY_TODAY_JSON = "today_overview_json"
    private const val KEY_TODAY_DATE = "today_overview_date"
    private const val KEY_SAVED_AT_MS = "today_overview_saved_at_ms"

    val cacheJson: Json = Json {
      ignoreUnknownKeys = true
      coerceInputValues = true
      encodeDefaults = true
    }

    fun encodeOverview(json: Json, overview: TodayOverviewPayload): String {
      return json.encodeToString(TodayOverviewPayload.serializer(), overview)
    }

    fun decodeOverview(json: Json, raw: String): TodayOverviewPayload? {
      if (raw.isBlank()) return null
      return try {
        json.decodeFromString(TodayOverviewPayload.serializer(), raw)
      } catch (_: Exception) {
        null
      }
    }
  }
}
