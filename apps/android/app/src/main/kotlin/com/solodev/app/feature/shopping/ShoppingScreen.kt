package com.solodev.app.feature.shopping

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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.ShoppingBag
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
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.solodev.app.core.design.CategoryTone
import com.solodev.app.core.design.RadiusSm
import com.solodev.app.core.design.SoloAccentButton
import com.solodev.app.core.design.SoloBanner
import com.solodev.app.core.design.SoloCard
import com.solodev.app.core.design.SoloDevTheme
import com.solodev.app.core.design.SoloPageHeader
import com.solodev.app.core.design.SoloPrimaryButton
import com.solodev.app.core.design.SoloTextField

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ShoppingScreen(
  viewModel: ShoppingViewModel,
  onBack: () -> Unit,
  onConvertCheckedToExpense: (amountBob: String, description: String) -> Unit,
  onSessionExpired: () -> Unit,
) {
  val colors = SoloDevTheme.colors
  val state by viewModel.uiState.collectAsState()

  var quickName by remember { mutableStateOf("") }
  var newListOpen by remember { mutableStateOf(false) }
  var detailedItemOpen by remember { mutableStateOf(false) }

  LaunchedEffect(Unit) {
    viewModel.ensureLoaded()
  }

  LaunchedEffect(state.sessionExpired) {
    if (state.sessionExpired) onSessionExpired()
  }

  val pendingItems = remember(state.items) { state.items.filter { it.checkedAt == null } }
  val checkedItems = remember(state.items) { state.items.filter { it.checkedAt != null } }

  LazyColumn(
    modifier = Modifier
      .fillMaxSize()
      .background(colors.bgCanvas),
    contentPadding = PaddingValues(horizontal = 16.dp, vertical = 14.dp),
    verticalArrangement = Arrangement.spacedBy(12.dp),
  ) {
    item(key = "header") {
      Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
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
          Text(
            text = " Volver a Más",
            style = MaterialTheme.typography.labelMedium,
            color = colors.textSecondary,
          )
        }
        SoloPageHeader(
          title = "Compras",
          description = "Listas táctiles con subtotal en BOB (centavos exactos).",
          icon = Icons.Outlined.ShoppingBag,
          tone = CategoryTone.LEISURE,
          trailing = {
            IconButton(onClick = { newListOpen = true }) {
              Icon(Icons.Outlined.Add, contentDescription = "Nueva lista", tint = colors.leisure.icon)
            }
          },
        )
      }
    }

    // Listas tabs
    if (state.lists.isNotEmpty()) {
      item(key = "lists") {
        Row(
          modifier = Modifier
            .fillMaxWidth()
            .horizontalScroll(rememberScrollState()),
          horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
          state.lists.forEach { list ->
            val active = list.id == state.activeListId
            Surface(
              onClick = { viewModel.selectList(list.id) },
              shape = RadiusSm,
              color = if (active) colors.leisure.background else colors.surface1,
              border = BorderStroke(
                1.dp,
                if (active) colors.leisure.border else colors.borderDefault,
              ),
            ) {
              Text(
                text = list.name,
                style = MaterialTheme.typography.labelLarge,
                color = if (active) colors.textPrimary else colors.textSecondary,
                modifier = Modifier.padding(horizontal = 14.dp, vertical = 9.dp),
              )
            }
          }
        }
      }
    }

    if (!state.error.isNullOrBlank()) {
      item(key = "err") {
        SoloBanner(state.error!!, colors.statusDanger, colors.statusDangerBg)
      }
    } else if (!state.message.isNullOrBlank()) {
      item(key = "msg") {
        SoloBanner(state.message!!, colors.statusSuccess, colors.statusSuccessBg)
      }
    }

    // Subtotales BOB
    item(key = "totals") {
      Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
      ) {
        SoloCard(modifier = Modifier.weight(1f), contentPadding = PaddingValues(12.dp)) {
          Text(
            text = "Por comprar (${state.totals.pendingCount})",
            style = MaterialTheme.typography.labelMedium,
            color = colors.textSecondary,
          )
          Spacer(modifier = Modifier.height(4.dp))
          Text(
            text = ShoppingMath.formatBobFromCents(state.totals.pendingCents),
            fontFamily = FontFamily.Monospace,
            fontWeight = FontWeight.Bold,
            fontSize = 18.sp,
            color = colors.textPrimary,
          )
        }
        SoloCard(modifier = Modifier.weight(1f), contentPadding = PaddingValues(12.dp)) {
          Text(
            text = "En carrito (${state.totals.checkedCount})",
            style = MaterialTheme.typography.labelMedium,
            color = colors.textSecondary,
          )
          Spacer(modifier = Modifier.height(4.dp))
          Text(
            text = ShoppingMath.formatBobFromCents(state.totals.checkedCents),
            fontFamily = FontFamily.Monospace,
            fontWeight = FontWeight.Bold,
            fontSize = 18.sp,
            color = colors.statusSuccess,
          )
        }
      }
    }

    // Añadir rápido + detallado
    item(key = "quick-add") {
      SoloCard(contentPadding = PaddingValues(12.dp)) {
        SoloTextField(
          value = quickName,
          onValueChange = { quickName = it },
          label = "Añadir artículo rápido",
          placeholder = "Ej: Pechuga de pollo, avena, huevos…",
          keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
          keyboardActions = KeyboardActions(
            onDone = {
              if (quickName.isNotBlank()) {
                val n = quickName
                quickName = ""
                viewModel.addItem(n, "1", "", "", "")
              }
            },
          ),
        )
        Spacer(modifier = Modifier.height(10.dp))
        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
          SoloPrimaryButton(
            text = "Añadir",
            icon = Icons.Outlined.Add,
            loading = state.saving,
            onClick = {
              if (quickName.isNotBlank()) {
                val n = quickName
                quickName = ""
                viewModel.addItem(n, "1", "", "", "")
              }
            },
            modifier = Modifier.weight(1f),
          )
          SoloAccentButton(
            text = "Con precio",
            tone = CategoryTone.LEISURE,
            onClick = { detailedItemOpen = true },
          )
        }
      }
    }

    if (state.loading) {
      item(key = "loading") {
        Box(
          modifier = Modifier.fillMaxWidth().padding(vertical = 24.dp),
          contentAlignment = Alignment.Center,
        ) {
          CircularProgressIndicator(color = colors.textPrimary, strokeWidth = 2.dp)
        }
      }
    } else if (state.items.isEmpty()) {
      item(key = "empty") {
        SoloCard {
          Text(
            text = "Lista vacía",
            style = MaterialTheme.typography.titleMedium,
            color = colors.textPrimary,
          )
          Text(
            text = "Añade artículos arriba para ir marcándolos en el supermercado.",
            style = MaterialTheme.typography.bodyMedium,
            color = colors.textSecondary,
          )
        }
      }
    } else {
      items(pendingItems, key = { it.id }) { item ->
        ShoppingItemRow(
          item = item,
          onToggle = { viewModel.toggleItem(item) },
          onDelete = { viewModel.deleteItem(item.id) },
        )
      }

      if (checkedItems.isNotEmpty()) {
        item(key = "checked-header") {
          Column(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 6.dp)) {
            Row(
              modifier = Modifier.fillMaxWidth(),
              horizontalArrangement = Arrangement.SpaceBetween,
              verticalAlignment = Alignment.CenterVertically,
            ) {
              Text(
                text = "Comprados (${checkedItems.size})",
                style = MaterialTheme.typography.labelMedium,
                color = colors.textSecondary,
              )
              OutlinedButton(
                onClick = { viewModel.clearChecked() },
                shape = RadiusSm,
                border = BorderStroke(1.dp, colors.borderDefault),
              ) {
                Text(
                  text = "Limpiar",
                  style = MaterialTheme.typography.labelMedium,
                  color = colors.statusDanger,
                )
              }
            }
            if (state.totals.checkedCents > 0L) {
              val activeListName = state.lists.firstOrNull { it.id == state.activeListId }?.name ?: "Compras"
              SoloAccentButton(
                text = "Pasar comprados a gasto (${ShoppingMath.formatBobFromCents(state.totals.checkedCents)})",
                tone = CategoryTone.MONEY,
                onClick = {
                  val amountStr = "%.2f".format(java.util.Locale.US, state.totals.checkedCents / 100.0)
                  onConvertCheckedToExpense(amountStr, "Compras: $activeListName")
                },
                modifier = Modifier.fillMaxWidth(),
              )
            }
          }
        }
        items(checkedItems, key = { it.id }) { item ->
          ShoppingItemRow(
            item = item,
            onToggle = { viewModel.toggleItem(item) },
            onDelete = { viewModel.deleteItem(item.id) },
          )
        }
      }
    }

    item(key = "bottom-space") {
      Spacer(modifier = Modifier.height(16.dp))
    }
  }

  if (newListOpen) {
    var listName by remember { mutableStateOf("") }
    ModalBottomSheet(
      onDismissRequest = { newListOpen = false },
      sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
      containerColor = colors.surface1,
      contentColor = colors.textPrimary,
    ) {
      Column(
        modifier = Modifier
          .fillMaxWidth()
          .imePadding()
          .navigationBarsPadding()
          .verticalScroll(rememberScrollState())
          .padding(horizontal = 20.dp)
          .padding(bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
      ) {
        Text("Nueva lista de compras", style = MaterialTheme.typography.headlineMedium, color = colors.textPrimary)
        SoloTextField(value = listName, onValueChange = { listName = it }, label = "Nombre", placeholder = "Ej: Mercado")
        SoloPrimaryButton(
          text = "Crear lista",
          loading = state.saving,
          onClick = { viewModel.createList(listName) { newListOpen = false } },
          modifier = Modifier.fillMaxWidth(),
        )
      }
    }
  }

  if (detailedItemOpen) {
    var name by remember { mutableStateOf(quickName) }
    var qty by remember { mutableStateOf("1") }
    var unit by remember { mutableStateOf("") }
    var price by remember { mutableStateOf("") }
    var notes by remember { mutableStateOf("") }

    ModalBottomSheet(
      onDismissRequest = { detailedItemOpen = false },
      sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
      containerColor = colors.surface1,
      contentColor = colors.textPrimary,
    ) {
      Column(
        modifier = Modifier
          .fillMaxWidth()
          .imePadding()
          .navigationBarsPadding()
          .verticalScroll(rememberScrollState())
          .padding(horizontal = 20.dp)
          .padding(bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
      ) {
        Text("Nuevo artículo", style = MaterialTheme.typography.headlineMedium, color = colors.textPrimary)
        SoloTextField(value = name, onValueChange = { name = it }, label = "Producto", placeholder = "Ej: Huevos")
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
          SoloTextField(
            value = qty,
            onValueChange = { qty = it },
            label = "Cantidad",
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
            modifier = Modifier.weight(1f),
          )
          SoloTextField(
            value = unit,
            onValueChange = { unit = it },
            label = "Unidad",
            placeholder = "kg / unid",
            modifier = Modifier.weight(1f),
          )
        }
        SoloTextField(
          value = price,
          onValueChange = { price = it },
          label = "Precio unitario est. (BOB)",
          placeholder = "15.50",
          keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
        )
        SoloTextField(value = notes, onValueChange = { notes = it }, label = "Nota (opcional)")
        SoloPrimaryButton(
          text = "Guardar artículo",
          loading = state.saving,
          onClick = {
            viewModel.addItem(name, qty, unit, price, notes) {
              quickName = ""
              detailedItemOpen = false
            }
          },
          modifier = Modifier.fillMaxWidth(),
        )
      }
    }
  }
}

