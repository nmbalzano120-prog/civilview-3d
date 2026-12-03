import { describe, it, expect } from 'vitest';
import { evaluateFaithful } from '../src/faithful';
import { buildChecklist } from '../src/faithful/checklist';
import { filterStage } from '../src/core/phase';
import type { MeshSolid, SceneSpec } from '../src/core/types';

/**
 * The generalization set (fixtures/2-generalization-set.pdf): one hand-read detail per sheet, generated
 * by tests/fixtures/gen_generalization.py. Tuning for the two acceptance tests must not break these.
 */
const MODELS = import.meta.glob<{ default: unknown }>('./fixtures/generalization/*.json', { eager: true });
const FILES = Object.keys(MODELS).map((k) => k.split('/').pop()!);

function run(name: string) {
  const r = evaluateFaithful(structuredClone(MODELS[`./fixtures/generalization/${name}.json`]!.default));
  if (!r.ok) throw new Error(r.issues.join('\n'));
  return r;
}
const names = (s: SceneSpec) => s.solids.filter((x) => x.kind !== 'cylinder').map((x) => x.name);
const flags = (s: SceneSpec) => s.tags.filter((t) => t.kind === 'flag').map((t) => t.text);
const mesh = (s: SceneSpec, name: string) => s.solids.find((x): x is MeshSolid => x.kind === 'mesh' && x.name === name)!;
const ys = (m: MeshSolid) => m.positions.filter((_, i) => i % 3 === 1);

describe('generalization set: every sheet reads cleanly', () => {
  it('has all ten sheets', () => expect(FILES.length).toBe(10));

  // What the checks report about the sheets themselves (not reconciled: the drawing is the authority).
  const SHEET_FINDINGS: Record<string, string[]> = { 'st48-approach-slab.json': ['chainSum'] };

  for (const f of FILES)
    it(`${f}: every check passes, every callout links to what it became`, () => {
      const r = run(f.replace('.json', ''));
      expect(r.warnings.map((w) => w.code)).toEqual(SHEET_FINDINGS[f] ?? []);
      expect(buildChecklist(r.model).problems).toEqual([]);
      expect(r.scene.solids.length).toBeGreaterThan(0);
    });
});

