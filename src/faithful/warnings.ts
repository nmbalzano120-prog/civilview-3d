import type { FaithfulWarning, WarningCode } from './checks';

/** Above this many of one kind, warnings are listed under one heading instead of one box each. */
export const GROUP_ABOVE = 3;

const TITLE: Record<WarningCode, (n: number) => string> = {
  noArea: (n) => `${n} elements have no area`,
  selfIntersect: (n) => `${n} outlines cross themselves`,
  dimMismatch: (n) => `${n} dimensions don't match the geometry between their witness points`,
  chainSum: (n) => `${n} dimension strings don't add up to their overall`,
  dimOffOutline: (n) => `${n} witness points are off the drawn objects (often placed on the dimension line instead)`,
  overlap: (n) => `${n} pairs of elements overlap`,
  labelMismatch: (n) => `${n} dimensions are read as a different value than their label says`,
  duplicateId: (n) => `${n} ids are used twice in one view (something may be read twice)`,
  emptyView: (n) => `${n} views have nothing drawn in them`,
  levelMismatch: (n) => `${n} levels disagree with the others in their view`,
  phaseVsName: (n) => `${n} elements are marked a phase their name contradicts`,
  bareName: (n) => `${n} parts are named only by a number`,
  viewNotPlaced: (n) => `${n} views aren't placed in the model (shown apart)`,
  widthMismatch: (n) => `${n} elements are a different width in two views`,
  lengthMismatch: (n) => `${n} elements are a different length in plan and elevation`,
  heightMismatch: (n) => `${n} elements are a different height in a section and its elevation`,
};

export interface WarningGroup {
  /** Set when several of one kind are listed together. */
  title?: string;
  items: { text: string; ids: string[] }[];
}

/** Keeps the warnings in order, folding a kind that occurs often into one group. */
export function groupWarnings(warnings: readonly FaithfulWarning[]): WarningGroup[] {
  const count = new Map<WarningCode, number>();
  for (const w of warnings) count.set(w.code, (count.get(w.code) ?? 0) + 1);
  const out: WarningGroup[] = [];
  const grouped = new Map<WarningCode, WarningGroup>();
  for (const w of warnings) {
    const item = { text: w.message, ids: w.ids };
    const n = count.get(w.code)!;
    if (n <= GROUP_ABOVE) {
      out.push({ items: [item] });
      continue;
    }
    let g = grouped.get(w.code);
    if (!g) {
      g = { title: TITLE[w.code](n), items: [] };
      grouped.set(w.code, g);
      out.push(g);
    }
    g.items.push(item);
  }
  return out;
}
