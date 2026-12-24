package com.solodev.app.feature.shopping

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.solodev.app.core.network.ApiResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class ShoppingUiState(
  val loading: Boolean = true,
  val saving: Boolean = false,
  val lists: List<ShoppingListItem> = emptyList(),
  val activeListId: String? = null,
  val items: List<ShoppingEntryItem> = emptyList(),
  val totals: ShoppingTotals = ShoppingTotals(0, 0, 0L, 0L),
  val error: String? = null,
  val message: String? = null,
  val sessionExpired: Boolean = false,
)

class ShoppingViewModel(
  private val repository: ShoppingRepository,
) : ViewModel() {

  private val _uiState = MutableStateFlow(ShoppingUiState())
  val uiState: StateFlow<ShoppingUiState> = _uiState.asStateFlow()

  private var initialized = false

  fun ensureLoaded() {
    if (initialized) return
    initialized = true
    loadLists()
  }

  fun loadLists() {
    viewModelScope.launch {
      _uiState.update { it.copy(loading = true, error = null) }
      when (val res = repository.ensureDefaultLists()) {
        is ApiResult.Error -> {
          _uiState.update {
            it.copy(loading = false, error = res.message, sessionExpired = res.unauthorized)
          }
        }
        is ApiResult.Success -> {
          val lists = res.data
          val activeId = _uiState.value.activeListId?.takeIf { id -> lists.any { it.id == id } }
            ?: lists.firstOrNull()?.id
          _uiState.update { it.copy(lists = lists, activeListId = activeId) }
          if (activeId != null) {
            loadItems(activeId)
          } else {
            _uiState.update { it.copy(loading = false) }
          }
        }
      }
    }
  }

  fun selectList(listId: String) {
    _uiState.update { it.copy(activeListId = listId, error = null, message = null) }
    loadItems(listId)
  }

  private fun loadItems(listId: String) {
    viewModelScope.launch {
      _uiState.update { it.copy(loading = true) }
      when (val res = repository.fetchItems(listId)) {
        is ApiResult.Success -> {
          _uiState.update {
            it.copy(
              loading = false,
              items = res.data,
              totals = ShoppingMath.computeTotals(res.data),
            )
          }
        }
        is ApiResult.Error -> {
          _uiState.update {
            it.copy(loading = false, error = res.message, sessionExpired = res.unauthorized)
          }
        }
      }
    }
  }

  fun createList(name: String, onSaved: () -> Unit) {
    if (name.isBlank()) {
      _uiState.update { it.copy(error = "Escribe un nombre para la lista.") }
      return
    }
    viewModelScope.launch {
      _uiState.update { it.copy(saving = true, error = null) }
      val pos = _uiState.value.lists.size + 1
      val res = repository.createList(name, pos)
      _uiState.update { it.copy(saving = false) }
      when (res) {
        is ApiResult.Success -> {
          val updated = _uiState.value.lists + res.data
          _uiState.update {
            it.copy(
              lists = updated,
              activeListId = res.data.id,
              items = emptyList(),
              totals = ShoppingTotals(0, 0, 0L, 0L),
              message = "Lista creada",
            )
          }
          onSaved()
        }
        is ApiResult.Error -> {
          _uiState.update { it.copy(error = res.message, sessionExpired = res.unauthorized) }
        }
      }
    }
  }

  fun addItem(
    name: String,
    qtyRaw: String,
    unit: String,
    priceRaw: String,
    notes: String,
    onSaved: () -> Unit = {},
  ) {
    val listId = _uiState.value.activeListId ?: return
    if (name.isBlank()) {
      _uiState.update { it.copy(error = "Escribe el nombre del artículo.") }
      return
    }
    val qty = qtyRaw.replace(",", ".").toDoubleOrNull()?.takeIf { it > 0.0 } ?: 1.0
    val priceCents = if (priceRaw.isBlank()) null else ShoppingMath.parseDecimalToCents(priceRaw)
    val estPrice = priceCents?.let { it / 100.0 }

    viewModelScope.launch {
      _uiState.update { it.copy(saving = true, error = null) }
      val res = repository.createItem(
        listId = listId,
        name = name,
        quantity = qty,
        unit = unit,
        estPriceBob = estPrice,
        notes = notes,
        position = System.currentTimeMillis().toDouble(),
      )
      _uiState.update { it.copy(saving = false) }
      when (res) {
        is ApiResult.Success -> {
          _uiState.update { it.copy(message = "Artículo añadido") }
          loadItems(listId)
          onSaved()
        }
        is ApiResult.Error -> {
          _uiState.update { it.copy(error = res.message, sessionExpired = res.unauthorized) }
        }
      }
    }
  }

  fun toggleItem(item: ShoppingEntryItem) {
    val willCheck = item.checkedAt == null
    val optimistic = _uiState.value.items.map {
      if (it.id == item.id) it.copy(checkedAt = if (willCheck) "checked" else null) else it
    }
    _uiState.update { it.copy(items = optimistic, totals = ShoppingMath.computeTotals(optimistic)) }

    viewModelScope.launch {
      val res = repository.toggleChecked(item.id, willCheck)
      if (res is ApiResult.Error) {
        val listId = _uiState.value.activeListId
        _uiState.update { it.copy(error = res.message, sessionExpired = res.unauthorized) }
        if (listId != null) loadItems(listId)
      }
    }
  }

  fun deleteItem(itemId: String) {
    val updated = _uiState.value.items.filterNot { it.id == itemId }
    _uiState.update { it.copy(items = updated, totals = ShoppingMath.computeTotals(updated)) }

    viewModelScope.launch {
      val res = repository.deleteItem(itemId)
      if (res is ApiResult.Error) {
        _uiState.update { it.copy(error = res.message, sessionExpired = res.unauthorized) }
        _uiState.value.activeListId?.let(::loadItems)
      }
    }
  }

  fun clearChecked() {
    val listId = _uiState.value.activeListId ?: return
    viewModelScope.launch {
      when (val res = repository.clearChecked(listId)) {
        is ApiResult.Success -> {
          _uiState.update { it.copy(message = "Comprados eliminados") }
          loadItems(listId)
        }
        is ApiResult.Error -> {
          _uiState.update { it.copy(error = res.message, sessionExpired = res.unauthorized) }
        }
      }
    }
  }
}