describe('what each sheet exercises', () => {
  it('ST-27 surface repair: Before is sound + unsound concrete with the saw cuts, After is sound + Class D', () => {
    const { scene } = run('st27-surface-repair');
    expect(names(filterStage(scene, 'before'))).toEqual(['Sound concrete', 'Unsound concrete']);
    expect(names(filterStage(scene, 'after'))).toEqual(['Sound concrete', "Class 'D' structural concrete"]);
    expect((filterStage(scene, 'after').lines ?? []).some((l) => l.kind === 'sawCut')).toBe(false);
    expect(flags(scene).some((f) => f.includes('NOT TO SCALE'))).toBe(true);
  });

  it('ST-21 abutment: skewed backwall ends, both stages, and a crowned top that follows the elevation', () => {
    const { scene } = run('st21-abutment-stages');
    const bw3 = mesh(scene, 'Proposed backwall (Stage 3)');
    expect(Math.max(...ys(bw3))).toBeCloseTo(201.61 - 194.45, 6); // the S.B. crown
    expect(Math.min(...ys(bw3).filter((y) => y > 1))).toBeCloseTo(200.8 - 194.45, 6); // at the construction joint
    const xs = bw3.positions.filter((_, i) => i % 3 === 0);
    expect(Math.min(...xs)).toBeLessThan(-47.55 - 0.5); // the back face runs on past the front at the skew
    expect(scene.lines?.some((l) => l.kind === 'limit')).toBe(true);
    expect(scene.lines?.some((l) => l.kind === 'waterstop')).toBe(true);
    expect(scene.tags.filter((t) => t.kind === 'elev').length).toBe(6);
  });

  it('ST-21: pedestals stand in front of the backwall in the elevation without being reported as overlapping', () => {
    const { scene } = run('st21-abutment-stages');
    expect(Math.max(...ys(mesh(scene, 'Proposed pedestal G8')))).toBeCloseTo(0.42, 6);
  });

  it('ST-24 pedestal: the plan shape is raised to the height drawn, and H is flagged to the table', () => {
    const { scene } = run('st24-pedestal');
    expect(Math.max(...ys(mesh(scene, 'Proposed pedestal')))).toBe(1);
    expect(flags(scene).some((f) => f.includes('abutment pedestal elevation table'))).toBe(true);
    expect(scene.solids.filter((s) => s.kind === 'cylinder').map((s) => s.name)).toEqual(['5BAG07', '6BAG06']);
    expect(flags(scene).some((f) => f.includes('5BAG07: not decoded'))).toBe(true);
  });

  it('ST-25 skewed G1 pedestal: a five-sided plan from its aligned dimensions, raised whole', () => {
    const { scene, model } = run('st25-pedestal-skewed');
    expect(model.views[0]!.elements[0]!.outline!.length).toBe(5);
    expect(ys(mesh(scene, 'Proposed pedestal G1')).every((y) => y === 0 || y === 1)).toBe(true);
  });

  it('ST-23 pier pedestal: the pier cap drawn only in the elevation is outlined and flagged, never dropped', () => {
    const { scene } = run('st23-pier-pedestal');
    expect(scene.lines?.some((l) => l.kind === 'outline' && l.ref === 'pier-cap')).toBe(true);
    expect(flags(scene).some((f) => f.startsWith('⚑ Pier cap is drawn only in the elevation'))).toBe(true);
    expect(scene.lines?.some((l) => l.ref === 'skew')).toBe(true);
  });

  it('ST-50 joint: steel edge beams and a seal of a material the library lacks, kept as written', () => {
    const { scene } = run('st50-joint');
    expect(scene.solids.find((s) => s.name === 'Strip seal')!.material).toBe('generic');
    expect(scene.tags.some((t) => t.text === 'Strip seal (neoprene seal)')).toBe(true);
    expect(scene.solids.filter((s) => s.material === 'steel' && s.kind !== 'cylinder').length).toBe(2);
    expect(scene.dims.map((d) => d.label)).toContain('*10½" ASSUMED');
  });

  it('ST-51 barrier: a permanent barrier stays a barrier (new concrete), not an MPT device', () => {
    const { scene } = run('st51-barrier');
    expect(scene.solids.map((s) => [s.name, s.phase, s.material])).toEqual([['Concrete barrier', 'new', 'concreteNew']]);
  });

  it('ST-48 approach slab: the sleeper section is swept along the skewed joint and cut at the slab edge; the slab without a thickness is drawn flat', () => {
    const { scene } = run('st48-approach-slab');
    const sl = mesh(scene, 'Sleeper slab');
    const zs = sl.positions.filter((_, i) => i % 3 === 2);
    expect(Math.min(...zs)).toBeCloseTo(-(20 + 10 / 12 + 32 + 3.75 / 12), 6); // world Z = -v: reaches the far slab edge
    expect(flags(scene).some((f) => f.includes('Concrete approach slab: height not shown'))).toBe(true);
  });

  it('ST-48: the width chain (20\'-10" + 32\'-3¾") is ½" more than the overall 53\'-1¼", and the checks say so', () => {
    const w = run('st48-approach-slab').warnings[0]!;
    expect(w.ids).toEqual(['w']);
  });

  it('ST-57 tie-down: the angle, plate and anchors are temporary and show only After', () => {
    const { scene } = run('st57-tie-down');
    expect(names(filterStage(scene, 'before'))).toEqual(['Existing bridge seat']);
    expect(filterStage(scene, 'after').solids.filter((s) => s.phase === 'temporary').length).toBe(3);
  });

  it('ST-32 transverse section: seven existing girders at 8\'-6" under a new crowned deck', () => {
    const { scene } = run('st32-transverse');
    expect(scene.solids.filter((s) => s.name?.startsWith('Existing girder')).length).toBe(7);
    expect(names(filterStage(scene, 'before')).every((n) => n?.startsWith('Existing girder'))).toBe(true);
    expect(scene.dims.filter((d) => d.label === `8'-6"`).length).toBe(6);
  });
});
