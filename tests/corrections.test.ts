import { describe, it, expect } from 'vitest';
import gutter from './fixtures/test2-gutter-section.json';
import st55 from './fixtures/test2-st55.json';
import { parseFaithful, type FaithfulModel } from '../src/faithful/ir';
import { setDimensionValue, rename, setPhase, remove, parseFtIn } from '../src/faithful/corrections';
import { checkModel } from '../src/faithful/checks';
import { buildChecklist } from '../src/faithful/checklist';
import { saveFaithful, loadFaithful } from '../src/faithful/persist';
import { parsePresetSuggestion } from '../src/extraction/extract';
import { MODULES } from '../src/modules';

function model(raw: unknown): FaithfulModel {
  const r = parseFaithful(structuredClone(raw));
  if (!r.ok) throw new Error(r.issues.join('\n'));
  return r.model;
}
const V = 'gutter-section';

describe('reading a typed value', () => {
  it('takes feet-inches as written on drawings, or plain feet', () => {
    expect(parseFtIn(`1'-4"`)).toBeCloseTo(16 / 12, 12);
    expect(parseFtIn(`5'-0"`)).toBe(5);
    expect(parseFtIn(`4'-1 1/2"`)).toBeCloseTo(49.5 / 12, 12);
    expect(parseFtIn(`9"`)).toBe(0.75);
    expect(parseFtIn(`2'`)).toBe(2);
    expect(parseFtIn('2.5')).toBe(2.5);
    expect(parseFtIn(`1' 6"`)).toBe(1.5);
  });

  it('refuses what it cannot read', () => {
    expect(parseFtIn('abc')).toBeNull();
    expect(parseFtIn('')).toBeNull();
    expect(parseFtIn('-1')).toBeNull();
  });
});

describe('correcting a dimension stretches the view along it', () => {
  it('5\'-0" read as 5\'-6": everything right of the dish edge moves 6" right, and the model still checks', () => {
    const m = setDimensionValue(model(gutter), V, 'top-chain', 2, 5.5);
    const fill = m.views[0]!.elements[0]!.outline!;
    expect(fill.map((v) => v.at[0])).toEqual([-3.833333, -2.5, 3, 4.333333]);
    expect(m.views[0]!.elements[1]!.outline!.map((v) => v.at[0])).toEqual([-4.75, -3.833333, 4.333333, 5.25]);
    expect(m.views[0]!.dimensions[0]!.values[2]).toBe(5.5);
    expect(m.views[0]!.dimensions[0]!.labels[2]).toBe(`5'-6"`);
    expect(m.views[0]!.dimensions[0]!.points.map((p) => p[0])).toEqual([-4.75, -3.833333, -2.5, 3, 4.333333, 5.25]);
    expect(checkModel(m)).toEqual([]);
  });

  it('works along a chain that runs downward: the dish gets deeper', () => {
    const m = setDimensionValue(model(gutter), V, 'depth-chain', 0, 1.25);
    expect(m.views[0]!.elements[0]!.outline![1]!.arcMid).toEqual([0, -1.25]);
    expect(m.views[0]!.elements[1]!.outline![3]!.arcMid).toEqual([0, -3]);
    expect(checkModel(m)).toEqual([]);
  });

  it('marks the corrected value as labeled, keeping the typed text', () => {
    const m = setDimensionValue(model(gutter), V, 'top-chain', 1, 1.5, `1'-6"`);
    expect(m.views[0]!.dimensions[0]!.labels[1]).toBe(`1'-6"`);
    expect(m.views[0]!.dimensions[0]!.conf).toBe('labeled');
  });

  it('changes only the number of an aligned dimension, so the check shows the geometry disagrees', () => {
    const m = setDimensionValue(model(st55), 'layout', 'stone-length-ab', 0, 4.14);
    expect(checkModel(m)).toEqual([]);
  });

  it('moves bars and elevation labels with the stretch', () => {
    const raw = structuredClone(gutter) as { views: Record<string, unknown>[] };
    raw.views[0]!.bars = [{ id: 'b1', points: [[3, -0.5]] }];
    raw.views[0]!.levels = [{ id: 'el', at: [4, 0], label: 'EL. 100.00' }];
    const m = setDimensionValue(model(raw), V, 'top-chain', 2, 5.5);
    expect(m.views[0]!.bars[0]!.points[0]).toEqual([3.5, -0.5]);
    expect(m.views[0]!.levels[0]!.at).toEqual([4.5, 0]);
  });

  it('leaves the original model untouched', () => {
    const m = model(gutter);
    setDimensionValue(m, V, 'top-chain', 2, 5.5);
    expect(m.views[0]!.dimensions[0]!.values[2]).toBe(5);
  });
});

