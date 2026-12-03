import { describe, it, expect } from 'vitest';
import st32 from './fixtures/real/st32-reply-1.json';
import { parseFaithfulExtraction } from '../src/extraction/extract';
import { evaluateFaithful } from '../src/faithful';
import { buildChecklist } from '../src/faithful/checklist';
import { MODULES } from '../src/modules';

/**
 * Replies from real extraction runs in the live app, kept as they came back. They show what the app
 * makes of Claude's actual output, warts and all; each finding here led to a fix in code or prompt.
 */
function run() {
  const ex = parseFaithfulExtraction(JSON.stringify(st32), MODULES);
  const r = evaluateFaithful(ex.model);
  if (!r.ok) throw new Error(r.issues.join('\n'));
  return r;
}

describe('ST-32 transverse section, first real reply (Accurate, 3 crops)', () => {
  it('parses, and the only warnings are witness points put on dimension lines (the prompt now says not to)', () => {
    const codes = new Set(run().warnings.map((w) => w.code));
    expect([...codes]).toEqual(['dimOffOutline']);
    // one warning per stray witness point: 52 points on 25 dimension strings
    expect(run().warnings.length).toBe(52);
    expect(new Set(run().warnings.map((w) => w.ids[0])).size).toBe(25);
  });

  it('accepts bars as what "modeled" bar callouts became', () => {
    expect(buildChecklist(run().model).problems).toEqual([]);
  });

  it('does not report the barrier sitting on the deck as an overlap (a 0.005" rounding sliver)', () => {
    expect(run().warnings.some((w) => w.code === 'overlap')).toBe(false);
  });

  it('draws the fascia, stud connector and stud details apart, beside the section, instead of hiding them', () => {
    const { scene } = run();
    const apart = scene.tags.filter((t) => t.text.endsWith('detail, shown apart (not placed in the model)')).map((t) => t.text);
    expect(apart).toEqual([
      'FASCIA DETAIL: detail, shown apart (not placed in the model)',
      'STUD SHEAR CONNECTOR DETAIL: detail, shown apart (not placed in the model)',
      'STUD DETAIL: detail, shown apart (not placed in the model)',
    ]);
    expect(scene.solids.some((s) => s.name === 'STUD')).toBe(true);
  });
});
