import { describe, it, expect } from 'vitest';
import { placeViews } from '../src/faithful/register';
import { parseFaithful, type FaithfulModel } from '../src/faithful/ir';

function model(raw: unknown): FaithfulModel {
  const r = parseFaithful(raw);
  if (!r.ok) throw new Error(r.issues.join('\n'));
  return r.model;
}

const square = (u0: number, v0: number, u1: number, v1: number) => [{ at: [u0, v0] }, { at: [u1, v0] }, { at: [u1, v1] }, { at: [u0, v1] }];

const plan = {
  id: 'plan',
  type: 'plan',
  elements: [{ id: 'curb', name: 'Curb', material: 'stone', band: { path: [{ at: [0, 0] }, { at: [10, 0] }], width: 0.5, side: 'left' } }],
  annotations: [
    { id: 'cl', kind: 'centerline', path: [{ at: [0, -3] }, { at: [10, -3] }] },
    { id: 'end', kind: 'other', path: [{ at: [9, -10] }, { at: [11, 10] }] },
  ],
};
const section = { id: 'sec', type: 'section', anchor: { ref: 'cl', endCut: 'end' }, elements: [{ id: 'slab', name: 'Slab', material: 'concrete', outline: square(-1, 0, 1, 1) }] };
const elevation = { id: 'elev', type: 'elevation', anchor: { ref: 'curb' }, elements: [{ id: 'curb', name: 'Curb', material: 'stone', outline: square(0, -1, 10, 0.5) }] };

describe('placing views', () => {
  it('a plan first is the origin; a section anchored to a plan line sweeps along it, cut by the named line', () => {
    const { placements, warnings } = placeViews(model({ views: [plan, section] }));
    expect(warnings).toEqual([]);
    expect(placements.get('plan')).toEqual({ kind: 'plan' });
    const p = placements.get('sec');
    expect(p?.kind).toBe('swept');
    if (p?.kind !== 'swept') return;
    expect(p.path.map((v) => v.at)).toEqual([[0, -3], [10, -3]]);
    expect(p.endCut).toEqual([[9, -10], [11, 10]]);
    expect(p.flip).toBe(false);
  });

  it('an elevation anchored to a plan band unfolds along the band path', () => {
    const { placements } = placeViews(model({ views: [plan, elevation] }));
    const p = placements.get('elev');
    expect(p?.kind).toBe('unfolded');
    if (p?.kind === 'unfolded') expect(p.path.map((v) => v.at)).toEqual([[0, 0], [10, 0]]);
  });

  it('a lone section with no anchor stands on its own (extruded)', () => {
    const { placements } = placeViews(model({ views: [{ ...section, anchor: undefined }] }));
    expect(placements.get('sec')).toEqual({ kind: 'standalone' });
  });

  it('a view whose anchor names nothing placed is shown apart and flagged, never guessed', () => {
    const { placements, warnings } = placeViews(model({ views: [plan, { ...section, anchor: { ref: 'nowhere' } }] }));
    expect(placements.get('sec')).toMatchObject({ kind: 'apart' });
    expect(warnings.map((w) => [w.code, w.ids])).toEqual([['viewNotPlaced', ['sec']]]);
    expect(warnings[0]!.message).toContain('nowhere');
  });

  it('a later section or elevation without an anchor is a detail, shown apart beside the model', () => {
    const { placements, warnings } = placeViews(model({ views: [plan, { ...section, anchor: undefined }] }));
    expect(placements.get('sec')).toEqual({ kind: 'detail' });
    expect(warnings).toEqual([]);
  });

  it('a later plan without an anchor is not placed in the model, but shown apart (Q7)', () => {
    const { placements, warnings } = placeViews(model({ views: [plan, { ...plan, id: 'plan2' }] }));
    expect(warnings.map((w) => w.code)).toEqual(['viewNotPlaced']);
    expect(placements.get('plan2')).toMatchObject({ kind: 'apart' });
  });

  it('an elevation with nothing to unfold along is shown apart, and does not stop a later section being the origin', () => {
    const { placements, warnings } = placeViews(model({ views: [{ ...elevation, anchor: undefined }, { ...section, anchor: undefined }] }));
    expect(warnings.map((w) => w.code)).toEqual(['viewNotPlaced']);
    expect(placements.get('elev')).toMatchObject({ kind: 'apart' });
    expect(placements.get('sec')).toEqual({ kind: 'standalone' });
  });

  it('text-only views need no placement', () => {
    const { placements, warnings } = placeViews(model({ views: [plan, { id: 'notes', type: 'notes' }] }));
    expect(warnings).toEqual([]);
    expect(placements.has('notes')).toBe(false);
  });
});

