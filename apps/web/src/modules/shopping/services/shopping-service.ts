'use client';

import { getBackendClient } from '@/shared/lib/backend-client';
import type { ShoppingItemInput, ShoppingItemRow, ShoppingListRow } from '@/modules/shopping/types';

export type ShoppingResult<T> = { ok: true; data: T } | { ok: false; error: string };

export async function ensureDefaultShoppingLists(): Promise<ShoppingResult<ShoppingListRow[]>> {
  try {
    const client = getBackendClient();
    const { data, error } = await client.rpc('ensure_default_shopping_lists', {});
    if (error) return { ok: false, error: error.message };
    return { ok: true, data: Array.isArray(data) ? data : [] };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error al cargar listas.' };
  }
}

export async function createShoppingList(
  name: string,
  position: number,
): Promise<ShoppingResult<ShoppingListRow>> {
  try {
    const client = getBackendClient();
    const { data, error } = await client
      .from('shopping_lists')
      .insert({ name: name.trim(), position })
      .select('*')
      .single();
    if (error || !data) return { ok: false, error: error?.message ?? 'No se pudo crear la lista.' };
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error al crear la lista.' };
  }
}

export async function listShoppingItems(listId: string): Promise<ShoppingResult<ShoppingItemRow[]>> {
  try {
    const client = getBackendClient();
    const { data, error } = await client
      .from('shopping_items')
      .select('*')
      .eq('list_id', listId)
      .order('position', { ascending: true })
      .order('created_at', { ascending: true });
    if (error) return { ok: false, error: error.message };
    return { ok: true, data: data ?? [] };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error al cargar artículos.' };
  }
}

export async function createShoppingItem(
  input: ShoppingItemInput,
  position: number,
): Promise<ShoppingResult<ShoppingItemRow>> {
  try {
    const client = getBackendClient();
    const { data, error } = await client
      .from('shopping_items')
      .insert({
        list_id: input.listId,
        name: input.name.trim(),
        quantity: input.quantity,
        unit: input.unit.trim(),
        est_price_bob: input.estPriceBob,
        notes: input.notes.trim(),
        position,
      })
      .select('*')
      .single();
    if (error || !data) return { ok: false, error: error?.message ?? 'No se pudo añadir el artículo.' };
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error al añadir el artículo.' };
  }
}

export async function updateShoppingItem(
  id: string,
  input: Omit<ShoppingItemInput, 'listId'>,
): Promise<ShoppingResult<ShoppingItemRow>> {
  try {
    const client = getBackendClient();
    const { data, error } = await client
      .from('shopping_items')
      .update({
        name: input.name.trim(),
        quantity: input.quantity,
        unit: input.unit.trim(),
        est_price_bob: input.estPriceBob,
        notes: input.notes.trim(),
      })
      .eq('id', id)
      .select('*')
      .single();
    if (error || !data) return { ok: false, error: error?.message ?? 'No se pudo guardar el artículo.' };
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error al guardar el artículo.' };
  }
}

export async function toggleShoppingItemChecked(
  id: string,
  checked: boolean,
): Promise<ShoppingResult<ShoppingItemRow>> {
  try {
    const client = getBackendClient();
    const { data, error } = await client
      .from('shopping_items')
      .update({ checked_at: checked ? new Date().toISOString() : null })
      .eq('id', id)
      .select('*')
      .single();
    if (error || !data) return { ok: false, error: error?.message ?? 'No se pudo actualizar el artículo.' };
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error al actualizar el artículo.' };
  }
}

export async function deleteShoppingItem(id: string): Promise<ShoppingResult<null>> {
  try {
    const client = getBackendClient();
    const { error } = await client.from('shopping_items').delete().eq('id', id);
    if (error) return { ok: false, error: error.message };
    return { ok: true, data: null };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error al eliminar el artículo.' };
  }
}

export async function clearCheckedShoppingItems(listId: string): Promise<ShoppingResult<null>> {
  try {
    const client = getBackendClient();
    const { error } = await client
      .from('shopping_items')
      .delete()
      .eq('list_id', listId)
      .not('checked_at', 'is', null);
    if (error) return { ok: false, error: error.message };
    return { ok: true, data: null };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error al limpiar comprados.' };
  }
}
