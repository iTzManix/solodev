import { describe, expect, test } from 'bun:test';
import {
  GO_SHORTCUT_ROUTES,
  isEditableTarget,
  resolveGoShortcut,
} from '@/shared/lib/shortcuts';

describe('shared/lib/shortcuts', () => {
  test('maps G+<key> shortcuts across all app routes', () => {
    expect(resolveGoShortcut('h')).toBe('/hoy');
    expect(resolveGoShortcut('R')).toBe('/resumen');
    expect(resolveGoShortcut('p')).toBe('/planner');
    expect(resolveGoShortcut('d')).toBe('/dinero');
    expect(resolveGoShortcut('z')).toBeNull();
    expect(Object.keys(GO_SHORTCUT_ROUTES).length).toBeGreaterThanOrEqual(9);
  });

  test('detects editable targets accurately', () => {
    expect(isEditableTarget({ tagName: 'INPUT' } as unknown as EventTarget)).toBe(true);
    expect(isEditableTarget({ tagName: 'textarea' } as unknown as EventTarget)).toBe(true);
    expect(isEditableTarget({ tagName: 'SELECT' } as unknown as EventTarget)).toBe(true);
    expect(isEditableTarget({ tagName: 'DIV', isContentEditable: true } as unknown as EventTarget)).toBe(true);
    expect(isEditableTarget({ tagName: 'DIV', getAttribute: (n: string) => (n === 'role' ? 'textbox' : null) } as unknown as EventTarget)).toBe(true);
    expect(isEditableTarget({ tagName: 'DIV' } as unknown as EventTarget)).toBe(false);
    expect(isEditableTarget(null)).toBe(false);
  });
});
