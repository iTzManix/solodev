package com.solodev.app.feature.money

import java.math.BigDecimal
import java.math.RoundingMode
import java.time.Instant
import java.time.LocalDate
import java.util.Locale
import kotlin.math.abs

object MoneyMath {

  fun parseToCents(raw: String): Long? {
    val cleaned = raw.trim().replace(",", ".")
    if (cleaned.isEmpty()) return null
    return try {
      val bd = BigDecimal(cleaned)
      bd.multiply(BigDecimal(100)).setScale(0, RoundingMode.HALF_UP).longValueExact()
    } catch (_: Exception) {
      null
    }
  }

  fun doubleToCents(value: Double): Long {
    return BigDecimal.valueOf(value)
      .multiply(BigDecimal(100))
      .setScale(0, RoundingMode.HALF_UP)
      .longValueExact()
  }

  fun centsToDouble(cents: Long): Double = cents / 100.0

  fun computeBobCents(amountCents: Long, currency: String, usdBobRate: Double): Long {
    if (currency.equals("BOB", ignoreCase = true)) return amountCents
    val safeRate = if (usdBobRate > 0.0) BigDecimal.valueOf(usdBobRate) else BigDecimal.ONE
    return BigDecimal.valueOf(amountCents)
      .multiply(safeRate)
      .setScale(0, RoundingMode.HALF_UP)
      .longValueExact()
  }

  fun computeTransferDestCents(
    amountCents: Long,
    fromCurrency: String,
    toCurrency: String,
    usdBobRate: Double,
  ): Long {
    if (fromCurrency.equals(toCurrency, ignoreCase = true)) return amountCents
    val safeRate = if (usdBobRate > 0.0) BigDecimal.valueOf(usdBobRate) else BigDecimal.ONE
    return if (fromCurrency.equals("USD", ignoreCase = true) && toCurrency.equals("BOB", ignoreCase = true)) {
      BigDecimal.valueOf(amountCents).multiply(safeRate).setScale(0, RoundingMode.HALF_UP).longValueExact()
    } else if (fromCurrency.equals("BOB", ignoreCase = true) && toCurrency.equals("USD", ignoreCase = true)) {
      BigDecimal.valueOf(amountCents).divide(safeRate, 0, RoundingMode.HALF_UP).longValueExact()
    } else {
      amountCents
    }
  }

  fun computeAdjustedOpeningCents(
    currentOpeningCents: Long,
    currentLiveCents: Long,
    targetLiveCents: Long,
  ): Long = currentOpeningCents + (targetLiveCents - currentLiveCents)

  fun formatCurrency(amount: Double, currency: String): String {
    val cents = doubleToCents(amount)
    val neg = cents < 0
    val absCents = abs(cents)
    val whole = absCents / 100
    val rem = absCents % 100
    val sign = if (neg) "-" else ""
    return if (currency.equals("USD", ignoreCase = true)) {
      String.format(Locale.US, "%s$ %d.%02d", sign, whole, rem)
    } else {
      String.format(Locale.US, "%sBs %d,%02d", sign, whole, rem)
    }
  }

  fun advanceSubscriptionDate(nextChargeOn: String, cycle: String): String {
    return try {
      val d = LocalDate.parse(nextChargeOn)
      when (cycle.lowercase()) {
        "weekly" -> d.plusDays(7)
        "yearly" -> d.plusYears(1)
        else -> d.plusMonths(1)
      }.toString()
    } catch (_: Exception) {
      nextChargeOn
    }
  }

  fun formatCooldownRemaining(unlocksAtIso: String, nowMs: Long = System.currentTimeMillis()): Pair<Boolean, String> {
    return try {
      val unlockMs = Instant.parse(unlocksAtIso).toEpochMilli()
      val diffMs = unlockMs - nowMs
      if (diffMs <= 0L) {
        true to "Lista para decidir"
      } else {
        val totalMin = (diffMs / 60_000L).coerceAtLeast(1L)
        val hours = totalMin / 60L
        val mins = totalMin % 60L
        false to if (hours > 0L) "Faltan ${hours}h ${mins}m" else "Faltan ${mins}m"
      }
    } catch (_: Exception) {
      false to "En espera"
    }
  }

  fun accountKindLabel(kind: String): String = when (kind) {
    "cash" -> "Efectivo"
    "bank" -> "Banco / QR"
    "card" -> "Tarjeta"
    "wallet" -> "Billetera"
    else -> "Cuenta"
  }

  fun ventureStageLabel(stage: String): String = when (stage) {
    "idea" -> "Idea"
    "validating" -> "Validando"
    "building" -> "Construyendo"
    "launched" -> "Lanzado"
    "paused" -> "Pausado"
    else -> stage
  }

  fun cycleLabel(cycle: String): String = when (cycle) {
    "weekly" -> "Semanal"
    "yearly" -> "Anual"
    else -> "Mensual"
  }
}
