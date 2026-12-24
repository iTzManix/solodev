package com.solodev.app.feature.money

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class MoneyBootstrapPayload(
  val accounts: List<AccountRow> = emptyList(),
  val categories: List<MoneyCategoryRow> = emptyList(),
)

@Serializable
data class AccountRow(
  val id: String = "",
  val name: String = "",
  val kind: String = "cash",
  val currency: String = "BOB",
  @SerialName("track_balance") val trackBalance: Boolean = true,
  @SerialName("opening_balance") val openingBalance: Double = 0.0,
  val position: Int = 0,
)

@Serializable
data class AccountWithBalance(
  val id: String = "",
  val name: String = "",
  val kind: String = "cash",
  val currency: String = "BOB",
  @SerialName("track_balance") val trackBalance: Boolean = true,
  @SerialName("opening_balance") val openingBalance: Double = 0.0,
  @SerialName("live_balance") val liveBalance: Double? = null,
  @SerialName("tx_count") val txCount: Int = 0,
  @SerialName("month_delta") val monthDelta: Double? = null,
)

@Serializable
data class MoneyCategoryRow(
  val id: String = "",
  val name: String = "",
  val kind: String = "expense",
  val icon: String = "",
  @SerialName("color_token") val colorToken: String = "zinc",
  val position: Int = 0,
)

@Serializable
data class TransactionRow(
  val id: String = "",
  @SerialName("account_id") val accountId: String? = null,
  @SerialName("transfer_account_id") val transferAccountId: String? = null,
  @SerialName("category_id") val categoryId: String? = null,
  @SerialName("venture_id") val ventureId: String? = null,
  val kind: String = "expense",
  val amount: Double = 0.0,
  val currency: String = "BOB",
  @SerialName("exchange_rate") val exchangeRate: Double = 1.0,
  @SerialName("amount_bob") val amountBob: Double = 0.0,
  @SerialName("transfer_amount") val transferAmount: Double? = null,
  @SerialName("local_date") val localDate: String = "",
  val description: String = "",
  val merchant: String = "",
  val notes: String = "",
)

@Serializable
data class BudgetProgressItem(
  val id: String = "",
  @SerialName("category_id") val categoryId: String = "",
  @SerialName("category_name") val categoryName: String = "",
  @SerialName("category_color_token") val categoryColorToken: String = "zinc",
  val period: String = "monthly",
  @SerialName("amount_bob") val amountBob: Double = 0.0,
  @SerialName("spent_bob") val spentBob: Double = 0.0,
  val pct: Double = 0.0,
  val status: String = "ok",
)

@Serializable
data class CategoryMonthTotal(
  @SerialName("category_id") val categoryId: String? = null,
  val name: String = "",
  @SerialName("color_token") val colorToken: String = "zinc",
  @SerialName("amount_bob") val amountBob: Double = 0.0,
  @SerialName("tx_count") val txCount: Int = 0,
)

@Serializable
data class VentureSummaryItem(
  val id: String = "",
  val name: String = "",
  val stage: String = "building",
  val description: String = "",
  @SerialName("income_bob") val incomeBob: Double = 0.0,
  @SerialName("expense_bob") val expenseBob: Double = 0.0,
  @SerialName("month_income_bob") val monthIncomeBob: Double = 0.0,
  @SerialName("month_expense_bob") val monthExpenseBob: Double = 0.0,
)

@Serializable
data class SubscriptionRow(
  val id: String = "",
  val name: String = "",
  val amount: Double = 0.0,
  val currency: String = "BOB",
  val cycle: String = "monthly",
  @SerialName("next_charge_on") val nextChargeOn: String = "",
  @SerialName("category_id") val categoryId: String? = null,
  @SerialName("account_id") val accountId: String? = null,
  @SerialName("remind_days_before") val remindDaysBefore: Int = 2,
  @SerialName("reminder_id") val reminderId: String? = null,
  @SerialName("is_active") val isActive: Boolean = true,
  val notes: String = "",
)

@Serializable
data class PurchaseCooldownRow(
  val id: String = "",
  @SerialName("item_name") val itemName: String = "",
  @SerialName("est_amount_bob") val estAmountBob: Double = 0.0,
  val reason: String = "",
  @SerialName("category_id") val categoryId: String? = null,
  @SerialName("unlocks_at") val unlocksAt: String = "",
  @SerialName("reminder_id") val reminderId: String? = null,
  val decision: String = "waiting",
  @SerialName("decided_at") val decidedAt: String? = null,
  @SerialName("transaction_id") val transactionId: String? = null,
)

@Serializable
data class MoneyPeriodTotals(
  @SerialName("expense_bob") val expenseBob: Double = 0.0,
  @SerialName("income_bob") val incomeBob: Double = 0.0,
  @SerialName("net_bob") val netBob: Double = 0.0,
  @SerialName("tx_count") val txCount: Int = 0,
)

@Serializable
data class CooldownSummary(
  @SerialName("waiting_count") val waitingCount: Int = 0,
  @SerialName("ready_count") val readyCount: Int = 0,
  @SerialName("skipped_count") val skippedCount: Int = 0,
  @SerialName("saved_total_bob") val savedTotalBob: Double = 0.0,
  @SerialName("bought_count") val boughtCount: Int = 0,
  @SerialName("bought_total_bob") val boughtTotalBob: Double = 0.0,
)

@Serializable
data class SubscriptionsSummary(
  @SerialName("active_count") val activeCount: Int = 0,
  @SerialName("monthly_equivalent_bob") val monthlyEquivalentBob: Double = 0.0,
)

@Serializable
data class MoneyOverviewPayload(
  @SerialName("reference_date") val referenceDate: String = "",
  @SerialName("default_usd_bob_rate") val defaultUsdBobRate: Double = 6.96,
  val today: MoneyPeriodTotals = MoneyPeriodTotals(),
  val week: MoneyPeriodTotals = MoneyPeriodTotals(),
  val month: MoneyPeriodTotals = MoneyPeriodTotals(),
  @SerialName("by_category_month") val byCategoryMonth: List<CategoryMonthTotal> = emptyList(),
  @SerialName("account_balances") val accountBalances: List<AccountWithBalance> = emptyList(),
  @SerialName("budget_progress") val budgetProgress: List<BudgetProgressItem> = emptyList(),
  @SerialName("cooldown_summary") val cooldownSummary: CooldownSummary = CooldownSummary(),
  @SerialName("subscriptions_summary") val subscriptionsSummary: SubscriptionsSummary = SubscriptionsSummary(),
  @SerialName("venture_summary") val ventureSummary: List<VentureSummaryItem> = emptyList(),
)
