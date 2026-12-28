package com.solodev.app.feature.nutrition

import com.solodev.app.core.network.AmplifyBackendClient
import com.solodev.app.core.network.ApiResult
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import java.net.URLEncoder
import java.nio.charset.StandardCharsets
import java.time.Instant
import java.time.LocalDate

class NutritionRepository(private val client: AmplifyBackendClient) {

  suspend fun ensureBootstrap(): ApiResult<Unit> {
    return when (val res = client.rpc("ensure_nutrition_bootstrap")) {
      is ApiResult.Success -> ApiResult.Success(Unit)
      is ApiResult.Error -> res
    }
  }

  suspend fun fetchOverview(referenceDate: String): ApiResult<NutritionOverviewPayload> {
    val params = buildJsonObject { put("p_reference_date", referenceDate) }
    return when (val res = client.rpc("nutrition_overview", params)) {
      is ApiResult.Success -> decodeSafe {
        client.json.decodeFromString<NutritionOverviewPayload>(res.data)
      }
      is ApiResult.Error -> res
    }
  }

  suspend fun saveMealLog(
    localDate: String,
    slot: String,
    entryMode: String,
    label: String,
    kcal: Double,
    proteinG: Double,
    carbsG: Double,
    fatG: Double,
    isCleanMeal: Boolean,
    ruleOneThirdOk: Boolean,
    foodId: String? = null,
    grams: Double? = null,
    aiItems: List<MealPhotoItem> = emptyList(),
    notes: String = "",
  ): ApiResult<Unit> {
    val safeMode = normalizeMealEntryMode(entryMode)
    val aiItemsJson = JsonArray(
      aiItems.map { item ->
        buildJsonObject {
          put("name", item.name.trim())
          put("est_grams", item.estGrams)
          put("kcal", item.kcal)
          put("protein_g", item.proteinG)
          put("carbs_g", item.carbsG)
          put("fat_g", item.fatG)
          put("quantity", item.quantity)
          put("unit", item.unit)
          put("portion_label", item.portionLabel)
          put("source", item.source)
          put("source_label", item.sourceLabel.ifBlank { mealSourceBadge(item.source) })
          if (!item.sourceUrl.isNullOrBlank()) put("source_url", item.sourceUrl)
          if (item.gramsPerUnit != null) put("grams_per_unit", item.gramsPerUnit)
          item.per100g?.let { p100 ->
            put(
              "per_100g",
              buildJsonObject {
                put("kcal", p100.kcal)
                put("protein_g", p100.proteinG)
                put("carbs_g", p100.carbsG)
                put("fat_g", p100.fatG)
              },
            )
          }
        }
      },
    )
    val body = buildJsonObject {
      put("local_date", localDate)
      put("eaten_at", Instant.now().toString())
      put("slot", slot)
      put("entry_mode", safeMode)
      put("label", label.trim())
      if (!foodId.isNullOrBlank()) put("food_id", foodId) else put("food_id", JsonNull)
      if (grams != null && grams > 0.0) put("grams", grams) else put("grams", JsonNull)
      put("kcal", kcal)
      put("protein_g", proteinG)
      put("carbs_g", carbsG)
      put("fat_g", fatG)
      put("is_clean_meal", isCleanMeal)
      put("rule_one_third_ok", ruleOneThirdOk)
      put("ai_items", aiItemsJson)
      put("notes", notes.trim())
    }
    return when (val res = client.restPost("meal_logs", body)) {
      is ApiResult.Success -> ApiResult.Success(Unit)
      is ApiResult.Error -> res
    }
  }

  suspend fun deleteMealLog(id: String): ApiResult<Unit> {
    return when (val res = client.restDelete("meal_logs?id=eq.$id")) {
      is ApiResult.Success -> ApiResult.Success(Unit)
      is ApiResult.Error -> res
    }
  }

