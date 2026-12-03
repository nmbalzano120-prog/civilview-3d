import type { DisciplineModule } from '../core/types';
import { parsePresetSuggestion, type PresetSuggestion } from '../extraction/extract';
import { parseFaithful, type FaithfulModel } from './ir';

/** A crop shown beside the 3D view, kept as a stored image (a data URL) so it survives a reload. */
export interface SavedCrop {
  label: string;
  url: string;
}

export interface SavedFaithful {
  model: FaithfulModel;
  /** The model as extracted, before corrections. */
  original: FaithfulModel;
  /** How many corrections the user has made since extraction. */
  corrections: number;
  notes: string[];
  /** The crops it was read from (Q17), when they fit in storage. */
  crops?: SavedCrop[];
  /** The preset Claude said the detail also matches, so "Use preset" is still offered. */
  suggestion?: PresetSuggestion;
}

export const FAITHFUL_KEY = 'civilview3d.faithful.v1';

export function saveFaithful(s: SavedFaithful): string {
  return JSON.stringify(s);
}

const isCrop = (c: unknown): c is SavedCrop =>
  !!c && typeof c === 'object' && typeof (c as SavedCrop).label === 'string' && typeof (c as SavedCrop).url === 'string' && (c as SavedCrop).url.startsWith('data:image/');

/** A stored suggestion, re-checked against the modules: one that no longer names a real type is dropped. */
function loadSuggestion(raw: unknown, modules: DisciplineModule[]): PresetSuggestion | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const s = raw as Partial<PresetSuggestion>;
  const r = parsePresetSuggestion({ discipline: s.discipline, type: s.type, params: s.params ?? {} }, modules);
  if (!r.ok) return undefined;
  return { ...r.result, sources: { ...r.result.sources, ...(s.sources ?? {}) }, issues: Array.isArray(s.issues) ? s.issues.filter((x) => typeof x === 'string') : r.result.issues };
}

/** The saved model, or null when nothing valid is stored. Without `modules`, a stored suggestion is not restored. */
export function loadFaithful(raw: string | null, modules: DisciplineModule[] = []): SavedFaithful | null {
  if (!raw) return null;
  try {
    const j = JSON.parse(raw) as Partial<Record<keyof SavedFaithful, unknown>>;
    const m = parseFaithful(j.model);
    if (!m.ok) return null;
    const o = j.original === undefined ? m : parseFaithful(j.original);
    const crops = Array.isArray(j.crops) ? j.crops.filter(isCrop) : [];
    const suggestion = loadSuggestion(j.suggestion, modules);
    return {
      model: m.model,
      original: o.ok ? o.model : m.model,
      corrections: typeof j.corrections === 'number' ? j.corrections : 0,
      notes: Array.isArray(j.notes) ? j.notes.filter((x): x is string => typeof x === 'string') : [],
      ...(crops.length && { crops }),
      ...(suggestion && { suggestion }),
    };
  } catch {
    return null;
  }
}