describe('cross-checking shared element ids', () => {
  it('a swept section element must be as wide as the plan band of the same id', () => {
    const sec = { ...section, anchor: { ref: 'curb' }, elements: [{ id: 'curb', name: 'Curb', material: 'stone', outline: square(0, 0, 0.5, 1) }] };
    expect(placeViews(model({ views: [plan, sec] })).warnings).toEqual([]);
    sec.elements[0]!.outline = square(0, 0, 0.75, 1);
    const w = placeViews(model({ views: [plan, sec] })).warnings;
    expect(w.map((x) => [x.code, x.ids])).toEqual([['widthMismatch', ['curb']]]);
  });

  it('an elevation may not show an element longer than its plan band', () => {
    const long = { ...elevation, elements: [{ ...elevation.elements[0]!, outline: square(0, -1, 12, 0.5) }] };
    expect(placeViews(model({ views: [plan, long] })).warnings.map((x) => x.code)).toEqual(['lengthMismatch']);
  });
});

describe('details shown apart', () => {
  it('draws an unanchored later section beside the model, labeled, with all its elements', async () => {
    const { parseFaithful } = await import('../src/faithful/ir');
    const { toSceneSpec } = await import('../src/faithful/convert');
    const sq = (u0: number, v0: number, u1: number, v1: number) => [{ at: [u0, v0] }, { at: [u1, v0] }, { at: [u1, v1] }, { at: [u0, v1] }];
    const r = parseFaithful({
      views: [
        { id: 'main', type: 'section', elements: [{ id: 'deck', name: 'Deck', material: 'concrete', outline: sq(0, 0, 50, 1) }] },
        { id: 'fascia', type: 'section', title: 'FASCIA DETAIL', elements: [{ id: 'deck', name: 'Overhang', material: 'concrete', outline: sq(-5, 0, 0, 1) }] },
      ],
    });
    if (!r.ok) throw new Error(r.issues.join());
    const { scene, warnings } = toSceneSpec(r.model);
    expect(warnings).toEqual([]);
    const over = scene.solids.find((s) => s.name === 'Overhang')!;
    if (over.kind !== 'extrude') throw new Error('extrude');
    expect(Math.min(...over.profile.map((p) => p[0]))).toBe(53); // 3 ft past the deck's far side
    expect(scene.tags.some((t) => t.text === 'FASCIA DETAIL: detail, shown apart (not placed in the model)')).toBe(true);
  });
});

describe('details shown apart: never an invented length', () => {
  const sq = (u0: number, v0: number, u1: number, v1: number) => [{ at: [u0, v0] }, { at: [u1, v0] }, { at: [u1, v1] }, { at: [u0, v1] }];
  async function scene(detail: Record<string, unknown>) {
    const { toSceneSpec, TYPICAL_SLICE_LABEL } = await import('../src/faithful/convert');
    const { scene } = toSceneSpec(
      model({
        views: [
          { id: 'main', type: 'section', length: { value: 30, label: "30'-0\"" }, elements: [{ id: 'deck', name: 'Deck', material: 'concrete', outline: sq(0, 0, 50, 1) }] },
          { id: 'det', type: 'section', title: 'STUD DETAIL', elements: [{ id: 'stud', name: 'Stud', material: 'steel', outline: sq(0, 0, 0.1, 0.5) }], ...detail },
        ],
      }),
    );
    return { scene, TYPICAL_SLICE_LABEL };
  }

  it('labels a detail with no stated length as a typical slice', async () => {
    const { scene: s, TYPICAL_SLICE_LABEL } = await scene({});
    expect(s.tags.filter((t) => t.text === TYPICAL_SLICE_LABEL).length).toBe(1);
  });

  it('does not label a detail whose length is stated', async () => {
    const { scene: s, TYPICAL_SLICE_LABEL } = await scene({ length: { value: 1, label: "1'-0\"" } });
    expect(s.tags.some((t) => t.text === TYPICAL_SLICE_LABEL)).toBe(false);
  });
});

describe('an elevation detail shown apart keeps its orientation (Q6: elevation u, v → X, Y)', () => {
  const sq = (u0: number, v0: number, u1: number, v1: number) => [{ at: [u0, v0] }, { at: [u1, v0] }, { at: [u1, v1] }, { at: [u0, v1] }];
  it('runs along X and up Y as drawn, with a labeled typical depth along Z', async () => {
    const { toSceneSpec, TYPICAL_SLICE_FT, TYPICAL_SLICE_LABEL } = await import('../src/faithful/convert');
    const { scene } = toSceneSpec(
      model({
        views: [
          { id: 'main', type: 'section', length: { value: 30 }, elements: [{ id: 'deck', name: 'Deck', material: 'concrete', outline: sq(0, 0, 50, 1) }] },
          { id: 'el', type: 'elevation', title: 'WALL ELEVATION DETAIL', elements: [{ id: 'wall', name: 'Wall', material: 'concrete', outline: sq(0, 0, 8, 3) }] },
        ],
      }),
    );
    const wall = scene.solids.find((s) => s.name === 'Wall')!;
    if (wall.kind !== 'mesh') throw new Error(`expected a mesh, got ${wall.kind}`);
    const axis = (k: number) => wall.positions.filter((_, i) => i % 3 === k);
    const extent = (k: number) => Math.max(...axis(k)) - Math.min(...axis(k));
    expect(extent(0)).toBeCloseTo(8); // u → X
    expect(extent(1)).toBeCloseTo(3); // v → Y
    expect(extent(2)).toBeCloseTo(TYPICAL_SLICE_FT); // unknown depth → typical slice, labeled
    expect(Math.min(...axis(2))).toBeGreaterThan(50); // beside the model, past its far side
    expect(scene.tags.some((t) => t.text === TYPICAL_SLICE_LABEL)).toBe(true);
    expect(scene.tags.some((t) => t.text === 'WALL ELEVATION DETAIL: detail, shown apart (not placed in the model)')).toBe(true);
  });
});

