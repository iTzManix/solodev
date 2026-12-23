import { describe, expect, test } from 'bun:test';
import { computeOverlapLayout } from '@/modules/planner/lib/overlap-layout';

describe('planner/lib/overlap-layout', () => {
  test('places non-overlapping and back-to-back blocks in single column', () => {
    const layout = computeOverlapLayout([
      { id: 'a', startMin: 540, endMin: 600 },
      { id: 'b', startMin: 600, endMin: 660 },
    ]);
    expect(layout).toHaveLength(2);
    expect(layout[0]?.columnCount).toBe(1);
    expect(layout[0]?.columnIndex).toBe(0);
    expect(layout[1]?.columnCount).toBe(1);
    expect(layout[1]?.columnIndex).toBe(0);
  });

  test('places two overlapping blocks side by side', () => {
    const layout = computeOverlapLayout([
      { id: 'a', startMin: 540, endMin: 630 },
      { id: 'b', startMin: 570, endMin: 660 },
    ]);
    const a = layout.find((x) => x.item.id === 'a');
    const b = layout.find((x) => x.item.id === 'b');
    expect(a?.columnCount).toBe(2);
    expect(b?.columnCount).toBe(2);
    expect(a?.columnIndex).not.toBe(b?.columnIndex);
  });

  test('reuses freed column in a 3-block cascade', () => {
    const layout = computeOverlapLayout([
      { id: 'a', startMin: 540, endMin: 660 },
      { id: 'b', startMin: 560, endMin: 600 },
      { id: 'c', startMin: 610, endMin: 650 },
    ]);
    const a = layout.find((x) => x.item.id === 'a');
    const b = layout.find((x) => x.item.id === 'b');
    const c = layout.find((x) => x.item.id === 'c');
    expect(a?.columnCount).toBe(2);
    expect(b?.columnIndex).toBe(1);
    expect(c?.columnIndex).toBe(1);
  });
});
