package com.solodev.app

import com.solodev.app.feature.money.MoneyMath
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant

class PhaseA3MoneyMathTest {

  @Test
  fun parseAndFormatCurrencies() {
    assertEquals(12345L, MoneyMath.parseToCents("123.45"))
    assertEquals(12345L, MoneyMath.parseToCents("123,45"))
    assertEquals(-5000L, MoneyMath.parseToCents("-50"))
    assertNull(MoneyMath.parseToCents(""))
    assertNull(MoneyMath.parseToCents("abc"))
    assertEquals("Bs 64,50", MoneyMath.formatCurrency(64.5, "BOB"))
    assertEquals("$ 10.00", MoneyMath.formatCurrency(10.0, "USD"))
    assertEquals("-Bs 12,05", MoneyMath.formatCurrency(-12.05, "BOB"))
  }

  @Test
  fun convertsUsdAndBobCentsAccurately() {
    assertEquals(6960L, MoneyMath.computeBobCents(1000L, "USD", 6.96))
    assertEquals(1000L, MoneyMath.computeBobCents(1000L, "BOB", 6.96))
    assertEquals(6960L, MoneyMath.computeTransferDestCents(1000L, "USD", "BOB", 6.96))
    assertEquals(1000L, MoneyMath.computeTransferDestCents(6960L, "BOB", "USD", 6.96))
    assertEquals(5000L, MoneyMath.computeTransferDestCents(5000L, "BOB", "BOB", 6.96))
  }

  @Test
  fun adjustsOpeningBalanceWithoutMutatingTransactions() {
    assertEquals(15000L, MoneyMath.computeAdjustedOpeningCents(10000L, 25000L, 30000L))
    assertEquals(5000L, MoneyMath.computeAdjustedOpeningCents(10000L, 25000L, 20000L))
  }

  @Test
  fun advancesSubscriptionDatesAndFormatsCooldown() {
    assertEquals("2027-01-24", MoneyMath.advanceSubscriptionDate("2026-12-24", "monthly"))
    assertEquals("2026-12-31", MoneyMath.advanceSubscriptionDate("2026-12-24", "weekly"))
    assertEquals("2027-12-24", MoneyMath.advanceSubscriptionDate("2026-12-24", "yearly"))

    val now = Instant.parse("2026-12-24T12:00:00Z").toEpochMilli()
    val (ready, readyLabel) = MoneyMath.formatCooldownRemaining("2026-12-24T11:59:00Z", now)
    assertTrue(ready)
    assertEquals("Lista para decidir", readyLabel)

    val (notReady, waitLabel) = MoneyMath.formatCooldownRemaining("2026-12-24T15:30:00Z", now)
    assertFalse(notReady)
    assertEquals("Faltan 3h 30m", waitLabel)
  }
}
