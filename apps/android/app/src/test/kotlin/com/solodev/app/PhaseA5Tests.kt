package com.solodev.app

import com.solodev.app.core.cache.LocalOverviewCache
import com.solodev.app.core.security.BiometricLockPolicy
import com.solodev.app.feature.ai.InMemoryWavRecorder
import com.solodev.app.feature.ai.QuickCaptureDraft
import com.solodev.app.feature.ai.parseQuickCaptureResponse
import com.solodev.app.feature.hoy.AgendaBlock
import com.solodev.app.feature.hoy.DailyScoreBreakdown
import com.solodev.app.feature.hoy.HabitItem
import com.solodev.app.feature.hoy.TodayOverviewPayload
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.nio.ByteBuffer
import java.nio.ByteOrder

class PhaseA5Tests {
  private val json = Json {
    ignoreUnknownKeys = true
    coerceInputValues = true
    isLenient = true
    encodeDefaults = true
  }

  @Test
  fun buildWavBytes_createsValidRiffWaveHeader() {
    val pcm = ByteArray(3200) { (it % 127).toByte() }
    val wav = InMemoryWavRecorder.buildWavBytes(pcm, sampleRate = 16_000, channels = 1, bitsPerSample = 16)

    assertEquals(44 + pcm.size, wav.size)
    // "RIFF" at 0..3 and "WAVE" at 8..11 (required by server audio-magic.ts)
    assertEquals("RIFF", String(wav, 0, 4, Charsets.US_ASCII))
    assertEquals("WAVE", String(wav, 8, 4, Charsets.US_ASCII))
    assertEquals("fmt ", String(wav, 12, 4, Charsets.US_ASCII))
    assertEquals("data", String(wav, 36, 4, Charsets.US_ASCII))

    val buf = ByteBuffer.wrap(wav).order(ByteOrder.LITTLE_ENDIAN)
    assertEquals(36 + pcm.size, buf.getInt(4))
    assertEquals(16_000, buf.getInt(24))
    assertEquals(32_000, buf.getInt(28))
    assertEquals(pcm.size, buf.getInt(40))
  }

