'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Plus,
  ShoppingBag,
  Trash2,
  Wallet,
} from 'lucide-react';
import { formatMoneyFromCents, parseDecimalToCents } from '@/shared/lib/money';
import { getCachedView, invalidateViewCache, setCachedView } from '@/shared/lib/view-cache';
import { cn } from '@/shared/lib/cn';
import {
  clearCheckedShoppingItems,
  createShoppingItem,
  createShoppingList,
  deleteShoppingItem,
  ensureDefaultShoppingLists,
  listShoppingItems,
  toggleShoppingItemChecked,
  updateShoppingItem,
} from '@/modules/shopping/services/shopping-service';
import { computeShoppingTotals, formatItemQuantity } from '@/modules/shopping/lib/totals';
import type { ShoppingItemRow, ShoppingListRow } from '@/modules/shopping/types';
import { ShoppingItemSheet } from '@/modules/shopping/components/ShoppingItemSheet';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { EmptyState } from '@/shared/ui/EmptyState';
import { Input } from '@/shared/ui/Input';
import { Sheet } from '@/shared/ui/Sheet';
import { Skeleton } from '@/shared/ui/Skeleton';
import { useToast } from '@/shared/ui/Toast';

export function ShoppingView() {
  const { toast } = useToast();
  const cachedLists = getCachedView<ShoppingListRow[]>('shopping:lists');
  const initialListId = cachedLists?.[0]?.id ?? null;
  const cachedItems = initialListId
    ? getCachedView<ShoppingItemRow[]>(`shopping:items:${initialListId}`)
    : undefined;

  const [lists, setLists] = useState<ShoppingListRow[]>(() => cachedLists ?? []);
  const [activeListId, setActiveListId] = useState<string | null>(() => initialListId);
  const [items, setItems] = useState<ShoppingItemRow[]>(() => cachedItems ?? []);
  const [loadingLists, setLoadingLists] = useState(() => !cachedLists);
  const [loadingItems, setLoadingItems] = useState(false);

  const [quickName, setQuickName] = useState('');
  const [quickPrice, setQuickPrice] = useState('');
  const [adding, setAdding] = useState(false);

  const [showChecked, setShowChecked] = useState(true);
  const [editingItem, setEditingItem] = useState<ShoppingItemRow | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const [newListOpen, setNewListOpen] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [creatingList, setCreatingList] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const res = await ensureDefaultShoppingLists();
      if (cancelled) return;
      if (!res.ok) {
        toast(res.error, 'danger');
        setLoadingLists(false);
        return;
      }
      setCachedView('shopping:lists', res.data);
      setLists(res.data);
      setActiveListId((prev) => prev ?? res.data[0]?.id ?? null);
      setLoadingLists(false);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [toast]);

  useEffect(() => {
    if (!activeListId) return;
    let cancelled = false;
    const key = `shopping:items:${activeListId}`;
    const cached = getCachedView<ShoppingItemRow[]>(key);
    async function loadItems() {
      if (cached) {
        setItems(cached);
        setLoadingItems(false);
      } else {
        setLoadingItems(true);
      }
      const res = await listShoppingItems(activeListId!);
      if (cancelled) return;
      if (res.ok) {
        setCachedView(key, res.data);
        setItems(res.data);
      } else if (!cached) {
        toast(res.error, 'danger');
      }
      setLoadingItems(false);
    }
    void loadItems();
    return () => {
      cancelled = true;
    };
  }, [activeListId, toast]);

  const pendingItems = useMemo(() => items.filter((item) => !item.checked_at), [items]);
  const checkedItems = useMemo(() => items.filter((item) => Boolean(item.checked_at)), [items]);
  const totals = useMemo(() => computeShoppingTotals(items), [items]);

  const handleQuickAdd = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeListId || !quickName.trim()) return;

    let estPriceBob: number | null = null;
    if (quickPrice.trim() !== '') {
      const parsed = Number.parseFloat(quickPrice.replace(',', '.'));
      if (!Number.isFinite(parsed) || parsed < 0) {
        toast('Precio estimado inválido.', 'danger');
        return;
      }
      estPriceBob = parsed;
    }

    setAdding(true);
    const maxPos = items.reduce((max, item) => Math.max(max, item.position), 0);
    const res = await createShoppingItem(
      {
        listId: activeListId,
        name: quickName.trim(),
        quantity: 1,
        unit: '',
        estPriceBob,
        notes: '',
      },
      maxPos + 1000,
    );
    setAdding(false);

    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }

    setItems((prev) => {
      const next = [...prev, res.data];
      setCachedView(`shopping:items:${activeListId}`, next);
      return next;
    });
    setQuickName('');
    setQuickPrice('');
  };

  const handleToggleItem = async (item: ShoppingItemRow) => {
    const nextChecked = !item.checked_at;
    setItems((prev) =>
      prev.map((row) =>
        row.id === item.id ? { ...row, checked_at: nextChecked ? new Date().toISOString() : null } : row,
      ),
    );
    const res = await toggleShoppingItemChecked(item.id, nextChecked);
    if (!res.ok) {
      toast(res.error, 'danger');
      setItems((prev) => prev.map((row) => (row.id === item.id ? item : row)));
      return;
    }
    setItems((prev) => prev.map((row) => (row.id === item.id ? res.data : row)));
  };

  const handleSaveEdit = async (patch: {
    name: string;
    quantity: number;
    unit: string;
    estPriceBob: number | null;
    notes: string;
  }) => {
    if (!editingItem) return;
    setSavingEdit(true);
    const res = await updateShoppingItem(editingItem.id, patch);
    setSavingEdit(false);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    setItems((prev) => {
      const next = prev.map((row) => (row.id === res.data.id ? res.data : row));
      if (activeListId) setCachedView(`shopping:items:${activeListId}`, next);
      return next;
    });
    setEditingItem(null);
    toast('Artículo actualizado', 'success');
  };

  const handleDeleteItem = async () => {
    if (!editingItem) return;
    setSavingEdit(true);
    const res = await deleteShoppingItem(editingItem.id);
    setSavingEdit(false);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    setItems((prev) => {
      const next = prev.filter((row) => row.id !== editingItem.id);
      if (activeListId) setCachedView(`shopping:items:${activeListId}`, next);
      return next;
    });
    setEditingItem(null);
    toast('Artículo eliminado', 'success');
  };

  const handleClearChecked = async () => {
    if (!activeListId || checkedItems.length === 0) return;
    const res = await clearCheckedShoppingItems(activeListId);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    setItems((prev) => {
      const next = prev.filter((row) => !row.checked_at);
      setCachedView(`shopping:items:${activeListId}`, next);
      return next;
    });
    toast('Comprados eliminados', 'success');
  };

  const handleCreateList = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!newListName.trim()) return;
    setCreatingList(true);
    const res = await createShoppingList(newListName.trim(), lists.length);
    setCreatingList(false);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    invalidateViewCache('shopping:lists');
    setLists((prev) => {
      const next = [...prev, res.data];
      setCachedView('shopping:lists', next);
      return next;
    });
    setActiveListId(res.data.id);
    setNewListName('');
    setNewListOpen(false);
    toast('Lista creada', 'success');
  };

  const formatItemPrice = (value: number | null) => {
    if (value === null) return null;
    try {
      return formatMoneyFromCents(parseDecimalToCents(value), 'BOB');
    } catch {
      return null;
    }
  };

  if (loadingLists) {
    return (
      <div className="flex flex-col gap-5 max-w-[820px]">
        <Skeleton className="h-8 w-44" />
        <Skeleton className="h-10 w-80" />
        <Skeleton variant="card" className="h-72" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5 max-w-[820px]">
      <header className="flex flex-col gap-3 border-b border-border-subtle pb-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-[22px] font-semibold tracking-tight text-text-primary">Compras</h1>
            <p className="text-[13px] text-text-secondary mt-0.5">
              Listas táctiles pensadas para marcar rápido desde el celular con subtotal en BOB.
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setNewListOpen(true)}
            icon={<Plus className="size-3.5" strokeWidth={2} />}
          >
            Nueva lista
          </Button>
        </div>

        <nav aria-label="Listas de compras" className="flex items-center gap-1 overflow-x-auto">
          {lists.map((list) => {
            const active = list.id === activeListId;
            return (
              <button
                key={list.id}
                type="button"
                onClick={() => setActiveListId(list.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-sm px-3 min-h-[38px] md:min-h-[34px] text-[13px] font-medium whitespace-nowrap border transition-colors cursor-pointer',
                  active
                    ? 'bg-surface-2 text-text-primary border-border-default'
                    : 'bg-transparent text-text-secondary border-transparent hover:bg-surface-2 hover:text-text-primary',
                )}
              >
                <span>{list.name}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* Resumen subtotal BOB + indicador F4 */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card className="p-3.5 md:p-4">
          <p className="text-[12px] text-text-secondary">Por comprar ({totals.pendingCount})</p>
          <p className="text-[18px] font-semibold font-mono tabular-nums text-text-primary mt-0.5">
            {formatMoneyFromCents(totals.pendingCents, 'BOB')}
          </p>
        </Card>
        <Card className="p-3.5 md:p-4">
          <p className="text-[12px] text-text-secondary">Comprados ({totals.checkedCount})</p>
          <p className="text-[18px] font-semibold font-mono tabular-nums text-status-success mt-0.5">
            {formatMoneyFromCents(totals.checkedCents, 'BOB')}
          </p>
        </Card>
        <Card className="p-3.5 md:p-4 flex flex-col justify-between">
          <div>
            <p className="text-[12px] text-text-secondary">Total estimado</p>
            <p className="text-[18px] font-semibold font-mono tabular-nums text-text-primary mt-0.5">
              {formatMoneyFromCents(totals.totalCents, 'BOB')}
            </p>
          </div>
          {totals.checkedCents > 0 ? (
            <Link
              href={`/dinero?new=expense&amount=${(totals.checkedCents / 100).toFixed(2)}&desc=${encodeURIComponent(lists.find((l) => l.id === activeListId)?.name ?? 'Compras')}`}
              className="text-[12px] font-medium text-text-primary hover:underline flex items-center gap-1 mt-1"
            >
              <Wallet className="size-3 shrink-0" style={{ color: 'var(--cat-money-icon)' }} />
              Pasar comprados a gasto →
            </Link>
          ) : (
            <Link
              href="/dinero?new=expense"
              className="text-[11px] text-text-muted hover:text-text-primary flex items-center gap-1 mt-1"
            >
              <Wallet className="size-3 shrink-0" />
              Ir a Dinero
            </Link>
          )}
        </Card>
      </div>

      {/* Captura rápida inline (< 10 s) */}
      <form
        onSubmit={handleQuickAdd}
        className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
      >
        <Input
          aria-label="Nuevo artículo"
          placeholder="Añadir artículo (Enter para guardar)..."
          value={quickName}
          onChange={(e) => setQuickName(e.target.value)}
          maxLength={140}
          className="flex-1"
        />
        <div className="flex items-center gap-2">
          <Input
            aria-label="Precio estimado en Bs"
            placeholder="Bs est."
            inputMode="decimal"
            value={quickPrice}
            onChange={(e) => setQuickPrice(e.target.value)}
            className="w-28 font-mono tabular-nums"
          />
          <Button
            type="submit"
            variant="primary"
            loading={adding}
            disabled={!quickName.trim() || !activeListId}
            icon={<Plus className="size-4" strokeWidth={2} />}
          >
            Añadir
          </Button>
        </div>
      </form>

      {loadingItems ? (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<ShoppingBag className="size-5 text-text-muted" strokeWidth={1.75} />}
          title="Lista vacía"
          description="Escribe un artículo arriba y presiona Enter para empezar tu lista."
        />
      ) : (
        <div className="flex flex-col gap-4">
          {/* Por comprar */}
          <Card className="p-0 md:p-0 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-border-subtle">
              <span className="text-[12px] font-medium text-text-secondary">
                Por comprar ({pendingItems.length})
              </span>
            </div>
            {pendingItems.length === 0 ? (
              <p className="px-4 py-4 text-[13px] text-text-muted">Todo marcado por ahora.</p>
            ) : (
              <ul className="divide-y divide-border-subtle">
                {pendingItems.map((item) => {
                  const qtyLabel = formatItemQuantity(item.quantity, item.unit);
                  const priceLabel = formatItemPrice(item.est_price_bob);
                  return (
                    <li key={item.id} className="flex items-center min-h-[48px] px-2 hover:bg-surface-2">
                      <button
                        type="button"
                        aria-label={`Marcar ${item.name} como comprado`}
                        onClick={() => void handleToggleItem(item)}
                        className="inline-flex items-center justify-center size-11 shrink-0 cursor-pointer"
                      >
                        <span className="size-5 rounded-xs border border-border-strong bg-surface-1 flex items-center justify-center" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingItem(item)}
                        className="flex-1 min-w-0 flex items-center justify-between gap-3 py-2.5 pr-3 text-left cursor-pointer"
                      >
                        <div className="min-w-0">
                          <span className="text-[14px] text-text-primary block truncate">
                            {item.name}
                          </span>
                          {item.notes || qtyLabel ? (
                            <span className="text-[12px] text-text-muted block truncate">
                              {[qtyLabel, item.notes].filter(Boolean).join(' · ')}
                            </span>
                          ) : null}
                        </div>
                        {priceLabel ? (
                          <span className="text-[13px] font-mono tabular-nums text-text-secondary shrink-0">
                            {priceLabel}
                          </span>
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {/* Comprados (colapsable) */}
          {checkedItems.length > 0 ? (
            <Card className="p-0 md:p-0 overflow-hidden">
              <div className="flex items-center justify-between px-3 py-2 border-b border-border-subtle">
                <button
                  type="button"
                  onClick={() => setShowChecked((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-[12px] font-medium text-text-secondary min-h-[34px] px-1 cursor-pointer"
                >
                  {showChecked ? (
                    <ChevronDown className="size-3.5" />
                  ) : (
                    <ChevronRight className="size-3.5" />
                  )}
                  <span>Comprados ({checkedItems.length})</span>
                </button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void handleClearChecked()}
                  icon={<Trash2 className="size-3.5" />}
                >
                  Limpiar comprados
                </Button>
              </div>
              {showChecked ? (
                <ul className="divide-y divide-border-subtle">
                  {checkedItems.map((item) => {
                    const priceLabel = formatItemPrice(item.est_price_bob);
                    return (
                      <li
                        key={item.id}
                        className="flex items-center min-h-[48px] px-2 hover:bg-surface-2"
                      >
                        <button
                          type="button"
                          aria-label={`Desmarcar ${item.name}`}
                          onClick={() => void handleToggleItem(item)}
                          className="inline-flex items-center justify-center size-11 shrink-0 cursor-pointer"
                        >
                          <span className="size-5 rounded-xs border border-status-success bg-status-success-bg flex items-center justify-center">
                            <Check className="size-3.5 text-status-success" strokeWidth={2.5} />
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingItem(item)}
                          className="flex-1 min-w-0 flex items-center justify-between gap-3 py-2.5 pr-3 text-left cursor-pointer"
                        >
                          <span className="text-[14px] text-text-muted line-through truncate">
                            {item.name}
                          </span>
                          {priceLabel ? (
                            <span className="text-[13px] font-mono tabular-nums text-text-muted shrink-0">
                              {priceLabel}
                            </span>
                          ) : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </Card>
          ) : null}
        </div>
      )}

      <ShoppingItemSheet
        item={editingItem}
        saving={savingEdit}
        onSave={handleSaveEdit}
        onDelete={handleDeleteItem}
        onClose={() => setEditingItem(null)}
      />

      <Sheet
        open={newListOpen}
        onClose={() => setNewListOpen(false)}
        title="Nueva lista de compras"
      >
        <form onSubmit={handleCreateList} className="flex flex-col gap-4">
          <Input
            aria-label="Nombre de la lista"
            placeholder="Ej: Ferretería, Tech, Mercado"
            value={newListName}
            onChange={(e) => setNewListName(e.target.value)}
            maxLength={80}
            required
          />
          <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setNewListOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" size="sm" loading={creatingList}>
              Crear lista
            </Button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
