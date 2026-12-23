export type TimedItem = {
  id: string;
  startMin: number;
  endMin: number;
};

export type PositionedItem<T extends TimedItem> = {
  item: T;
  columnIndex: number;
  columnCount: number;
};

/**
 * Computes side-by-side layout columns for overlapping time blocks (Google Calendar style).
 * Back-to-back blocks (endMin === next.startMin) do NOT overlap.
 */
export function computeOverlapLayout<T extends TimedItem>(items: T[]): PositionedItem<T>[] {
  if (items.length === 0) return [];

  const sorted = [...items].sort((a, b) => {
    if (a.startMin !== b.startMin) return a.startMin - b.startMin;
    if (a.endMin !== b.endMin) return b.endMin - a.endMin;
    return a.id.localeCompare(b.id);
  });

  const results: PositionedItem<T>[] = [];
  let cluster: T[] = [];
  let clusterMaxEnd = -1;

  const flushCluster = () => {
    if (cluster.length === 0) return;

    const columnEndTimes: number[] = [];
    const assignedColumns: number[] = [];

    for (const item of cluster) {
      let colIdx = -1;
      for (let i = 0; i < columnEndTimes.length; i += 1) {
        if ((columnEndTimes[i] ?? 0) <= item.startMin) {
          colIdx = i;
          break;
        }
      }
      if (colIdx === -1) {
        colIdx = columnEndTimes.length;
        columnEndTimes.push(item.endMin);
      } else {
        columnEndTimes[colIdx] = item.endMin;
      }
      assignedColumns.push(colIdx);
    }

    const totalCols = Math.max(1, columnEndTimes.length);
    for (let i = 0; i < cluster.length; i += 1) {
      const item = cluster[i];
      if (!item) continue;
      results.push({
        item,
        columnIndex: assignedColumns[i] ?? 0,
        columnCount: totalCols,
      });
    }

    cluster = [];
    clusterMaxEnd = -1;
  };

  for (const item of sorted) {
    const safeEnd = Math.max(item.startMin + 1, item.endMin);
    if (cluster.length === 0) {
      cluster.push(item);
      clusterMaxEnd = safeEnd;
    } else if (item.startMin < clusterMaxEnd) {
      cluster.push(item);
      clusterMaxEnd = Math.max(clusterMaxEnd, safeEnd);
    } else {
      flushCluster();
      cluster.push(item);
      clusterMaxEnd = safeEnd;
    }
  }

  flushCluster();
  return results;
}
