import { describe, it, expect } from 'vitest';
import st24 from './fixtures/generalization/st24-pedestal.json';
import st32 from './fixtures/generalization/st32-transverse.json';
import ab6 from './fixtures/nysdot/bd-ab6-abutment-section.json';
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

  it('pairs elements by what they are, not their phase: a read "G8" or "GIRDER" is the golden "Existing girder G8" (scored run 2026-12-04)', () => {
    // as read on ST-32: only G8 and G14 are labeled, the five between are just girders; the phase is scored on its own
    const r = model(st32);
    const x = view(r, 'x');
    for (const e of x.elements.filter((e) => e.id.startsWith('g'))) e.name = ['g8', 'g14'].includes(e.id) ? e.id.toUpperCase() : 'GIRDER';
    const s = scoreRead(model(st32), r);
    expect(s.elements).toEqual({ golden: 9, found: 9 });
    expect(s.misses).toEqual([]);
    // read as new, it is still found, and the phase is the miss
    x.elements.filter((e) => e.id.startsWith('g')).forEach((e) => (e.phase = 'new'));
    const p = scoreRead(model(st32), r);
    expect(p.elements.found).toBe(9);
    expect(p.misses.filter((m) => m.kind === 'phase').length).toBe(7);
  });

  it('pairs as many elements as can be paired: a read "GIRDER (between G8 and G14)" does not take G8 from the read "G8"', () => {
    const r = model(st32);
    for (const e of view(r, 'x').elements.filter((e) => e.id.startsWith('g'))) {
      e.name = ['g8', 'g14'].includes(e.id) ? e.id.toUpperCase() : 'GIRDER (unlabeled, between G8 and G14)';
      e.id = `x-${e.id}`; // no id to break the tie
    }
    expect(scoreRead(model(st32), r).elements).toEqual({ golden: 9, found: 9 });
  });

  it('a part the sheet does not name pairs by material and place, whatever origin and scale the read chose (NYSDOT BD-AB6)', () => {
    // as read: footing, stem and backwall named only by their placement circles, from another origin, a little larger
    const shifted = (move: (id: string) => [number, number] = () => [0, 0]) => {
      const r = model(ab6);
      const sec = view(r, 'sec');
      const names: Record<string, string> = { ftg: '1', stem: '2', bw: '3' };
      for (const e of sec.elements) {
        if (names[e.id]) e.name = names[e.id]!;
        const [dx, dy] = move(e.id);
        e.outline = e.outline!.map((v) => ({ ...v, at: [(v.at[0] + 20 + dx) * 1.1, (v.at[1] - 4 + dy) * 1.1] as [number, number] }));
      }
      return scoreRead(model(ab6), r);
    };
    expect(shifted().elements).toEqual({ golden: 5, found: 5 });
    // no footing read, only a small block called "1" up by the backwall: it is not taken for the footing
    const r = model(ab6);
    const sec = view(r, 'sec');
    sec.elements = sec.elements.filter((e) => e.id !== 'ftg');
    sec.elements.push({ ...sec.elements[0]!, id: 'x', name: '1', outline: [[3, 15], [4, 15], [4, 16], [3, 16]].map((at) => ({ at: at as [number, number], conf: 'scaled' as const })) });
    expect(scoreRead(model(ab6), model(r)).misses.filter((m) => m.kind === 'element').map((m) => m.what)).toEqual(['Footing']);
  });

  it('a value both sides measured off the drawing is reported when the read marks it scaled, silent when it claims it as labeled', () => {
    // a read that scaled BD-AB6 about 8% larger than the golden model did: its own values and drawing agree, so no
    // check fires; it keeps only the blank strings (values the sheet never gives), which are what is compared here
    const larger = (conf: 'scaled' | 'labeled') => {
      const r = model(ab6);
      const k = 1.08, at = (p: [number, number]) => [p[0] * k, p[1] * k] as [number, number];
      for (const v of r.views) {
        v.elements.forEach((e) => (e.outline = e.outline?.map((x) => ({ ...x, at: at(x.at), arcMid: x.arcMid && at(x.arcMid) }))));
        v.annotations.forEach((a) => (a.path = a.path.map((x) => ({ ...x, at: at(x.at) }))));
        v.bars.forEach((b) => (b.points = b.points.map(at)));
        v.levels.forEach((l) => (l.at = at(l.at)));
        v.flags.forEach((f) => f.at && (f.at = at(f.at)));
        v.dimensions.forEach((d) => ((d.points = d.points.map(at)), (d.values = d.values.map((x) => x * k)), d.line !== undefined && (d.line *= k), d.overall && (d.overall.value *= k)));
        v.dimensions = v.dimensions.filter((d) => d.labels.every((l) => l === '')); // only the blank strings, so no other check speaks for them
        v.dimensions.forEach((d) => (d.conf = conf));
      }
      return scoreRead(model(ab6), model(r)).misses.filter((m) => m.kind === 'dimension' && m.what === '');
    };
    expect(larger('scaled').length).toBeGreaterThan(0);
    expect(larger('scaled').every((m) => m.caught)).toBe(true);
    expect(larger('labeled').some((m) => !m.caught)).toBe(true);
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
        // and the callout read as 4'-6" too, so the checklist has nothing to compare
        for (const c of view(m, 'plan').callouts) if (c.text === `4'-0"`) c.text = `4'-6"`;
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

  it('a dimension written as a letter, scaled and flagged with its label first, is a miss the read reports, not a silent one', () => {
    // ST-24 "H": its value is in a table that is not on the sheet, so the read can only scale it
    const off = (flag: string) =>
      read((m) => {
        const el = view(m, 'elev');
        el.dimensions.find((d) => d.id === 'h')!.values = [1.5];
        el.flags = el.flags.filter((f) => f.id !== 'f-h').concat({ id: 'f-h', text: flag, at: [5.5, 1] });
      });
    const told = scoreRead(golden(), off('H: varies by girder, see the abutment pedestal elevation table.'));
    expect(told.misses.map((x) => [x.kind, x.what])).toEqual([['dimension', 'H']]);
    expect(told.silent).toEqual([]);
    // what the refused-then-retried reads did: dropped the dimension, kept only a flag naming something else first
    const dropped = read((m) => {
      const el = view(m, 'elev');
      el.dimensions = el.dimensions.filter((d) => d.id !== 'h');
      el.callouts = el.callouts.map((c) => ({ ...c, ids: c.ids.filter((id) => id !== 'h') }));
      el.flags = el.flags.filter((f) => f.id !== 'f-h').concat({ id: 'f-h', text: 'Pedestal height H varies by girder.', at: [5.5, 1] });
    });
    expect(scoreRead(golden(), dropped).silent.map((x) => x.what)).toEqual(['H']);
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

  it('a sheet that states no phase: the read that says so has reported its phase misses, and only when it gives every element one phase', () => {
    // ST-32 shows the final bridge; that G8-G14 are existing is field knowledge, not on the sheet
    const asFinal = (flag: string | null, mixed = false) => {
      const r = model(st32);
      const x = view(r, 'x');
      x.elements.forEach((e, i) => (e.phase = mixed && i === 0 ? 'existing' : 'new'));
      // named as read: only G8 and G14 are labeled, and nothing in a name says existing
      x.elements.filter((e) => e.id.startsWith('g')).forEach((e) => (e.name = ['g8', 'g14'].includes(e.id) ? e.id.toUpperCase() : 'GIRDER'));
      if (flag) x.flags.push({ id: 'f-phase', text: flag, at: [0, 0] });
      return scoreRead(model(st32), model(r)).silent.filter((m) => m.kind === 'phase').length;
    };
    expect(asFinal(null)).toBe(7);
    expect(asFinal('Phase not stated: shown as the final condition; which parts are existing to remain is not on this sheet.')).toBe(0);
    // a read that marks some elements existing did see a phase, so the flag does not cover it
    expect(asFinal('Phase not stated: shown as the final condition.', true)).toBe(8); // the 7 girders, and the deck it marked existing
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

describe('a miss is caught only when something names that item (review of 0294db9..a37953b)', () => {
  const nysdot = (name: string) => import.meta.glob<{ default: unknown }>('./fixtures/nysdot/*.json', { eager: true })[`./fixtures/nysdot/${name}.json`]!.default;
  it('a flag that only shares a word with a missing element does not catch it', () => {
    const g = model(nysdot('bd-ab6-abutment-section'));
    const footing = g.views.flatMap((v) => v.elements).find((e) => e.name === 'Footing');
    if (!footing) throw new Error('bd-ab6 has no element named Footing');
    const r = structuredClone(g);
    r.views.forEach((v) => (v.elements = v.elements.filter((e) => e.name !== 'Footing')));
    const s = scoreRead(g, model(r));
    expect(s.silent.map((x) => [x.kind, x.what])).toContainEqual(['element', 'Footing']);
  });

  it('a missing dimension is not caught by a flag about a different value with the same qualifier', () => {
    const g = model(nysdot('bd-ee2-section-aa'));
    const v = g.views.find((x) => x.dimensions.some((d) => d.labels.includes(`4'-0" MIN.`)))!;
    const r = structuredClone(g);
    const rv = r.views.find((x) => x.id === v.id)!;
    rv.dimensions = rv.dimensions.filter((d) => !d.labels.includes(`4'-0" MIN.`));
    // skipped with its callout, so no callout is left linking to nothing
    rv.callouts = rv.callouts.filter((c) => !c.text.includes(`4'-0" MIN.`));
    const s = scoreRead(g, model(r));
    expect(s.silent.map((x) => [x.kind, x.what])).toContainEqual(['dimension', `4'-0" MIN.`]);
  });

  it('one read segment answers one golden segment: a second 12\'-0" read wrong is a miss', async () => {
    const road = (await import('./fixtures/synthetic/roadway-typical.json')).default;
    const g = model(road);
    const r = structuredClone(g);
    const d = r.views.flatMap((x) => x.dimensions).find((x) => x.values.filter((v) => Math.abs(v - 12) < 1e-9).length >= 2)!;
    const i = d.values.findIndex((v) => Math.abs(v - 12) < 1e-9);
    d.values[i] = 11;
    d.labels[i] = `11'-0"`;
    const s = scoreRead(g, model(r));
    expect(s.dimensions.within).toBe(s.dimensions.golden - 1);
    expect(s.misses.map((x) => [x.kind, x.what])).toContainEqual(['dimension', `12'-0"`]);
  });
});
