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
    expect(placements.has('sec')).toBe(false);
    expect(warnings.map((w) => [w.code, w.ids])).toEqual([['viewNotPlaced', ['sec']]]);
    expect(warnings[0]!.message).toContain('nowhere');
  });

  it('a later view without an anchor is not placed', () => {
    const { placements, warnings } = placeViews(model({ views: [plan, { ...section, anchor: undefined }] }));
    expect(placements.has('sec')).toBe(false);
    expect(warnings.map((w) => w.code)).toEqual(['viewNotPlaced']);
  });

  it('an elevation with nothing to unfold along is not placed', () => {
    const { warnings } = placeViews(model({ views: [{ ...elevation, anchor: undefined }] }));
    expect(warnings.map((w) => w.code)).toEqual(['viewNotPlaced']);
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
