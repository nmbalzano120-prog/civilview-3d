import { describe, it, expect } from 'vitest';
import { RULES, CHAPTERS, ruleLines, rulesDoc } from '../src/extraction/rules';
import { buildFaithfulPrompt } from '../src/extraction/prompt';
import type { WarningCode } from '../src/faithful/checks';
import { MODULES } from '../src/modules';
import readingRules from '../docs/READING-RULES.md?raw';

const TESTS = import.meta.glob<string>('./*.test.ts', { query: '?raw', import: 'default', eager: true });

/**
 * The rulebook (build Q14–Q18): every reading rule lives in one place, says where it was learned,
 * names the test that holds it, and the prompt and docs/READING-RULES.md are built from it.
 */
describe('the rulebook', () => {
  it('gives every rule a unique, readable id and a chapter', () => {
    const ids = RULES.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const r of RULES) {
      expect(r.id).toMatch(/^[a-z][a-z0-9-]*$/);
      expect(CHAPTERS).toContain(r.chapter);
    }
  });

  it('says where each rule was learned', () => {
    for (const r of RULES) expect(r.learnedFrom.trim().length, r.id).toBeGreaterThan(5);
  });

  /** The exact names of the tests in a file: it('…'), it("…"), it(`…`), it.fails(…). */
  const testNames = (body: string) =>
    [...body.matchAll(/\bit(?:\.fails)?\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/g)].map((m) => m[2]!.replace(/\\(['"`\\])/g, '$1'));

  it('names, for each rule, one test by its exact name, which holds the lesson', () => {
    for (const r of RULES) {
      const [file, name] = r.test.split(/: (.*)/s) as [string, string];
      const body = TESTS[file.replace(/^tests\//, './')];
      expect(body, `${r.id}: ${file}`).toBeDefined();
      expect(testNames(body!), `${r.id}: a test named exactly "${name}" in ${file}`).toContain(name);
    }
  });

  it('links a rule to the checks that catch a reply breaking it, where code can check it (Q16)', () => {
    const codes: WarningCode[] = RULES.flatMap((r) => r.checks ?? []);
    // the lessons the checks enforce are all covered by some rule
    for (const c of [
      'dimMismatch',
      'chainSum',
      'dimOffOutline',
      'labelMismatch',
      'overlap',
      'duplicateId',
      'emptyView',
      'levelMismatch',
      'phaseVsName',
      'widthMismatch',
      'lengthMismatch',
      'heightMismatch',
      'viewNotPlaced',
    ] satisfies WarningCode[])
      expect(codes).toContain(c);
  });

  it('puts every rule in the prompt, in rulebook order, the PDF rule only with PDF text', () => {
    const withText = buildFaithfulPrompt(MODULES, '', ['crop'], [{ label: 'crop', text: 'EL. 203.28' }]);
    const without = buildFaithfulPrompt(MODULES, '', ['crop'], []);
    let at = 0;
    for (const line of ruleLines({ pdfText: true })) {
      const i = withText.indexOf(line, at);
      expect(i, line.slice(0, 60)).toBeGreaterThan(at - 1);
      at = i + line.length;
    }
    const pdf = RULES.filter((r) => r.when === 'pdfText');
    expect(pdf.length).toBe(1);
    expect(without).not.toContain(pdf[0]!.text);
  });

  it('keeps docs/READING-RULES.md generated from the rulebook (npm run rules:doc)', () => {
    expect(readingRules).toBe(rulesDoc());
  });
});
