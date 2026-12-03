import { describe, it, expect } from 'vitest';
import st55 from './fixtures/test2-st55.json';
import { evaluateFaithful } from '../src/faithful';
import { filterStage } from '../src/core/phase';
import type { MeshSolid, SceneSpec, Vec3 } from '../src/core/types';

/** Test 2 (ST-55): stone gutter swept along its arc, stone curb with its taper, concrete backing. */
function run() {
  const r = evaluateFaithful(structuredClone(st55));
  if (!r.ok) throw new Error(r.issues.join('\n'));
  return r;
}

const mesh = (scene: SceneSpec, name: string) => {
  const s = scene.solids.find((x): x is MeshSolid => x.kind === 'mesh' && x.name === name);
  if (!s) throw new Error(`no mesh ${name}: ${scene.solids.map((x) => x.name).join(', ')}`);
  return s;
};
const pts = (m: MeshSolid): Vec3[] => Array.from({ length: m.positions.length / 3 }, (_, i) => [m.positions[3 * i]!, m.positions[3 * i + 1]!, m.positions[3 * i + 2]!]);

// plan (u east, v north) sits in the world as X = u, Z = -v, so the plan is not mirrored seen from above
const Cv = -Math.sqrt(11.75 ** 2 - (25 / 12) ** 2);
const A: [number, number] = [-25 / 12 - 46 / 12 - 38 / 12, Cv + 17 / 12 + 32 / 12];

describe('Test 2: ST-55 stone curb and stone gutter', () => {
  it('reads cleanly except the one inconsistency on the sheet: stone A–B is 4\'-1.7" (to the nearest 1/4": 4\'-1.75"), not 4\'-1" (TYP.)', () => {
    const { warnings } = run();
    expect(warnings.map((w) => [w.code, w.ids])).toEqual([['dimMismatch', ['stone-length-ab']]]);
    expect(warnings[0]!.message).toContain(`4'-1.75"`);
  });

  it('models the gutter layers and the curb as solids, and nothing else', () => {
    const { scene } = run();
    expect(scene.solids.map((s) => s.name).sort()).toEqual(['Bedding material', 'Stone curb (Type A)', 'Stone fill (light)']);
  });

  it('sweeps the gutter from the PT along its arc, starting square to the ℄', () => {
    const { scene } = run();
    const start = pts(mesh(scene, 'Stone fill (light)')).filter((p) => Math.abs(p[2]) < 1e-5); // fixture arcs are rounded to 1e-6 ft
    // at the PT the section lies across the radius: x from -14.25 - 3.83 to -14.25 + 3.83
    expect(Math.min(...start.map((p) => p[0]))).toBeCloseTo(-14.25 - 46 / 12, 4);
    expect(Math.max(...start.map((p) => p[0]))).toBeCloseTo(-14.25 + 46 / 12, 4);
    expect(Math.min(...start.map((p) => p[1]))).toBeCloseTo(-2, 4);
  });

  it('cuts the gutter end along the curb line: nothing runs past it, and the outer edge reaches it', () => {
    const { scene } = run();
    for (const name of ['Stone fill (light)', 'Bedding material']) {
      const zs = pts(mesh(scene, name)).map((p) => p[2]);
      expect(Math.max(...zs)).toBeLessThanOrEqual(-Cv + 1e-6);
      expect(Math.max(...zs)).toBeCloseTo(-Cv, 6);
    }
  });

  it('says which gutter parts never meet the curb line and where they stop', () => {
    const { scene } = run();
    expect(scene.tags.some((t) => t.text.startsWith('⚑') && t.text.includes("don't reach"))).toBe(true);
  });

  it('stands the curb 6" above ground, sloping the last stone down to the ground at the gutter', () => {
    const { scene } = run();
    const curb = pts(mesh(scene, 'Stone curb (Type A)'));
    expect(Math.max(...curb.map((p) => p[1]))).toBeCloseTo(0.5, 9);
    const atA = curb.filter((p) => Math.hypot(p[0] - A[0], -p[2] - A[1]) < 1e-6);
    expect(atA.length).toBeGreaterThan(0);
    expect(Math.max(...atA.map((p) => p[1]))).toBeCloseTo(0, 9);
    // the far end of the curb at the barrier, past the break line, holds the typical 6" height
    const atD = curb.filter((p) => Math.abs(p[0] - 58 / 12) < 1e-6);
    expect(Math.max(...atD.map((p) => p[1]))).toBeCloseTo(0.5, 9);
  });

  it('draws the concrete backing flat, flagged, since its height isn\'t on the drawing', () => {
    const { scene } = run();
    expect((scene.lines ?? []).filter((l) => l.kind === 'outline').length).toBe(2);
    expect(scene.tags.filter((t) => t.text.startsWith('⚑') && t.text.includes('Concrete backing')).length).toBe(1);
  });

  it('shows every flag from the drawing in place', () => {
    const { scene } = run();
    const flags = scene.tags.filter((t) => t.kind === 'flag').map((t) => t.text);
    for (const bit of ['beyond the PT', 'Guide rail posts', 'End of barrier', '1\'-0" gap', 'Curb depth below ground']) expect(flags.some((f) => f.includes(bit))).toBe(true);
  });

  it('lays plan lines on the ground and unfolds the elevation along the curb face', () => {
    const { scene } = run();
    const cl = (scene.lines ?? []).find((l) => l.kind === 'centerline')!;
    expect(cl.points.every((p) => p[1] === 0)).toBe(true);
    // elevation joints stand vertically on the curb face, 4'-1" and 8'-2" along it from A
    const joints = (scene.lines ?? []).filter((l) => l.kind === 'constructionJoint' && l.points.some((p) => p[1] > 0.4));
    expect(joints.length).toBe(2);
  });

  it('keeps every dimension: plan, section and elevation', () => {
    const { scene } = run();
    expect(scene.dims.length).toBe(16 + 8 + 3);
    const labels = scene.dims.map((d) => d.label);
    for (const l of [`R 11'-9"`, `3'-2"`, `7'-0"`, `4'-1" (TYP.)`, `5'-0"`, `6" (TYP.) (CURB HEIGHT)`]) expect(labels).toContain(l);
  });

  it('frames the whole layout', () => {
    const { scene } = run();
    expect(scene.bounds.min[0]).toBeLessThanOrEqual(-19);
    expect(scene.bounds.max[0]).toBeGreaterThanOrEqual(58 / 12 - 1e-5);
    expect(scene.bounds.max[2]).toBeGreaterThanOrEqual(-Cv);
  });

  it('shows nothing new in Before but keeps the ground and reference lines', () => {
    const before = filterStage(run().scene, 'before');
    expect(before.solids).toEqual([]);
    expect((before.lines ?? []).some((l) => l.kind === 'centerline')).toBe(true);
  });
});
