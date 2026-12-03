import { describe, it, expect } from 'vitest';
import st55 from './fixtures/test2-st55.json';
import { parseFaithful, type FaithfulModel } from '../src/faithful/ir';
import { buildChecklist } from '../src/faithful/checklist';
import { toSceneSpec } from '../src/faithful/convert';
import { dimLabel } from '../src/faithful/confidence';

function model(raw: unknown): FaithfulModel {
  const r = parseFaithful(raw);
  if (!r.ok) throw new Error(r.issues.join('\n'));
  return r.model;
}

const sq = (u0: number, v0: number, u1: number, v1: number) => [{ at: [u0, v0], conf: 'labeled' }, { at: [u1, v0], conf: 'labeled' }, { at: [u1, v1], conf: 'scaled' }, { at: [u0, v1], conf: 'labeled' }];
const base = {
  views: [
    {
      id: 'sec',
      type: 'section',
      image: 1,
      elements: [{ id: 'wall', name: 'Backwall', material: 'concrete', outline: sq(0, 0, 1, 3) }],
      annotations: [{ id: 'saw', kind: 'sawCut', phase: 'remove', path: [{ at: [0, 3] }, { at: [1, 3] }] }],
      dimensions: [{ id: 'h', axis: 'v', points: [[1, 0], [1, 3]], values: [3], labels: [`3'-0"`], conf: 'scaled' }],
      flags: [{ id: 'note6', text: 'Note 6 is not on the crops', at: [0.5, 3.2] }],
      references: [{ id: 'ref6', text: 'SEE NOTE 6', target: 'Note 6 (ST-26)', flag: 'note6' }],
      callouts: [
        { text: 'NEW BACKWALL', status: 'modeled', ids: ['wall'] },
        { text: 'SAW CUT', status: 'labeled', ids: ['saw'] },
        { text: "3'-0\"", status: 'labeled', ids: ['h'] },
        { text: 'SEE NOTE 6', status: 'flagged', ids: ['note6'] },
      ],
    },
  ],
};

describe('model: callouts, references, crop index', () => {
  it('accepts a bar as what a "modeled" callout became: bars are drawn as solids', () => {
    const raw = structuredClone(base) as { views: Record<string, unknown>[] };
    raw.views[0]!.bars = [{ id: 'b1', mark: '5BAG01', points: [[0.2, 0], [0.2, 3]] }];
    (raw.views[0]!.callouts as unknown[]).push({ text: '5BAG01 @ 9"', status: 'modeled', ids: ['b1'] });
    expect(buildChecklist(model(raw)).problems).toEqual([]);
  });

  it('parses callouts, references and the crop a view was read from', () => {
    const m = model(base);
    expect(m.views[0]!.image).toBe(1);
    expect(m.views[0]!.callouts.map((c) => c.status)).toEqual(['modeled', 'labeled', 'labeled', 'flagged']);
    expect(m.views[0]!.references[0]!.target).toBe('Note 6 (ST-26)');
  });

  it('defaults to none', () => {
    const m = model({ views: [{ id: 'v', type: 'section' }] });
    expect(m.views[0]!.callouts).toEqual([]);
    expect(m.views[0]!.references).toEqual([]);
  });
});

