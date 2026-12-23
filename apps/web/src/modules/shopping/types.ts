import type { ShoppingItemRow, ShoppingListRow } from '@/shared/types/database';

export type { ShoppingItemRow, ShoppingListRow };

export type ShoppingTotals = {
  pendingCount: number;
  checkedCount: number;
  pendingCents: number;
  checkedCents: number;
  totalCents: number;
  pricedCount: number;
};

export type ShoppingItemInput = {
  listId: string;
  name: string;
  quantity: number;
  unit: string;
  estPriceBob: number | null;
  notes: string;
};
