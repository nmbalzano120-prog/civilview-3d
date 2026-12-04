import { describe, it, expect } from 'vitest';
import st55 from './fixtures/test2-st55.json';
import { MODULES, getModule, getSubtype, evaluate } from '../src/modules';
import { MATERIAL_KEYS } from '../src/core/types';
import { buildFaithfulPrompt, PDF_TEXT_HEADING } from '../src/extraction/prompt';
import { parseFaithfulExtraction, parsePresetSuggestion, extractFaithful, extractJson, FaithfulReplyError, TruncatedError, MAX_CROPS, cropLimit, type Extractor } from '../src/extraction/extract';

describe('faithful extraction prompt', () => {
  const prompt = buildFaithfulPrompt(MODULES, '8" PVC @ 0.40%', ['Page 38, region 1', 'Page 38, region 2']);

  it('asks for what the drawing shows, never the closest type', () => {
    expect(prompt).toMatch(/exactly what the drawing shows/i);
    expect(prompt).toMatch(/never substitute/i);
    expect(prompt).toMatch(/never invent/i);
  });

  it('describes the faithful model: views, outlines with arcs, bands, anchors, flags, dimensions, phases', () => {
    for (const key of ['"views"', '"elements"', '"outline"', '"arcMid"', '"band"', '"anchor"', '"endCut"', '"flags"', '"dimensions"', '"phase"', '"conf"', '"continues"'])
      expect(prompt).toContain(key);
    for (const p of ['existing', 'remove', 'new', 'temporary']) expect(prompt).toContain(`"${p}"`);
    for (const a of ['"u"', '"v"', '"aligned"', '"radius"']) expect(prompt).toContain(a);
  });

  it('asks for every callout per crop, references to add, and which image each view came from', () => {
    for (const key of ['"callouts"', '"references"', '"image"', '"modeled"', '"labeled"', '"flagged"', '"target"']) expect(prompt).toContain(key);
    expect(prompt).toMatch(/every piece of text on each crop/i);
  });

  it('asks for bars with marks decoded from the bar list, elevations, and how two sections of one cut line up', () => {
    for (const key of ['"bars"', '"mark"', '"decoded"', '"size"', '"spacing"', '"embedment"', '"levels"', '"self"']) expect(prompt).toContain(key);
    expect(prompt).toMatch(/presentation only/i);
  });

  it('covers what the generalization sheets need: plan shapes raised by their elevation, stages, tables', () => {
    expect(prompt).toMatch(/pedestal/i);
    expect(prompt).toMatch(/same id in the elevation/i);
    expect(prompt).toMatch(/stage/i);
    expect(prompt).toMatch(/table/i);
    expect(prompt).toMatch(/projection/i);
  });

  it('puts witness points on the measured objects, not the dimension line, and leaves details unanchored (a real ST-32 reply)', () => {
    expect(prompt).toMatch(/never on the dimension line itself/);
    expect(prompt).toMatch(/enlarged detail .* no "anchor"/);
  });

  it('asks for a height stated in plan, as written, only when no section or elevation draws it (Q8)', () => {
    expect(prompt).toContain('"height": {"value": <ft>, "label": "<as written>", "bottom": <ft>}');
    expect(prompt).toMatch(/plan element.*height.*stated.*no section or elevation draws it/i);
  });

  it('tells Claude how an elevation of a lone section lines up, so it gives the section its length (Q8)', () => {
    expect(prompt).toMatch(/no plan, an elevation of the section anchors with "ref".*"self"/i);
  });

  it('lists every material key and says what to do when none fits', () => {
    for (const k of MATERIAL_KEYS) expect(prompt).toContain(k);
    expect(prompt).toMatch(/drawing's own material text/);
  });

  it('names each attached image by its crop', () => {
    expect(prompt).toContain('Image 1: Page 38, region 1');
    expect(prompt).toContain('Image 2: Page 38, region 2');
  });

  it('offers the subtype catalog only as an optional suggestion for a genuine match', () => {
    expect(prompt).toContain('"presetSuggestion"');
    expect(prompt).toMatch(/only if the detail genuinely is one of these/i);
    for (const m of MODULES) for (const t of m.types) expect(prompt).toContain(`type "${t.id}"`);
  });

  it('includes the user notes', () => {
    expect(prompt).toContain('8" PVC @ 0.40%');
  });

  it('includes PDF text-layer regions under a labeled heading and marks them authoritative', () => {
    const p = buildFaithfulPrompt(MODULES, 'NYSDOT typical', ['Page 3, region 1', 'Page 3, region 2'], [
      { label: 'Page 3, region 1', text: "12'-0\" LANE\n2.0%" },
      { label: 'Page 3, region 2', text: '   ' },
    ]);
    expect(p).toContain(`${PDF_TEXT_HEADING}:`);
    expect(p).toContain("--- Page 3, region 1 ---\n12'-0\" LANE\n2.0%");
    expect(p).not.toContain('--- Page 3, region 2 ---');
    expect(p).toMatch(/authoritative: when a number there conflicts with what you read from the image, use the number from that text/);
  });

  it('omits the PDF section for images and scanned PDFs', () => {
    expect(buildFaithfulPrompt(MODULES, '', ['Image']).includes(PDF_TEXT_HEADING)).toBe(false);
  });
});

describe('parsing a faithful reply', () => {
  it('accepts the Test 2 golden model', () => {
    const r = parseFaithfulExtraction(JSON.stringify({ model: st55 }), MODULES);
    expect(r.mode).toBe('faithful');
    expect(r.model.views.map((v) => v.type)).toEqual(['plan', 'section', 'elevation']);
    expect(r.presetSuggestion).toBeUndefined();
    expect(r.notes).toEqual([]);
  });

  it('tolerates code fences and prose around the JSON', () => {
    const r = parseFaithfulExtraction('Here it is:\n```json\n' + JSON.stringify({ model: st55 }) + '\n```', MODULES);
    expect(r.model.views.length).toBe(3);
  });

  it('keeps a valid preset suggestion with its params checked field by field', () => {
    const presetSuggestion = { discipline: 'mpt', type: 'lane-closure', params: { speedMph: 45, lanesTotal: 2, laneWidth: 11 } };
    const r = parseFaithfulExtraction(JSON.stringify({ model: st55, presetSuggestion }), MODULES);
    expect(r.presetSuggestion?.type).toBe('lane-closure');
    expect(r.presetSuggestion?.sources.speedMph).toBe('ai');
    expect(r.presetSuggestion?.sources.workLength).toBe('default');
    const s = r.presetSuggestion!;
    expect(evaluate(getSubtype(getModule(s.discipline), s.type), s.params).ok).toBe(true);
  });

  it('drops a suggestion naming an unknown discipline, keeping the model', () => {
    const r = parseFaithfulExtraction(JSON.stringify({ model: st55, presetSuggestion: { discipline: 'rail', type: 'x', params: {} } }), MODULES);
    expect(r.presetSuggestion).toBeUndefined();
    expect(r.notes.join(' ')).toMatch(/rail/);
  });

  it('drops a suggestion naming an unknown type: never falls back to the first type', () => {
    const r = parseFaithfulExtraction(JSON.stringify({ model: st55, presetSuggestion: { discipline: 'utilities', type: 'force-main', params: {} } }), MODULES);
    expect(r.presetSuggestion).toBeUndefined();
    expect(r.notes.join(' ')).toMatch(/force-main/);
  });

  it('rejects an invalid model with the schema issues, so it can be asked again', () => {
    const bad = { model: { views: [{ id: 'v', type: 'section', elements: [{ id: 'a', name: 'A', material: 'x', outline: [{ at: [0, 0] }] }] }] } };
    try {
      parseFaithfulExtraction(JSON.stringify(bad), MODULES);
      throw new Error('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(FaithfulReplyError);
      expect((e as FaithfulReplyError).issues.join()).toMatch(/views\.0\.elements\.0\.outline/);
    }
  });

  it('rejects a reply with no JSON', () => {
    expect(() => extractJson('sorry, I cannot read this')).toThrow(/No JSON/);
    expect(() => parseFaithfulExtraction('sorry', MODULES)).toThrow(FaithfulReplyError);
  });
});

describe('preset suggestion validation', () => {
  it('tolerates numeric strings and comma thousands', () => {
    const r = parsePresetSuggestion({ discipline: 'structures', type: 'cantilever-wall', params: { topOfWallElev: '1,204.50', stemHeight: '12' } }, MODULES);
    if (!r.ok) throw new Error(r.reason);
    expect(r.result.params.topOfWallElev).toBe(1204.5);
    expect(r.result.params.stemHeight).toBe(12);
  });

  it('puts out-of-range values back to defaults with an issue', () => {
    const r = parsePresetSuggestion({ discipline: 'roadway', type: 'crowned', params: { laneWidth: 120, laneSlopePct: 2 } }, MODULES);
    if (!r.ok) throw new Error(r.reason);
    expect(r.result.sources.laneWidth).toBe('default');
    expect(r.result.sources.laneSlopePct).toBe('ai');
    expect(r.result.issues.join(' ')).toMatch(/Lane width/);
  });

  it('validates list fields as a whole', () => {
    const r = parsePresetSuggestion(
      {
        discipline: 'utilities',
        type: 'gravity-run',
        params: {
          structures: [
            { name: 'A', kind: 'manhole', station: '100', rimElev: 50, sizeFt: 4, sumpFt: 0 },
            { name: 'B', kind: 'manhole', station: 300, rimElev: 49, sizeFt: 4, sumpFt: 0 },
          ],
          pipes: [{ diameterIn: 12, material: 'PVC', invUp: 44, invDown: 43 }],
        },
      },
      MODULES,
    );
    if (!r.ok) throw new Error(r.reason);
    expect(r.result.sources.structures).toBe('ai');
    expect((r.result.params.structures as { station: number }[])[0]!.station).toBe(100);
  });
});

describe('extractFaithful: one retry, then a clear error', () => {
  const good = JSON.stringify({ model: st55 });
  const bad = '{"model": {"views": []}}';
  function fake(replies: (string | Error)[]) {
    const prompts: string[] = [];
    const ex: Extractor = {
      available: async () => true,
      maxImages: async () => 20,
      run: async (prompt) => {
        prompts.push(prompt);
        const r = replies.shift();
        if (r instanceof Error) throw r;
        return r ?? '';
      },
    };
    return { ex, prompts };
  }
  const input = { images: [], notes: '', mode: 'accurate' as const };

  it('returns the first valid reply without asking again', async () => {
    const { ex, prompts } = fake([good]);
    const r = await extractFaithful(ex, 'PROMPT', input, MODULES);
    expect(r.model.views.length).toBe(3);
    expect(prompts).toEqual(['PROMPT']);
  });

  it('says when it is asking again, so the panel can show it', async () => {
    const { ex } = fake([bad, good]);
    const why: string[] = [];
    await extractFaithful(ex, 'PROMPT', input, MODULES, undefined, undefined, (w) => why.push(w));
    expect(why.length).toBe(1);
    expect(why[0]).toMatch(/not valid/);
    const once: string[] = [];
    await extractFaithful(fake([good]).ex, 'PROMPT', input, MODULES, undefined, undefined, (w) => once.push(w));
    expect(once).toEqual([]);
  });

  it('asks once more for compact JSON when the reply is invalid, naming what was wrong', async () => {
    const { ex, prompts } = fake([bad, good]);
    const r = await extractFaithful(ex, 'PROMPT', input, MODULES);
    expect(r.model.views.length).toBe(3);
    expect(prompts.length).toBe(2);
    expect(prompts[1]).toContain('PROMPT');
    expect(prompts[1]).toMatch(/previous reply was not valid/i);
    expect(prompts[1]).toMatch(/views/);
    expect(prompts[1]).toMatch(/compact/i);
  });

  it('names what was wrong in plain sentences, without a doubled period', async () => {
    const why: string[] = [];
    // a reply with no JSON at all: its issue already ends with a period
    await extractFaithful(fake(['no json here', good]).ex, 'PROMPT', input, MODULES, undefined, undefined, (w) => why.push(w));
    expect(why[0]).toMatch(/not valid: .*[^.]\.$/);
    expect(why[0]).not.toContain('..');
  });

  it('asks again when the reply was cut off', async () => {
    const { ex, prompts } = fake([new TruncatedError(), good]);
    await extractFaithful(ex, 'PROMPT', input, MODULES);
    expect(prompts[1]).toMatch(/cut off/i);
  });

  it('gives up after the second bad reply with the issues', async () => {
    const { ex } = fake([bad, bad]);
    await expect(extractFaithful(ex, 'PROMPT', input, MODULES)).rejects.toThrow(/couldn't be read as a model/i);
  });

  it('does not retry other errors (declined, rate limited)', async () => {
    const declined = Object.assign(new Error('nope'), { code: 'not_granted' });
    const { ex, prompts } = fake([declined]);
    await expect(extractFaithful(ex, 'PROMPT', input, MODULES)).rejects.toBe(declined);
    expect(prompts.length).toBe(1);
  });
});

describe('crop limit', () => {
  it('allows up to 4 crops, fewer when the image limit is lower', () => {
    expect(MAX_CROPS).toBe(4);
    expect(cropLimit(20)).toBe(4);
    expect(cropLimit(2)).toBe(2);
    expect(cropLimit(null)).toBe(4);
  });
});
