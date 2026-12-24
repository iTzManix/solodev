package com.solodev.app.feature.money

import com.solodev.app.core.network.AmplifyBackendClient
import com.solodev.app.core.network.ApiResult
import com.solodev.app.core.time.LaPazTime
import com.solodev.app.feature.planner.ReminderItem
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.time.Instant
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import java.util.UUID

data class CooldownCreatedResult(
  val cooldown: PurchaseCooldownRow,
  val reminder: ReminderItem?,
)

class MoneyRepository(
  private val client: AmplifyBackendClient,
) {
  suspend fun ensureBootstrap(): ApiResult<MoneyBootstrapPayload> {
    return when (val res = client.rpc("ensure_money_bootstrap")) {
      is ApiResult.Error -> res
      is ApiResult.Success -> {
        try {
          ApiResult.Success(
            client.json.decodeFromString(MoneyBootstrapPayload.serializer(), res.data),
          )
        } catch (e: Exception) {
          ApiResult.Error("No se pudieron inicializar cuentas y categorías: ${e.localizedMessage ?: "error"}")
        }
      }
    }
  }

  suspend fun fetchOverview(referenceDate: String): ApiResult<MoneyOverviewPayload> {
    val params = buildJsonObject { put("p_reference_date", referenceDate) }
    return when (val res = client.rpc("money_overview", params)) {
      is ApiResult.Error -> res
      is ApiResult.Success -> {
        try {
          ApiResult.Success(
            client.json.decodeFromString(MoneyOverviewPayload.serializer(), res.data),
          )
        } catch (e: Exception) {
          ApiResult.Error("No se pudo interpretar el resumen financiero: ${e.localizedMessage ?: "error"}")
        }
      }
    }
  }

  suspend fun listTransactions(kindFilter: String = "all", limit: Int = 60): ApiResult<List<TransactionRow>> {
    val filterPart = if (kindFilter != "all") "&kind=eq.$kindFilter" else ""
    val path = "transactions?archived_at=is.null$filterPart&order=local_date.desc,occurred_at.desc&limit=$limit"
    return when (val res = client.restGet(path)) {
      is ApiResult.Error -> res
      is ApiResult.Success -> decodeList(res.data, ListSerializer(TransactionRow.serializer()))
    }
  }

  suspend fun saveTransaction(
    editingId: String?,
    kind: String,
    amountCents: Long,
    currency: String,
    exchangeRate: Double,
    accountId: String?,
    transferAccountId: String?,
    transferDestCents: Long?,
    categoryId: String?,
    localDate: String,
    description: String,
    merchant: String,
    notes: String,
  ): ApiResult<Unit> {
    val safeRate = if (exchangeRate > 0.0) exchangeRate else 1.0
    val bobCents = MoneyMath.computeBobCents(amountCents, currency, safeRate)
    val payload = buildJsonObject {
      put("kind", kind)
      put("amount", MoneyMath.centsToDouble(amountCents))
      put("currency", currency)
      put("exchange_rate", safeRate)
      put("amount_bob", MoneyMath.centsToDouble(bobCents))
      if (!accountId.isNullOrBlank()) put("account_id", accountId) else put("account_id", JsonNull)
      if (kind == "transfer" && !transferAccountId.isNullOrBlank()) {
        put("transfer_account_id", transferAccountId)
      } else {
        put("transfer_account_id", JsonNull)
      }
      if (kind == "transfer" && transferDestCents != null) {
        put("transfer_amount", MoneyMath.centsToDouble(transferDestCents))
      } else {
        put("transfer_amount", JsonNull)
      }
      if (kind != "transfer" && !categoryId.isNullOrBlank()) {
        put("category_id", categoryId)
      } else {
        put("category_id", JsonNull)
      }
      put("local_date", localDate)
      put("description", description.trim())
      put("merchant", merchant.trim())
      put("notes", notes.trim())
    }
    val res = if (editingId == null) {
      client.restPost("transactions", payload, prefer = "return=minimal")
    } else {
      client.restPatch("transactions?id=eq.$editingId", payload, prefer = "return=minimal")
    }
    return when (res) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }

  suspend fun archiveTransaction(id: String): ApiResult<Unit> {
    val payload = buildJsonObject { put("archived_at", Instant.now().toString()) }
    return when (val res = client.restPatch("transactions?id=eq.$id", payload, prefer = "return=minimal")) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }

  // ---------------------------------------------------------------------------
  // Wallets / Accounts
  // ---------------------------------------------------------------------------
  suspend fun saveAccount(
    editingId: String?,
    name: String,
    kind: String,
    currency: String,
    openingBalance: Double,
    trackBalance: Boolean = true,
  ): ApiResult<Unit> {
    val payload = buildJsonObject {
      put("name", name.trim())
      put("kind", kind)
      put("currency", currency)
      put("opening_balance", openingBalance)
      put("track_balance", trackBalance)
    }
    val res = if (editingId == null) {
      client.restPost("accounts", payload, prefer = "return=minimal")
    } else {
      client.restPatch("accounts?id=eq.$editingId", payload, prefer = "return=minimal")
    }
    return when (res) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }

  suspend fun adjustAccountBalance(account: AccountWithBalance, targetLiveCents: Long): ApiResult<Unit> {
    val openingCents = MoneyMath.doubleToCents(account.openingBalance)
    val liveCents = MoneyMath.doubleToCents(account.liveBalance ?: account.openingBalance)
    val newOpeningCents = MoneyMath.computeAdjustedOpeningCents(openingCents, liveCents, targetLiveCents)
    return saveAccount(
      editingId = account.id,
      name = account.name,
      kind = account.kind,
      currency = account.currency,
      openingBalance = MoneyMath.centsToDouble(newOpeningCents),
      trackBalance = true,
    )
  }

  suspend fun archiveAccount(id: String): ApiResult<Unit> {
    val payload = buildJsonObject { put("archived_at", Instant.now().toString()) }
    return when (val res = client.restPatch("accounts?id=eq.$id", payload, prefer = "return=minimal")) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }

  // ---------------------------------------------------------------------------
  // Budgets
  // ---------------------------------------------------------------------------
  suspend fun upsertBudget(categoryId: String, period: String, amountBob: Double): ApiResult<Unit> {
    val existingRes = client.restGet(
      "budgets?category_id=eq.$categoryId&period=eq.$period&archived_at=is.null&select=id&limit=1",
    )
    if (existingRes is ApiResult.Success && existingRes.data.contains("\"id\"")) {
      val id = Regex("\"id\"\\s*:\\s*\"([^\"]+)\"").find(existingRes.data)?.groupValues?.getOrNull(1)
      if (!id.isNullOrBlank()) {
        val patch = buildJsonObject { put("amount_bob", amountBob) }
        return when (val r = client.restPatch("budgets?id=eq.$id", patch, prefer = "return=minimal")) {
          is ApiResult.Error -> r
          is ApiResult.Success -> ApiResult.Success(Unit)
        }
      }
    }
    val payload = buildJsonObject {
      put("category_id", categoryId)
      put("period", period)
      put("amount_bob", amountBob)
      put("starts_on", LaPazTime.todayLocalDate())
    }
    return when (val res = client.restPost("budgets", payload, prefer = "return=minimal")) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }

  suspend fun archiveBudget(id: String): ApiResult<Unit> {
    val payload = buildJsonObject { put("archived_at", Instant.now().toString()) }
    return when (val res = client.restPatch("budgets?id=eq.$id", payload, prefer = "return=minimal")) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }

  // ---------------------------------------------------------------------------
  // Subscriptions
  // ---------------------------------------------------------------------------
  suspend fun listSubscriptions(): ApiResult<List<SubscriptionRow>> {
    return when (
      val res = client.restGet("subscriptions?archived_at=is.null&order=is_active.desc,next_charge_on.asc")
    ) {
      is ApiResult.Error -> res
      is ApiResult.Success -> decodeList(res.data, ListSerializer(SubscriptionRow.serializer()))
    }
  }

  suspend fun saveSubscription(
    name: String,
    amount: Double,
    currency: String,
    cycle: String,
    nextChargeOn: String,
    categoryId: String?,
    accountId: String?,
  ): ApiResult<Unit> {
    val payload = buildJsonObject {
      put("name", name.trim())
      put("amount", amount)
      put("currency", currency)
      put("cycle", cycle)
      put("next_charge_on", nextChargeOn)
      if (!categoryId.isNullOrBlank()) put("category_id", categoryId) else put("category_id", JsonNull)
      if (!accountId.isNullOrBlank()) put("account_id", accountId) else put("account_id", JsonNull)
      put("is_active", true)
    }
    return when (val res = client.restPost("subscriptions", payload, prefer = "return=minimal")) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }

  suspend fun recordSubscriptionCharge(sub: SubscriptionRow, usdBobRate: Double): ApiResult<Unit> {
    val cents = MoneyMath.doubleToCents(sub.amount)
    val txRes = saveTransaction(
      editingId = null,
      kind = "expense",
      amountCents = cents,
      currency = sub.currency,
      exchangeRate = if (sub.currency == "USD") usdBobRate else 1.0,
      accountId = sub.accountId,
      transferAccountId = null,
      transferDestCents = null,
      categoryId = sub.categoryId,
      localDate = LaPazTime.todayLocalDate(),
      description = "Suscripción: ${sub.name}",
      merchant = sub.name,
      notes = "",
    )
    if (txRes is ApiResult.Error) return txRes
    val nextDate = MoneyMath.advanceSubscriptionDate(sub.nextChargeOn, sub.cycle)
    val patch = buildJsonObject { put("next_charge_on", nextDate) }
    return when (val res = client.restPatch("subscriptions?id=eq.${sub.id}", patch, prefer = "return=minimal")) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }

  suspend fun archiveSubscription(id: String): ApiResult<Unit> {
    val payload = buildJsonObject {
      put("archived_at", Instant.now().toString())
      put("is_active", false)
    }
    return when (val res = client.restPatch("subscriptions?id=eq.$id", payload, prefer = "return=minimal")) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }

  // ---------------------------------------------------------------------------
  // Regla 48 h (Cooldowns) + Native Reminder
  // ---------------------------------------------------------------------------
  suspend fun listCooldowns(): ApiResult<List<PurchaseCooldownRow>> {
    return when (
      val res = client.restGet("purchase_cooldowns?order=created_at.desc&limit=100")
    ) {
      is ApiResult.Error -> res
      is ApiResult.Success -> decodeList(res.data, ListSerializer(PurchaseCooldownRow.serializer()))
    }
  }

  suspend fun createCooldown(
    itemName: String,
    estAmountBob: Double,
    reason: String,
    categoryId: String?,
  ): ApiResult<CooldownCreatedResult> {
    val unlockZdt: ZonedDateTime = LaPazTime.now().plusHours(48)
    val unlockIso = unlockZdt.toInstant().toString()
    val localDate = unlockZdt.toLocalDate().format(DateTimeFormatter.ISO_LOCAL_DATE)
    val localTime = unlockZdt.format(DateTimeFormatter.ofPattern("HH:mm"))
    val schedulerName = "and-cd-" + UUID.randomUUID().toString().replace("-", "").take(22)

    val remPayload = buildJsonObject {
      put("title", "Regla 48 h lista: ${itemName.trim()}")
      put("body", "¿Todavía necesitas esto por ${MoneyMath.formatCurrency(estAmountBob, "BOB")}?")
      put("remind_at", unlockIso)
      put("local_date", localDate)
      put("local_time", localTime)
      put("rrule", "")
      put("source_type", "cooldown")
      put("status", "scheduled")
      put("scheduler_name", schedulerName)
      put("target_url", "/dinero?tab=regla48")
    }
    val createdReminder = when (
      val remRes = client.restPost("reminders", remPayload, prefer = "return=representation")
    ) {
      is ApiResult.Success -> {
        try {
          client.json.decodeFromString(ListSerializer(ReminderItem.serializer()), remRes.data).firstOrNull()
        } catch (_: Exception) {
          null
        }
      }
      is ApiResult.Error -> null
    }

    val payload = buildJsonObject {
      put("item_name", itemName.trim())
      put("est_amount_bob", estAmountBob)
      put("reason", reason.trim())
      if (!categoryId.isNullOrBlank()) put("category_id", categoryId) else put("category_id", JsonNull)
      put("unlocks_at", unlockIso)
      if (createdReminder != null) put("reminder_id", createdReminder.id) else put("reminder_id", JsonNull)
      put("decision", "waiting")
    }
    return when (
      val res = client.restPost("purchase_cooldowns", payload, prefer = "return=representation")
    ) {
      is ApiResult.Error -> res
      is ApiResult.Success -> {
        when (val list = decodeList(res.data, ListSerializer(PurchaseCooldownRow.serializer()))) {
          is ApiResult.Error -> list
          is ApiResult.Success -> {
            val row = list.data.firstOrNull()
            if (row != null) ApiResult.Success(CooldownCreatedResult(row, createdReminder))
            else ApiResult.Error("No se devolvió el registro de Regla 48 h.")
          }
        }
      }
    }
  }

  suspend fun decideCooldown(
    item: PurchaseCooldownRow,
    decision: String,
    recordExpense: Boolean,
    accountId: String?,
  ): ApiResult<Unit> {
    if (decision == "bought" && recordExpense) {
      val txRes = saveTransaction(
        editingId = null,
        kind = "expense",
        amountCents = MoneyMath.doubleToCents(item.estAmountBob),
        currency = "BOB",
        exchangeRate = 1.0,
        accountId = accountId,
        transferAccountId = null,
        transferDestCents = null,
        categoryId = item.categoryId,
        localDate = LaPazTime.todayLocalDate(),
        description = item.itemName,
        merchant = "",
        notes = if (item.reason.isNotBlank()) "Regla 48 h. Razón inicial: ${item.reason}" else "Regla 48 h.",
      )
      if (txRes is ApiResult.Error) return txRes
    }
    if (!item.reminderId.isNullOrBlank()) {
      client.restDelete("reminders?id=eq.${item.reminderId}")
    }
    val patch = buildJsonObject {
      put("decision", decision)
      put("decided_at", Instant.now().toString())
      put("reminder_id", JsonNull)
    }
    return when (
      val res = client.restPatch("purchase_cooldowns?id=eq.${item.id}", patch, prefer = "return=minimal")
    ) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }

  suspend fun deleteCooldown(item: PurchaseCooldownRow): ApiResult<Unit> {
    if (!item.reminderId.isNullOrBlank()) {
      client.restDelete("reminders?id=eq.${item.reminderId}")
    }
    return when (val res = client.restDelete("purchase_cooldowns?id=eq.${item.id}")) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }

  // ---------------------------------------------------------------------------
  // Ventures / Startup
  // ---------------------------------------------------------------------------
  suspend fun saveVenture(name: String, stage: String, description: String): ApiResult<Unit> {
    val payload = buildJsonObject {
      put("name", name.trim())
      put("stage", stage)
      put("description", description.trim())
    }
    return when (val res = client.restPost("ventures", payload, prefer = "return=minimal")) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }

  suspend fun archiveVenture(id: String): ApiResult<Unit> {
    val payload = buildJsonObject { put("archived_at", Instant.now().toString()) }
    return when (val res = client.restPatch("ventures?id=eq.$id", payload, prefer = "return=minimal")) {
      is ApiResult.Error -> res
      is ApiResult.Success -> ApiResult.Success(Unit)
    }
  }

  private fun <T> decodeList(
    raw: String,
    serializer: kotlinx.serialization.KSerializer<List<T>>,
  ): ApiResult<List<T>> {
    return try {
      ApiResult.Success(client.json.decodeFromString(serializer, raw))
    } catch (e: Exception) {
      ApiResult.Error("Error interpretando datos de Dinero: ${e.localizedMessage ?: "formato inválido"}")
    }
  }
}