@Composable
private fun ShoppingItemRow(
  item: ShoppingEntryItem,
  onToggle: () -> Unit,
  onDelete: () -> Unit,
) {
  val colors = SoloDevTheme.colors
  val checked = item.checkedAt != null
  val qtyText = if (item.quantity % 1.0 == 0.0) item.quantity.toInt().toString() else item.quantity.toString()
  val meta = buildString {
    append("$qtyText")
    if (item.unit.isNotBlank()) append(" ${item.unit}")
    val unitCents = ShoppingMath.doubleToCents(item.estPriceBob)
    if (unitCents > 0L) {
      append(" · ${ShoppingMath.formatBobFromCents(unitCents)}")
    }
  }

  Row(
    modifier = Modifier
      .fillMaxWidth()
      .clip(RadiusSm)
      .background(if (checked) colors.surface2 else colors.controlBg)
      .border(1.dp, if (checked) colors.borderSubtle else colors.borderDefault, RadiusSm)
      .clickable(onClick = onToggle)
      .padding(horizontal = 12.dp, vertical = 10.dp),
    verticalAlignment = Alignment.CenterVertically,
    horizontalArrangement = Arrangement.spacedBy(10.dp),
  ) {
    Box(
      modifier = Modifier
        .size(22.dp)
        .clip(RoundedCornerShape(5.dp))
        .background(if (checked) colors.statusSuccess else Color.Transparent)
        .border(1.5.dp, if (checked) colors.statusSuccess else colors.borderStrong, RoundedCornerShape(5.dp)),
      contentAlignment = Alignment.Center,
    ) {
      if (checked) {
        Icon(Icons.Outlined.Check, contentDescription = null, tint = colors.bgCanvas, modifier = Modifier.size(14.dp))
      }
    }

    Column(modifier = Modifier.weight(1f)) {
      Text(
        text = item.name,
        style = MaterialTheme.typography.bodyMedium,
        fontWeight = FontWeight.Medium,
        color = if (checked) colors.textMuted else colors.textPrimary,
        textDecoration = if (checked) TextDecoration.LineThrough else TextDecoration.None,
      )
      Text(
        text = meta,
        style = MaterialTheme.typography.labelSmall,
        color = colors.textMuted,
      )
    }

    IconButton(onClick = onDelete, modifier = Modifier.size(36.dp)) {
      Icon(
        imageVector = Icons.Outlined.DeleteOutline,
        contentDescription = "Eliminar",
        tint = colors.textMuted,
        modifier = Modifier.size(18.dp),
      )
    }
  }
}
