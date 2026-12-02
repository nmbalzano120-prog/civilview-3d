import { describe, it, expect } from 'vitest';
import { MODULES, getModule, getSubtype, evaluate } from '../src/modules';
import { buildPrompt, parseExtraction, extractJson, PDF_TEXT_HEADING } from '../src/extraction/extract';

describe('extraction prompt', () => {
  it('lists every discipline, type and field', () => {
    const prompt = buildPrompt(MODULES, '8" PVC @ 0.40%', true);
    for (const m of MODULES) {
      expect(prompt).toContain(`DISCIPLINE "${m.id}"`);
      for (const t of m.types) expect(prompt).toContain(`type "${t.id}"`);
    }
    expect(prompt).toContain('"laneWidth"');
    expect(prompt).toContain('8" PVC @ 0.40%');
  });

  it('includes PDF text-layer regions under a labeled heading and marks them authoritative', () => {
    const prompt = buildPrompt(MODULES, 'NYSDOT typical', true, [
      { label: 'Page 3, region 1', text: "12'-0\" LANE\n2.0%" },
      { label: 'Page 3, region 2', text: '   ' },
    ]);
    expect(prompt).toContain(`${PDF_TEXT_HEADING}:`);
    expect(prompt).toContain("--- Page 3, region 1 ---\n12'-0\" LANE\n2.0%");
    expect(prompt).not.toContain('Page 3, region 2');
    expect(prompt).toMatch(/authoritative: when a number there conflicts with what you read from the image, use the number from that text/);
    expect(prompt.indexOf(PDF_TEXT_HEADING + ':')).toBeGreaterThan(prompt.indexOf('NYSDOT typical'));
  });

  it('omits the PDF section for images and scanned PDFs', () => {
    expect(buildPrompt(MODULES, '', true)).not.toContain(PDF_TEXT_HEADING);
    expect(buildPrompt(MODULES, '', true, [{ label: 'Page 1 (whole page)', text: '' }])).not.toContain(PDF_TEXT_HEADING);
  });
});

describe('parseExtraction', () => {
  it('accepts a valid MPT response and marks fields as AI-sourced', () => {
    const text = JSON.stringify({
      discipline: 'mpt',
      type: 'lane-closure',
      params: { speedMph: 45, lanesTotal: 2, laneWidth: 11, taperRatioOverride: 20 },
      confidence: { speedMph: 'high' },
      assumptions: ['Right lane closure'],
      unmapped: ['Flagger station'],
    });
    const r = parseExtraction(text, MODULES);
    expect(r.discipline).toBe('mpt');
    expect(r.params.speedMph).toBe(45);
    expect(r.sources.speedMph).toBe('ai');
    expect(r.sources.workLength).toBe('default');
    expect(r.unmapped).toEqual(['Flagger station']);
    const ev = evaluate(getSubtype(getModule('mpt'), r.type), r.params);
    expect(ev.ok).toBe(true);
  });

  it('tolerates code fences, numeric strings and comma thousands', () => {
    const text = 'Here you go:\n```json\n{"discipline":"structures","type":"cantilever-wall","params":{"topOfWallElev":"1,204.50","stemHeight":"12"}}\n```';
    const r = parseExtraction(text, MODULES);
    expect(r.params.topOfWallElev).toBe(1204.5);
    expect(r.params.stemHeight).toBe(12);
  });

  it('rejects out-of-range values back to defaults with an issue', () => {
    const text = JSON.stringify({ discipline: 'roadway', type: 'crowned', params: { laneWidth: 120, laneSlopePct: 2 } });
    const r = parseExtraction(text, MODULES);
    expect(r.sources.laneWidth).toBe('default');
    expect(r.sources.laneSlopePct).toBe('ai');
    expect(r.issues.join(' ')).toMatch(/Lane width/);
  });

  it('falls back to the first type for an unknown type', () => {
    const r = parseExtraction(JSON.stringify({ discipline: 'utilities', type: 'force-main', params: {} }), MODULES);
    expect(r.type).toBe('gravity-run');
    expect(r.issues.join(' ')).toMatch(/not recognized/);
  });

  it('validates list fields as a whole', () => {
    const text = JSON.stringify({
      discipline: 'utilities',
      type: 'gravity-run',
      params: {
        structures: [
          { name: 'A', kind: 'manhole', station: '100', rimElev: 50, sizeFt: 4, sumpFt: 0 },
          { name: 'B', kind: 'manhole', station: 300, rimElev: 49, sizeFt: 4, sumpFt: 0 },
        ],
        pipes: [{ diameterIn: 12, material: 'PVC', invUp: 44, invDown: 43 }],
      },
    });
    const r = parseExtraction(text, MODULES);
    expect(r.sources.structures).toBe('ai');
    expect((r.params.structures as { station: number }[])[0]!.station).toBe(100);
  });

  it('throws on an unknown discipline or no JSON', () => {
    expect(() => parseExtraction('{"discipline":"rail","params":{}}', MODULES)).toThrow(/Unknown discipline/);
    expect(() => extractJson('sorry, I cannot read this')).toThrow(/No JSON/);
  });
});
