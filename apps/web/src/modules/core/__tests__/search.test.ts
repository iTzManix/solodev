import { describe, expect, test } from 'bun:test';
import {
  rankSearchResults,
  sanitizeSearchTerm,
  type GlobalSearchItem,
} from '@/modules/core/services/search-service';

describe('core/services/search-service', () => {
  test('sanitizeSearchTerm strips PostgREST filter delimiters and clamps length', () => {
    expect(sanitizeSearchTerm('pollo, (rico)%*\\')).toBe('pollo rico');
    expect(sanitizeSearchTerm('  hola    mundo  ')).toBe('hola mundo');
    expect(sanitizeSearchTerm('a'.repeat(120)).length).toBe(60);
  });

  test('rankSearchResults prioritizes exact > prefix > substring > other', () => {
    const items: GlobalSearchItem[] = [
      { id: '1', kind: 'task', title: 'Ir a comprar pollo', subtitle: '', href: '/planner', colorVar: '--cat-deep_work-icon' },
      { id: '2', kind: 'food', title: 'Pollo a la plancha', subtitle: '', href: '/nutricion', colorVar: '--cat-nutrition-icon' },
      { id: '3', kind: 'food', title: 'Pollo', subtitle: '', href: '/nutricion', colorVar: '--cat-nutrition-icon' },
    ];
    const ranked = rankSearchResults('pollo', items);
    expect(ranked.map((i) => i.id)).toEqual(['3', '2', '1']);
  });
});
