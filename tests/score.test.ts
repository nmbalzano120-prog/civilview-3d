import { describe, it, expect } from 'vitest';
import st24 from './fixtures/generalization/st24-pedestal.json';
import { parseFaithful, type FaithfulModel } from '../src/faithful/ir';
import { scoreRead } from '../src/scoring/score';

/**
 * Scoring a read against its golden model (SPEC "Test set, rulebook and agents", Q8 and Q21): what was
 * found, within what tolerance, and every miss nothing in the app reports (a silent failure).
 */
function model(raw: unknown): FaithfulModel {
  const r = parseFaithful(structuredClone(raw));
  if (!r.ok) throw new Error(r.issues.join('\n'));
  return r.model;
}
const golden = () => model(st24);
/** A read: the golden model, changed by `edit`. */
function read(edit: (m: FaithfulModel) => void): FaithfulModel {
  const m = golden();
  edit(m);
  return model(m);
}
const view = (m: FaithfulModel, id: string) => m.views.find((v) => v.id === id)!;

describe('scoring a read against its golden model', () => {
  it('a read that matches the golden model scores full marks, with no misses', () => {
    const s = scoreRead(golden(), golden());
    expect(s.elements).toEqual({ golden: 2, found: 2 });
    expect(s.phases).toEqual({ golden: 2, right: 2 });
    expect(s.dimensions).toEqual({ golden: 6, within: 6 });
    expect(s.misses).toEqual([]);
    expect(s.silent).toEqual([]);
  });

  it('matches elements by what they are, not by the ids the read happened to choose', () => {
    const s = scoreRead(golden(), read((m) => m.views.forEach((v) => v.elements.forEach((e) => (e.id = `x-${e.id}`)))));
    expect(s.elements.found).toBe(2);
    expect(s.misses).toEqual([]);
  });

  it('a missing element that nothing reports is a silent failure', () => {
    // dropped from both views: nothing is left to say "its plan shape is missing" or "drawn flat"
    const s = scoreRead(golden(), read((m) => m.views.forEach((v) => (v.elements = []))));
    expect(s.elements.found).toBe(0);
    expect(s.silent.map((x) => [x.kind, x.view, x.what])).toEqual([
      ['element', 'plan', 'Proposed pedestal'],
      ['element', 'elev', 'Proposed pedestal'],
    ]);
  });

  it('an element dropped from one view only is caught: the app says the other view is left without it', () => {
    const s = scoreRead(golden(), read((m) => (view(m, 'plan').elements = [])));
    expect(s.misses).toEqual([expect.objectContaining({ kind: 'element', view: 'plan', caught: true })]);
  });

  it('a missing element the read flags is a miss, but not silent', () => {
    const s = scoreRead(
      golden(),
      read((m) => {
        view(m, 'plan').elements = [];
        view(m, 'plan').flags.push({ id: 'gone', text: 'Proposed pedestal: outline not readable on the crop' });
      }),
    );
    expect(s.misses.find((x) => x.kind === 'element')?.caught).toBe(true);
    expect(s.silent.filter((x) => x.kind === 'element')).toEqual([]);
  });

  it('a dimension off by more than 1/16" is a miss; caught when a check sees it', () => {
    // value changed, label and witness points kept: the label and the points both disagree
    const s = scoreRead(golden(), read((m) => (view(m, 'plan').dimensions[0]!.values = [4.5])));
    expect(s.dimensions.within).toBe(5);
    expect(s.misses).toEqual([expect.objectContaining({ kind: 'dimension', view: 'plan', what: `4'-0"`, caught: true })]);
  });

  it('a dimension read wrong but consistently, so no check can see it, is a silent failure', () => {
    const s = scoreRead(
      golden(),
      read((m) => {
        const w = view(m, 'plan').dimensions[0]!;
        w.values = [4.5];
        w.labels = [`4'-6"`];
        w.points = [w.points[0]!, [w.points[0]![0] + 4.5, w.points[1]![1]]];
        // the outline it measures (from u = -2 to 2) read 6" wider on the right to match, with the
        // right-hand dimension moved along: a misread that agrees with itself everywhere
        for (const v of view(m, 'plan').elements[0]!.outline!) if (v.at[0] > 0) v.at = [v.at[0] + 0.5, v.at[1]];
        const right = view(m, 'plan').dimensions.find((d) => d.id === 'right')!;
        right.points = right.points.map(([u, v]) => [u + 0.5, v]);
      }),
    );
    expect(s.silent).toContainEqual(expect.objectContaining({ kind: 'dimension', what: `4'-0"` }));
  });

  it('a scaled value counts when flagged as scaled and within 5% or 1", whichever is larger', () => {
    const h = (value: number, conf: 'scaled' | 'labeled') =>
      scoreRead(
        golden(),
        read((m) => {
          const d = view(m, 'elev').dimensions.find((x) => x.id === 'h')!;
          d.values = [value];
          d.conf = conf;
        }),
      );
    expect(h(1.04, 'scaled').misses).toEqual([]);
    expect(h(1.2, 'scaled').misses.map((x) => x.kind)).toEqual(['dimension']);
    // right value, but not marked scaled: the user would trust a measured guess
    expect(h(1.0, 'labeled').misses.map((x) => x.kind)).toEqual(['scaled']);
  });

  it('a wrong phase is a miss: caught when the name says otherwise, silent when nothing does', () => {
    const named = scoreRead(golden(), read((m) => m.views.forEach((v) => v.elements.forEach((e) => (e.phase = 'existing')))));
    expect(named.phases.right).toBe(0);
    expect(named.misses.filter((x) => x.kind === 'phase').every((x) => x.caught)).toBe(true);
    const plain = (m: FaithfulModel) => m.views.forEach((v) => v.elements.forEach((e) => (e.name = 'Pedestal')));
    const g = golden();
    plain(g);
    const unnamed = scoreRead(model(g), read((m) => (plain(m), m.views.forEach((v) => v.elements.forEach((e) => (e.phase = 'existing'))))));
    expect(unnamed.silent.filter((x) => x.kind === 'phase').length).toBe(2);
  });

  it('a view the read leaves out is a miss of everything in it', () => {
    const s = scoreRead(golden(), read((m) => (m.views = m.views.filter((v) => v.id !== 'elev'))));
    expect(s.views).toEqual({ golden: 2, found: 1 });
    expect(s.misses).toContainEqual(expect.objectContaining({ kind: 'view', what: 'ELEVATION G2 THROUGH G13 PEDESTAL (SOUTH ABUTMENT)' }));
  });

  it('counts the read\'s callouts that link to what they became', () => {
    const s = scoreRead(golden(), read((m) => (view(m, 'plan').callouts[0]!.ids = ['nowhere'])));
    expect(s.callouts).toEqual({ read: 11, linked: 10 });
  });
});
