package com.solodev.app.feature.shopping

import com.solodev.app.core.network.AmplifyBackendClient
import com.solodev.app.core.network.ApiResult
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.math.BigDecimal
import java.math.RoundingMode
import java.time.Instant
import java.util.Locale

data class ShoppingTotals(
  val pendingCount: Int,
  val checkedCount: Int,
  val pendingCents: Long,
  val checkedCents: Long,
)

object ShoppingMath {
  /**
   * Parses decimal BOB input into integer cents without floating-point drift.
   */
  fun parseDecimalToCents(raw: String): Long? {
    val cleaned = raw.trim().replace(",", ".")
    if (cleaned.isEmpty()) return null
    return try {
      val bd = BigDecimal(cleaned)
      if (bd < BigDecimal.ZERO) return null
      bd.multiply(BigDecimal(100)).setScale(0, RoundingMode.HALF_UP).longValueExact()
    } catch (_: Exception) {
      null
    }
  }

  fun doubleToCents(value: Double?): Long {
    if (value == null || value <= 0.0) return 0L
    return BigDecimal.valueOf(value)
      .multiply(BigDecimal(100))
      .setScale(0, RoundingMode.HALF_UP)
      .longValueExact()
  }

  fun formatBobFromCents(cents: Long): String {
    val whole = cents / 100
    val rem = kotlin.math.abs(cents % 100)
    return String.format(Locale.US, "Bs %d,%02d", whole, rem)
  }

  fun computeTotals(items: List<ShoppingEntryItem>): ShoppingTotals {
    var pendingCount = 0
    var checkedCount = 0
    var pendingCents = 0L
    var checkedCents = 0L
    for (item in items) {
      val unitCents = doubleToCents(item.estPriceBob)
      val lineCents = if (unitCents > 0L) {
        BigDecimal.valueOf(unitCents)
          .multiply(BigDecimal.valueOf(item.quantity.coerceAtLeast(1.0)))
          .setScale(0, RoundingMode.HALF_UP)
          .longValueExact()
      } else {
        0L
      }
      if (item.checkedAt != null) {
        checkedCount += 1
        checkedCents += lineCents
      } else {
        pendingCount += 1
        pendingCents += lineCents
      }
    }
    return ShoppingTotals(pendingCount, checkedCount, pendingCents, checkedCents)
  }
}

class ShoppingRepository(
  private val client: AmplifyBackendClient,
) {
  suspend fun ensureDefaultLists(): ApiResult<List<ShoppingListItem>> {
    return when (val res = client.rpc("ensure_default_shopping_lists")) {
      is ApiResult.Error -> res
      is ApiResult.Success -> {
        try {
          ApiResult.Success(
            client.json.decodeFromString(ListSerializer(ShoppingListItem.serializer()), res.data),
          )
        } catch (e: Exception) {
          ApiResult.Error("No se pudieron interpretar las listas: ${e.localizedMessage ?: "formato inválido"}")
        }
      }
    }
  }

  suspend fun createList(name: String, position: Int): ApiResult<ShoppingListItem> {
    val payload = buildJsonObject {
      put("name", name.trim())
      put("position", position)
    }
    return when (
      val res = client.restPost("shopping_lists", payload, prefer = "return=representation")
    ) {
      is ApiResult.Error -> res
      is ApiResult.Success -> {
        try {
          val list = client.json.decodeFromString(ListSerializer(ShoppingListItem.serializer()), res.data)
          list.firstOrNull()?.let { ApiResult.Success(it) }
            ?: ApiResult.Error("No se pudo crear la lista.")
        } catch (e: Exception) {
          ApiResult.Error("Error interpretando la lista creada.")
        }
      }
    }
  }

  suspend fun fetchItems(listId: String): ApiResult<List<ShoppingEntryItem>> {
    return when (
      val res = client.restGet("shopping_items?list_id=eq.$listId&order=position.asc,created_at.asc")
    ) {
      is ApiResult.Error -> res
      is ApiResult.Success -> {
        try {
          ApiResult.Success(
            client.json.decodeFromString(ListSerializer(ShoppingEntryItem.serializer()), res.data),
          )
        } catch (e: Exception) {
          ApiResult.Error("No se pudieron cargar los artículos.")
        }
      }
    }
  }

  suspend fun createItem(
    listId: String,
    name: String,
    quantity: Double,
    unit: String,
    estPriceBob: Double?,
    notes: String,
    position: Double,
  ): ApiResult<Unit> {
    val payload = buildJsonObject {
      put("list_id", listId)
      put("name", name.trim())
      put("quantity", quantity.coerceAtLeast(0.01))
      put("unit", unit.trim())
      if (estPriceBob != null && estPriceBob >= 0.0) put("est_price_bob", estPriceBob)
      else put("est_price_bob", JsonNull)
      put("notes", notes.trim())
      put("position", position)
    }
    return when (val res = client.restPost("shopping_items", payload, prefer = "return=minimal")) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }

  suspend fun toggleChecked(itemId: String, checked: Boolean): ApiResult<Unit> {
    val payload = buildJsonObject {
      put("checked_at", if (checked) kotlinx.serialization.json.JsonPrimitive(Instant.now().toString()) else JsonNull)
    }
    return when (
      val res = client.restPatch("shopping_items?id=eq.$itemId", payload, prefer = "return=minimal")
    ) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }

  suspend fun deleteItem(itemId: String): ApiResult<Unit> {
    return when (val res = client.restDelete("shopping_items?id=eq.$itemId")) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }

  suspend fun clearChecked(listId: String): ApiResult<Unit> {
    return when (
      val res = client.restDelete("shopping_items?list_id=eq.$listId&checked_at=not.is.null")
    ) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }
}
