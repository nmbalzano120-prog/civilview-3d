import { describe, it, expect } from 'vitest';
import { parseFaithful, type FaithfulModel } from '../src/faithful/ir';
import { checkModel, parseDimensionLabel } from '../src/faithful/checks';
import { buildChecklist } from '../src/faithful/checklist';

/**
 * Checks added from the reply fuzzer's silent failures (docs/reports/2026-12-03-reply-fuzzer.md):
 * each catches a mistake that used to reach the user looking right.
 */
function model(raw: unknown): FaithfulModel {
  const r = parseFaithful(raw);
  if (!r.ok) throw new Error(r.issues.join('\n'));
  return r.model;
}
const sq = (u0: number, v0: number, u1: number, v1: number) => [{ at: [u0, v0] }, { at: [u1, v0] }, { at: [u1, v1] }, { at: [u0, v1] }];
const slab = { id: 'slab', name: 'Slab', material: 'concrete', outline: sq(0, 0, 4, 1) };
const view = (extra: Record<string, unknown>) => ({ id: 'sec', type: 'section', elements: [slab], ...extra });
const codes = (m: FaithfulModel) => checkModel(m).map((w) => w.code);

describe('1. ids are unique within a view', () => {
  it('reports an element listed twice', () => {
    const w = checkModel(model({ views: [{ id: 'p', type: 'plan', elements: [slab, slab] }] }));
    expect(w.map((x) => [x.code, x.ids])).toEqual([['duplicateId', ['slab']]]);
  });
  it('allows the same id in two views (one element, two views)', () => {
    expect(codes(model({ views: [view({}), { id: 'p', type: 'plan', elements: [slab] }] }))).toEqual([]);
  });
});

describe('2. a view with nothing in it', () => {
  it('reports a section, plan or elevation with nothing drawn', () => {
    const w = checkModel(model({ views: [view({}), { id: 'empty', type: 'elevation', flags: [{ id: 'f', text: 'unreadable' }] }] }));
    expect(w.map((x) => [x.code, x.ids])).toEqual([['emptyView', ['empty']]]);
  });
  it('leaves text-only views alone', () => {
    expect(codes(model({ views: [view({}), { id: 'n', type: 'notes' }] }))).toEqual([]);
  });
});

describe('3. a dimension label says what its value is', () => {
  it('reads the leading measurement of every label form on the sheets', () => {
    const cases: [string, number | null][] = [
      [`1'-6"`, 1.5], [`6"`, 0.5], [`1'-6⅞"`, 1 + 6.875 / 12], [`19'-5 1/4"`, 19 + 5.25 / 12], [`1 1/2" COV.`, 0.125], [`3/4" DIA.`, 0.0625],
 [`*10½" ASSUMED`, 10.5 / 12], [`R 11'-9"`, 11.75], [`NB 3.18'`, 3.18], [`4¾" @ 68°F`, 4.75 / 12], [`2½"`, 2.5 / 12],
      // feet written with a fraction: how inches mistyped as feet read
      [`9½'`, 9.5], [`1 1/2' MIN.`, 1.5], [`4¾' @ 68°F`, 4.75],
      ['H', null], ['VARIES', null], [`6 SPACES @ 8'-6" = 51'-0"`, null],
      // a range states no single measurement: a right value anywhere in it must not be flagged
      [`2'-0" ± (VARIES)`, null], [`1'-6" TO 2'-0"`, null],
      // a limit does: its value is the number as written
      [`1'-0" (MIN.)`, 1], [`4" (MAX.)`, 4 / 12],
    ];
    for (const [label, ft] of cases) {
      const got = parseDimensionLabel(label);
      if (ft === null) expect(got, label).toBeNull();
      else expect(got, label).toBeCloseTo(ft, 9);
    }
  });
  it("reports a label that disagrees with its value (6' written for 6\")", () => {
    const dim = { id: 'd', axis: 'u', points: [[0, 1], [0.5, 1]], values: [0.5], labels: [`6'`] };
    const w = checkModel(model({ views: [view({ dimensions: [dim] })] }));
    expect(w.map((x) => [x.code, x.ids])).toEqual([['labelMismatch', ['d']]]);
  });
});

describe('5. levels agree with each other', () => {
  it('reports a level whose height differs from what its label says, against the others', () => {
    const levels = [
      { id: 'a', at: [0, 0], label: 'EL. 100.00' },
      { id: 'b', at: [0, 1], label: 'EL. 101.00' },
      { id: 'c', at: [4, 3], label: 'EL. 101.00' },
    ];
    const w = checkModel(model({ views: [view({ levels })] }));
    expect(w.map((x) => [x.code, x.ids])).toEqual([['levelMismatch', ['c']]]);
  });
  it('does not compare levels in a plan, where v is not height', () => {
    const levels = [{ id: 'a', at: [0, 0], label: 'EL. 100.00' }, { id: 'b', at: [0, 5], label: 'EL. 101.00' }];
    expect(codes(model({ views: [{ id: 'p', type: 'plan', elements: [slab], levels }] }))).toEqual([]);
  });
});