describe('an elevation gives a lone section its length (Q8 depth 1: no plan needed)', () => {
  const sq = (u0: number, v0: number, u1: number, v1: number) => [{ at: [u0, v0] }, { at: [u1, v0] }, { at: [u1, v1] }, { at: [u0, v1] }];
  // A footing section (2 ft wide, 1 ft deep) and its elevation (12 ft long), both showing the top of footing.
  const sec = {
    id: 'sec',
    type: 'section',
    elements: [{ id: 'ftg', name: 'Footing', material: 'concrete', outline: sq(0, 0, 2, 1) }],
    annotations: [{ id: 'tof', kind: 'edge', label: 'TOP OF FOOTING', path: [{ at: [-1, 1] }, { at: [3, 1] }] }],
  };
  const elev = (outline: unknown) => ({
    id: 'el',
    type: 'elevation',
    anchor: { ref: 'tof', self: 'tof2' },
    elements: [{ id: 'ftg', name: 'Footing', material: 'concrete', outline }],
    annotations: [{ id: 'tof2', kind: 'edge', path: [{ at: [0, 11] }, { at: [12, 11] }] }],
  });

  it('places the elevation along the section, lined up on the shared line', () => {
    const { placements, warnings } = placeViews(model({ views: [sec, elev(sq(0, 10, 12, 11))] }));
    expect(warnings).toEqual([]);
    expect(placements.get('el')).toEqual({ kind: 'alongSection', baseId: 'sec', dv: -10 });
  });

  it('extrudes the shared element as long as the elevation draws it, with no typical-slice label', async () => {
    const { toSceneSpec, TYPICAL_SLICE_LABEL } = await import('../src/faithful/convert');
    const { scene } = toSceneSpec(model({ views: [sec, elev(sq(0, 10, 12, 11))] }));
    const ftg = scene.solids.find((s) => s.name === 'Footing')!;
    if (ftg.kind !== 'extrude') throw new Error('extrude');
    expect([ftg.x0, ftg.x1]).toEqual([0, 12]);
    expect(scene.solids.filter((s) => s.name === 'Footing').length).toBe(1);
    expect(scene.tags.some((t) => t.text === TYPICAL_SLICE_LABEL)).toBe(false);
  });

  it('warns when the two views disagree on the element\'s height', () => {
    const { warnings } = placeViews(model({ views: [sec, elev(sq(0, 9.5, 12, 11))] }));
    expect(warnings.map((w) => w.code)).toEqual(['heightMismatch']);
  });
});

describe('a view that cannot be placed is shown apart and flagged, never dropped (Q7)', () => {
  it('draws every element of an unplaceable section, an elevation and a second plan, each with a flag saying why', async () => {
    const { toSceneSpec } = await import('../src/faithful/convert');
    const { scene, warnings } = toSceneSpec(
      model({
        views: [
          plan,
          { ...section, id: 'lost', title: 'SECTION B-B', anchor: { ref: 'nowhere' } },
          { ...elevation, id: 'lostEl', title: 'ELEVATION C', anchor: { ref: 'nowhere' }, elements: [{ id: 'wall', name: 'Wall', material: 'concrete', outline: square(0, 0, 6, 2) }] },
          { ...plan, id: 'plan2', title: 'PLAN 2', elements: [{ id: 'pad', name: 'Pad', material: 'concrete', outline: square(0, 0, 3, 3) }] },
        ],
      }),
    );
    expect(warnings.map((w) => w.ids[0])).toEqual(['lost', 'lostEl', 'plan2']);
    expect(scene.solids.some((s) => s.name === 'Slab')).toBe(true);
    expect(scene.solids.some((s) => s.name === 'Wall')).toBe(true);
    // a plan shape with no height is outlined flat, as in any plan
    expect(scene.lines!.some((l) => l.ref === 'pad')).toBe(true);
    const flags = scene.tags.filter((t) => t.kind === 'flag').map((t) => t.text);
    for (const t of ['SECTION B-B', 'ELEVATION C', 'PLAN 2']) expect(flags.some((f) => f.includes(t) && f.includes('not placed in the model'))).toBe(true);
    expect(flags.some((f) => f.includes('nowhere'))).toBe(true);
  });
});
