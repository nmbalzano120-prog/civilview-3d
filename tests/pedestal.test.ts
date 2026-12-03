import { describe, it, expect } from 'vitest';
import { parseFaithful, type FaithfulModel } from '../src/faithful/ir';
import { toSceneSpec } from '../src/faithful/convert';
import { placeViews } from '../src/faithful/register';
import type { MeshSolid } from '../src/core/types';

function model(raw: unknown): FaithfulModel {
  const r = parseFaithful(raw);
  if (!r.ok) throw new Error(r.issues.join('\n'));
  return r.model;
}
const sq = (u0: number, v0: number, u1: number, v1: number) => [{ at: [u0, v0] }, { at: [u1, v0] }, { at: [u1, v1] }, { at: [u0, v1] }];
const heights = (s: MeshSolid) => s.positions.filter((_, i) => i % 3 === 1);

/** A plan shape (a pedestal) whose height is drawn in an elevation: ST-23/24 pedestal details. */
const raw = (elevOutline: unknown, extra: Record<string, unknown> = {}) => ({
  views: [
    {
      id: 'plan',
      type: 'plan',
      elements: [{ id: 'ped', name: 'Proposed pedestal', material: 'concreteNew', phase: 'new', outline: sq(0, 0, 4.083, 4.083) }],
      annotations: [{ id: 'face', kind: 'edge', path: [{ at: [-1, -0.5] }, { at: [6, -0.5] }] }],
    },
    { id: 'elev', type: 'elevation', anchor: { ref: 'face' }, elements: [{ id: 'ped', name: 'Proposed pedestal', material: 'concreteNew', phase: 'new', outline: elevOutline, ...extra }] },
  ],
});

describe('a plan shape gets its height from its elevation', () => {
  it('raises the pedestal outline between the bottom and top drawn in the elevation', () => {
    const { scene } = toSceneSpec(model(raw(sq(1, 0, 5.083, 1.5))));
    const ped = scene.solids.find((s): s is MeshSolid => s.kind === 'mesh' && s.name === 'Proposed pedestal')!;
    expect(Math.min(...heights(ped))).toBe(0);
    expect(Math.max(...heights(ped))).toBe(1.5);
    expect(scene.tags.some((t) => t.text.includes('drawn flat'))).toBe(false);
    expect(placeViews(model(raw(sq(1, 0, 5.083, 1.5)))).warnings).toEqual([]);
  });

  it('follows a top that slopes in the elevation', () => {
    const sloped = [{ at: [1, 0] }, { at: [5.083, 0] }, { at: [5.083, 1.6] }, { at: [1, 1.4] }];
    const { scene } = toSceneSpec(model(raw(sloped)));
    const ped = scene.solids.find((s): s is MeshSolid => s.kind === 'mesh')!;
    expect(Math.max(...heights(ped))).toBeCloseTo(1.6, 9);
    expect(heights(ped).filter((h) => Math.abs(h - 1.4) < 1e-9).length).toBeGreaterThan(0);
    expect(scene.tags.some((t) => t.kind === 'flag')).toBe(false);
  });

  it('flags a plan shape longer than its elevation, carrying the end heights on', () => {
    expect(placeViews(model(raw(sq(1, 0, 3, 1.5)))).warnings.map((w) => w.code)).toEqual(['lengthMismatch']);
    const { scene } = toSceneSpec(model(raw(sq(1, 0, 3, 1.5))));
    expect(scene.tags.some((t) => t.kind === 'flag' && t.text.includes("doesn't cover its whole length"))).toBe(true);
  });

  it('still draws a plan shape with no elevation flat, and says so', () => {
    const m = raw(sq(1, 0, 5.083, 1.5));
    m.views[1]!.elements[0]!.id = 'other';
    const { scene } = toSceneSpec(model(m));
    expect(scene.tags.some((t) => t.text.includes('Proposed pedestal: height not shown'))).toBe(true);
  });
});

describe('an element drawn only in an elevation', () => {
  it('is outlined on the elevation plane and flagged, never dropped', () => {
    const m = raw(sq(1, 0, 5.083, 1.5));
    m.views[1]!.elements[0]!.id = 'other';
    const { scene } = toSceneSpec(model(m));
    expect(scene.lines?.some((l) => l.kind === 'outline' && l.ref === 'other')).toBe(true);
    expect(scene.tags.some((t) => t.kind === 'flag' && t.text.includes('only in the elevation'))).toBe(true);
  });
});
