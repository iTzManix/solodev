package com.solodev.app

import com.solodev.app.core.time.LaPazTime
import com.solodev.app.core.time.resolveCurrentActivity
import com.solodev.app.feature.hoy.AgendaBlock
import com.solodev.app.feature.shopping.ShoppingEntryItem
import com.solodev.app.feature.shopping.ShoppingMath
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class PhaseA2UtilsTest {

  @Test
  fun shoppingMathComputesExactCentsWithoutFloatDrift() {
    assertEquals(1550L, ShoppingMath.parseDecimalToCents("15.50"))
    assertEquals(1550L, ShoppingMath.parseDecimalToCents("15,5"))
    assertNull(ShoppingMath.parseDecimalToCents("-3.00"))
    assertNull(ShoppingMath.parseDecimalToCents("abc"))
    assertEquals("Bs 15,50", ShoppingMath.formatBobFromCents(1550L))
    assertEquals("Bs 0,05", ShoppingMath.formatBobFromCents(5L))

    val items = listOf(
      ShoppingEntryItem(id = "1", name = "Avena", quantity = 2.0, estPriceBob = 12.10, checkedAt = null),
      ShoppingEntryItem(id = "2", name = "Huevos", quantity = 1.0, estPriceBob = 30.20, checkedAt = "2026-12-24T12:00:00Z"),
    )
    val totals = ShoppingMath.computeTotals(items)
    assertEquals(1, totals.pendingCount)
    assertEquals(1, totals.checkedCount)
    assertEquals(2420L, totals.pendingCents)
    assertEquals(3020L, totals.checkedCents)
  }

  @Test
  fun laPazTimeFormatsAndResolvesCurrentActivity() {
    assertEquals("45 m", LaPazTime.formatMinutesCompact(45))
    assertEquals("2 h", LaPazTime.formatMinutesCompact(120))
    assertEquals("1 h 25 m", LaPazTime.formatMinutesCompact(85))

    val blocks = listOf(
      AgendaBlock(blockId = "sleep", title = "Sueño", categorySlug = "sleep", startTime = "22:00", endTime = "05:30", crossesMidnight = true),
      AgendaBlock(blockId = "dw", title = "Deep Work Go", categorySlug = "deep_work", startTime = "09:00", endTime = "11:30"),
    )

    val morning = resolveCurrentActivity(blocks, 10 * 60)
    assertNotNull(morning.activeBlock)
    assertEquals("dw", morning.activeBlock?.blockId)
    assertEquals(90, morning.remainingMinutes)

    val night = resolveCurrentActivity(blocks, 23 * 60)
    assertNotNull(night.activeBlock)
    assertEquals("sleep", night.activeBlock?.blockId)
  }
}