describe('6. each witness point off the drawn objects is its own warning', () => {
  it('reports two stray points of one dimension string separately', () => {
    const dim = { id: 'd', axis: 'u', points: [[0, 5], [2, 5], [4, 5]], values: [2, 2], labels: [`2'-0"`, `2'-0"`] };
    const w = checkModel(model({ views: [view({ dimensions: [dim] })] })).filter((x) => x.code === 'dimOffOutline');
    expect(w.map((x) => x.ids)).toEqual([['d', 'd:0'], ['d', 'd:1'], ['d', 'd:2']]);
  });
});

describe('7b. a part is named by what it is, not by its placement number', () => {
  const named = (name: string) => checkModel(model({ views: [view({ elements: [{ ...slab, name }] })] })).map((x) => x.code);
  it('a part named only by its placement number is caught: say what it is', () => {
    for (const n of ['1', '(2)', '3.', '#4', '①']) expect([n, named(n)]).toEqual([n, ['bareName']]);
    for (const n of ['Footing (placement 1)', 'Pile 2', 'G8', '2" overlay']) expect([n, named(n)]).toEqual([n, []]);
  });
});

describe('7. phase agrees with the element\'s own name', () => {
  const named = (name: string, phase: string) => checkModel(model({ views: [view({ elements: [{ ...slab, name, phase }] })] })).map((x) => x.code);
  it('reports "Existing …" marked new and "Proposed …" marked existing', () => {
    expect(named('Existing girder G14', 'new')).toEqual(['phaseVsName']);
    expect(named('Proposed backwall', 'existing')).toEqual(['phaseVsName']);
    expect(named('Temporary barrier', 'new')).toEqual(['phaseVsName']);
  });
  it('accepts names that agree, and names that say nothing about phase', () => {
    expect(named('Existing backwall to be removed', 'remove')).toEqual([]);
    expect(named('Existing stem', 'existing')).toEqual([]);
    expect(named('New Jersey barrier', 'existing')).toEqual([]);
    expect(named('Deck slab', 'new')).toEqual([]);
    // the name's own phase word comes first; a later one names what it sits on
    expect(named('New overlay on existing deck', 'new')).toEqual([]);
    expect(named('Removal of existing curb', 'remove')).toEqual([]);
  });
  it('shows the phases of what each checklist row links to', () => {
    const list = buildChecklist(model({ views: [view({ callouts: [{ text: 'SLAB', status: 'modeled', ids: ['slab'] }] })] }));
    expect(list.views[0]!.rows[0]!.phases).toEqual(['new']);
  });
});

describe('4. a callout says what it is linked to', () => {
  const dim = { id: 'd', axis: 'u', points: [[0, 1], [4, 1]], values: [4], labels: [`4'-0"`] };
  const bar = { id: 'b1', mark: '5BAG06', points: [[0.5, 0.5], [3.5, 0.5]] };
  const problems = (callouts: unknown[]) => buildChecklist(model({ views: [view({ dimensions: [dim], bars: [bar], callouts })] })).problems;
  it('reports a dimension callout linked to a dimension that reads differently', () => {
    expect(problems([{ text: `3'-6"`, status: 'labeled', ids: ['d'] }])).toEqual([`"3'-6"" is linked to dimension 4'-0", which reads differently (d).`]);
    expect(problems([{ text: `4'-0"`, status: 'labeled', ids: ['d'] }])).toEqual([]);
  });
  it('reports a bar callout that does not name the bar\'s mark', () => {
    expect(problems([{ text: '6BAG01', status: 'modeled', ids: ['b1'] }])).toEqual([`"6BAG01" is linked to bar 5BAG06, which it doesn't name (b1).`]);
    expect(problems([{ text: '5BAG06 @ 1\'-0"', status: 'modeled', ids: ['b1'] }])).toEqual([]);
  });
});

describe('8. elements no callout links to are listed to check', () => {
  it('lists each drawn element that no callout names, so a deleted or invented one stands out', () => {
    const list = buildChecklist(model({ views: [view({ elements: [slab, { ...slab, id: 'pad', name: 'Pad' }], callouts: [{ text: 'SLAB', status: 'modeled', ids: ['slab'] }] })] }));
    expect(list.views[0]!.uncalled).toEqual([{ id: 'pad', what: 'Pad' }]);
  });
});
