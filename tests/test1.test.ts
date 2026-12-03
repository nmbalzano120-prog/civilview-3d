import { describe, it, expect } from 'vitest';
import st26 from './fixtures/test1-st26.json';
import { evaluateFaithful } from '../src/faithful';
import { buildChecklist } from '../src/faithful/checklist';
import { filterStage } from '../src/core/phase';
import type { ExtrudeSolid } from '../src/core/types';

/** Test 1 (ST-26): existing and proposed backwall sections, bars decoded from ST-61, references to the rest. */
function run() {
  const r = evaluateFaithful(structuredClone(st26));
  if (!r.ok) throw new Error(r.issues.join('\n'));
  return r;
}
const names = (s: { solids: { name?: string; kind: string }[] }) => s.solids.filter((x) => x.kind !== 'cylinder').map((x) => x.name);

describe('Test 1: ST-26 proposed backwall sections', () => {
  it('reads cleanly: every check passes and every callout links to what it became', () => {
    const r = run();
    expect(r.warnings).toEqual([]);
    expect(buildChecklist(r.model).problems).toEqual([]);
  });

  it('accounts for every callout on the crops: modeled, labeled or flagged, nothing "not modeled"', () => {
    const c = buildChecklist(run().model).counts;
    expect(c.modeled + c.labeled + c.flagged).toBe(44);
    expect(c.flagged).toBe(7);
  });

  it('models each region once: the stem drawn in both sections is one element', () => {
    expect(names(run().scene)).toEqual(['Existing abutment stem', 'Existing backwall', 'Replaced abutment backwall', 'New pedestal', 'Concrete deck slab', 'New approach slab']);
  });

  it('lines the two sections up on the bearing centerline: the new 1\'-0" backwall shares the old rear face', () => {
    const solids = run().scene.solids.filter((s): s is ExtrudeSolid => s.kind === 'extrude');
    const us = (n: string) => solids.find((s) => s.name === n)!.profile.map((p) => p[0]);
    expect(Math.max(...us('Replaced abutment backwall'))).toBeCloseTo(Math.max(...us('Existing backwall')), 6);
    expect(Math.min(...us('Replaced abutment backwall'))).toBeCloseTo(8 / 12, 3);
  });

  it('Before shows the existing stem and the backwall to be removed, with its bars and saw cut', () => {
    const before = filterStage(run().scene, 'before');
    expect(names(before)).toEqual(['Existing abutment stem', 'Existing backwall', 'Concrete deck slab']);
    expect(before.solids.find((s) => s.name === 'Existing backwall')!.phase).toBe('remove');
    expect((before.lines ?? []).some((l) => l.kind === 'sawCut')).toBe(true);
    expect(before.solids.some((s) => s.kind === 'cylinder' && s.name === 'Existing #6 horizontal bars')).toBe(true);
    expect(before.solids.some((s) => s.name === '5BAG01')).toBe(false);
  });

  it('After shows the new backwall, pedestal and approach slab on the stem, with new and drill-and-grout bars', () => {
    const after = filterStage(run().scene, 'after');
    expect(names(after)).toEqual(['Existing abutment stem', 'Replaced abutment backwall', 'New pedestal', 'Concrete deck slab', 'New approach slab']);
    const bars = new Set(after.solids.filter((s) => s.kind === 'cylinder').map((s) => s.name));
    for (const b of ['4BAG03', '5BAG01', '5BAG04', '7BAG02', 'Drill and grout vertical bars (ITEM 586.0201)', 'Existing #6 vertical bars, left in the stem']) expect(bars).toContain(b);
    expect(bars).not.toContain('Existing #6 horizontal bars');
  });

  it('labels bars with their decoded marks, for presentation only', () => {
    const tags = run().scene.tags.map((t) => t.text);
    expect(tags).toContain(`5BAG01 @ 0-9" — #5, Begin Abutment (south), galvanized, seq. 01 (north abutment: 5EAG01)`);
    expect(tags.some((t) => t.startsWith('7BAG02 @ 1\'-0" — #7,'))).toBe(true);
  });

  it('flags what the sheet leaves open: drill-and-grout bar size and spacing, the deck slab\'s phase, the keyway size', () => {
    const flags = run().scene.tags.filter((t) => t.kind === 'flag').map((t) => t.text);
    expect(flags.some((f) => f.includes('586.0201') && f.includes('spacing not shown') && f.includes('size not shown'))).toBe(true);
    expect(flags.some((f) => f.includes('deck slab'))).toBe(true);
    expect(flags.some((f) => f.includes('Keyway'))).toBe(true);
  });

  it('offers each reference as a crop to add: ST-45, the keyway and waterstop details, the pedestal sheets, ST-15/21', () => {
    expect(buildChecklist(run().model).references.map((r) => r.target)).toEqual([
      'Jointless abutment detail, DWG ST-45',
      'Keyway detail on ST-26',
      'Pedestal details, DWG ST-23 to ST-25',
      'Type D waterstop detail on ST-26',
      'Abutment reinforcing plans and elevations, DWG ST-15 and ST-21',
    ]);
  });

  it('shows the written elevations where they apply', () => {
    const el = run().scene.tags.filter((t) => t.kind === 'elev');
    expect(el.map((t) => t.text)).toEqual(['EL. 203.28 SOUTH ABUTMENT', 'EL. 197.10 SOUTH ABUTMENT']);
    expect(el[0]!.at[1]).toBeCloseTo(6.18, 6);
  });

  it('keeps every dimension from both sections', () => {
    const labels = run().scene.dims.map((d) => d.label);
    for (const l of [`1'-8"`, `1'-4"`, `6"`, `3"`, `9½"`, `2½"`, `1'-0"`, `2'-0"`, `1'-9" (TYP.)`]) expect(labels).toContain(l);
    expect(labels.length).toBe(3 + 10);
  });
});
