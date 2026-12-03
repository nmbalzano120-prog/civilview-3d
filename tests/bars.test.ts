import { describe, it, expect } from 'vitest';
import { parseFaithful, type FaithfulModel } from '../src/faithful/ir';
import { toSceneSpec, TYPICAL_SLICE_FT } from '../src/faithful/convert';
import { checkModel } from '../src/faithful/checks';
import { placeViews } from '../src/faithful/register';
import type { CylinderSolid } from '../src/core/types';

function model(raw: unknown): FaithfulModel {
  const r = parseFaithful(raw);
  if (!r.ok) throw new Error(r.issues.join('\n'));
  return r.model;
}
const sq = (u0: number, v0: number, u1: number, v1: number) => [{ at: [u0, v0] }, { at: [u1, v0] }, { at: [u1, v1] }, { at: [u0, v1] }];
const wall = { id: 'wall', name: 'Backwall', material: 'concrete', outline: sq(0, 0, 1, 6) };
const one = (bars: unknown[], extra: Record<string, unknown> = {}) => model({ views: [{ id: 'sec', type: 'section', elements: [wall], bars, ...extra }] });
const cyl = (m: FaithfulModel) => toSceneSpec(m).scene.solids.filter((s): s is CylinderSolid => s.kind === 'cylinder');

describe('bars (presentation only, build Q10)', () => {
  it('a dot is a bar running through the section: one bar along the whole slice', () => {
    const c = cyl(one([{ id: 'h', mark: '5BAG04', size: 5, points: [[0.3, 2]] }]));
    expect(c.length).toBe(1);
    expect(c[0]!.start).toEqual([0, 2, 0.3]);
    expect(c[0]!.end).toEqual([TYPICAL_SLICE_FT, 2, 0.3]);
    expect(c[0]!.radius).toBeCloseTo(0.625 / 2 / 12, 12);
    expect(c[0]!.material).toBe('steel');
  });

  it('a set of bars seen end-on (rows of dots) is one entry with one label', () => {
    const { scene } = toSceneSpec(one([{ id: 'h', label: 'Existing #6 horizontal bars', size: 6, endOn: true, points: [[0.2, 1], [0.2, 2], [1.4, 1], [1.4, 2]] }]));
    expect(scene.solids.filter((s) => s.kind === 'cylinder').length).toBe(4);
    expect(scene.tags.filter((t) => t.text.startsWith('Existing #6')).length).toBe(1);
    expect(scene.tags.some((t) => t.text.includes('spacing not shown'))).toBe(false);
  });

  it('a bar drawn in the section repeats along the slice at its spacing', () => {
    const c = cyl(one([{ id: 'v', mark: '5BAG01', size: 5, points: [[0.18, 0], [0.18, 6]], spacing: { value: 0.75, label: `0'-9"` } }]));
    expect(c.map((x) => x.start[0])).toEqual([0.375, 1.125, 1.875]);
    expect(c.every((x) => x.start[1] === 0 && x.end[1] === 6)).toBe(true);
  });

  it('a bent bar as drawn (a U) is drawn leg by leg, straight', () => {
    const c = cyl(one([{ id: 'u', mark: '4BAG03', size: 4, points: [[0.11, 5.1], [0.11, 6.1], [0.87, 6.1], [0.87, 5.1]], spacing: { value: 1, label: `1'-0"` } }]));
    expect(c.length).toBe(2 * 3);
  });

  it('without a stated spacing it is drawn once, mid-slice, and flagged', () => {
    const { scene } = toSceneSpec(one([{ id: 'dg', label: 'DRILL AND GROUT VERTICAL BARS', points: [[0.18, 0], [0.18, -1.75]] }]));
    expect(scene.solids.filter((s) => s.kind === 'cylinder').map((s) => (s as CylinderSolid).start[0])).toEqual([1]);
    const flags = scene.tags.filter((t) => t.kind === 'flag').map((t) => t.text);
    expect(flags.some((f) => f.includes('spacing not shown'))).toBe(true);
    expect(flags.some((f) => f.includes('size not shown'))).toBe(true);
  });

  it('labels a bar with its mark, decoded meaning and spacing', () => {
    const { scene } = toSceneSpec(one([{ id: 'v', mark: '5BAG01', decoded: '#5, Begin (South) Abutment, galvanized, seq. 01', size: 5, points: [[0.18, 0], [0.18, 6]], spacing: { value: 0.75, label: `0'-9"` } }]));
    expect(scene.tags.map((t) => t.text)).toContain(`5BAG01 @ 0'-9" — #5, Begin (South) Abutment, galvanized, seq. 01`);
  });

  it('flags a mark it could not decode (no bar list crop)', () => {
    const { scene } = toSceneSpec(one([{ id: 'v', mark: '7BAG02', size: 7, points: [[0.8, 0], [0.8, 6]], spacing: { value: 1, label: `1'-0"` } }]));
    expect(scene.tags.some((t) => t.kind === 'flag' && t.text.includes('7BAG02') && t.text.includes('bar list'))).toBe(true);
  });

  it('puts bars and their labels on the rebar layer', () => {
    const { scene } = toSceneSpec(one([{ id: 'h', mark: '5BAG04', decoded: '#5', size: 5, points: [[0.3, 2]] }]));
    expect(scene.solids.find((s) => s.kind === 'cylinder')!.layer).toBe('rebar');
    expect(scene.tags.find((t) => t.text.startsWith('5BAG04'))!.layer).toBe('rebar');
    expect(scene.solids.find((s) => s.kind === 'extrude')!.layer).toBeUndefined();
  });

  it('a dimension may measure to a bar end (an embedment)', () => {
    const m = one([{ id: 'dg', label: 'DRILL AND GROUT', size: 6, points: [[0.18, 0], [0.18, -1.75]], spacing: { value: 1, label: `1'-0"` } }], {
      dimensions: [{ id: 'emb', axis: 'v', points: [[0.18, 0], [0.18, -1.75]], values: [1.75], labels: [`1'-9" (TYP.)`] }],
    });
    expect(checkModel(m)).toEqual([]);
  });
});

