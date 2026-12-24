package com.solodev.app.feature.fitness

import com.solodev.app.core.network.AmplifyBackendClient
import com.solodev.app.core.network.ApiResult
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import java.time.Instant

class FitnessRepository(private val client: AmplifyBackendClient) {

  suspend fun fetchSummary(referenceDate: String): ApiResult<FitnessSummaryPayload> {
    val params = buildJsonObject { put("p_reference_date", referenceDate) }
    return when (val res = client.rpc("fitness_summary", params)) {
      is ApiResult.Success -> decodeSafe {
        client.json.decodeFromString<FitnessSummaryPayload>(res.data)
      }
      is ApiResult.Error -> res
    }
  }

  suspend fun listSessions(kind: String = "all", limit: Int = 50): ApiResult<List<WorkoutSessionRow>> {
    val kindFilter = if (kind != "all") "&kind=eq.$kind" else ""
    val path = "workout_sessions?select=*&archived_at=is.null$kindFilter&order=local_date.desc,started_at.desc&limit=$limit"
    return when (val res = client.restGet(path)) {
      is ApiResult.Success -> decodeSafe {
        client.json.decodeFromString<List<WorkoutSessionRow>>(res.data)
      }
      is ApiResult.Error -> res
    }
  }

  suspend fun fetchSessionDetail(sessionId: String): ApiResult<WorkoutSessionDetail> {
    val sessionRes = client.restGet("workout_sessions?select=*&id=eq.$sessionId&limit=1")
    if (sessionRes is ApiResult.Error) return sessionRes
    val sessions = try {
      client.json.decodeFromString<List<WorkoutSessionRow>>((sessionRes as ApiResult.Success).data)
    } catch (e: Exception) {
      return ApiResult.Error("No se pudo leer la sesión: ${e.localizedMessage}")
    }
    val session = sessions.firstOrNull() ?: return ApiResult.Error("No se encontró la sesión.")

    val setsRes = client.restGet(
      "workout_sets?select=*&session_id=eq.$sessionId&order=exercise_order.asc,set_number.asc",
    )
    if (setsRes is ApiResult.Error) return setsRes
    val sets = try {
      client.json.decodeFromString<List<WorkoutSetRow>>((setsRes as ApiResult.Success).data)
    } catch (e: Exception) {
      return ApiResult.Error("No se pudieron leer las series: ${e.localizedMessage}")
    }

    val exerciseIds = sets.map { it.exerciseId }.distinct()
    val exMap = mutableMapOf<String, ExerciseRow>()
    if (exerciseIds.isNotEmpty()) {
      val joined = exerciseIds.joinToString(",")
      val exRes = client.restGet("exercises?select=*&id=in.($joined)")
      if (exRes is ApiResult.Success) {
        try {
          client.json.decodeFromString<List<ExerciseRow>>(exRes.data).forEach { exMap[it.id] = it }
        } catch (_: Exception) {
          // fallback names below
        }
      }
    }

    val grouped = linkedMapOf<String, MutableList<WorkoutSetRow>>()
    sets.forEach { set ->
      grouped.getOrPut(set.exerciseId) { mutableListOf() }.add(set)
    }
    val exercises = grouped.map { (exId, exSets) ->
      val meta = exMap[exId]
      WorkoutSessionDetailExercise(
        exerciseId = exId,
        name = meta?.nameEs?.ifBlank { meta.name } ?: meta?.name ?: "Ejercicio",
        musclePrimary = meta?.musclePrimary ?: "other",
        equipment = meta?.equipment ?: "",
        sets = exSets,
      )
    }

    return ApiResult.Success(WorkoutSessionDetail(session = session, exercises = exercises))
  }

  suspend fun saveWorkoutSession(draft: WorkoutSessionDraft): ApiResult<Unit> {
    val payloadElement = client.json.parseToJsonElement(client.json.encodeToString(draft))
    val params = buildJsonObject {
      put("p_payload", payloadElement)
    }
    return when (val res = client.rpc("save_workout_session", params)) {
      is ApiResult.Success -> ApiResult.Success(Unit)
      is ApiResult.Error -> res
    }
  }

  suspend fun archiveWorkoutSession(sessionId: String): ApiResult<Unit> {
    val body = buildJsonObject {
      put("archived_at", Instant.now().toString())
    }
    return when (val res = client.restPatch("workout_sessions?id=eq.$sessionId", body)) {
      is ApiResult.Success -> ApiResult.Success(Unit)
      is ApiResult.Error -> res
    }
  }

  suspend fun listExercises(): ApiResult<List<ExerciseRow>> {
    return when (val res = client.restGet("exercises?select=*&archived_at=is.null&order=name.asc&limit=300")) {
      is ApiResult.Success -> decodeSafe {
        client.json.decodeFromString<List<ExerciseRow>>(res.data)
      }
      is ApiResult.Error -> res
    }
  }