describe('checklist', () => {
  it('lists every callout per view with its status and links', () => {
    const c = buildChecklist(model(base));
    expect(c.views[0]!.rows.map((r) => [r.text, r.status])).toEqual([
      ['NEW BACKWALL', 'modeled'],
      ['SAW CUT', 'labeled'],
      [`3'-0"`, 'labeled'],
      ['SEE NOTE 6', 'flagged'],
    ]);
    expect(c.views[0]!.rows[0]!.ids).toEqual(['wall']);
  });

  it('counts the statuses so a pass is visible at a glance', () => {
    expect(buildChecklist(model(base)).counts).toEqual({ modeled: 1, labeled: 2, flagged: 1 });
  });

  it('lists scaled values to verify: dimensions and element edges measured off the image', () => {
    const c = buildChecklist(model(base));
    expect(c.views[0]!.scaled.map((s) => [s.id, s.what])).toEqual([
      ['wall', 'Backwall: 1 edge scaled'],
      ['h', `3'-0" (scaled)`],
    ]);
  });

  it('tells same-named elements apart in the scaled list', () => {
    const m = model(base);
    m.views[0]!.elements.push({ ...m.views[0]!.elements[0]!, id: 'wall-2', outline: sq(2, 0, 3, 3) as never });
    expect(buildChecklist(m).views[0]!.scaled.map((s) => s.what).slice(0, 2)).toEqual(['Backwall (wall): 1 edge scaled', 'Backwall (wall-2): 1 edge scaled']);
  });

  it('offers an "add crop" for every reference', () => {
    const c = buildChecklist(model(base));
    expect(c.references).toEqual([{ viewId: 'sec', id: 'ref6', text: 'SEE NOTE 6', target: 'Note 6 (ST-26)', flag: 'note6' }]);
  });

  it('reports a callout that links to nothing in its view', () => {
    const m = model(base);
    m.views[0]!.callouts.push({ text: 'KEYWAY', status: 'modeled', ids: ['keyway'] });
    expect(buildChecklist(m).problems).toEqual(['"KEYWAY" is marked modeled but links to nothing in the section (keyway).']);
  });

  it('counts a callout linked to a bar or an elevation as linked', () => {
    const m = model({ views: [{ ...base.views[0], bars: [{ id: 'b1', mark: '5BAG01', points: [[0.2, 0], [0.2, 3]] }], levels: [{ id: 'el', at: [0, 3], label: 'EL. 100.00' }], callouts: [
      { text: '5BAG01', status: 'labeled', ids: ['b1'] },
      { text: 'EL. 100.00', status: 'labeled', ids: ['el'] },
    ] }] });
    expect(buildChecklist(m).problems).toEqual([]);
  });

  it('reports a callout marked modeled that points at a label or flag', () => {
    const m = model(base);
    m.views[0]!.callouts[1]!.status = 'modeled';
    expect(buildChecklist(m).problems).toEqual(['"SAW CUT" is marked modeled but links only to lines, dimensions or flags.']);
  });

  it('Test 2 has a callout for everything on ST-55, all linked', () => {
    const c = buildChecklist(model(st55));
    expect(c.problems).toEqual([]);
    expect(c.counts.modeled + c.counts.labeled + c.counts.flagged).toBeGreaterThanOrEqual(25);
    const texts = c.views.flatMap((v) => v.rows.map((r) => r.text));
    for (const t of ['STONE CURB (TYPE A) ITEM 609.0301', 'CONCRETE BACKING', '1\'-0" GAP', 'END OF BARRIER', 'STONE FILL (LIGHT) ITEM 620.03', 'SLOPE LAST SECTION OF CURB TO MEET GROUND LINE'])
      expect(texts).toContain(t);
  });
});

describe('confidence on screen', () => {
  it('shows labeled values as written, derived with "calc", scaled with "≈"', () => {
    expect(dimLabel(`3'-0"`, 'labeled')).toBe(`3'-0"`);
    expect(dimLabel(`3'-0"`, 'derived')).toBe(`3'-0" calc`);
    expect(dimLabel(`3'-0"`, 'scaled')).toBe(`≈ 3'-0"`);
  });

  it('carries confidence and ids into the scene so the renderer can style and highlight', () => {
    const { scene } = toSceneSpec(model(base));
    expect(scene.dims[0]!.conf).toBe('scaled');
    expect(scene.dims[0]!.ref).toBe('h');
    expect(scene.solids[0]!.ref).toBe('wall');
    expect(scene.lines!.every((l) => l.ref === 'saw')).toBe(true);
    expect(scene.tags.find((t) => t.text.startsWith('Backwall'))!.ref).toBe('wall');
    expect(scene.tags.find((t) => t.kind === 'flag')!.ref).toBe('note6');
  });
});
