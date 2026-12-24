package com.solodev.app.feature.money

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.AccountBalanceWallet
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Repeat
import androidx.compose.material.icons.outlined.RocketLaunch
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.Shield
import androidx.compose.material.icons.outlined.SwapHoriz
import androidx.compose.material.icons.outlined.Tune
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.solodev.app.core.design.CategoryTone
import com.solodev.app.core.design.RadiusMd
import com.solodev.app.core.design.RadiusSm
import com.solodev.app.core.design.SoloAccentButton
import com.solodev.app.core.design.SoloBanner
import com.solodev.app.core.design.SoloCard
import com.solodev.app.core.design.SoloDatePickerField
import com.solodev.app.core.design.SoloDevTheme
import com.solodev.app.core.design.SoloPageHeader
import com.solodev.app.core.design.SoloPrimaryButton
import com.solodev.app.core.design.SoloTextField
import com.solodev.app.core.time.LaPazTime

data class MoneyLaunchAction(
  val openTx: Boolean = false,
  val openCooldown: Boolean = false,
  val prefillAmountBob: String = "",
  val prefillDescription: String = "",
  val triggerId: Int = 0,
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MoneyScreen(
  viewModel: MoneyViewModel,
  launchAction: MoneyLaunchAction,
  onBack: () -> Unit,
  onSessionExpired: () -> Unit,
) {
  val colors = SoloDevTheme.colors
  val state by viewModel.uiState.collectAsState()

  var txSheetOpen by remember { mutableStateOf(false) }
  var editingTx by remember { mutableStateOf<TransactionRow?>(null) }
  var prefillAmount by remember { mutableStateOf("") }
  var prefillDesc by remember { mutableStateOf("") }
  var cooldownSheetOpen by remember { mutableStateOf(false) }
  var walletSheetOpen by remember { mutableStateOf(false) }
  var adjustWallet by remember { mutableStateOf<AccountWithBalance?>(null) }
  var budgetSheetOpen by remember { mutableStateOf(false) }
  var subSheetOpen by remember { mutableStateOf(false) }
  var ventureSheetOpen by remember { mutableStateOf(false) }

  LaunchedEffect(Unit) {
    viewModel.ensureLoaded()
  }

  LaunchedEffect(state.sessionExpired) {
    if (state.sessionExpired) onSessionExpired()
  }

  LaunchedEffect(launchAction.triggerId) {
    if (launchAction.triggerId <= 0) return@LaunchedEffect
    if (launchAction.openTx) {
      editingTx = null
      prefillAmount = launchAction.prefillAmountBob
      prefillDesc = launchAction.prefillDescription
      txSheetOpen = true
    } else if (launchAction.openCooldown) {
      viewModel.selectTab(MoneyTab.REGLA48)
      cooldownSheetOpen = true
    }
  }

  Column(
    modifier = Modifier
      .fillMaxSize()
      .background(colors.bgCanvas),
  ) {
    Column(modifier = Modifier.padding(horizontal = 16.dp).padding(top = 14.dp)) {
      Row(
        verticalAlignment = Alignment.CenterVertically,
        modifier = Modifier.clickable(onClick = onBack).padding(vertical = 2.dp),
      ) {
        Icon(
          imageVector = Icons.AutoMirrored.Outlined.ArrowBack,
          contentDescription = "Volver",
          tint = colors.textSecondary,
          modifier = Modifier.size(18.dp),
        )
        Text(" Volver a Más", style = MaterialTheme.typography.labelMedium, color = colors.textSecondary)
      }
      Spacer(modifier = Modifier.height(6.dp))
      SoloPageHeader(
        title = "Dinero",
        description = "Billeteras BOB/USD (tasa base ${state.overview?.defaultUsdBobRate ?: 6.96}) y Regla 48 h.",
        icon = Icons.Outlined.AccountBalanceWallet,
        tone = CategoryTone.MONEY,
        trailing = {
          IconButton(onClick = { viewModel.refreshAll() }) {
            Icon(Icons.Outlined.Refresh, contentDescription = "Actualizar", tint = colors.textSecondary)
          }
        },
      )

      Spacer(modifier = Modifier.height(10.dp))
      Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        SoloAccentButton(
          text = "Regla 48 h",
          tone = CategoryTone.MONEY,
          icon = Icons.Outlined.Schedule,
          onClick = { cooldownSheetOpen = true },
          modifier = Modifier.weight(1f),
        )
        SoloPrimaryButton(
          text = "Registrar",
          icon = Icons.Outlined.Add,
          onClick = {
            editingTx = null
            prefillAmount = ""
            prefillDesc = ""
            txSheetOpen = true
          },
          modifier = Modifier.weight(1f),
        )
      }

      Spacer(modifier = Modifier.height(8.dp))
      val readyCount = state.overview?.cooldownSummary?.readyCount ?: 0
      Row(
        modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(2.dp),
      ) {
        MoneyTab.entries.forEach { tab ->
          val active = tab == state.tab
          val label = if (tab == MoneyTab.REGLA48 && readyCount > 0) "${tab.label} ($readyCount)" else tab.label
          Column(
            modifier = Modifier.clickable { viewModel.selectTab(tab) }.padding(horizontal = 12.dp, vertical = 10.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
          ) {
            Text(
              text = label,
              style = MaterialTheme.typography.labelLarge,
              fontWeight = if (active) FontWeight.SemiBold else FontWeight.Medium,
              color = if (active) colors.textPrimary else colors.textSecondary,
            )
            Spacer(modifier = Modifier.height(6.dp))
            Box(
              modifier = Modifier
                .width(36.dp)
                .height(2.dp)
                .clip(RoundedCornerShape(topStart = 2.dp, topEnd = 2.dp))
                .background(if (active) colors.money.icon else Color.Transparent),
            )
          }
        }
      }
      Box(modifier = Modifier.fillMaxWidth().height(1.dp).background(colors.borderSubtle))
    }

    if (!state.error.isNullOrBlank()) {
      Box(modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
        SoloBanner(state.error!!, colors.statusDanger, colors.statusDangerBg)
      }
    } else if (!state.message.isNullOrBlank()) {
      Box(modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
        SoloBanner(state.message!!, colors.statusSuccess, colors.statusSuccessBg)
      }
    }

    if (state.loading && state.overview == null) {
      Box(modifier = Modifier.fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) {
        CircularProgressIndicator(color = colors.textPrimary, strokeWidth = 2.dp)
      }
    } else {
      when (state.tab) {
        MoneyTab.RESUMEN -> SummaryTab(
          state = state,
          onNewWallet = { walletSheetOpen = true },
          onAdjustWallet = { adjustWallet = it },
          onNewVenture = { ventureSheetOpen = true },
        )
        MoneyTab.MOVIMIENTOS -> TransactionsTab(
          state = state,
          onFilter = viewModel::setTxFilter,
          onEdit = {
            editingTx = it
            prefillAmount = ""
            prefillDesc = ""
            txSheetOpen = true
          },
          onArchive = { viewModel.archiveTransaction(it.id) },
        )
        MoneyTab.PRESUPUESTOS -> BudgetsAndSubsTab(
          state = state,
          onNewBudget = { budgetSheetOpen = true },
          onDeleteBudget = viewModel::deleteBudget,
          onNewSub = { subSheetOpen = true },
          onChargeSub = viewModel::chargeSubscription,
          onArchiveSub = viewModel::archiveSubscription,
        )
        MoneyTab.REGLA48 -> CooldownsTab(
          state = state,
          onNew = { cooldownSheetOpen = true },
          onDecide = viewModel::decideCooldown,
          onDelete = viewModel::deleteCooldown,
        )
      }
    }
  }

  // Sheets
  if (txSheetOpen) {
    TransactionSheet(
      editing = editingTx,
      accounts = state.accounts,
      categories = state.categories,
      defaultRate = state.overview?.defaultUsdBobRate ?: 6.96,
      prefillAmount = prefillAmount,
      prefillDescription = prefillDesc,
      saving = state.saving,
      onDismiss = { txSheetOpen = false },
      onSave = { kind, amt, cur, rate, accId, trAccId, catId, date, desc, merch, notes ->
        viewModel.saveTransaction(editingTx?.id, kind, amt, cur, rate, accId, trAccId, catId, date, desc, merch, notes) {
          txSheetOpen = false
        }
      },
      onDelete = editingTx?.let { tx ->
        { viewModel.archiveTransaction(tx.id) { txSheetOpen = false } }
      },
    )
  }

  if (walletSheetOpen) {
    WalletSheet(
      saving = state.saving,
      onDismiss = { walletSheetOpen = false },
      onSave = { name, kind, currency, opening ->
        viewModel.saveWallet(null, name, kind, currency, opening) { walletSheetOpen = false }
      },
    )
  }

  adjustWallet?.let { wallet ->
    AdjustBalanceSheet(
      wallet = wallet,
      saving = state.saving,
      onDismiss = { adjustWallet = null },
      onSave = { target ->
        viewModel.adjustBalance(wallet, target) { adjustWallet = null }
      },
    )
  }

  if (cooldownSheetOpen) {
    CooldownSheet(
      categories = state.categories.filter { it.kind == "expense" },
      saving = state.saving,
      onDismiss = { cooldownSheetOpen = false },
      onSave = { name, est, reason, catId ->
        viewModel.createCooldown(name, est, reason, catId) { cooldownSheetOpen = false }
      },
    )
  }

  if (budgetSheetOpen) {
    BudgetSheet(
      categories = state.categories.filter { it.kind == "expense" },
      saving = state.saving,
      onDismiss = { budgetSheetOpen = false },
      onSave = { catId, period, amount ->
        viewModel.saveBudget(catId, period, amount) { budgetSheetOpen = false }
      },
    )
  }

  if (subSheetOpen) {
    SubscriptionSheet(
      accounts = state.accounts,
      categories = state.categories.filter { it.kind == "expense" },
      saving = state.saving,
      onDismiss = { subSheetOpen = false },
      onSave = { name, amt, cur, cycle, nextDate, catId, accId ->
        viewModel.saveSubscription(name, amt, cur, cycle, nextDate, catId, accId) { subSheetOpen = false }
      },
    )
  }

  if (ventureSheetOpen) {
    VentureSheet(
      saving = state.saving,
      onDismiss = { ventureSheetOpen = false },
      onSave = { name, stage, desc ->
        viewModel.saveVenture(name, stage, desc) { ventureSheetOpen = false }
      },
    )
  }
}

// =============================================================================
// TAB 1: RESUMEN (Billeteras BOB/USD + KPIs + Categorías + Proyectos)
// =============================================================================
@Composable
private fun SummaryTab(
  state: MoneyUiState,
  onNewWallet: () -> Unit,
  onAdjustWallet: (AccountWithBalance) -> Unit,
  onNewVenture: () -> Unit,
) {
  val colors = SoloDevTheme.colors
  val ov = state.overview ?: return

  LazyColumn(
    modifier = Modifier.fillMaxSize(),
    contentPadding = PaddingValues(16.dp),
    verticalArrangement = Arrangement.spacedBy(12.dp),
  ) {
    item(key = "wallets-title") {
      Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        Text("Billeteras (${ov.accountBalances.size})", style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
        Surface(
          onClick = onNewWallet,
          shape = RadiusSm,
          color = colors.money.background,
          border = BorderStroke(1.dp, colors.money.border),
        ) {
          Row(modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            Icon(Icons.Outlined.Add, null, tint = colors.money.icon, modifier = Modifier.size(15.dp))
            Text("Billetera", style = MaterialTheme.typography.labelMedium, color = colors.textPrimary)
          }
        }
      }
    }

    item(key = "wallets-carousel") {
      Row(modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        ov.accountBalances.forEach { w ->
          val isUsd = w.currency.equals("USD", ignoreCase = true)
          val accent = if (isUsd) colors.deepWork else colors.money
          Surface(
            shape = RadiusMd,
            color = colors.surface1,
            border = BorderStroke(1.dp, colors.borderDefault),
            modifier = Modifier.width(210.dp),
          ) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
              Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Column(modifier = Modifier.weight(1f)) {
                  Text(w.name, style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.SemiBold, color = colors.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                  Text(MoneyMath.accountKindLabel(w.kind), style = MaterialTheme.typography.labelSmall, color = colors.textMuted)
                }
                Box(
                  modifier = Modifier.clip(RadiusSm).background(accent.background).border(1.dp, accent.border, RadiusSm).padding(horizontal = 6.dp, vertical = 2.dp),
                ) {
                  Text(w.currency, style = MaterialTheme.typography.labelSmall, color = accent.icon)
                }
              }
              Text(
                text = MoneyMath.formatCurrency(w.liveBalance ?: w.openingBalance, w.currency),
                fontFamily = FontFamily.Monospace,
                fontWeight = FontWeight.Bold,
                fontSize = 20.sp,
                color = colors.textPrimary,
              )
              Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                val delta = w.monthDelta ?: 0.0
                Text(
                  text = if (delta >= 0) "Mes: +${MoneyMath.formatCurrency(delta, w.currency)}" else "Mes: ${MoneyMath.formatCurrency(delta, w.currency)}",
                  style = MaterialTheme.typography.labelSmall,
                  color = if (delta >= 0) colors.statusSuccess else colors.statusDanger,
                  maxLines = 1,
                )
                IconButton(onClick = { onAdjustWallet(w) }, modifier = Modifier.size(28.dp)) {
                  Icon(Icons.Outlined.Tune, contentDescription = "Ajustar saldo", tint = colors.textSecondary, modifier = Modifier.size(16.dp))
                }
              }
            }
          }
        }
      }
    }

    item(key = "kpis") {
      Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
          MoneyKpiCard("Gasto hoy", MoneyMath.formatCurrency(ov.today.expenseBob, "BOB"), "${ov.today.txCount} mov.", colors.statusDanger, Modifier.weight(1f))
          MoneyKpiCard("Gasto semana", MoneyMath.formatCurrency(ov.week.expenseBob, "BOB"), "Ing: ${MoneyMath.formatCurrency(ov.week.incomeBob, "BOB")}", colors.textPrimary, Modifier.weight(1f))
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
          MoneyKpiCard("Neto del mes", MoneyMath.formatCurrency(ov.month.netBob, "BOB"), "Gasto: ${MoneyMath.formatCurrency(ov.month.expenseBob, "BOB")}", if (ov.month.netBob >= 0) colors.statusSuccess else colors.statusDanger, Modifier.weight(1f))
          MoneyKpiCard("Ahorro 48 h", MoneyMath.formatCurrency(ov.cooldownSummary.savedTotalBob, "BOB"), "${ov.cooldownSummary.skippedCount} evitadas", colors.money.icon, Modifier.weight(1f))
        }
      }
    }

    if (ov.byCategoryMonth.isNotEmpty()) {
      item(key = "by-cat") {
        val maxAmt = ov.byCategoryMonth.maxOfOrNull { it.amountBob }?.coerceAtLeast(1.0) ?: 1.0
        SoloCard {
          Text("Gasto del mes por categoría", style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
          Spacer(modifier = Modifier.height(10.dp))
          Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            ov.byCategoryMonth.take(6).forEach { cat ->
              val frac = (cat.amountBob / maxAmt).toFloat().coerceIn(0.03f, 1f)
              Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                  Text(cat.name.ifBlank { "Sin categoría" }, style = MaterialTheme.typography.bodyMedium, color = colors.textPrimary)
                  Text(MoneyMath.formatCurrency(cat.amountBob, "BOB"), style = MaterialTheme.typography.labelSmall, color = colors.textSecondary)
                }
                Box(modifier = Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(999.dp)).background(colors.surface3)) {
                  Box(modifier = Modifier.fillMaxWidth(frac).height(6.dp).clip(RoundedCornerShape(999.dp)).background(colors.money.icon))
                }
              }
            }
          }
        }
      }
    }

    item(key = "ventures") {
      SoloCard {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
          Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Icon(Icons.Outlined.RocketLaunch, null, tint = colors.deepWork.icon, modifier = Modifier.size(18.dp))
            Text("Proyectos / Startup", style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
          }
          OutlinedButton(onClick = onNewVenture, shape = RadiusSm, border = BorderStroke(1.dp, colors.borderDefault), contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)) {
            Text("+ Proyecto", style = MaterialTheme.typography.labelMedium, color = colors.textPrimary)
          }
        }
        Spacer(modifier = Modifier.height(8.dp))
        if (ov.ventureSummary.isEmpty()) {
          Text("Agrega tu Startup MVP u otros proyectos para seguir sus finanzas.", style = MaterialTheme.typography.bodyMedium, color = colors.textMuted)
        } else {
          Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            ov.ventureSummary.forEach { v ->
              Row(
                modifier = Modifier.fillMaxWidth().clip(RadiusSm).background(colors.controlBg).border(1.dp, colors.borderSubtle, RadiusSm).padding(10.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
              ) {
                Column(modifier = Modifier.weight(1f)) {
                  Text(v.name, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium, color = colors.textPrimary)
                  Text(MoneyMath.ventureStageLabel(v.stage), style = MaterialTheme.typography.labelSmall, color = colors.deepWork.icon)
                }
                Column(horizontalAlignment = Alignment.End) {
                  Text("+${MoneyMath.formatCurrency(v.incomeBob, "BOB")}", style = MaterialTheme.typography.labelSmall, color = colors.statusSuccess)
                  Text("-${MoneyMath.formatCurrency(v.expenseBob, "BOB")}", style = MaterialTheme.typography.labelSmall, color = colors.statusDanger)
                }
              }
            }
          }
        }
      }
    }
    item(key = "space") { Spacer(modifier = Modifier.height(16.dp)) }
  }
}