  suspend fun repeatYesterdayMeals(todayLocalDate: String): ApiResult<Int> {
    val yesterday = try {
      LocalDate.parse(todayLocalDate).minusDays(1).toString()
    } catch (_: Exception) {
      return ApiResult.Error("Fecha inválida.")
    }
    val readRes = client.restGet("meal_logs?select=*&local_date=eq.$yesterday&order=eaten_at.asc")
    if (readRes is ApiResult.Error) return readRes
    val rows = try {
      client.json.decodeFromString<List<MealLogRow>>((readRes as ApiResult.Success).data)
    } catch (e: Exception) {
      return ApiResult.Error("Error leyendo comidas de ayer: ${e.localizedMessage}")
    }
    if (rows.isEmpty()) {
      return ApiResult.Error("No registraste comidas ayer.")
    }

    val nowIso = Instant.now().toString()
    val payload = JsonArray(
      rows.map { r ->
        buildJsonObject {
          put("local_date", todayLocalDate)
          put("eaten_at", nowIso)
          put("slot", r.slot)
          put("entry_mode", r.entryMode)
          put("label", r.label)
          if (!r.foodId.isNullOrBlank()) put("food_id", r.foodId) else put("food_id", JsonNull)
          if (r.grams != null) put("grams", r.grams) else put("grams", JsonNull)
          put("kcal", r.kcal)
          put("protein_g", r.proteinG)
          put("carbs_g", r.carbsG)
          put("fat_g", r.fatG)
          put("is_clean_meal", r.isCleanMeal)
          put("rule_one_third_ok", r.ruleOneThirdOk)
          put("notes", r.notes)
        }
      },
    )
    return when (val insertRes = client.restPost("meal_logs", payload)) {
      is ApiResult.Success -> ApiResult.Success(rows.size)
      is ApiResult.Error -> insertRes
    }
  }

  suspend fun logWater(localDate: String, amountMl: Int): ApiResult<Unit> {
    val body = buildJsonObject {
      put("local_date", localDate)
      put("amount_ml", amountMl)
      put("logged_at", Instant.now().toString())
    }
    return when (val res = client.restPost("water_logs", body)) {
      is ApiResult.Success -> ApiResult.Success(Unit)
      is ApiResult.Error -> res
    }
  }

  suspend fun resetTodayWater(localDate: String): ApiResult<Unit> {
    return when (val res = client.restDelete("water_logs?local_date=eq.$localDate")) {
      is ApiResult.Success -> ApiResult.Success(Unit)
      is ApiResult.Error -> res
    }
  }

  suspend fun searchFoods(query: String, source: String = "all"): ApiResult<List<NormalizedFoodCandidate>> {
    val encodedQ = URLEncoder.encode(query.trim(), StandardCharsets.UTF_8.name())
    val path = "/api/nutrition/search?q=$encodedQ&source=$source"
    return when (val res = client.webApiGet(path)) {
      is ApiResult.Success -> decodeSafe {
        client.json.decodeFromString<FoodSearchApiResponse>(res.data).results
      }
      is ApiResult.Error -> res
    }
  }

  suspend fun lookupBarcode(barcode: String): ApiResult<NormalizedFoodCandidate> {
    val encoded = URLEncoder.encode(barcode.trim(), StandardCharsets.UTF_8.name())
    return when (val res = client.webApiGet("/api/nutrition/barcode/$encoded")) {
      is ApiResult.Success -> decodeSafe {
        val parsed = client.json.decodeFromString<BarcodeApiResponse>(res.data)
        parsed.product ?: error("Producto no encontrado.")
      }
      is ApiResult.Error -> res
    }
  }

  suspend fun parseMealPhoto(jpegBytes: ByteArray, slot: String): ApiResult<MealPhotoDraft> {
    val res = client.webApiPostMultipart("/api/nutrition/parse-meal-photo") {
      addFormDataPart("photo", "meal.jpg", jpegBytes.toRequestBody(JPEG_MEDIA))
      addFormDataPart("slot", slot)
    }
    return when (res) {
      is ApiResult.Success -> decodeSafe {
        val parsed = client.json.decodeFromString<ParseMealPhotoApiResponse>(res.data)
        parsed.draft ?: error("No se pudo analizar el plato.")
      }
      is ApiResult.Error -> res
    }
  }

