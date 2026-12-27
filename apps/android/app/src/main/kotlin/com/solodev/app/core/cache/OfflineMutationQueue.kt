package com.solodev.app.core.cache

import android.content.Context
import com.solodev.app.core.network.ApiResult
import com.solodev.app.feature.hoy.TodayRepository
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.util.UUID

enum class OfflineMutationKind {
  HABIT_UPSERT,
  HABIT_DELETE,
  WATER_ADD,
}

@Serializable
data class OfflineMutation(
  val id: String = UUID.randomUUID().toString(),
  val dedupeKey: String,
  val kind: OfflineMutationKind,
  val localDate: String,
  val habitId: String? = null,
  val status: String? = null,
  val value: Double? = null,
  val waterMl: Int? = null,
  val createdAtMs: Long = System.currentTimeMillis(),
)

/**
 * Pure queue operations tested on JVM without Android framework dependencies.
 */
object OfflineQueueLogic {
  fun enqueue(existing: List<OfflineMutation>, incoming: OfflineMutation): List<OfflineMutation> {
    val filtered = if (incoming.kind == OfflineMutationKind.WATER_ADD) {
      existing
    } else {
      existing.filterNot { it.dedupeKey == incoming.dedupeKey }
    }
    return (filtered + incoming).takeLast(120)
  }

  fun habitDedupeKey(habitId: String, localDate: String): String = "habit|$habitId|$localDate"
}

class OfflineMutationQueue(context: Context) {
  private val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
  private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }

  @Synchronized
  fun readAll(): List<OfflineMutation> {
    val raw = prefs.getString(KEY_QUEUE, null) ?: return emptyList()
    return runCatching { json.decodeFromString<List<OfflineMutation>>(raw) }.getOrDefault(emptyList())
  }

  @Synchronized
  fun pendingCount(): Int = readAll().size

  @Synchronized
  fun enqueue(mutation: OfflineMutation) {
    val next = OfflineQueueLogic.enqueue(readAll(), mutation)
    writeAll(next)
  }

  @Synchronized
  private fun writeAll(items: List<OfflineMutation>) {
    prefs.edit().putString(KEY_QUEUE, json.encodeToString(items)).apply()
  }

  @Synchronized
  fun clear() {
    prefs.edit().remove(KEY_QUEUE).apply()
  }

  suspend fun flush(todayRepo: TodayRepository): Int {
    val snapshot = readAll()
    if (snapshot.isEmpty()) return 0

    var synced = 0
    val remaining = mutableListOf<OfflineMutation>()
    var abortNetwork = false

    for (item in snapshot) {
      if (abortNetwork) {
        remaining.add(item)
        continue
      }

      val res: ApiResult<Unit> = when (item.kind) {
        OfflineMutationKind.HABIT_UPSERT -> todayRepo.upsertHabitLog(
          habitId = item.habitId ?: continue,
          localDate = item.localDate,
          status = item.status ?: "done",
          value = item.value,
        )
        OfflineMutationKind.HABIT_DELETE -> todayRepo.deleteHabitLog(
          habitId = item.habitId ?: continue,
          localDate = item.localDate,
        )
        OfflineMutationKind.WATER_ADD -> todayRepo.addWaterLog(
          localDate = item.localDate,
          amountMl = item.waterMl ?: 250,
        )
      }

      when (res) {
        is ApiResult.Success -> synced += 1
        is ApiResult.Error -> {
          if (res.unauthorized) {
            // Stop flushing if session expired
            remaining.add(item)
            abortNetwork = true
          } else if (res.code == null || res.code >= 500) {
            // Keep pending when offline / transient server error
            remaining.add(item)
            abortNetwork = true
          }
          // Drop permanent 4xx validation conflicts so the queue never jams
        }
      }
    }

    writeAll(remaining)
    return synced
  }

  companion object {
    private const val PREFS_NAME = "solodev_offline_queue"
    private const val KEY_QUEUE = "pending_mutations_v1"
  }
}