describe('elevation labels', () => {
  it('shows each level as an elevation tag at its point', () => {
    const { scene } = toSceneSpec(one([], { levels: [{ id: 'top', at: [0, 6], label: 'EL. 203.28' }] }));
    const t = scene.tags.find((x) => x.kind === 'elev')!;
    expect(t.text).toBe('EL. 203.28');
    expect(t.at).toEqual([0, 6, 0]);
    expect(t.ref).toBe('top');
  });
});

describe('two sections of the same cut, lined up by a shared line', () => {
  const existing = {
    id: 'ex',
    type: 'section',
    elements: [
      { id: 'stem', name: 'Stem', material: 'concrete', phase: 'existing', outline: sq(-3, -2, 1.667, 0) },
      { id: 'old', name: 'Backwall', material: 'concrete', phase: 'remove', outline: sq(0, 0, 1.667, 6.18) },
    ],
    annotations: [{ id: 'cl-ex', kind: 'centerline', path: [{ at: [-1.333, 0] }, { at: [-1.333, 2] }] }],
  };
  const proposed = {
    id: 'pr',
    type: 'section',
    anchor: { ref: 'cl-ex', self: 'cl-pr' },
    elements: [
      { id: 'stem', name: 'Stem', material: 'concrete', phase: 'existing', outline: sq(-3.667, -2, 1, 0) },
      { id: 'new', name: 'New backwall', material: 'concreteNew', phase: 'new', outline: sq(0, 0, 1, 6.3) },
    ],
    annotations: [{ id: 'cl-pr', kind: 'centerline', path: [{ at: [-2, 0] }, { at: [-2, 3] }] }],
  };

  it('places the later section so its named line lands on the earlier one', () => {
    const { placements, warnings } = placeViews(model({ views: [existing, proposed] }));
    expect(warnings).toEqual([]);
    expect(placements.get('pr')).toEqual({ kind: 'aligned', baseId: 'ex', offset: [0.667, 0] });
  });

  it('draws the shared element once, and the new backwall 8" in from the old face', () => {
    const { scene } = toSceneSpec(model({ views: [existing, proposed] }));
    expect(scene.solids.map((s) => s.name)).toEqual(['Stem', 'Backwall', 'New backwall']);
    const nb = scene.solids[2]!;
    if (nb.kind !== 'extrude') throw new Error('extrude expected');
    expect(Math.min(...nb.profile.map((p) => p[0]))).toBeCloseTo(0.667, 9);
    expect(Math.max(...nb.profile.map((p) => p[0]))).toBeCloseTo(1.667, 9);
  });

  it('cross-checks the shared element: the stem must be as wide in both', () => {
    const p2 = structuredClone(proposed);
    p2.elements[0]!.outline = sq(-3.667, -2, 1.5, 0);
    expect(placeViews(model({ views: [existing, p2] })).warnings.map((w) => [w.code, w.ids])).toEqual([['widthMismatch', ['stem']]]);
  });

  it('labels the typical slice once, not once per section', () => {
    const { scene } = toSceneSpec(model({ views: [existing, proposed] }));
    expect(scene.tags.filter((t) => t.text.startsWith('Typical section')).length).toBe(1);
  });
});
