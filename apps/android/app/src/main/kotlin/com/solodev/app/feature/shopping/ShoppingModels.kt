package com.solodev.app.feature.shopping

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class ShoppingListItem(
  val id: String = "",
  val name: String = "",
  @SerialName("category_id") val categoryId: String? = null,
  val position: Int = 0,
)

@Serializable
data class ShoppingEntryItem(
  val id: String = "",
  @SerialName("list_id") val listId: String = "",
  val name: String = "",
  val quantity: Double = 1.0,
  val unit: String = "",
  @SerialName("est_price_bob") val estPriceBob: Double? = null,
  val notes: String = "",
  @SerialName("checked_at") val checkedAt: String? = null,
  val position: Double = 0.0,
)