  @Test
  fun parseQuickCaptureResponse_parsesAllFiveDraftKinds() {
    val txRaw = """
      {
        "transcript": "Gasté 45 bs en almuerzo",
        "confidence": "high",
        "draft": {
          "kind": "transaction",
          "tx_kind": "expense",
          "amount": 45,
          "currency": "BOB",
          "local_date": "2026-12-24",
          "description": "Almuerzo",
          "merchant": "Restaurante",
          "notes": ""
        },
        "meta": { "provider": "gemini", "model": "gemini-3.1-flash-lite", "fallbackUsed": false, "latencyMs": 320, "remainingLastHour": 59 }
      }
    """.trimIndent()
    val txParsed = parseQuickCaptureResponse(json, txRaw, "2026-12-24")
    val tx = txParsed.draft as QuickCaptureDraft.Transaction
    assertEquals("high", txParsed.confidence)
    assertEquals("expense", tx.txKind)
    assertEquals(45.0, tx.amount, 0.001)
    assertEquals("BOB", tx.currency)
    assertEquals(59, txParsed.meta.remainingLastHour)

    val mealRaw = """
      {
        "transcript": "Almorcé silpancho",
        "confidence": "medium",
        "draft": {
          "kind": "meal",
          "slot": "lunch",
          "label": "Silpancho",
          "local_date": "2026-12-24",
          "kcal": 780,
          "protein_g": 42,
          "carbs_g": 70,
          "fat_g": 34,
          "is_clean_meal": false,
          "rule_one_third_ok": false
        }
      }
    """.trimIndent()
    val meal = parseQuickCaptureResponse(json, mealRaw).draft as QuickCaptureDraft.Meal
    assertEquals("lunch", meal.slot)
    assertEquals("Silpancho", meal.label)
    assertEquals(780.0, meal.kcal ?: 0.0, 0.001)
    assertFalse(meal.isCleanMeal)

    val taskRaw = """
      {
        "transcript": "Revisar PR de Go",
        "confidence": "high",
        "draft": {
          "kind": "task",
          "title": "Revisar PR de Go",
          "planned_date": null,
          "priority": 1,
          "estimate_min": 30
        }
      }
    """.trimIndent()
    val task = parseQuickCaptureResponse(json, taskRaw).draft as QuickCaptureDraft.Task
    assertEquals("Revisar PR de Go", task.title)
    assertNull(task.plannedDate)
    assertEquals(1, task.priority)
    assertEquals(30, task.estimateMin)

    val blockRaw = """
      {
        "transcript": "Entrenamiento 18:30 a 20:00",
        "confidence": "high",
        "draft": {
          "kind": "schedule_block",
          "title": "Entrenamiento",
          "local_date": "2026-12-24",
          "start_time": "18:30",
          "end_time": "20:00",
          "is_key_block": true,
          "location": "Gym"
        }
      }
    """.trimIndent()
    val block = parseQuickCaptureResponse(json, blockRaw).draft as QuickCaptureDraft.ScheduleBlock
    assertEquals("18:30", block.startTime)
    assertEquals("20:00", block.endTime)
    assertTrue(block.isKeyBlock)

    val noteRaw = """
      {
        "transcript": "Idea: simplificar el flujo de onboarding",
        "confidence": "medium",
        "draft": {
          "kind": "journal_note",
          "local_date": "2026-12-24",
          "title": "Idea onboarding",
          "content_md": "Simplificar pasos iniciales",
          "tags": ["producto", "ux"]
        }
      }
    """.trimIndent()
    val note = parseQuickCaptureResponse(json, noteRaw).draft as QuickCaptureDraft.JournalNote
    assertEquals("Idea onboarding", note.title)
    assertEquals(listOf("producto", "ux"), note.tags)
  }

  @Test
  fun biometricLockPolicy_respectsGracePeriodAndFlags() {
    val now = 1_000_000L
    assertFalse(BiometricLockPolicy.shouldLockOnResume(false, true, now - 60_000L, now))
    assertFalse(BiometricLockPolicy.shouldLockOnResume(true, false, now - 60_000L, now))
    assertFalse(BiometricLockPolicy.shouldLockOnResume(true, true, null, now))
    assertFalse(BiometricLockPolicy.shouldLockOnResume(true, true, now - 29_999L, now))
    assertTrue(BiometricLockPolicy.shouldLockOnResume(true, true, now - 30_000L, now))
    assertTrue(BiometricLockPolicy.shouldLockOnResume(true, true, now - 120_000L, now))
  }

  @Test
  fun localOverviewCache_roundTripsTodayOverviewPayload() {
    val original = TodayOverviewPayload(
      localDate = "2026-12-24",
      score = DailyScoreBreakdown(total = 82, normalized = true, activeWeight = 90),
      agendaBlocks = listOf(
        AgendaBlock(
          blockId = "b1",
          localDate = "2026-12-24",
          title = "Deep Work",
          startTime = "09:00",
          endTime = "11:00",
          categorySlug = "deep_work",
        ),
      ),
      habits = listOf(
        HabitItem(id = "h1", name = "Leer 20 min", polarity = "build", targetValue = 1.0),
      ),
    )

    val encoded = LocalOverviewCache.encodeOverview(LocalOverviewCache.cacheJson, original)
    val decoded = LocalOverviewCache.decodeOverview(LocalOverviewCache.cacheJson, encoded)

    assertNotNull(decoded)
    assertEquals("2026-12-24", decoded?.localDate)
    assertEquals(82, decoded?.score?.total)
    assertEquals("Deep Work", decoded?.agendaBlocks?.firstOrNull()?.title)
    assertEquals("Leer 20 min", decoded?.habits?.firstOrNull()?.name)
  }
}