describe('relabel, phase, delete', () => {
  it('renames an element, a line or a flag', () => {
    let m = rename(model(gutter), V, 'bedding', 'Bedding (No. 1 stone)');
    m = rename(m, V, 'cl', 'CL gutter');
    expect(m.views[0]!.elements[1]!.name).toBe('Bedding (No. 1 stone)');
    expect(m.views[0]!.annotations[1]!.label).toBe('CL gutter');
  });

  it('changes an element\'s phase', () => {
    expect(setPhase(model(gutter), V, 'bedding', 'existing').views[0]!.elements[1]!.phase).toBe('existing');
  });

  it('deletes an element and unlinks it from its callouts, which then show as flagged', () => {
    const m = remove(model(gutter), V, 'bedding');
    expect(m.views[0]!.elements.map((e) => e.id)).toEqual(['stone-fill']);
    const row = m.views[0]!.callouts.find((c) => c.text.startsWith('BEDDING'))!;
    expect(row.ids).toEqual([]);
    expect(row.status).toBe('flagged');
    // the checklist still lists it, so nothing silently disappears
    expect(buildChecklist(m).views[0]!.rows.map((r) => r.text)).toContain('BEDDING MATERIAL ITEM 620.0801');
  });

  it('deletes and relabels a bar', () => {
    const raw = structuredClone(gutter) as { views: Record<string, unknown>[] };
    raw.views[0]!.bars = [{ id: 'b1', mark: '5BAG01', points: [[0.2, -1.5], [0.2, -0.2]] }];
    const m = model(raw);
    expect(rename(m, V, 'b1', 'Bar A').views[0]!.bars[0]!.label).toBe('Bar A');
    expect(remove(m, V, 'b1').views[0]!.bars).toEqual([]);
  });

  it('deletes a dimension string or a flag', () => {
    expect(remove(model(gutter), V, 'depth-chain').views[0]!.dimensions.map((d) => d.id)).toEqual(['top-chain']);
    expect(remove(model(st55), 'layout', 'gap').views[0]!.flags.map((f) => f.id)).not.toContain('gap');
  });
});

describe('keeping the last model', () => {
  it('saves and restores the model with its corrections count', () => {
    const m = rename(model(gutter), V, 'bedding', 'Bedding');
    const restored = loadFaithful(saveFaithful({ model: m, original: m, corrections: 1, notes: [] }));
    expect(restored?.model.views[0]!.elements[1]!.name).toBe('Bedding');
    expect(restored?.corrections).toBe(1);
  });

  it('keeps the model as extracted, so "undo all" still works after a reload', () => {
    const original = model(gutter);
    const m = remove(original, V, 'bedding');
    const restored = loadFaithful(saveFaithful({ model: m, original, corrections: 1, notes: [] }));
    expect(restored?.original.views[0]!.elements.map((e) => e.id)).toEqual(['stone-fill', 'bedding']);
    // older saves without it fall back to the saved model
    expect(loadFaithful(saveFaithful({ model: m, corrections: 1, notes: [] } as never))?.original.views[0]!.elements.length).toBe(1);
  });

  it('ignores anything stored that is not a valid model', () => {
    expect(loadFaithful('{"model": {"views": []}, "corrections": 0}')).toBeNull();
    expect(loadFaithful('not json')).toBeNull();
    expect(loadFaithful(null)).toBeNull();
  });
});

describe('keeping the crops and the preset suggestion too (Q21, Q17)', () => {
  const m = () => model(gutter);
  const png = 'data:image/jpeg;base64,/9j/4AAQ';
  const suggestion = () => {
    const r = parsePresetSuggestion({ discipline: 'mpt', type: 'lane-closure', params: { speedMph: 45 } }, MODULES);
    if (!r.ok) throw new Error(r.reason);
    return r.result;
  };

  it('restores the crops shown beside the 3D view, as stored images', () => {
    const crops = [{ label: 'Section A-A', url: png }];
    expect(loadFaithful(saveFaithful({ model: m(), original: m(), corrections: 0, notes: [], crops }), MODULES)?.crops).toEqual(crops);
  });

  it('drops a crop that is not a stored image (an object URL dies with the page)', () => {
    const crops = [{ label: 'gone', url: 'blob:https://x/1' }, { label: 'kept', url: png }];
    expect(loadFaithful(saveFaithful({ model: m(), original: m(), corrections: 0, notes: [], crops }), MODULES)?.crops?.map((c) => c.label)).toEqual(['kept']);
  });

  it('restores the preset suggestion, so "Use preset" is still offered', () => {
    const s = suggestion();
    expect(loadFaithful(saveFaithful({ model: m(), original: m(), corrections: 0, notes: [], suggestion: s }), MODULES)?.suggestion).toEqual(s);
  });

  it('drops a stored suggestion that no longer names a real type', () => {
    const bad = { ...suggestion(), type: 'no-such-type' };
    const r = loadFaithful(saveFaithful({ model: m(), original: m(), corrections: 0, notes: [], suggestion: bad }), MODULES);
    expect(r?.suggestion).toBeUndefined();
    expect(r?.model.views.length).toBe(1);
  });
});
