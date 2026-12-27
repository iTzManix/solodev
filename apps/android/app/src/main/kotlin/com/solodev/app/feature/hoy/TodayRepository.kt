package com.solodev.app.feature.hoy

import com.solodev.app.core.network.AmplifyBackendClient
import com.solodev.app.core.network.ApiResult
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import java.time.Instant

class TodayRepository(
  private val client: AmplifyBackendClient,
) {
  suspend fun fetchTodayOverview(localDate: String): ApiResult<TodayOverviewPayload> {
    val params = buildJsonObject { put("p_local_date", localDate) }
    return when (val res = client.rpc("today_overview", params)) {
      is ApiResult.Error -> res
      is ApiResult.Success -> {
        try {
          val parsed = client.json.decodeFromString(TodayOverviewPayload.serializer(), res.data)
          ApiResult.Success(parsed)
        } catch (e: Exception) {
          ApiResult.Error("No se pudo interpretar el resumen de hoy: ${e.localizedMessage ?: "formato inválido"}")
        }
      }
    }
  }

  suspend fun upsertHabitLog(
    habitId: String,
    localDate: String,
    status: String,
    value: Double? = null,
  ): ApiResult<Unit> {
    val payload = buildJsonObject {
      put("habit_id", habitId)
      put("local_date", localDate)
      put("status", status)
      if (value != null) put("value", value)
    }
    return when (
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

  suspend fun deleteHabitLog(habitId: String, localDate: String): ApiResult<Unit> {
    return when (
      val res = client.restDelete("habit_logs?habit_id=eq.$habitId&local_date=eq.$localDate")
    ) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }

  suspend fun toggleTaskCompletion(taskId: String, markDone: Boolean): ApiResult<Unit> {
    val payload = buildJsonObject {
      if (markDone) {
        put("completed_at", Instant.now().toString())
      } else {
        put("completed_at", null as String?)
      }
    }
    return when (
      val res = client.restPatch(
        path = "tasks?id=eq.$taskId",
        body = payload,
        prefer = "return=minimal",
      )
    ) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }

  suspend fun saveCheckin(
    localDate: String,
    score: Int,
    mood: Int?,
    energy: Int?,
    sleepHours: Double?,
    winsNote: String,
    improveNote: String,
    confirmAvoidHabitIds: List<String>,
  ): ApiResult<Unit> {
    if (confirmAvoidHabitIds.isNotEmpty()) {
      val batch = buildJsonArray {
        confirmAvoidHabitIds.forEach { habitId ->
          add(
            buildJsonObject {
              put("habit_id", habitId)
              put("local_date", localDate)
              put("status", "done")
            },
          )
        }
      }
      val batchRes = client.restPost(
        path = "habit_logs?on_conflict=habit_id,local_date",
        body = batch,
        prefer = "resolution=merge-duplicates,return=minimal",
      )
      if (batchRes is ApiResult.Error) return batchRes
    }

    val payload = buildJsonObject {
      put("local_date", localDate)
      put("score", score.coerceIn(0, 100))
      if (mood != null) put("mood", mood)
      if (energy != null) put("energy", energy)
      if (sleepHours != null) put("sleep_hours", sleepHours)
      put("wins_note", winsNote.trim())
      put("improve_note", improveNote.trim())
      put("checked_in_at", Instant.now().toString())
    }

    return when (
      val res = client.restPost(
        path = "daily_checkins?on_conflict=owner_id,local_date",
        body = payload,
        prefer = "resolution=merge-duplicates,return=minimal",
      )
    ) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }

  suspend fun addWaterLog(localDate: String, amountMl: Int = 250): ApiResult<Unit> {
    val payload = buildJsonObject {
      put("local_date", localDate)
      put("amount_ml", amountMl.coerceIn(50, 5000))
      put("logged_at", Instant.now().toString())
    }
    return when (
      val res = client.restPost(
        path = "water_logs",
        body = payload,
        prefer = "return=minimal",
      )
    ) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }

  suspend fun updateNotificationPrefs(
    prefs: ProactiveNotificationPrefs,
  ): ApiResult<Unit> {
    val ownerId = when (val who = client.restGet("profiles?select=owner_id&limit=1")) {
      is ApiResult.Error -> return who
      is ApiResult.Success -> {
        runCatching {
          client.json.parseToJsonElement(who.data)
            .jsonArray.firstOrNull()
            ?.jsonObject?.get("owner_id")
            ?.jsonPrimitive?.content
        }.getOrNull()
      }
    }
    if (ownerId.isNullOrBlank()) {
      return ApiResult.Error("No se encontró el perfil activo para sincronizar preferencias.")
    }

    val prefsElement = client.json.encodeToJsonElement(
      ProactiveNotificationPrefs.serializer(),
      prefs,
    )
    val payload = buildJsonObject {
      put("notification_prefs", prefsElement)
    }
    return when (
      val res = client.restPatch(
        path = "profiles?owner_id=eq.$ownerId",
        body = payload,
        prefer = "return=minimal",
      )
    ) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }
}
