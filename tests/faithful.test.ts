import { describe, it, expect } from 'vitest';
import gutter from './fixtures/test2-gutter-section.json';
import { parseFaithful, type FaithfulModel, type Element, type View } from '../src/faithful/ir';
import { tessellate } from '../src/faithful/path';
import { checkModel } from '../src/faithful/checks';
import { toSceneSpec, TYPICAL_SLICE_FT, TYPICAL_SLICE_LABEL } from '../src/faithful/convert';
import { filterStage, visibleIn } from '../src/core/phase';
import { evaluateFaithful } from '../src/faithful';
import type { ExtrudeSolid, Vec2 } from '../src/core/types';

const EIGHTH = 1 / 96;

function golden(): FaithfulModel {
  const r = parseFaithful(structuredClone(gutter));
  if (!r.ok) throw new Error(r.issues.join('\n'));
  return r.model;
}

function rectEl(id: string, u0: number, v0: number, u1: number, v1: number, phase: Element['phase'] = 'new'): Element {
  return {
    id,
    name: id,
    material: 'concrete',
    phase,
    outline: [
      { at: [u0, v0], conf: 'labeled' },
      { at: [u1, v0], conf: 'labeled' },
      { at: [u1, v1], conf: 'labeled' },
      { at: [u0, v1], conf: 'labeled' },
    ],
  };
}

function oneView(view: Partial<View>): FaithfulModel {
  return { views: [{ id: 'v', type: 'section', elements: [], annotations: [], dimensions: [], flags: [], callouts: [], references: [], bars: [], levels: [], ...view }] };
}

const polyEl = (id: string, name: string, pts: [number, number][]) => ({ id, name, material: 'concrete', phase: 'new' as const, outline: pts.map((at) => ({ at, conf: 'labeled' as const })) });
const codes = (m: FaithfulModel) => checkModel(m).map((w) => w.code);

