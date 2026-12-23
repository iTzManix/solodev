import { describe, expect, it } from 'bun:test';
import { computeShoppingTotals, formatItemQuantity } from '@/modules/shopping/lib/totals';
import type { ShoppingItemRow } from '@/modules/shopping/types';

function makeItem(overrides: Partial<ShoppingItemRow>): ShoppingItemRow {
  return {
    id: crypto.randomUUID(),
    owner_id: 'owner-1',
    list_id: 'list-1',
    name: 'Item',
    quantity: 1,
    unit: '',
    est_price_bob: null,
    notes: '',
    checked_at: null,
    position: 0,
    recipe_id: null,
    created_at: '2026-12-22T00:00:00Z',
    updated_at: '2026-12-22T00:00:00Z',
    ...overrides,
  };
}

describe('shopping totals', () => {
  it('sums pending and checked items accurately in integer cents', () => {
    const totals = computeShoppingTotals([
      makeItem({ name: 'Pechuga de pollo', est_price_bob: 42.1 }),
      makeItem({ name: 'Huevos', est_price_bob: 30.2 }),
      makeItem({ name: 'Avena', est_price_bob: 18.5, checked_at: '2026-12-22T12:00:00Z' }),
      makeItem({ name: 'Sal', est_price_bob: null }),
    ]);

    expect(totals).toEqual({
      pendingCount: 3,
      checkedCount: 1,
      pendingCents: 7230,
      checkedCents: 1850,
      totalCents: 9080,
      pricedCount: 3,
    });
  });

  it('handles empty list cleanly', () => {
    expect(computeShoppingTotals([])).toEqual({
      pendingCount: 0,
      checkedCount: 0,
      pendingCents: 0,
      checkedCents: 0,
      totalCents: 0,
      pricedCount: 0,
    });
  });

  it('formats quantities compactly', () => {
    expect(formatItemQuantity(1, '')).toBe('');
    expect(formatItemQuantity(3, '')).toBe('×3');
    expect(formatItemQuantity(1.5, 'kg')).toBe('1.5 kg');
    expect(formatItemQuantity(2, 'lt')).toBe('2 lt');
  });
});
