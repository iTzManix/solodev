package com.solodev.app.feature.ai

import com.solodev.app.core.network.AmplifyBackendClient
import com.solodev.app.core.network.ApiResult
import com.solodev.app.core.time.LaPazTime
import com.solodev.app.feature.mind.MindRepository
import com.solodev.app.feature.money.MoneyMath
import com.solodev.app.feature.money.MoneyRepository
import com.solodev.app.feature.nutrition.NutritionRepository
import com.solodev.app.feature.planner.PlannerRepository
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import java.time.DayOfWeek
import java.time.LocalDate

class QuickCaptureRepository(
  private val client: AmplifyBackendClient,
  private val moneyRepository: MoneyRepository,
  private val nutritionRepository: NutritionRepository,
  private val plannerRepository: PlannerRepository,
  private val mindRepository: MindRepository,
) {

  suspend fun parseText(text: String, localDate: String): ApiResult<QuickCaptureParsed> {
    val payload = buildJsonObject {
      put("text", text.trim())
      put("localDate", localDate)
    }
    return when (val res = client.webApiPostJson("/api/ai/quick-capture", payload)) {
      is ApiResult.Error -> res
      is ApiResult.Success -> decodeParsed(res.data, localDate)
    }
  }

  suspend fun parseAudio(wavBytes: ByteArray, localDate: String): ApiResult<QuickCaptureParsed> {
    if (wavBytes.isEmpty()) {
      return ApiResult.Error("No se capturó audio. Intenta mantener la grabación al menos 1 segundo.")
    }
    if (wavBytes.size > MAX_SERVER_AUDIO_BYTES) {
      return ApiResult.Error("El audio supera el límite de 4 MB.")
    }
    return when (
      val res = client.webApiPostMultipart("/api/ai/quick-capture") {
        addFormDataPart(
          name = "audio",
          filename = "quick-capture.wav",
          body = wavBytes.toRequestBody("audio/wav".toMediaType()),
        )
        addFormDataPart("localDate", localDate)
      }
    ) {
      is ApiResult.Error -> res
      is ApiResult.Success -> decodeParsed(res.data, localDate)
    }
  }

  suspend fun commitDraft(draft: QuickCaptureDraft): ApiResult<String> {
    val today = LaPazTime.todayLocalDate()
    return when (draft) {
      is QuickCaptureDraft.Transaction -> {
        val amountCents = MoneyMath.doubleToCents(draft.amount)
        if (amountCents <= 0L) {
          return ApiResult.Error("Ingresa un monto mayor a 0.")
        }
        val date = draft.localDate.ifBlank { today }
        val desc = draft.description.ifBlank { draft.merchant.ifBlank { "Registro rápido IA" } }
        val exchangeRate = if (draft.currency == "USD") DEFAULT_USD_RATE else 1.0
        when (
          val res = moneyRepository.saveTransaction(
            editingId = null,
            kind = draft.txKind,
            amountCents = amountCents,
            currency = draft.currency,
            exchangeRate = exchangeRate,
            accountId = null,
            transferAccountId = null,
            transferDestCents = null,
            categoryId = null,
            localDate = date,
            description = desc,
            merchant = draft.merchant,
            notes = draft.notes,
          )
        ) {
          is ApiResult.Error -> res
          is ApiResult.Success -> ApiResult.Success("Movimiento guardado (${draft.currency} ${formatAmount(draft.amount)}).")
        }
      }

      is QuickCaptureDraft.Meal -> {
        if (draft.label.isBlank()) {
          return ApiResult.Error("Escribe el nombre de la comida.")
        }
        val date = draft.localDate.ifBlank { today }
        val totalGrams = draft.items.sumOf { it.estGrams.coerceAtLeast(0.0) }.takeIf { it > 0.0 }
        when (
          val res = nutritionRepository.saveMealLog(
            localDate = date,
            slot = draft.slot,
            entryMode = if (draft.items.isNotEmpty()) "detailed" else "quick_clean",
            label = draft.label,
            kcal = draft.kcal ?: 0.0,
            proteinG = draft.proteinG ?: 0.0,
            carbsG = draft.carbsG ?: 0.0,
            fatG = draft.fatG ?: 0.0,
            isCleanMeal = draft.isCleanMeal,
            ruleOneThirdOk = draft.ruleOneThirdOk,
            grams = totalGrams,
            aiItems = draft.items,
            notes = draft.notes,
          )
        ) {
          is ApiResult.Error -> res
          is ApiResult.Success -> ApiResult.Success(
            if (draft.items.isNotEmpty()) {
              "Comida guardada: ${draft.label} (${draft.items.size} alimentos)."
            } else {
              "Comida guardada: ${draft.label}."
            },
          )
        }
      }

      is QuickCaptureDraft.Task -> {
        if (draft.title.isBlank()) {
          return ApiResult.Error("Escribe el título de la tarea.")
        }
        val boardsRes = plannerRepository.ensureDefaultBoards()
        if (boardsRes is ApiResult.Error) return boardsRes
        val board = (boardsRes as ApiResult.Success).data.firstOrNull()
          ?: return ApiResult.Error("No se encontró un tablero Kanban.")
        val firstCol = board.columns.minByOrNull { it.position }
          ?: return ApiResult.Error("El tablero no tiene columnas.")
        when (
          val res = plannerRepository.createTask(
            boardId = board.id,
            columnId = firstCol.id,
            title = draft.title,
            priority = draft.priority,
            plannedDate = draft.plannedDate,
            notesMd = draft.notes,
            isDone = false,
          )
        ) {
          is ApiResult.Error -> res
          is ApiResult.Success -> ApiResult.Success("Tarea añadida a ${board.name}.")
        }
      }

      is QuickCaptureDraft.ScheduleBlock -> {
        if (draft.title.isBlank()) {
          return ApiResult.Error("Escribe el título del bloque.")
        }
        val date = draft.localDate.ifBlank { today }
        val crosses = draft.endTime <= draft.startTime
        when (
          val res = plannerRepository.createScheduleBlock(
            title = draft.title,
            categoryId = null,
            isRecurring = false,
            weekdays = listOf(dayOfWeekIso(date)),
            localDate = date,
            startTime = draft.startTime,
            endTime = draft.endTime,
            crossesMidnight = crosses,
            isKeyBlock = draft.isKeyBlock,
            notes = draft.notes,
            location = draft.location,
          )
        ) {
          is ApiResult.Error -> res
          is ApiResult.Success -> ApiResult.Success("Bloque creado: ${draft.startTime}–${draft.endTime}.")
        }
      }

      is QuickCaptureDraft.JournalNote -> {
        if (draft.contentMd.isBlank()) {
          return ApiResult.Error("Escribe el contenido de la nota.")
        }
        val date = draft.localDate.ifBlank { today }
        when (
          val res = mindRepository.saveJournalEntry(
            localDate = date,
            title = draft.title.ifBlank { "Nota rápida" },
            templateKind = "free",
            contentMd = draft.contentMd,
            mood = null,
            energy = null,
          )
        ) {
          is ApiResult.Error -> res
          is ApiResult.Success -> ApiResult.Success("Nota guardada en Diario.")
        }
      }
    }
  }

  private fun decodeParsed(raw: String, localDate: String): ApiResult<QuickCaptureParsed> {
    return try {
      ApiResult.Success(parseQuickCaptureResponse(client.json, raw, localDate))
    } catch (e: Exception) {
      ApiResult.Error("Respuesta IA inesperada: ${e.localizedMessage ?: "formato inválido"}")
    }
  }

  private fun dayOfWeekIso(isoDate: String): Int {
    return runCatching { LocalDate.parse(isoDate).dayOfWeek.value }.getOrDefault(DayOfWeek.MONDAY.value)
  }

  private fun formatAmount(value: Double): String {
    return if (value % 1.0 == 0.0) value.toInt().toString() else String.format(java.util.Locale.US, "%.2f", value)
  }

  companion object {
    private const val MAX_SERVER_AUDIO_BYTES = 4 * 1024 * 1024
    private const val DEFAULT_USD_RATE = 6.96
  }
}