@Composable
private fun MoneyKpiCard(title: String, value: String, subtitle: String, valueColor: Color, modifier: Modifier) {
  val colors = SoloDevTheme.colors
  SoloCard(modifier = modifier, contentPadding = PaddingValues(12.dp)) {
    Text(title, style = MaterialTheme.typography.labelMedium, color = colors.textSecondary)
    Spacer(modifier = Modifier.height(4.dp))
    Text(value, fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold, fontSize = 16.sp, color = valueColor, maxLines = 1)
    Text(subtitle, style = MaterialTheme.typography.labelSmall, color = colors.textMuted, maxLines = 1)
  }
}

// =============================================================================
// TAB 2: MOVIMIENTOS
// =============================================================================
@Composable
private fun TransactionsTab(
  state: MoneyUiState,
  onFilter: (String) -> Unit,
  onEdit: (TransactionRow) -> Unit,
  onArchive: (TransactionRow) -> Unit,
) {
  val colors = SoloDevTheme.colors
  val catMap = remember(state.categories) { state.categories.associateBy { it.id } }

  LazyColumn(
    modifier = Modifier.fillMaxSize(),
    contentPadding = PaddingValues(16.dp),
    verticalArrangement = Arrangement.spacedBy(8.dp),
  ) {
    item(key = "filters") {
      Row(modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        listOf("all" to "Todos", "expense" to "Gastos", "income" to "Ingresos", "transfer" to "Transferencias").forEach { (id, lbl) ->
          val active = state.txFilter == id
          Surface(
            onClick = { onFilter(id) },
            shape = RadiusSm,
            color = if (active) colors.money.background else colors.surface1,
            border = BorderStroke(1.dp, if (active) colors.money.border else colors.borderDefault),
          ) {
            Text(lbl, style = MaterialTheme.typography.labelMedium, color = if (active) colors.textPrimary else colors.textSecondary, modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp))
          }
        }
      }
    }

    if (state.transactions.isEmpty()) {
      item(key = "empty") {
        SoloCard {
          Text("Sin movimientos registrados", style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
          Text("Pulsa Registrar arriba para añadir tu primer gasto, ingreso o transferencia.", style = MaterialTheme.typography.bodyMedium, color = colors.textSecondary)
        }
      }
    } else {
      items(state.transactions, key = { it.id }) { tx ->
        val (prefix, amountColor) = when (tx.kind) {
          "income" -> "+" to colors.statusSuccess
          "transfer" -> "⇄ " to colors.deepWork.icon
          else -> "-" to colors.statusDanger
        }
        val catName = tx.categoryId?.let { catMap[it]?.name }
        Row(
          modifier = Modifier
            .fillMaxWidth()
            .clip(RadiusSm)
            .background(colors.surface1)
            .border(1.dp, colors.borderDefault, RadiusSm)
            .clickable { onEdit(tx) }
            .padding(horizontal = 12.dp, vertical = 10.dp),
          verticalAlignment = Alignment.CenterVertically,
          horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
          Column(modifier = Modifier.weight(1f)) {
            Text(
              text = tx.description.ifBlank { tx.merchant.ifBlank { if (tx.kind == "transfer") "Transferencia" else "Movimiento" } },
              style = MaterialTheme.typography.bodyMedium,
              fontWeight = FontWeight.Medium,
              color = colors.textPrimary,
              maxLines = 1,
              overflow = TextOverflow.Ellipsis,
            )
            Text(
              text = buildString {
                append(tx.localDate)
                if (!catName.isNullOrBlank()) append(" · $catName")
              },
              style = MaterialTheme.typography.labelSmall,
              color = colors.textMuted,
            )
          }
          Column(horizontalAlignment = Alignment.End) {
            Text(
              text = "$prefix${MoneyMath.formatCurrency(tx.amount, tx.currency)}",
              fontFamily = FontFamily.Monospace,
              fontWeight = FontWeight.SemiBold,
              fontSize = 13.5.sp,
              color = amountColor,
            )
            if (tx.currency == "USD") {
              Text(MoneyMath.formatCurrency(tx.amountBob, "BOB"), style = MaterialTheme.typography.labelSmall, color = colors.textMuted)
            }
          }
          IconButton(onClick = { onArchive(tx) }, modifier = Modifier.size(30.dp)) {
            Icon(Icons.Outlined.DeleteOutline, contentDescription = "Eliminar", tint = colors.textMuted, modifier = Modifier.size(16.dp))
          }
        }
      }
    }
    item(key = "space") { Spacer(modifier = Modifier.height(16.dp)) }
  }
}

