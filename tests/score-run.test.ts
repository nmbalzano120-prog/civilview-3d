import { describe, it, expect } from 'vitest';
import st24 from './fixtures/generalization/st24-pedestal.json';
import { parseFaithful, type FaithfulModel } from '../src/faithful/ir';
import { runScoring, type SheetCase } from '../src/scoring/run';
import type { Extractor } from '../src/extraction/extract';

function model(raw: unknown): FaithfulModel {
  const r = parseFaithful(structuredClone(raw));
  if (!r.ok) throw new Error(r.issues.join('\n'));
  return r.model;
}
const sheet = (id: string, verified = true): SheetCase => ({ id, type: 'structures', golden: model(st24), crops: [], verified });
/** Replies in order: a model to return, or an Error to throw. */
function extractor(replies: (FaithfulModel | Error)[]): Extractor & { calls: number } {
  const ex = {
    calls: 0,
    available: async () => true,
    maxImages: async () => null,
    async run() {
      const r = replies[ex.calls++ % replies.length]!;
      if (r instanceof Error) throw r;
      return JSON.stringify({ model: r });
    },
  };
  return ex;
}
const good = () => model(st24);
const worse = () => {
  const m = model(st24);
  m.views.forEach((v) => (v.elements = []));
  return m;
};

describe('a scored run (Q13, Q19)', () => {
  it('reads each sheet 3 times and scores it on its worst read', async () => {
    const ex = extractor([good(), worse(), good()]);
    const r = await runScoring([sheet('st24')], ex);
    expect(ex.calls).toBe(3);
    expect(r.sheets[0]!.reads.length).toBe(3);
    expect(r.sheets[0]!.worst!.elements.found).toBe(0);
    expect(r.sheets[0]!.worst!.silent.length).toBeGreaterThan(0);
  });

  it('counts a read that fails (declined, or unusable twice) as the worst read', async () => {
    const ex = extractor([good(), new Error('declined')]);
    const r = await runScoring([sheet('st24')], ex);
    expect(r.sheets[0]!.failedReads).toBe(1);
    expect(r.sheets[0]!.worst).toBeNull();
  });

  it('stops at the read cap without starting a sheet it cannot finish, and lists what was not run', async () => {
    const ex = extractor([good()]);
    const r = await runScoring([sheet('a'), sheet('b'), sheet('c')], ex, { cap: 7 });
    expect(ex.calls).toBe(6);
    expect(r.readsUsed).toBe(6);
    expect(r.notRun).toEqual(['c']);
  });

  it('leaves out unverified golden models unless asked (Q11)', async () => {
    const ex = extractor([good()]);
    const r = await runScoring([sheet('checked'), sheet('draft', false)], ex);
    expect(r.sheets.map((s) => s.id)).toEqual(['checked']);
    expect(r.skippedUnverified).toEqual(['draft']);
  });
});

describe('the run report (Q22)', () => {
  it('leads with silent failures, then the score per drawing type, then each read', async () => {
    const { runReport } = await import('../src/scoring/report');
    const r = await runScoring([sheet('st24')], extractor([good(), worse(), good()]));
    const md = runReport(r, { date: '2026-12-03', tokens: { input: 3000, output: 600 } });
    const silent = md.indexOf('## Silent failures');
    const byType = md.indexOf('## By drawing type');
    const reads = md.indexOf('## Each read');
    expect(silent).toBeGreaterThan(0);
    expect(byType).toBeGreaterThan(silent);
    expect(reads).toBeGreaterThan(byType);
    expect(md).toContain('st24: element "Proposed pedestal" in plan');
    expect(md).toContain('| structures | 1 | 0/2 | 0/2 | 6/6 |');
    expect(md).toContain('3 reads, 3,000 input and 600 output tokens');
  });

  it('says plainly when a run has no silent failures', async () => {
    const { runReport } = await import('../src/scoring/report');
    const md = runReport(await runScoring([sheet('st24')], extractor([good()])), { date: '2026-12-03', tokens: { input: 0, output: 0 } });
    expect(md).toContain('None: every miss was reported to the user.');
  });
});
