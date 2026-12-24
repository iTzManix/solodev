import { describe, expect, test } from 'bun:test';
import {
  clearViewCache,
  getCachedView,
  invalidateViewCache,
  setCachedView,
} from '@/shared/lib/view-cache';

describe('shared/lib/view-cache', () => {
  test('stores and retrieves typed entries', () => {
    clearViewCache();
    expect(getCachedView<{ count: number }>('hoy:2026-12-23')).toBeUndefined();
    setCachedView('hoy:2026-12-23', { count: 4 });
    expect(getCachedView<{ count: number }>('hoy:2026-12-23')).toEqual({ count: 4 });
  });

  test('invalidates entries matching prefix only', () => {
    setCachedView('hoy:2026-12-23', { a: 1 });
    setCachedView('hoy:2026-12-24', { a: 2 });
    setCachedView('money:2026-12-23', { b: 3 });

    invalidateViewCache('hoy:');

    expect(getCachedView('hoy:2026-12-23')).toBeUndefined();
    expect(getCachedView('hoy:2026-12-24')).toBeUndefined();
    expect(getCachedView('money:2026-12-23')).toEqual({ b: 3 });
  });

  test('clears all cached entries', () => {
    setCachedView('core:data', { ok: true });
    setCachedView('mind:2026-12-23', { ok: true });
    clearViewCache();
    expect(getCachedView('core:data')).toBeUndefined();
    expect(getCachedView('mind:2026-12-23')).toBeUndefined();
  });
});