// =============================================================================
// TAB 3: PRESUPUESTOS Y SUSCRIPCIONES
// =============================================================================
@Composable
private fun BudgetsAndSubsTab(
  state: MoneyUiState,
  onNewBudget: () -> Unit,
  onDeleteBudget: (String) -> Unit,
  onNewSub: () -> Unit,
  onChargeSub: (SubscriptionRow) -> Unit,
  onArchiveSub: (String) -> Unit,
) {
  val colors = SoloDevTheme.colors
  val ov = state.overview

  LazyColumn(
    modifier = Modifier.fillMaxSize(),
    contentPadding = PaddingValues(16.dp),
    verticalArrangement = Arrangement.spacedBy(12.dp),
  ) {
    item(key = "budgets-head") {
      Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        Text("Presupuestos", style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
        OutlinedButton(onClick = onNewBudget, shape = RadiusSm, border = BorderStroke(1.dp, colors.borderDefault), contentPadding = PaddingValues(horizontal = 10.dp, vertical = 5.dp)) {
          Text("+ Límite", style = MaterialTheme.typography.labelMedium, color = colors.textPrimary)
        }
      }
    }

    val budgets = ov?.budgetProgress ?: emptyList()
    if (budgets.isEmpty()) {
      item(key = "no-budgets") {
        SoloCard {
          Text("Sin presupuestos todavía. Define límites con alertas al 80 % y 100 %.", style = MaterialTheme.typography.bodyMedium, color = colors.textSecondary)
        }
      }
    } else {
      items(budgets, key = { it.id }) { b ->
        val barColor = when (b.status) {
          "exceeded" -> colors.statusDanger
          "warning" -> colors.statusWarning
          else -> colors.statusSuccess
        }
        val frac = (b.pct / 100.0).toFloat().coerceIn(0f, 1f)
        SoloCard(contentPadding = PaddingValues(12.dp)) {
          Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
            Column(modifier = Modifier.weight(1f)) {
              Text(b.categoryName, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium, color = colors.textPrimary)
              Text("${MoneyMath.formatCurrency(b.spentBob, "BOB")} / ${MoneyMath.formatCurrency(b.amountBob, "BOB")} (${b.pct.toInt()}%)", style = MaterialTheme.typography.labelSmall, color = barColor)
            }
            IconButton(onClick = { onDeleteBudget(b.id) }, modifier = Modifier.size(30.dp)) {
              Icon(Icons.Outlined.DeleteOutline, contentDescription = "Eliminar", tint = colors.textMuted, modifier = Modifier.size(16.dp))
            }
          }
          Spacer(modifier = Modifier.height(6.dp))
          Box(modifier = Modifier.fillMaxWidth().height(7.dp).clip(RoundedCornerShape(999.dp)).background(colors.surface3)) {
            Box(modifier = Modifier.fillMaxWidth(frac).height(7.dp).clip(RoundedCornerShape(999.dp)).background(barColor))
          }
        }
      }
    }

    item(key = "subs-head") {
      Spacer(modifier = Modifier.height(4.dp))
      Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        Column {
          Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Icon(Icons.Outlined.Repeat, null, tint = colors.money.icon, modifier = Modifier.size(17.dp))
            Text("Suscripciones", style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
          }
          Text("Equiv. mensual: ${MoneyMath.formatCurrency(ov?.subscriptionsSummary?.monthlyEquivalentBob ?: 0.0, "BOB")}", style = MaterialTheme.typography.labelSmall, color = colors.textMuted)
        }
        OutlinedButton(onClick = onNewSub, shape = RadiusSm, border = BorderStroke(1.dp, colors.borderDefault), contentPadding = PaddingValues(horizontal = 10.dp, vertical = 5.dp)) {
          Text("+ Suscripción", style = MaterialTheme.typography.labelMedium, color = colors.textPrimary)
        }
      }
    }

    items(state.subscriptions, key = { it.id }) { sub ->
      SoloCard(contentPadding = PaddingValues(12.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
          Column(modifier = Modifier.weight(1f)) {
            Text(sub.name, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium, color = colors.textPrimary)
            Text("${MoneyMath.formatCurrency(sub.amount, sub.currency)} · ${MoneyMath.cycleLabel(sub.cycle)} · Próx: ${sub.nextChargeOn}", style = MaterialTheme.typography.labelSmall, color = colors.textSecondary)
          }
          Surface(
            onClick = { onChargeSub(sub) },
            shape = RadiusSm,
            color = colors.money.background,
            border = BorderStroke(1.dp, colors.money.border),
          ) {
            Text("Cobrar", style = MaterialTheme.typography.labelSmall, color = colors.money.icon, modifier = Modifier.padding(horizontal = 9.dp, vertical = 6.dp))
          }
          IconButton(onClick = { onArchiveSub(sub.id) }, modifier = Modifier.size(30.dp)) {
            Icon(Icons.Outlined.DeleteOutline, contentDescription = "Eliminar", tint = colors.textMuted, modifier = Modifier.size(16.dp))
          }
        }
      }
    }
    item(key = "space") { Spacer(modifier = Modifier.height(16.dp)) }
  }
}

