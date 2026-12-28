package com.solodev.app.feature.ai

import com.solodev.app.feature.nutrition.MealPhotoItem
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

sealed interface QuickCaptureDraft {
  val kindLabel: String

  data class Transaction(
    val txKind: String = "expense",
    val amount: Double = 0.0,
    val currency: String = "BOB",
    val localDate: String = "",
    val description: String = "",
    val merchant: String = "",
    val notes: String = "",
  ) : QuickCaptureDraft {
    override val kindLabel: String = "Movimiento"
  }

  data class Meal(
    val slot: String = "lunch",
    val label: String = "",
    val localDate: String = "",
    val kcal: Double? = null,
    val proteinG: Double? = null,
    val carbsG: Double? = null,
    val fatG: Double? = null,
    val isCleanMeal: Boolean = true,
    val ruleOneThirdOk: Boolean = false,
    val items: List<MealPhotoItem> = emptyList(),
    val sourcesUsed: List<String> = emptyList(),
    val notes: String = "",
  ) : QuickCaptureDraft {
    override val kindLabel: String = "Comida"
  }

  data class Task(
    val title: String = "",
    val plannedDate: String? = null,
    val priority: Int = 2,
    val estimateMin: Int? = null,
    val notes: String = "",
  ) : QuickCaptureDraft {
    override val kindLabel: String = "Tarea"
  }

  data class ScheduleBlock(
    val title: String = "",
    val localDate: String = "",
    val startTime: String = "09:00",
    val endTime: String = "10:00",
    val isKeyBlock: Boolean = false,
    val location: String = "",
    val notes: String = "",
  ) : QuickCaptureDraft {
    override val kindLabel: String = "Bloque horario"
  }

  data class JournalNote(
    val localDate: String = "",
    val title: String = "",
    val contentMd: String = "",
    val tags: List<String> = emptyList(),
  ) : QuickCaptureDraft {
    override val kindLabel: String = "Nota / Diario"
  }
}

data class QuickCaptureMeta(
  val provider: String = "",
  val model: String = "",
  val fallbackUsed: Boolean = false,
  val latencyMs: Int = 0,
  val remainingLastHour: Int? = null,
)

data class QuickCaptureParsed(
  val transcript: String,
  val confidence: String,
  val draft: QuickCaptureDraft,
  val meta: QuickCaptureMeta = QuickCaptureMeta(),
)

private fun JsonObject.str(key: String): String =
  this[key]?.jsonPrimitive?.contentOrNull.orEmpty()

private fun JsonObject.strOrNull(key: String): String? =
  this[key]?.jsonPrimitive?.contentOrNull?.takeIf { it.isNotBlank() && it != "null" }

private fun JsonObject.dblOrNull(key: String): Double? =
  this[key]?.jsonPrimitive?.doubleOrNull

private fun JsonObject.intOrNullSafe(key: String): Int? =
  this[key]?.jsonPrimitive?.intOrNull

private fun JsonObject.boolOrDefault(key: String, default: Boolean): Boolean =
  this[key]?.jsonPrimitive?.booleanOrNull ?: default

fun parseQuickCaptureResponse(
  json: Json,
  raw: String,
  fallbackLocalDate: String = "",
): QuickCaptureParsed {
  val root = json.parseToJsonElement(raw).jsonObject
  val transcript = root.str("transcript")
  val confidence = root.str("confidence").ifBlank { "medium" }
  val draftObj = root["draft"]?.jsonObject
    ?: throw IllegalArgumentException("Respuesta IA sin borrador.")

  val draft: QuickCaptureDraft = when (val kind = draftObj.str("kind")) {
    "transaction" -> QuickCaptureDraft.Transaction(
      txKind = draftObj.str("tx_kind").ifBlank { "expense" },
      amount = draftObj.dblOrNull("amount") ?: 0.0,
      currency = draftObj.str("currency").ifBlank { "BOB" }.uppercase(),
      localDate = draftObj.str("local_date").ifBlank { fallbackLocalDate },
      description = draftObj.str("description"),
      merchant = draftObj.str("merchant"),
      notes = draftObj.str("notes"),
    )
    "meal" -> {
      val itemsArr = draftObj["items"] as? JsonArray
      val parsedItems = itemsArr?.mapNotNull { el ->
        runCatching { json.decodeFromJsonElement(MealPhotoItem.serializer(), el) }.getOrNull()
      }.orEmpty()
      val sourcesArr = draftObj["sources_used"] as? JsonArray
      val parsedSources = sourcesArr?.mapNotNull { it.jsonPrimitive.contentOrNull?.takeIf(String::isNotBlank) }.orEmpty()
      QuickCaptureDraft.Meal(
        slot = draftObj.str("slot").ifBlank { "lunch" },
        label = draftObj.str("label"),
        localDate = draftObj.str("local_date").ifBlank { fallbackLocalDate },
        kcal = draftObj.dblOrNull("kcal"),
        proteinG = draftObj.dblOrNull("protein_g"),
        carbsG = draftObj.dblOrNull("carbs_g"),
        fatG = draftObj.dblOrNull("fat_g"),
        isCleanMeal = draftObj.boolOrDefault("is_clean_meal", true),
        ruleOneThirdOk = draftObj.boolOrDefault("rule_one_third_ok", false),
        items = parsedItems,
        sourcesUsed = parsedSources,
        notes = draftObj.str("notes"),
      )
    }
    "task" -> QuickCaptureDraft.Task(
      title = draftObj.str("title"),
      plannedDate = draftObj.strOrNull("planned_date"),
      priority = (draftObj.intOrNullSafe("priority") ?: 2).coerceIn(1, 4),
      estimateMin = draftObj.intOrNullSafe("estimate_min"),
      notes = draftObj.str("notes"),
    )
    "schedule_block" -> QuickCaptureDraft.ScheduleBlock(
      title = draftObj.str("title"),
      localDate = draftObj.str("local_date").ifBlank { fallbackLocalDate },
      startTime = draftObj.str("start_time").ifBlank { "09:00" }.take(5),
      endTime = draftObj.str("end_time").ifBlank { "10:00" }.take(5),
      isKeyBlock = draftObj.boolOrDefault("is_key_block", false),
      location = draftObj.str("location"),
      notes = draftObj.str("notes"),
    )
    "journal_note" -> QuickCaptureDraft.JournalNote(
      localDate = draftObj.str("local_date").ifBlank { fallbackLocalDate },
      title = draftObj.str("title"),
      contentMd = draftObj.str("content_md"),
      tags = (draftObj["tags"] as? JsonArray)
        ?.mapNotNull { it.jsonPrimitive.contentOrNull?.trim()?.takeIf(String::isNotBlank) }
        ?: emptyList(),
    )
    else -> throw IllegalArgumentException("Tipo de borrador no soportado: $kind")
  }

  val metaObj = root["meta"] as? JsonObject
  val meta = if (metaObj != null) {
    QuickCaptureMeta(
      provider = metaObj.str("provider"),
      model = metaObj.str("model"),
      fallbackUsed = metaObj.boolOrDefault("fallbackUsed", false),
      latencyMs = metaObj.intOrNullSafe("latencyMs") ?: 0,
      remainingLastHour = metaObj.intOrNullSafe("remainingLastHour"),
    )
  } else {
    QuickCaptureMeta()
  }

  return QuickCaptureParsed(
    transcript = transcript,
    confidence = confidence,
    draft = draft,
    meta = meta,
  )
}
