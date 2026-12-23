const GAP = 1000;

/**
 * Computes a numeric position for Kanban ordering without rewriting the entire column.
 */
export function computeFractionalPosition(
  prevPos: number | null,
  nextPos: number | null,
): number {
  if (prevPos === null && nextPos === null) return GAP;
  if (prevPos === null && nextPos !== null) return nextPos / 2;
  if (prevPos !== null && nextPos === null) return prevPos + GAP;
  return (prevPos! + nextPos!) / 2;
}