describe('faithful model parsing', () => {
  it('accepts the Test 2 gutter section golden model', () => {
    const m = golden();
    expect(m.views[0]!.elements.map((e) => e.id)).toEqual(['stone-fill', 'bedding']);
  });

  it('defaults phase to new and edge confidence to scaled', () => {
    const r = parseFaithful({ views: [{ id: 'v', type: 'section', elements: [{ id: 'a', name: 'A', material: 'concrete', outline: [{ at: [0, 0] }, { at: [1, 0] }, { at: [1, 1] }] }] }] });
    if (!r.ok) throw new Error(r.issues.join());
    const el = r.model.views[0]!.elements[0]!;
    expect(el.phase).toBe('new');
    expect(el.outline!.every((v) => v.conf === 'scaled')).toBe(true);
  });

  it('rejects an outline with fewer than 3 vertices, naming the path', () => {
    const r = parseFaithful({ views: [{ id: 'v', type: 'section', elements: [{ id: 'a', name: 'A', material: 'x', outline: [{ at: [0, 0] }, { at: [1, 0] }] }] }] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues.join()).toMatch(/views\.0\.elements\.0\.outline/);
  });

  it('rejects a dimension string whose values do not match its points', () => {
    const r = parseFaithful({ views: [{ id: 'v', type: 'section', dimensions: [{ id: 'd', axis: 'u', points: [[0, 0], [1, 0]], values: [1, 2], labels: ['1', '2'] }] }] });
    expect(r.ok).toBe(false);
  });
});

describe('arc tessellation', () => {
  const arc = [{ at: [-2.5, 0] as Vec2, arcMid: [0, -1] as Vec2 }, { at: [2.5, 0] as Vec2 }];

  it('stays on the circle through start, mid and end (chord 5, sag 1: r = 3.625)', () => {
    const pts = tessellate(arc, false);
    expect(pts[0]).toEqual([-2.5, 0]);
    expect(pts[pts.length - 1]).toEqual([2.5, 0]);
    for (const [u, v] of pts) expect(Math.hypot(u, v - 2.625)).toBeCloseTo(3.625, 9);
  });

  it('passes exactly through the arc midpoint', () => {
    const pts = tessellate(arc, false);
    expect(pts.some(([u, v]) => Math.abs(u) < 1e-9 && Math.abs(v + 1) < 1e-9)).toBe(true);
  });

  it('keeps chords within 1/32" of the true arc', () => {
    const pts = tessellate(arc, false);
    for (let i = 0; i + 1 < pts.length; i++) {
      const m: Vec2 = [(pts[i]![0] + pts[i + 1]![0]) / 2, (pts[i]![1] + pts[i + 1]![1]) / 2];
      expect(3.625 - Math.hypot(m[0], m[1] - 2.625)).toBeLessThan(1 / 384);
    }
  });

  it('gives the same points when the arc is traversed backwards', () => {
    const fwd = tessellate(arc, false);
    const back = tessellate([{ at: [2.5, 0], arcMid: [0, -1] }, { at: [-2.5, 0] }], false);
    expect(back.length).toBe(fwd.length);
    back.reverse().forEach((p, i) => {
      expect(p[0]).toBeCloseTo(fwd[i]![0], 9);
      expect(p[1]).toBeCloseTo(fwd[i]![1], 9);
    });
  });

  it('closes an outline back to its first vertex through the last edge arc', () => {
    const pts = tessellate(golden().views[0]!.elements[0]!.outline!, true);
    // closing arc of the stone fill passes through (0, -2)
    expect(pts.some(([u, v]) => Math.abs(u) < 1e-9 && Math.abs(v + 2) < 1e-9)).toBe(true);
    expect(pts[pts.length - 1]).not.toEqual(pts[0]);
  });
});

describe('faithful checks', () => {
  it('the golden gutter section passes every check', () => {
    expect(checkModel(golden())).toEqual([]);
  });

  it('flags a self-intersecting outline', () => {
    const bow: Element = { ...rectEl('bow', 0, 0, 1, 1), outline: [{ at: [0, 0] }, { at: [1, 1] }, { at: [1, 0] }, { at: [0, 1] }].map((v) => ({ ...v, at: v.at as Vec2, conf: 'labeled' as const })) };
    expect(codes(oneView({ elements: [bow] }))).toContain('selfIntersect');
  });

  it('flags an outline with no area', () => {
    const flat: Element = { ...rectEl('flat', 0, 0, 1, 1), outline: [{ at: [0, 0], conf: 'labeled' }, { at: [1, 0], conf: 'labeled' }, { at: [2, 0], conf: 'labeled' }] };
    expect(codes(oneView({ elements: [flat] }))).toContain('noArea');
  });

  it('flags a dimension segment that disagrees with its witness points by more than 1/8"', () => {
    const m = golden();
    m.views[0]!.dimensions[0]!.values[2] = 5 + 2 * EIGHTH;
    const w = checkModel(m);
    // the label still says 5'-0", so it disagrees with the value too
    expect(w.map((x) => x.code)).toEqual(['dimMismatch', 'labelMismatch']);
    expect(w[0]!.ids).toEqual(['top-chain']);
    expect(w[0]!.message).toContain(`5'-0"`);
  });

  it('allows a dimension segment within 1/8"', () => {
    const m = golden();
    m.views[0]!.dimensions[0]!.values[2] = 5 + EIGHTH / 2;
    expect(checkModel(m)).toEqual([]);
  });

  it('flags a dimension chain that does not add up to its overall dimension', () => {
    const m = golden();
    m.views[0]!.dimensions[0]!.overall = { value: 9.75, label: `9'-9"` };
    expect(codes(m)).toEqual(['chainSum']);
    m.views[0]!.dimensions[0]!.overall = { value: 9.5, label: `9'-6"` };
    expect(codes(m)).toEqual([]);
  });

  it('flags a dimension witness point that lies on no element or annotation', () => {
    const m = golden();
    m.views[0]!.dimensions[1]!.points[3] = [0, -3];
    m.views[0]!.dimensions[1]!.values[2] = 1;
    m.views[0]!.dimensions[1]!.labels[2] = `1'-0"`;
    expect(codes(m)).toEqual(['dimOffOutline']);
  });

  it('flags two new elements that overlap', () => {
    expect(codes(oneView({ elements: [rectEl('a', 0, 0, 2, 1), rectEl('b', 1, 0, 3, 1)] }))).toEqual(['overlap']);
  });

  it('flags an element drawn entirely inside another of the same stage', () => {
    expect(codes(oneView({ elements: [rectEl('a', 0, 0, 4, 4), rectEl('b', 1, 1, 2, 2)] }))).toEqual(['overlap']);
  });

  it('flags the same outline drawn twice', () => {
    expect(codes(oneView({ elements: [rectEl('a', 0, 0, 1, 1), rectEl('b', 0, 0, 1, 1)] }))).toEqual(['overlap']);
  });

  it('allows elements that only share an edge', () => {
    expect(checkModel(oneView({ elements: [rectEl('a', 0, 0, 1, 1), rectEl('b', 1, 0, 2, 1)] }))).toEqual([]);
  });

  it('allows a new element in the space of one being removed (Before and After are checked separately)', () => {
    expect(checkModel(oneView({ elements: [rectEl('old', 0, 0, 2, 2, 'remove'), rectEl('new', 0, 0, 2, 2, 'new')] }))).toEqual([]);
  });

  it('ignores a sliver thinner than the tolerance where one element sits on another (a real ST-32 reply)', () => {
    const deck = polyEl('deck', 'Deck', [[0, -0.658], [32.906, 0], [32.906, -0.792], [0, -1.45]]);
    const barrier = polyEl('bar', 'Barrier', [[0, -0.658], [1.47, -0.629], [0.8, 4.07], [0, 4.07]]);
    expect(codes(oneView({ elements: [deck, barrier] }))).toEqual([]);
  });

  it('still flags a crossing that goes deeper than the tolerance', () => {
    const deck = polyEl('deck', 'Deck', [[0, -0.658], [32.906, 0], [32.906, -0.792], [0, -1.45]]);
    const barrier = polyEl('bar', 'Barrier', [[0, -0.658], [1.47, -0.7], [0.8, 4.07], [0, 4.07]]);
    expect(codes(oneView({ elements: [deck, barrier] }))).toEqual(['overlap']);
  });

  it('flags existing-to-remain overlapping existing-to-remove (both are in Before)', () => {
    expect(codes(oneView({ elements: [rectEl('stem', 0, 0, 2, 2, 'existing'), rectEl('cut', 1, 1, 3, 3, 'remove')] }))).toEqual(['overlap']);
  });

  it('flags temporary overlapping new (both are in After)', () => {
    expect(codes(oneView({ elements: [rectEl('form', 0, 0, 2, 2, 'temporary'), rectEl('wall', 1, 0, 3, 2, 'new')] }))).toEqual(['overlap']);
  });
});

describe('faithful model to SceneSpec', () => {
  const extrudes = (m: FaithfulModel) => toSceneSpec(m).scene.solids.filter((s): s is ExtrudeSolid => s.kind === 'extrude');

  it('extrudes each section element along +X as a typical 2\'-0" slice when no length is stated', () => {
    const s = extrudes(golden());
    expect(s.map((x) => x.name)).toEqual(['Stone fill (light)', 'Bedding material']);
    for (const x of s) {
      expect(x.x0).toBe(0);
      expect(x.x1).toBe(TYPICAL_SLICE_FT);
      expect(x.phase).toBe('new');
    }
    expect(TYPICAL_SLICE_FT).toBe(2);
  });

  it('labels the typical slice so no length is invented silently', () => {
    expect(toSceneSpec(golden()).scene.tags.map((t) => t.text)).toContain(TYPICAL_SLICE_LABEL);
    expect(TYPICAL_SLICE_LABEL).toBe('Typical section, length not shown on drawing');
  });

  it('uses the stated length when the drawing gives one, with no typical-slice label', () => {
    const m = golden();
    m.views[0]!.length = { value: 10, label: `10'-0"` };
    const r = toSceneSpec(m);
    expect(extrudes(m).every((x) => x.x1 === 10)).toBe(true);
    expect(r.scene.tags.map((t) => t.text)).not.toContain(TYPICAL_SLICE_LABEL);
  });

  it('maps known material keys and never substitutes a nearest material', () => {
    const m = golden();
    m.views[0]!.elements[1]!.material = 'granite blocks';
    const s = extrudes(m);
    expect(s[0]!.material).toBe('stoneFill');
    expect(s[1]!.material).toBe('generic');
    expect(toSceneSpec(m).scene.tags.some((t) => t.text.includes('granite blocks'))).toBe(true);
  });

  it('keeps the section profile in (u, v) = (Z, Y)', () => {
    const p = extrudes(golden())[1]!.profile;
    const vs = p.map(([, v]) => v);
    const us = p.map(([u]) => u);
    expect(Math.min(...vs)).toBeCloseTo(-2.75, 9);
    expect(Math.min(...us)).toBeCloseTo(-4.75, 9);
    expect(Math.max(...us)).toBeCloseTo(4.75, 9);
  });

  it('turns every dimension segment into a labeled dimension on the near face', () => {
    const dims = toSceneSpec(golden()).scene.dims;
    expect(dims.map((d) => d.label)).toEqual([`11"`, `1'-4"`, `5'-0"`, `1'-4"`, `11"`, `1'-0"`, `1'-0" (MIN.)`, `9" (MIN.)`]);
    const five = dims[2]!;
    expect(five.a).toEqual([0, 0, -2.5]);
    expect(five.b).toEqual([0, 0, 2.5]);
    expect(five.offset).toEqual([0, 1.6, 0]);
    const nine = dims[7]!;
    expect(nine.a).toEqual([0, -2, 0]);
    expect(nine.b).toEqual([0, -2.75, 0]);
    expect(nine.offset).toEqual([0, 0, 6]);
  });

  it('labels each element with its name and note', () => {
    const texts = toSceneSpec(golden()).scene.tags.map((t) => t.text);
    expect(texts).toContain('Stone fill (light) — ITEM 620.03');
    expect(texts).toContain('Bedding material — ITEM 620.0801');
  });

  it('places each element label inside its own outline', () => {
    const m = golden();
    const tags = toSceneSpec(m).scene.tags;
    const fill = tags.find((t) => t.text.startsWith('Stone fill'))!;
    // inside the stone fill crescent: below the gutter surface arc, above the bedding arc, at the near face
    const [x, v, u] = fill.at;
    expect(x).toBe(0);
    // bedding-top arc: chord 7'-8", sag 2'-0" -> r = (c²/4 + s²) / 2s, centre at v = r - 2
    const r = ((46 / 12) ** 2 + 4) / 4;
    const bottom = r - 2 - Math.sqrt(r ** 2 - u ** 2);
    const top = Math.abs(u) < 2.5 ? 2.625 - Math.sqrt(3.625 ** 2 - u ** 2) : 0;
    expect(v).toBeGreaterThan(bottom);
    expect(v).toBeLessThan(top);
  });

  it('draws annotations on the near and far faces, labeled at the near end', () => {
    const r = toSceneSpec(golden());
    const ground = (r.scene.lines ?? []).filter((l) => l.kind === 'groundLine');
    expect(ground.map((l) => l.points)).toContainEqual([[0, 0, -6], [0, 0, 6]]);
    expect(ground.map((l) => l.points)).toContainEqual([[2, 0, -6], [2, 0, 6]]);
    expect(r.scene.tags.map((t) => t.text)).toContain('Ground line');
  });

  it('carries an annotation along the length where it meets an element (gutter ℄ at the invert)', () => {
    const cl = (toSceneSpec(golden()).scene.lines ?? []).filter((l) => l.kind === 'centerline');
    expect(cl.map((l) => l.points)).toContainEqual([[0, -1, 0], [2, -1, 0]]);
    // the top of the ℄ is in the air: not carried along
    expect(cl.map((l) => l.points)).not.toContainEqual([[0, 1.25, 0], [2, 1.25, 0]]);
  });

  it('frames the section: bounds cover every element and the camera looks down +X', () => {
    const { scene } = toSceneSpec(golden());
    expect(scene.sectionAxis).toBe('x');
    expect(scene.bounds.min[1]).toBeLessThanOrEqual(-2.75);
    expect(scene.bounds.min[2]).toBeLessThanOrEqual(-4.75);
    expect(scene.bounds.max[0]).toBeGreaterThanOrEqual(2);
  });

  it('reports views it cannot place yet instead of guessing', () => {
    const m = golden();
    m.views.push({ id: 'layout', type: 'elevation', anchor: { ref: 'nowhere', flip: false }, elements: [], annotations: [], dimensions: [], flags: [], callouts: [], references: [], bars: [], levels: [] });
    const r = toSceneSpec(m);
    expect(r.warnings.map((w) => w.code)).toEqual(['viewNotPlaced']);
    expect(r.warnings[0]!.ids).toEqual(['layout']);
  });
});

describe('before / after stages', () => {
  it('Both shows every phase', () => {
    for (const p of ['existing', 'remove', 'new', 'temporary'] as const) expect(visibleIn(p, 'both')).toBe(true);
  });

  it('Before shows existing and remove only', () => {
    expect((['existing', 'remove', 'new', 'temporary'] as const).filter((p) => visibleIn(p, 'before'))).toEqual(['existing', 'remove']);
  });

  it('After shows existing, new and temporary', () => {
    expect((['existing', 'remove', 'new', 'temporary'] as const).filter((p) => visibleIn(p, 'after'))).toEqual(['existing', 'new', 'temporary']);
  });

  it('filters solids and phased lines, treating a solid without a phase as new', () => {
    const m = oneView({
      elements: [rectEl('stem', 0, 0, 1, 1, 'existing'), rectEl('cut', 1, 0, 2, 1, 'remove'), rectEl('wall', 2, 0, 3, 1, 'new')],
      annotations: [{ id: 'saw', kind: 'sawCut', phase: 'remove', path: [{ at: [1, 0], conf: 'labeled' }, { at: [1, 1], conf: 'labeled' }] }],
    });
    const { scene } = toSceneSpec(m);
    scene.solids.push({ kind: 'box', center: [0, 0, 0], size: [1, 1, 1], material: 'concrete' });
    const before = filterStage(scene, 'before');
    expect(before.solids.map((s) => s.name)).toEqual(['stem', 'cut']);
    expect((before.lines ?? []).every((l) => l.kind === 'sawCut')).toBe(true);
    expect(before.lines!.length).toBeGreaterThan(0);
    const after = filterStage(scene, 'after');
    expect(after.solids.map((s) => s.name ?? s.kind)).toEqual(['stem', 'wall', 'box']);
    expect(after.lines ?? []).toEqual([]);
    expect(filterStage(scene, 'both')).toBe(scene);
  });
});

describe('evaluateFaithful', () => {
  it('parses, converts and checks in one step', () => {
    const r = evaluateFaithful(structuredClone(gutter));
    if (!r.ok) throw new Error(r.issues.join());
    expect(r.scene.solids.length).toBe(2);
    expect(r.warnings).toEqual([]);
  });

  it('returns parse issues instead of a scene for an invalid model', () => {
    const r = evaluateFaithful({ views: [] });
    expect(r.ok).toBe(false);
  });

  it('collects converter and check warnings together', () => {
    const raw = structuredClone(gutter) as { views: unknown[] };
    raw.views.push({ id: 'layout', type: 'plan' });
    (raw.views[0] as { dimensions: { values: number[] }[] }).dimensions[0]!.values[2] = 5.5;
    const r = evaluateFaithful(raw);
    if (!r.ok) throw new Error(r.issues.join());
    // the added plan is empty, and the changed value no longer matches its label
    expect(r.warnings.map((w) => w.code).sort()).toEqual(['dimMismatch', 'emptyView', 'labelMismatch', 'viewNotPlaced']);
  });
});

describe('stages hide everything that belongs to a hidden element', () => {
  const rehab = () =>
    toSceneSpec(
      oneView({
        elements: [rectEl('stem', 0, 0, 1, 1, 'existing'), rectEl('cut', 0, 1, 1, 2, 'remove'), rectEl('wall', 0, 1, 1, 3, 'new')],
        annotations: [{ id: 'ground', kind: 'groundLine', label: 'Ground line', path: [{ at: [-2, 0], conf: 'labeled' }, { at: [3, 0], conf: 'labeled' }] }],
        dimensions: [
          { id: 'wall-h', axis: 'v', points: [[1, 1], [1, 3]], values: [2], labels: [`2'-0"`], conf: 'labeled' },
          { id: 'stem-h', axis: 'v', points: [[0, 0], [0, 1]], values: [1], labels: [`1'-0"`], conf: 'labeled' },
        ],
      }),
    ).scene;

  it('hides an element label with its element', () => {
    const tags = (st: 'before' | 'after') => filterStage(rehab(), st).tags.map((t) => t.text);
    expect(tags('before')).toEqual(expect.arrayContaining(['stem', 'cut']));
    expect(tags('before')).not.toContain('wall');
    expect(tags('after')).not.toContain('cut');
  });

  it('shows a dimension while any element it measures is visible', () => {
    const labels = (st: 'before' | 'after') => filterStage(rehab(), st).dims.map((d) => d.label);
    // the 2'-0" runs from the top of the stem (existing, also the bottom of the cut) to the top of the new wall
    expect(labels('after')).toEqual([`2'-0"`, `1'-0"`]);
    expect(labels('before')).toEqual([`2'-0"`, `1'-0"`]);
  });

  it('hides a dimension that measures only hidden elements', () => {
    const s = toSceneSpec(
      oneView({
        elements: [rectEl('cut', 0, 0, 1, 1, 'remove'), rectEl('wall', 5, 0, 6, 2, 'new')],
        dimensions: [{ id: 'wall-h', axis: 'v', points: [[6, 0], [6, 2]], values: [2], labels: [`2'-0"`], conf: 'labeled' }],
      }),
    ).scene;
    expect(filterStage(s, 'before').dims).toEqual([]);
    expect(filterStage(s, 'after').dims.map((d) => d.label)).toEqual([`2'-0"`]);
  });

  it('keeps reference lines with no phase (ground line, ℄) and their labels in every stage', () => {
    for (const st of ['before', 'after'] as const) {
      const s = filterStage(rehab(), st);
      expect((s.lines ?? []).some((l) => l.kind === 'groundLine')).toBe(true);
      expect(s.tags.map((t) => t.text)).toContain('Ground line');
    }
  });
});

describe('a dimension follows the elements it measures', () => {
  it('hides the gutter dimensions in Before, though they touch the ground line', () => {
    const { scene } = toSceneSpec(golden());
    expect(filterStage(scene, 'before').dims).toEqual([]);
    expect(filterStage(scene, 'after').dims.length).toBe(8);
  });

  it('always shows a dimension that measures only reference lines', () => {
    const { scene } = toSceneSpec(
      oneView({
        elements: [rectEl('wall', 5, 0, 6, 2, 'new')],
        annotations: [{ id: 'cl', kind: 'centerline', path: [{ at: [0, -1], conf: 'labeled' }, { at: [0, 3], conf: 'labeled' }] }],
        dimensions: [{ id: 'to-cl', axis: 'u', points: [[0, 0], [0, 0]], values: [0], labels: ['0"'], conf: 'labeled' }],
      }),
    );
    expect(filterStage(scene, 'before').dims.map((d) => d.label)).toEqual(['0"']);
  });
});

describe('plan checks', () => {
  const band = (id: string, path: [number, number][], width: number, side: 'left' | 'right'): Element => ({
    id,
    name: id,
    material: 'stone',
    phase: 'new',
    band: { path: path.map((at) => ({ at, conf: 'labeled' as const })), width, side, offset: 0 },
  });

  it('checks an aligned dimension point to point', () => {
    const m = oneView({ type: 'plan', elements: [band('curb', [[0, 0], [3, 4]], 0.5, 'left')] });
    m.views[0]!.dimensions = [{ id: 'len', axis: 'aligned', points: [[0, 0], [3, 4]], values: [5], labels: [`5'-0"`], conf: 'labeled' }];
    expect(checkModel(m)).toEqual([]);
    m.views[0]!.dimensions[0]!.values = [4.9];
    expect(codes(m)).toEqual(['dimMismatch', 'labelMismatch']);
  });

  it('checks a radius from its centre, which need not lie on anything', () => {
    const arc = { id: 'edge', kind: 'edge' as const, path: [{ at: [-10, 0] as Vec2, arcMid: [0, 10] as Vec2, conf: 'labeled' as const }, { at: [10, 0] as Vec2, conf: 'labeled' as const }] };
    const m = oneView({ type: 'plan', annotations: [arc] });
    m.views[0]!.dimensions = [{ id: 'r', axis: 'radius', points: [[0, 0], [0, 10]], values: [10], labels: [`R 10'-0"`], conf: 'labeled' }];
    expect(checkModel(m)).toEqual([]);
    m.views[0]!.dimensions[0]!.values = [10.5];
    expect(codes(m)).toEqual(['dimMismatch', 'labelMismatch']);
  });

  it('finds witness points on a band edge', () => {
    const m = oneView({ type: 'plan', elements: [band('curb', [[0, 0], [10, 0]], 5 / 12, 'left')] });
    m.views[0]!.dimensions = [{ id: 'w', axis: 'v', points: [[2, 0], [2, 5 / 12]], values: [5 / 12], labels: ['5"'], conf: 'labeled' }];
    expect(checkModel(m)).toEqual([]);
  });

  it('does not report overlap in plan, where elements sit at different heights', () => {
    const m = oneView({ type: 'plan', elements: [rectEl('a', 0, 0, 2, 1), rectEl('b', 1, 0, 3, 1)] });
    expect(checkModel(m)).toEqual([]);
  });

  it('does not report overlap in an elevation, a projection where a pedestal stands in front of the backwall (ST-21)', () => {
    const m = oneView({ type: 'elevation', elements: [rectEl('bw', 0, 0, 10, 6), rectEl('ped', 2, 0, 4, 0.5)] });
    expect(checkModel(m)).toEqual([]);
  });

  it('rejects an element with both an outline and a band', () => {
    const r = parseFaithful({ views: [{ id: 'v', type: 'plan', elements: [{ ...rectEl('a', 0, 0, 1, 1), band: { path: [{ at: [0, 0] }, { at: [1, 0] }], width: 1, side: 'left' } }] }] });
    expect(r.ok).toBe(false);
  });
});