// =============================================================================
// TAB 4: REGLA 48 H
// =============================================================================
@Composable
private fun CooldownsTab(
  state: MoneyUiState,
  onNew: () -> Unit,
  onDecide: (PurchaseCooldownRow, String, Boolean) -> Unit,
  onDelete: (PurchaseCooldownRow) -> Unit,
) {
  val colors = SoloDevTheme.colors
  val cs = state.overview?.cooldownSummary

  LazyColumn(
    modifier = Modifier.fillMaxSize(),
    contentPadding = PaddingValues(16.dp),
    verticalArrangement = Arrangement.spacedBy(10.dp),
  ) {
    item(key = "summary") {
      SoloCard {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
          Icon(Icons.Outlined.Shield, null, tint = colors.money.icon, modifier = Modifier.size(20.dp))
          Text("Ahorro evitado (Regla 48 h)", style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
        }
        Spacer(modifier = Modifier.height(6.dp))
        Text(
          text = MoneyMath.formatCurrency(cs?.savedTotalBob ?: 0.0, "BOB"),
          fontFamily = FontFamily.Monospace,
          fontWeight = FontWeight.Bold,
          fontSize = 24.sp,
          color = colors.statusSuccess,
        )
        Text(
          text = "Esperando: ${cs?.waitingCount ?: 0} · Listas: ${cs?.readyCount ?: 0} · Evitadas: ${cs?.skippedCount ?: 0}",
          style = MaterialTheme.typography.labelSmall,
          color = colors.textMuted,
        )
        Spacer(modifier = Modifier.height(10.dp))
        SoloAccentButton(text = "Poner compra en espera 48 h", tone = CategoryTone.MONEY, icon = Icons.Outlined.Add, onClick = onNew, modifier = Modifier.fillMaxWidth())
      }
    }

    items(state.cooldowns, key = { it.id }) { item ->
      val (ready, label) = MoneyMath.formatCooldownRemaining(item.unlocksAt)
      val waiting = item.decision == "waiting"
      SoloCard(contentPadding = PaddingValues(12.dp)) {
        Row(verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.SpaceBetween) {
          Column(modifier = Modifier.weight(1f)) {
            Text(item.itemName, style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.Medium, color = colors.textPrimary)
            Text(
              text = "${MoneyMath.formatCurrency(item.estAmountBob, "BOB")} · " + when (item.decision) {
                "skipped" -> "Ahorrada"
                "bought" -> "Comprada"
                else -> label
              },
              style = MaterialTheme.typography.labelSmall,
              color = when {
                item.decision == "skipped" -> colors.statusSuccess
                item.decision == "bought" -> colors.textMuted
                ready -> colors.statusWarning
                else -> colors.money.icon
              },
            )
            if (item.reason.isNotBlank()) {
              Text(item.reason, style = MaterialTheme.typography.bodyMedium, color = colors.textSecondary)
            }
          }
          IconButton(onClick = { onDelete(item) }, modifier = Modifier.size(30.dp)) {
            Icon(Icons.Outlined.DeleteOutline, contentDescription = "Eliminar", tint = colors.textMuted, modifier = Modifier.size(16.dp))
          }
        }
        if (waiting) {
          Spacer(modifier = Modifier.height(10.dp))
          Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            SoloAccentButton(
              text = "No comprar (Ahorrar)",
              tone = CategoryTone.MONEY,
              onClick = { onDecide(item, "skipped", false) },
              modifier = Modifier.weight(1f),
            )
            OutlinedButton(
              onClick = { onDecide(item, "bought", true) },
              shape = RadiusSm,
              border = BorderStroke(1.dp, colors.borderDefault),
              modifier = Modifier.weight(1f),
            ) {
              Text("Comprar", style = MaterialTheme.typography.labelMedium, color = colors.textPrimary)
            }
          }
        }
      }
    }
    item(key = "space") { Spacer(modifier = Modifier.height(16.dp)) }
  }
}

