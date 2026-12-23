import { parseDecimalToCents } from '@/shared/lib/money';
import type { ShoppingItemRow, ShoppingTotals } from '@/modules/shopping/types';

function toCentsSafe(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null;
  try {
    const cents = parseDecimalToCents(value);
    return cents >= 0 ? cents : null;
  } catch {
    return null;
  }
}

/**
 * Computes pending, checked, and total estimated subtotals strictly in integer cents (BOB).
 */
export function computeShoppingTotals(items: ShoppingItemRow[]): ShoppingTotals {
  let pendingCount = 0;
  let checkedCount = 0;
  let pendingCents = 0;
  let checkedCents = 0;
  let pricedCount = 0;

  for (const item of items) {
    const cents = toCentsSafe(item.est_price_bob);
    if (cents !== null) {
      pricedCount += 1;
    }

    if (item.checked_at) {
      checkedCount += 1;
      if (cents !== null) checkedCents += cents;
    } else {
      pendingCount += 1;
      if (cents !== null) pendingCents += cents;
    }
  }

  return {
    pendingCount,
    checkedCount,
    pendingCents,
    checkedCents,
    totalCents: pendingCents + checkedCents,
    pricedCount,
  };
}

export function formatItemQuantity(quantity: number, unit: string): string {
  const numeric = Number(quantity);
  const formattedQty = Number.isInteger(numeric) ? String(numeric) : numeric.toFixed(2).replace(/\.?0+$/, '');
  const trimmedUnit = unit.trim();
  if (!trimmedUnit) return formattedQty === '1' ? '' : `×${formattedQty}`;
  return `${formattedQty} ${trimmedUnit}`;
}
