import { parseFaithful, type FaithfulModel } from './ir';

export interface SavedFaithful {
  model: FaithfulModel;
  /** The model as extracted, before corrections. */
  original: FaithfulModel;
  /** How many corrections the user has made since extraction. */
  corrections: number;
  notes: string[];
}

export const FAITHFUL_KEY = 'civilview3d.faithful.v1';

export function saveFaithful(s: SavedFaithful): string {
  return JSON.stringify(s);
}

/** The saved model, or null when nothing valid is stored. */
export function loadFaithful(raw: string | null): SavedFaithful | null {
  if (!raw) return null;
  try {
    const j = JSON.parse(raw) as Partial<SavedFaithful>;
    const m = parseFaithful(j.model);
    if (!m.ok) return null;
    const o = j.original === undefined ? m : parseFaithful(j.original);
    return { model: m.model, original: o.ok ? o.model : m.model, corrections: typeof j.corrections === 'number' ? j.corrections : 0, notes: Array.isArray(j.notes) ? j.notes.filter((x) => typeof x === 'string') : [] };
  } catch {
    return null;
  }
}
