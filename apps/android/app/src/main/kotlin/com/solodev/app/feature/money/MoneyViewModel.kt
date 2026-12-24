package com.solodev.app.feature.money

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.solodev.app.core.network.ApiResult
import com.solodev.app.core.notifications.LocalReminderScheduler
import com.solodev.app.core.time.LaPazTime
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

enum class MoneyTab(val label: String) {
  RESUMEN("Resumen"),
  MOVIMIENTOS("Movimientos"),
  PRESUPUESTOS("Presupuestos"),
  REGLA48("Regla 48 h"),
}

data class MoneyUiState(
  val tab: MoneyTab = MoneyTab.RESUMEN,
  val loading: Boolean = true,
  val saving: Boolean = false,
  val error: String? = null,
  val message: String? = null,
  val sessionExpired: Boolean = false,

  val accounts: List<AccountRow> = emptyList(),
  val categories: List<MoneyCategoryRow> = emptyList(),
  val overview: MoneyOverviewPayload? = null,

  val txFilter: String = "all",
  val transactions: List<TransactionRow> = emptyList(),
  val subscriptions: List<SubscriptionRow> = emptyList(),
  val cooldowns: List<PurchaseCooldownRow> = emptyList(),
)

class MoneyViewModel(
  private val repository: MoneyRepository,
  private val reminderScheduler: LocalReminderScheduler,
) : ViewModel() {

  private val _uiState = MutableStateFlow(MoneyUiState())
  val uiState: StateFlow<MoneyUiState> = _uiState.asStateFlow()

  private var initialized = false

  fun ensureLoaded() {
    if (initialized) return
    initialized = true
    refreshAll()
  }

  fun selectTab(tab: MoneyTab) {
    _uiState.update { it.copy(tab = tab, error = null, message = null) }
  }

  fun setTxFilter(filter: String) {
    _uiState.update { it.copy(txFilter = filter) }
    viewModelScope.launch {
      when (val res = repository.listTransactions(filter)) {
        is ApiResult.Success -> _uiState.update { it.copy(transactions = res.data) }
        is ApiResult.Error -> handleError(res)
      }
    }
  }

  fun refreshAll() {
    viewModelScope.launch {
      _uiState.update { it.copy(loading = it.overview == null, error = null) }
      val boot = repository.ensureBootstrap()
      if (boot is ApiResult.Error) {
        handleError(boot)
        return@launch
      }
      val bootData = (boot as ApiResult.Success).data
      val today = LaPazTime.todayLocalDate()
      val overviewRes = repository.fetchOverview(today)
      if (overviewRes is ApiResult.Error) {
        handleError(overviewRes)
        return@launch
      }
      val txRes = repository.listTransactions(_uiState.value.txFilter)
      val subRes = repository.listSubscriptions()
      val cdRes = repository.listCooldowns()

      _uiState.update {
        it.copy(
          loading = false,
          accounts = bootData.accounts,
          categories = bootData.categories,
          overview = (overviewRes as ApiResult.Success).data,
          transactions = if (txRes is ApiResult.Success) txRes.data else it.transactions,
          subscriptions = if (subRes is ApiResult.Success) subRes.data else it.subscriptions,
          cooldowns = if (cdRes is ApiResult.Success) cdRes.data else it.cooldowns,
        )
      }
    }
  }

  fun saveTransaction(
    editingId: String?,
    kind: String,
    amountRaw: String,
    currency: String,
    exchangeRateRaw: String,
    accountId: String?,
    transferAccountId: String?,
    categoryId: String?,
    localDate: String,
    description: String,
    merchant: String,
    notes: String,
    onSaved: () -> Unit,
  ) {
    val amountCents = MoneyMath.parseToCents(amountRaw)
    if (amountCents == null || amountCents <= 0L) {
      _uiState.update { it.copy(error = "Ingresa un monto válido mayor a 0.") }
      return
    }
    if (kind == "transfer" && (accountId.isNullOrBlank() || transferAccountId.isNullOrBlank() || accountId == transferAccountId)) {
      _uiState.update { it.copy(error = "Elige dos billeteras distintas para transferir.") }
      return
    }
    val defaultRate = _uiState.value.overview?.defaultUsdBobRate ?: 6.96
    val parsedRate = exchangeRateRaw.replace(",", ".").toDoubleOrNull()?.takeIf { it > 0.0 } ?: defaultRate
    val rate = if (currency == "USD") parsedRate else 1.0

    val destCents = if (kind == "transfer") {
      val fromAcc = _uiState.value.accounts.firstOrNull { it.id == accountId }
      val toAcc = _uiState.value.accounts.firstOrNull { it.id == transferAccountId }
      val fromCur = fromAcc?.currency ?: currency
      val toCur = toAcc?.currency ?: currency
      val transferRate = if (fromCur != toCur) parsedRate else 1.0
      MoneyMath.computeTransferDestCents(amountCents, fromCur, toCur, transferRate)
    } else {
      null
    }

    viewModelScope.launch {
      _uiState.update { it.copy(saving = true, error = null) }
      val res = repository.saveTransaction(
        editingId = editingId,
        kind = kind,
        amountCents = amountCents,
        currency = currency,
        exchangeRate = rate,
        accountId = accountId,
        transferAccountId = transferAccountId,
        transferDestCents = destCents,
        categoryId = categoryId,
        localDate = localDate.ifBlank { LaPazTime.todayLocalDate() },
        description = description,
        merchant = merchant,
        notes = notes,
      )
      _uiState.update { it.copy(saving = false) }
      when (res) {
        is ApiResult.Success -> {
          _uiState.update { it.copy(message = if (editingId == null) "Movimiento guardado" else "Movimiento actualizado") }
          refreshAll()
          onSaved()
        }
        is ApiResult.Error -> handleError(res)
      }
    }
  }

  fun archiveTransaction(id: String, onDone: () -> Unit = {}) {
    viewModelScope.launch {
      when (val res = repository.archiveTransaction(id)) {
        is ApiResult.Success -> {
          _uiState.update { it.copy(message = "Movimiento eliminado") }
          refreshAll()
          onDone()
        }
        is ApiResult.Error -> handleError(res)
      }
    }
  }

  fun saveWallet(
    editingId: String?,
    name: String,
    kind: String,
    currency: String,
    openingRaw: String,
    onSaved: () -> Unit,
  ) {
    if (name.isBlank()) {
      _uiState.update { it.copy(error = "Escribe un nombre para la billetera.") }
      return
    }
    val opening = openingRaw.replace(",", ".").toDoubleOrNull() ?: 0.0
    viewModelScope.launch {
      _uiState.update { it.copy(saving = true, error = null) }
      val res = repository.saveAccount(editingId, name, kind, currency, opening)
      _uiState.update { it.copy(saving = false) }
      when (res) {
        is ApiResult.Success -> {
          _uiState.update { it.copy(message = if (editingId == null) "Billetera creada" else "Billetera actualizada") }
          refreshAll()
          onSaved()
        }
        is ApiResult.Error -> handleError(res)
      }
    }
  }

  fun adjustBalance(account: AccountWithBalance, targetRaw: String, onSaved: () -> Unit) {
    val targetCents = MoneyMath.parseToCents(targetRaw)
    if (targetCents == null) {
      _uiState.update { it.copy(error = "Ingresa un saldo válido.") }
      return
    }
    viewModelScope.launch {
      _uiState.update { it.copy(saving = true, error = null) }
      val res = repository.adjustAccountBalance(account, targetCents)
      _uiState.update { it.copy(saving = false) }
      when (res) {
        is ApiResult.Success -> {
          _uiState.update { it.copy(message = "Saldo ajustado") }
          refreshAll()
          onSaved()
        }
        is ApiResult.Error -> handleError(res)
      }
    }
  }

  fun saveBudget(categoryId: String, period: String, amountRaw: String, onSaved: () -> Unit) {
    val amount = amountRaw.replace(",", ".").toDoubleOrNull()
    if (amount == null || amount <= 0.0) {
      _uiState.update { it.copy(error = "Ingresa un límite válido mayor a 0.") }
      return
    }
    viewModelScope.launch {
      _uiState.update { it.copy(saving = true, error = null) }
      val res = repository.upsertBudget(categoryId, period, amount)
      _uiState.update { it.copy(saving = false) }
      when (res) {
        is ApiResult.Success -> {
          _uiState.update { it.copy(message = "Presupuesto guardado") }
          refreshAll()
          onSaved()
        }
        is ApiResult.Error -> handleError(res)
      }
    }
  }

  fun deleteBudget(id: String) {
    viewModelScope.launch {
      when (val res = repository.archiveBudget(id)) {
        is ApiResult.Success -> {
          _uiState.update { it.copy(message = "Presupuesto eliminado") }
          refreshAll()
        }
        is ApiResult.Error -> handleError(res)
      }
    }
  }

  fun saveSubscription(
    name: String,
    amountRaw: String,
    currency: String,
    cycle: String,
    nextChargeOn: String,
    categoryId: String?,
    accountId: String?,
    onSaved: () -> Unit,
  ) {
    val amount = amountRaw.replace(",", ".").toDoubleOrNull()
    if (name.isBlank() || amount == null || amount <= 0.0) {
      _uiState.update { it.copy(error = "Completa nombre y monto válido.") }
      return
    }
    viewModelScope.launch {
      _uiState.update { it.copy(saving = true, error = null) }
      val res = repository.saveSubscription(
        name = name,
        amount = amount,
        currency = currency,
        cycle = cycle,
        nextChargeOn = nextChargeOn.ifBlank { LaPazTime.todayLocalDate() },
        categoryId = categoryId,
        accountId = accountId,
      )
      _uiState.update { it.copy(saving = false) }
      when (res) {
        is ApiResult.Success -> {
          _uiState.update { it.copy(message = "Suscripción guardada") }
          refreshAll()
          onSaved()
        }
        is ApiResult.Error -> handleError(res)
      }
    }
  }

  fun chargeSubscription(sub: SubscriptionRow) {
    val rate = _uiState.value.overview?.defaultUsdBobRate ?: 6.96
    viewModelScope.launch {
      when (val res = repository.recordSubscriptionCharge(sub, rate)) {
        is ApiResult.Success -> {
          _uiState.update { it.copy(message = "Cobro registrado y próxima fecha actualizada") }
          refreshAll()
        }
        is ApiResult.Error -> handleError(res)
      }
    }
  }

  fun archiveSubscription(id: String) {
    viewModelScope.launch {
      when (val res = repository.archiveSubscription(id)) {
        is ApiResult.Success -> {
          _uiState.update { it.copy(message = "Suscripción eliminada") }
          refreshAll()
        }
        is ApiResult.Error -> handleError(res)
      }
    }
  }

  fun createCooldown(itemName: String, estAmountRaw: String, reason: String, categoryId: String?, onSaved: () -> Unit) {
    val amount = estAmountRaw.replace(",", ".").toDoubleOrNull()
    if (itemName.isBlank() || amount == null || amount <= 0.0) {
      _uiState.update { it.copy(error = "Completa qué quieres comprar y el monto estimado en BOB.") }
      return
    }
    viewModelScope.launch {
      _uiState.update { it.copy(saving = true, error = null) }
      val res = repository.createCooldown(itemName, amount, reason, categoryId)
      _uiState.update { it.copy(saving = false) }
      when (res) {
        is ApiResult.Success -> {
          res.data.reminder?.let { reminderScheduler.scheduleReminder(it) }
          _uiState.update { it.copy(message = "Puesto en espera 48 h (aviso programado)") }
          refreshAll()
          onSaved()
        }
        is ApiResult.Error -> handleError(res)
      }
    }
  }

  fun decideCooldown(item: PurchaseCooldownRow, decision: String, recordExpense: Boolean) {
    val defaultAccount = _uiState.value.accounts.firstOrNull { it.currency == "BOB" }?.id
      ?: _uiState.value.accounts.firstOrNull()?.id
    viewModelScope.launch {
      when (val res = repository.decideCooldown(item, decision, recordExpense, defaultAccount)) {
        is ApiResult.Success -> {
          item.reminderId?.let { reminderScheduler.cancelReminder(it) }
          _uiState.update {
            it.copy(
              message = if (decision == "skipped") "Compra evitada y sumada a tu ahorro" else "Compra registrada",
            )
          }
          refreshAll()
        }
        is ApiResult.Error -> handleError(res)
      }
    }
  }

  fun deleteCooldown(item: PurchaseCooldownRow) {
    viewModelScope.launch {
      when (val res = repository.deleteCooldown(item)) {
        is ApiResult.Success -> {
          item.reminderId?.let { reminderScheduler.cancelReminder(it) }
          _uiState.update { it.copy(message = "Registro eliminado") }
          refreshAll()
        }
        is ApiResult.Error -> handleError(res)
      }
    }
  }

  fun saveVenture(name: String, stage: String, description: String, onSaved: () -> Unit) {
    if (name.isBlank()) {
      _uiState.update { it.copy(error = "Escribe un nombre para el proyecto.") }
      return
    }
    viewModelScope.launch {
      _uiState.update { it.copy(saving = true, error = null) }
      val res = repository.saveVenture(name, stage, description)
      _uiState.update { it.copy(saving = false) }
      when (res) {
        is ApiResult.Success -> {
          _uiState.update { it.copy(message = "Proyecto guardado") }
          refreshAll()
          onSaved()
        }
        is ApiResult.Error -> handleError(res)
      }
    }
  }

  private fun handleError(err: ApiResult.Error) {
    _uiState.update {
      it.copy(
        loading = false,
        saving = false,
        error = err.message,
        sessionExpired = err.unauthorized,
      )
    }
  }
}