// =============================================================================
// BOTTOM SHEETS DE DINERO
// =============================================================================
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun TransactionSheet(
  editing: TransactionRow?,
  accounts: List<AccountRow>,
  categories: List<MoneyCategoryRow>,
  defaultRate: Double,
  prefillAmount: String,
  prefillDescription: String,
  saving: Boolean,
  onDismiss: () -> Unit,
  onSave: (kind: String, amt: String, cur: String, rate: String, accId: String?, trAccId: String?, catId: String?, date: String, desc: String, merch: String, notes: String) -> Unit,
  onDelete: (() -> Unit)?,
) {
  val colors = SoloDevTheme.colors
  val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
  var kind by remember(editing) { mutableStateOf(editing?.kind ?: "expense") }
  var amount by remember(editing, prefillAmount) {
    mutableStateOf(editing?.let { "%.2f".format(it.amount) } ?: prefillAmount)
  }
  var currency by remember(editing) { mutableStateOf(editing?.currency ?: "BOB") }
  var rate by remember(editing, defaultRate) {
    mutableStateOf(editing?.exchangeRate?.takeIf { it > 1.0 }?.toString() ?: defaultRate.toString())
  }
  var accountId by remember(editing, accounts) { mutableStateOf(editing?.accountId ?: accounts.firstOrNull()?.id) }
  var transferAccountId by remember(editing, accounts) {
    mutableStateOf(editing?.transferAccountId ?: accounts.firstOrNull { it.id != accountId }?.id)
  }
  val filteredCats = remember(categories, kind) {
    categories.filter { if (kind == "income") it.kind == "income" else it.kind == "expense" }
  }
  var categoryId by remember(editing, kind) { mutableStateOf(editing?.categoryId ?: filteredCats.firstOrNull()?.id) }
  var localDate by remember(editing) { mutableStateOf(editing?.localDate ?: LaPazTime.todayLocalDate()) }
  var desc by remember(editing, prefillDescription) { mutableStateOf(editing?.description ?: prefillDescription) }
  var merchant by remember(editing) { mutableStateOf(editing?.merchant ?: "") }
  var notes by remember(editing) { mutableStateOf(editing?.notes ?: "") }

  ModalBottomSheet(onDismissRequest = onDismiss, sheetState = sheetState, containerColor = colors.surface1, contentColor = colors.textPrimary) {
    Column(
      modifier = Modifier.fillMaxWidth().imePadding().navigationBarsPadding().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).padding(bottom = 24.dp),
      verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
      Text(if (editing == null) "Nuevo movimiento" else "Editar movimiento", style = MaterialTheme.typography.headlineMedium, color = colors.textPrimary)

      Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        listOf("expense" to "Gasto", "income" to "Ingreso", "transfer" to "Transf.").forEach { (id, lbl) ->
          val sel = kind == id
          Surface(
            onClick = { kind = id },
            shape = RadiusSm,
            color = if (sel) colors.money.background else colors.controlBg,
            border = BorderStroke(1.dp, if (sel) colors.money.border else colors.controlBorder),
            modifier = Modifier.weight(1f),
          ) {
            Box(contentAlignment = Alignment.Center, modifier = Modifier.padding(vertical = 9.dp)) {
              Text(lbl, style = MaterialTheme.typography.labelLarge, color = if (sel) colors.textPrimary else colors.textSecondary)
            }
          }
        }
      }

      Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.Bottom) {
        SoloTextField(
          value = amount,
          onValueChange = { amount = it },
          label = "Monto ($currency)",
          placeholder = "0.00",
          keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
          modifier = Modifier.weight(1.4f),
        )
        Row(horizontalArrangement = Arrangement.spacedBy(4.dp), modifier = Modifier.weight(1f).padding(bottom = 6.dp)) {
          listOf("BOB", "USD").forEach { cur ->
            val sel = currency == cur
            Surface(
              onClick = { currency = cur },
              shape = RadiusSm,
              color = if (sel) colors.actionPrimaryBg else colors.controlBg,
              border = BorderStroke(1.dp, if (sel) colors.actionPrimaryBg else colors.controlBorder),
              modifier = Modifier.weight(1f).height(44.dp),
            ) {
              Box(contentAlignment = Alignment.Center) {
                Text(cur, style = MaterialTheme.typography.labelLarge, color = if (sel) colors.actionPrimaryFg else colors.textPrimary)
              }
            }
          }
        }
      }

      val fromAcc = accounts.firstOrNull { it.id == accountId }
      val toAcc = accounts.firstOrNull { it.id == transferAccountId }
      val needsRate = currency == "USD" || (kind == "transfer" && fromAcc != null && toAcc != null && fromAcc.currency != toAcc.currency)
      if (needsRate) {
        SoloTextField(
          value = rate,
          onValueChange = { rate = it },
          label = "Tasa BOB / USD",
          keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
        )
      }

      if (accounts.isNotEmpty()) {
        Text(if (kind == "transfer") "Cuenta origen" else "Billetera", style = MaterialTheme.typography.labelMedium, color = colors.textSecondary)
        Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
          accounts.forEach { acc ->
            val sel = accountId == acc.id
            Surface(
              onClick = {
                accountId = acc.id
                if (kind != "transfer") currency = acc.currency
              },
              shape = RadiusSm,
              color = if (sel) colors.surface3 else colors.controlBg,
              border = BorderStroke(1.dp, if (sel) colors.borderStrong else colors.controlBorder),
            ) {
              Text("${acc.name} (${acc.currency})", style = MaterialTheme.typography.labelMedium, color = colors.textPrimary, modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp))
            }
          }
        }
      }

      if (kind == "transfer" && accounts.size > 1) {
        Text("Cuenta destino", style = MaterialTheme.typography.labelMedium, color = colors.textSecondary)
        Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
          accounts.filter { it.id != accountId }.forEach { acc ->
            val sel = transferAccountId == acc.id
            Surface(
              onClick = { transferAccountId = acc.id },
              shape = RadiusSm,
              color = if (sel) colors.deepWork.background else colors.controlBg,
              border = BorderStroke(1.dp, if (sel) colors.deepWork.border else colors.controlBorder),
            ) {
              Row(modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                Icon(Icons.Outlined.SwapHoriz, null, tint = colors.deepWork.icon, modifier = Modifier.size(14.dp))
                Text("${acc.name} (${acc.currency})", style = MaterialTheme.typography.labelMedium, color = colors.textPrimary)
              }
            }
          }
        }
        val amtCents = MoneyMath.parseToCents(amount)
        if (amtCents != null && amtCents > 0L && fromAcc != null && toAcc != null) {
          val rVal = rate.replace(",", ".").toDoubleOrNull() ?: defaultRate
          val destCents = MoneyMath.computeTransferDestCents(amtCents, fromAcc.currency, toAcc.currency, rVal)
          Text(
            text = "Recibirá: ${MoneyMath.formatCurrency(MoneyMath.centsToDouble(destCents), toAcc.currency)}",
            style = MaterialTheme.typography.labelSmall,
            color = colors.statusSuccess,
          )
        }
      } else if (filteredCats.isNotEmpty()) {
        Text("Categoría", style = MaterialTheme.typography.labelMedium, color = colors.textSecondary)
        Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
          filteredCats.forEach { cat ->
            val sel = categoryId == cat.id
            Surface(
              onClick = { categoryId = cat.id },
              shape = RadiusSm,
              color = if (sel) colors.money.background else colors.controlBg,
              border = BorderStroke(1.dp, if (sel) colors.money.border else colors.controlBorder),
            ) {
              Text(cat.name, style = MaterialTheme.typography.labelMedium, color = if (sel) colors.money.icon else colors.textSecondary, modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp))
            }
          }
        }
      }

      SoloTextField(value = desc, onValueChange = { desc = it }, label = "Descripción", placeholder = "Ej: Almuerzo, pasaje, Uber…")
      Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        SoloDatePickerField(
          value = localDate,
          onValueChange = { localDate = it },
          label = "Fecha",
          tone = CategoryTone.MONEY,
          modifier = Modifier.weight(1f),
        )
        SoloTextField(value = merchant, onValueChange = { merchant = it }, label = "Comercio (opc.)", modifier = Modifier.weight(1f))
      }
      SoloTextField(value = notes, onValueChange = { notes = it }, label = "Notas (opc.)")

      SoloPrimaryButton(
        text = if (editing == null) "Guardar movimiento" else "Actualizar movimiento",
        loading = saving,
        onClick = { onSave(kind, amount, currency, rate, accountId, transferAccountId, categoryId, localDate, desc, merchant, notes) },
        modifier = Modifier.fillMaxWidth(),
      )
      if (onDelete != null) {
        OutlinedButton(onClick = onDelete, shape = RadiusSm, border = BorderStroke(1.dp, colors.statusDanger.copy(alpha = 0.45f)), modifier = Modifier.fillMaxWidth()) {
          Text("Eliminar movimiento", color = colors.statusDanger)
        }
      }
    }
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun WalletSheet(saving: Boolean, onDismiss: () -> Unit, onSave: (String, String, String, String) -> Unit) {
  val colors = SoloDevTheme.colors
  var name by remember { mutableStateOf("") }
  var kind by remember { mutableStateOf("cash") }
  var currency by remember { mutableStateOf("BOB") }
  var opening by remember { mutableStateOf("0") }

  ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = colors.surface1, contentColor = colors.textPrimary) {
    Column(modifier = Modifier.fillMaxWidth().imePadding().navigationBarsPadding().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).padding(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
      Text("Nueva billetera", style = MaterialTheme.typography.headlineMedium, color = colors.textPrimary)
      SoloTextField(value = name, onValueChange = { name = it }, label = "Nombre", placeholder = "Ej: BNB QR / Airtm USD")
      Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        listOf("cash" to "Efectivo", "bank" to "Banco", "card" to "Tarjeta", "wallet" to "Wallet").forEach { (id, lbl) ->
          val sel = kind == id
          Surface(onClick = { kind = id }, shape = RadiusSm, color = if (sel) colors.surface3 else colors.controlBg, border = BorderStroke(1.dp, if (sel) colors.borderStrong else colors.controlBorder), modifier = Modifier.weight(1f)) {
            Box(contentAlignment = Alignment.Center, modifier = Modifier.padding(vertical = 8.dp)) { Text(lbl, style = MaterialTheme.typography.labelSmall, color = colors.textPrimary) }
          }
        }
      }
      Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        listOf("BOB", "USD").forEach { cur ->
          val sel = currency == cur
          Surface(onClick = { currency = cur }, shape = RadiusSm, color = if (sel) colors.actionPrimaryBg else colors.controlBg, border = BorderStroke(1.dp, if (sel) colors.actionPrimaryBg else colors.controlBorder), modifier = Modifier.weight(1f)) {
            Box(contentAlignment = Alignment.Center, modifier = Modifier.padding(vertical = 9.dp)) { Text(cur, style = MaterialTheme.typography.labelLarge, color = if (sel) colors.actionPrimaryFg else colors.textPrimary) }
          }
        }
      }
      SoloTextField(value = opening, onValueChange = { opening = it }, label = "Saldo inicial ($currency)", keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal))
      SoloPrimaryButton(text = "Crear billetera", loading = saving, onClick = { onSave(name, kind, currency, opening) }, modifier = Modifier.fillMaxWidth())
    }
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun AdjustBalanceSheet(wallet: AccountWithBalance, saving: Boolean, onDismiss: () -> Unit, onSave: (String) -> Unit) {
  val colors = SoloDevTheme.colors
  var target by remember(wallet) { mutableStateOf("%.2f".format(wallet.liveBalance ?: wallet.openingBalance)) }

  ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = colors.surface1, contentColor = colors.textPrimary) {
    Column(modifier = Modifier.fillMaxWidth().imePadding().navigationBarsPadding().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).padding(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
      Text("Ajustar saldo · ${wallet.name}", style = MaterialTheme.typography.headlineMedium, color = colors.textPrimary)
      Text("Actualiza el saldo real sin ensuciar tus métricas de ingresos/gastos.", style = MaterialTheme.typography.bodyMedium, color = colors.textSecondary)
      SoloTextField(value = target, onValueChange = { target = it }, label = "Saldo real (${wallet.currency})", keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal))
      SoloPrimaryButton(text = "Guardar ajuste", loading = saving, onClick = { onSave(target) }, modifier = Modifier.fillMaxWidth())
    }
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun CooldownSheet(categories: List<MoneyCategoryRow>, saving: Boolean, onDismiss: () -> Unit, onSave: (String, String, String, String?) -> Unit) {
  val colors = SoloDevTheme.colors
  var name by remember { mutableStateOf("") }
  var est by remember { mutableStateOf("") }
  var reason by remember { mutableStateOf("") }
  var catId by remember { mutableStateOf(categories.firstOrNull()?.id) }

  ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = colors.surface1, contentColor = colors.textPrimary) {
    Column(modifier = Modifier.fillMaxWidth().imePadding().navigationBarsPadding().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).padding(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
      Text("Regla 48 h (anti-impulso)", style = MaterialTheme.typography.headlineMedium, color = colors.textPrimary)
      SoloTextField(value = name, onValueChange = { name = it }, label = "¿Qué quieres comprar?", placeholder = "Ej: Audífonos, camiseta…")
      SoloTextField(value = est, onValueChange = { est = it }, label = "Monto estimado (BOB)", keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal))
      SoloTextField(value = reason, onValueChange = { reason = it }, label = "¿Por qué lo quieres? (opc.)", singleLine = false, minLines = 2)
      SoloPrimaryButton(text = "Poner en espera 48 h", loading = saving, onClick = { onSave(name, est, reason, catId) }, modifier = Modifier.fillMaxWidth())
    }
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun BudgetSheet(categories: List<MoneyCategoryRow>, saving: Boolean, onDismiss: () -> Unit, onSave: (String, String, String) -> Unit) {
  val colors = SoloDevTheme.colors
  var catId by remember { mutableStateOf(categories.firstOrNull()?.id.orEmpty()) }
  var period by remember { mutableStateOf("monthly") }
  var amount by remember { mutableStateOf("") }

  ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = colors.surface1, contentColor = colors.textPrimary) {
    Column(modifier = Modifier.fillMaxWidth().imePadding().navigationBarsPadding().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).padding(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
      Text("Nuevo presupuesto", style = MaterialTheme.typography.headlineMedium, color = colors.textPrimary)
      Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        categories.forEach { cat ->
          val sel = catId == cat.id
          Surface(onClick = { catId = cat.id }, shape = RadiusSm, color = if (sel) colors.money.background else colors.controlBg, border = BorderStroke(1.dp, if (sel) colors.money.border else colors.controlBorder)) {
            Text(cat.name, style = MaterialTheme.typography.labelMedium, color = colors.textPrimary, modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp))
          }
        }
      }
      Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        listOf("monthly" to "Mensual", "weekly" to "Semanal").forEach { (id, lbl) ->
          val sel = period == id
          Surface(onClick = { period = id }, shape = RadiusSm, color = if (sel) colors.actionPrimaryBg else colors.controlBg, border = BorderStroke(1.dp, if (sel) colors.actionPrimaryBg else colors.controlBorder), modifier = Modifier.weight(1f)) {
            Box(contentAlignment = Alignment.Center, modifier = Modifier.padding(vertical = 9.dp)) { Text(lbl, style = MaterialTheme.typography.labelLarge, color = if (sel) colors.actionPrimaryFg else colors.textPrimary) }
          }
        }
      }
      SoloTextField(value = amount, onValueChange = { amount = it }, label = "Límite en BOB", keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal))
      SoloPrimaryButton(text = "Guardar presupuesto", loading = saving, onClick = { onSave(catId, period, amount) }, modifier = Modifier.fillMaxWidth())
    }
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun SubscriptionSheet(
  accounts: List<AccountRow>,
  categories: List<MoneyCategoryRow>,
  saving: Boolean,
  onDismiss: () -> Unit,
  onSave: (String, String, String, String, String, String?, String?) -> Unit,
) {
  val colors = SoloDevTheme.colors
  var name by remember { mutableStateOf("") }
  var amount by remember { mutableStateOf("") }
  var currency by remember { mutableStateOf("USD") }
  var cycle by remember { mutableStateOf("monthly") }
  var nextDate by remember { mutableStateOf(LaPazTime.todayLocalDate()) }

  ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = colors.surface1, contentColor = colors.textPrimary) {
    Column(modifier = Modifier.fillMaxWidth().imePadding().navigationBarsPadding().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).padding(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
      Text("Nueva suscripción", style = MaterialTheme.typography.headlineMedium, color = colors.textPrimary)
      SoloTextField(value = name, onValueChange = { name = it }, label = "Servicio", placeholder = "Ej: ChatGPT, Gym, Spotify")
      Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        SoloTextField(value = amount, onValueChange = { amount = it }, label = "Monto", keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.weight(1f))
        SoloTextField(value = currency, onValueChange = { currency = if (it.uppercase().startsWith("U")) "USD" else "BOB" }, label = "Moneda (BOB/USD)", modifier = Modifier.weight(1f))
      }
      Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        listOf("monthly" to "Mensual", "yearly" to "Anual", "weekly" to "Semanal").forEach { (id, lbl) ->
          val sel = cycle == id
          Surface(onClick = { cycle = id }, shape = RadiusSm, color = if (sel) colors.money.background else colors.controlBg, border = BorderStroke(1.dp, if (sel) colors.money.border else colors.controlBorder), modifier = Modifier.weight(1f)) {
            Box(contentAlignment = Alignment.Center, modifier = Modifier.padding(vertical = 8.dp)) { Text(lbl, style = MaterialTheme.typography.labelSmall, color = colors.textPrimary) }
          }
        }
      }
      SoloDatePickerField(
        value = nextDate,
        onValueChange = { nextDate = it },
        label = "Próximo cobro",
        tone = CategoryTone.MONEY,
      )
      SoloPrimaryButton(text = "Guardar suscripción", loading = saving, onClick = {
        onSave(name, amount, currency, cycle, nextDate, categories.firstOrNull()?.id, accounts.firstOrNull()?.id)
      }, modifier = Modifier.fillMaxWidth())
    }
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun VentureSheet(saving: Boolean, onDismiss: () -> Unit, onSave: (String, String, String) -> Unit) {
  val colors = SoloDevTheme.colors
  var name by remember { mutableStateOf("") }
  var stage by remember { mutableStateOf("building") }
  var desc by remember { mutableStateOf("") }

  ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = colors.surface1, contentColor = colors.textPrimary) {
    Column(modifier = Modifier.fillMaxWidth().imePadding().navigationBarsPadding().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).padding(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
      Text("Nuevo proyecto / Startup", style = MaterialTheme.typography.headlineMedium, color = colors.textPrimary)
      SoloTextField(value = name, onValueChange = { name = it }, label = "Nombre", placeholder = "Ej: Startup MVP en Go")
      Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        listOf("idea" to "Idea", "validating" to "Validando", "building" to "Construyendo", "launched" to "Lanzado").forEach { (id, lbl) ->
          val sel = stage == id
          Surface(onClick = { stage = id }, shape = RadiusSm, color = if (sel) colors.deepWork.background else colors.controlBg, border = BorderStroke(1.dp, if (sel) colors.deepWork.border else colors.controlBorder)) {
            Text(lbl, style = MaterialTheme.typography.labelMedium, color = colors.textPrimary, modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp))
          }
        }
      }
      SoloTextField(value = desc, onValueChange = { desc = it }, label = "Descripción (opc.)", singleLine = false, minLines = 2)
      SoloPrimaryButton(text = "Crear proyecto", loading = saving, onClick = { onSave(name, stage, desc) }, modifier = Modifier.fillMaxWidth())
    }
  }
}