  suspend fun fetchExerciseProgression(exerciseId: String, limit: Int = 20): ApiResult<List<ExerciseProgressionPoint>> {
    val params = buildJsonObject {
      put("p_exercise_id", exerciseId)
      put("p_limit", limit)
    }
    return when (val res = client.rpc("exercise_progression", params)) {
      is ApiResult.Success -> decodeSafe {
        client.json.decodeFromString<List<ExerciseProgressionPoint>>(res.data)
      }
      is ApiResult.Error -> res
    }
  }

  suspend fun listBodyMetrics(limit: Int = 20): ApiResult<List<BodyMetricRow>> {
    return when (val res = client.restGet("body_metrics?select=*&order=local_date.desc&limit=$limit")) {
      is ApiResult.Success -> decodeSafe {
        client.json.decodeFromString<List<BodyMetricRow>>(res.data)
      }
      is ApiResult.Error -> res
    }
  }

  suspend fun upsertBodyMetric(
    localDate: String,
    weightKg: Double?,
    waistCm: Double?,
    bodyFatPct: Double?,
    note: String,
  ): ApiResult<Unit> {
    val body = buildJsonObject {
      put("local_date", localDate)
      if (weightKg != null) put("weight_kg", weightKg) else put("weight_kg", JsonNull)
      if (waistCm != null) put("waist_cm", waistCm) else put("waist_cm", JsonNull)
      if (bodyFatPct != null) put("body_fat_pct", bodyFatPct) else put("body_fat_pct", JsonNull)
      put("note", note.trim())
    }
    val res = client.restPost(
      path = "body_metrics?on_conflict=owner_id,local_date",
      body = body,
      prefer = "resolution=merge-duplicates,return=representation",
    )
    return when (res) {
      is ApiResult.Success -> ApiResult.Success(Unit)
      is ApiResult.Error -> res
    }
  }

  suspend fun listGoals(): ApiResult<List<FitnessGoalRow>> {
    return when (val res = client.restGet("fitness_goals?select=*&archived_at=is.null&order=created_at.asc")) {
      is ApiResult.Success -> decodeSafe {
        client.json.decodeFromString<List<FitnessGoalRow>>(res.data)
      }
      is ApiResult.Error -> res
    }
  }

  suspend fun createGoal(
    title: String,
    metric: String,
    targetValue: Double,
    deadline: String?,
  ): ApiResult<Unit> {
    val body = buildJsonObject {
      put("title", title.trim())
      put("metric", metric)
      put("target_value", targetValue)
      if (!deadline.isNullOrBlank()) put("deadline", deadline.trim()) else put("deadline", JsonNull)
      put("is_active", true)
    }
    return when (val res = client.restPost("fitness_goals", body)) {
      is ApiResult.Success -> ApiResult.Success(Unit)
      is ApiResult.Error -> res
    }
  }

  suspend fun archiveGoal(goalId: String): ApiResult<Unit> {
    val body = buildJsonObject {
      put("archived_at", Instant.now().toString())
      put("is_active", false)
    }
    return when (val res = client.restPatch("fitness_goals?id=eq.$goalId", body)) {
      is ApiResult.Success -> ApiResult.Success(Unit)
      is ApiResult.Error -> res
    }
  }

  suspend fun parseTile(
    jpegBytes: ByteArray,
    tileIndex: Int,
    totalTiles: Int,
  ): ApiResult<ParsedTilePayload> {
    val res = client.webApiPostMultipart("/api/fitness/parse-tile") {
      addFormDataPart(
        "tile",
        "tile-$tileIndex.jpg",
        jpegBytes.toRequestBody(JPEG_MEDIA),
      )
      addFormDataPart("tileIndex", tileIndex.toString())
      addFormDataPart("totalTiles", totalTiles.toString())
    }
    return when (res) {
      is ApiResult.Success -> decodeSafe {
        val parsed = client.json.decodeFromString<ParseTileApiResponse>(res.data)
        parsed.tile ?: error("Respuesta vacía de parse-tile.")
      }
      is ApiResult.Error -> res
    }
  }

  suspend fun parseText(text: String, localDate: String): ApiResult<WorkoutSessionDraft> {
    val body = buildJsonObject {
      put("text", text)
      put("local_date", localDate)
    }
    return when (val res = client.webApiPostJson("/api/fitness/parse-text", body)) {
      is ApiResult.Success -> decodeSafe {
        val parsed = client.json.decodeFromString<ParseTextApiResponse>(res.data)
        parsed.draft ?: error("No se pudo interpretar el texto.")
      }
      is ApiResult.Error -> res
    }
  }

  private inline fun <T> decodeSafe(block: () -> T): ApiResult<T> {
    return try {
      ApiResult.Success(block())
    } catch (e: Exception) {
      ApiResult.Error("Error procesando datos de ejercicio: ${e.localizedMessage ?: "formato inválido"}")
    }
  }

  companion object {
    private val JPEG_MEDIA = "image/jpeg".toMediaType()
  }
}