  suspend fun parseMealAudio(wavBytes: ByteArray, slot: String? = null): ApiResult<MealPhotoDraft> {
    if (wavBytes.isEmpty()) {
      return ApiResult.Error("No se capturó audio. Mantén la grabación al menos 1 segundo.")
    }
    if (wavBytes.size > MAX_AUDIO_BYTES) {
      return ApiResult.Error("El audio supera el límite de 4 MB.")
    }
    val res = client.webApiPostMultipart("/api/nutrition/parse-meal") {
      addFormDataPart("audio", "meal.wav", wavBytes.toRequestBody(WAV_MEDIA))
      if (!slot.isNullOrBlank()) addFormDataPart("slot", slot)
    }
    return when (res) {
      is ApiResult.Success -> decodeSafe {
        val parsed = client.json.decodeFromString<ParseMealPhotoApiResponse>(res.data)
        parsed.draft ?: error("No se pudo interpretar el audio de la comida.")
      }
      is ApiResult.Error -> res
    }
  }

  suspend fun parseMealText(text: String, slot: String? = null): ApiResult<MealPhotoDraft> {
    val payload = buildJsonObject {
      put("text", text.trim())
      if (!slot.isNullOrBlank()) put("slot", slot)
    }
    return when (val res = client.webApiPostJson("/api/nutrition/parse-meal", payload)) {
      is ApiResult.Success -> decodeSafe {
        val parsed = client.json.decodeFromString<ParseMealPhotoApiResponse>(res.data)
        parsed.draft ?: error("No se pudo interpretar la comida.")
      }
      is ApiResult.Error -> res
    }
  }

  suspend fun saveFoodToCatalog(candidate: NormalizedFoodCandidate): ApiResult<String> {
    if (candidate.localId != null) return ApiResult.Success(candidate.localId)
    val safeSource = normalizeFoodExternalSource(candidate.externalSource)
    val safeExternalId = if (safeSource == "custom") null else candidate.externalId
    val body = buildJsonObject {
      put("external_source", safeSource)
      if (!safeExternalId.isNullOrBlank()) put("external_id", safeExternalId) else put("external_id", JsonNull)
      if (!candidate.barcode.isNullOrBlank()) put("barcode", candidate.barcode) else put("barcode", JsonNull)
      put("name", candidate.name.take(200))
      put("name_es", candidate.nameEs.ifBlank { candidate.name }.take(200))
      put("brand", candidate.brand.take(140))
      put("category", candidate.category.take(100))
      put("kcal_100g", candidate.kcal100g.coerceIn(0.0, 1200.0))
      put("protein_100g", candidate.protein100g.coerceIn(0.0, 100.0))
      put("carbs_100g", candidate.carbs100g.coerceIn(0.0, 100.0))
      put("fat_100g", candidate.fat100g.coerceIn(0.0, 100.0))
      if (candidate.fiber100g != null) put("fiber_100g", candidate.fiber100g)
      if (candidate.sugar100g != null) put("sugar_100g", candidate.sugar100g)
      if (candidate.sodiumMg100g != null) put("sodium_mg_100g", candidate.sodiumMg100g)
      if (!candidate.nutriscore.isNullOrBlank()) put("nutriscore", candidate.nutriscore)
      put("is_clean", candidate.isClean)
    }
    return when (val res = client.restPost("foods", body)) {
      is ApiResult.Success -> decodeSafe {
        val arr = client.json.parseToJsonElement(res.data).jsonArray
        arr.first().jsonObject["id"]?.jsonPrimitive?.content ?: error("ID vacío")
      }.also { result ->
        if (result is ApiResult.Success && candidate.servings.isNotEmpty()) {
          val foodId = result.data
          val serv = candidate.servings.firstOrNull { it.isDefault } ?: candidate.servings.first()
          if (serv.grams > 0.0) {
            client.restPost(
              "food_servings",
              buildJsonObject {
                put("food_id", foodId)
                put("label", serv.label.take(120))
                put("grams", serv.grams)
                put("is_default", true)
              },
            )
          }
        }
      }
      is ApiResult.Error -> res
    }
  }

  private inline fun <T> decodeSafe(block: () -> T): ApiResult<T> {
    return try {
      ApiResult.Success(block())
    } catch (e: Exception) {
      ApiResult.Error("Error procesando datos de nutrición: ${e.localizedMessage ?: "formato inválido"}")
    }
  }

  companion object {
    private val JPEG_MEDIA = "image/jpeg".toMediaType()
    private val WAV_MEDIA = "audio/wav".toMediaType()
    private const val MAX_AUDIO_BYTES = 4 * 1024 * 1024
  }
}
