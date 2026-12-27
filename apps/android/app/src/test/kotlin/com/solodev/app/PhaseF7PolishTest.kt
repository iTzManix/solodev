package com.solodev.app

import com.solodev.app.core.cache.OfflineMutation
import com.solodev.app.core.cache.OfflineMutationKind
import com.solodev.app.core.cache.OfflineQueueLogic
import com.solodev.app.core.notifications.NotificationActionReceiver
import com.solodev.app.feature.insights.normalizeSeries
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class PhaseF7PolishTest {
  @Test
  fun offlineQueueDeduplicatesHabitsAndPreservesWaterEntries() {
    val key = OfflineQueueLogic.habitDedupeKey("h1", "2026-12-27")
    val m1 = OfflineMutation(dedupeKey = key, kind = OfflineMutationKind.HABIT_UPSERT, localDate = "2026-12-27", habitId = "h1", status = "done")
    val m2 = OfflineMutation(dedupeKey = key, kind = OfflineMutationKind.HABIT_DELETE, localDate = "2026-12-27", habitId = "h1")
    val w1 = OfflineMutation(dedupeKey = "water|1", kind = OfflineMutationKind.WATER_ADD, localDate = "2026-12-27", waterMl = 250)
    val w2 = OfflineMutation(dedupeKey = "water|2", kind = OfflineMutationKind.WATER_ADD, localDate = "2026-12-27", waterMl = 250)

    var q = emptyList<OfflineMutation>()
    q = OfflineQueueLogic.enqueue(q, m1)
    q = OfflineQueueLogic.enqueue(q, w1)
    q = OfflineQueueLogic.enqueue(q, m2)
    q = OfflineQueueLogic.enqueue(q, w2)

    assertEquals(3, q.size)
    assertEquals(OfflineMutationKind.WATER_ADD, q[0].kind)
    assertEquals(OfflineMutationKind.HABIT_DELETE, q[1].kind)
    assertEquals(OfflineMutationKind.WATER_ADD, q[2].kind)
  }

  @Test
  fun snoozeTriggerAddsExactMinutes() {
    val now = 1_700_000_000_000L
    assertEquals(now + 600_000L, NotificationActionReceiver.computeSnoozeTriggerMs(now, 10))
    assertEquals(now + 60_000L, NotificationActionReceiver.computeSnoozeTriggerMs(now, 0))
  }

  @Test
  fun normalizeSeriesClampsCleanly() {
    val res = normalizeSeries(listOf(0.0, 3.0, 6.0, 12.0), maxOverride = 6.0)
    assertEquals(0.0f, res[0], 0.001f)
    assertEquals(0.5f, res[1], 0.001f)
    assertEquals(1.0f, res[2], 0.001f)
    assertEquals(1.0f, res[3], 0.001f)
    assertTrue(normalizeSeries(emptyList()).isEmpty())
  }
}
