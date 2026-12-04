// A scored run: reads each sheet in scripts/score/sheets.json through the Claude API, exactly as
// the app's Accurate mode does, and scores it against its golden model (SPEC "Test set, rulebook and
// agents"). Run with `npm run score` (needs CIVILVIEW_API_KEY or ANTHROPIC_API_KEY), or `npm run score -- --dry` to check the
// plumbing by playing each golden model back as the reply (no API calls, no report in docs/).
//   --only <id,id>   run only these sheets      --unverified   include unverified golden models
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import { parseFaithful } from '../../src/faithful/ir';
import { MAX_IMAGE_DIM, type Extractor } from '../../src/extraction/extract';
import { apiExtractor } from '../../src/scoring/apiExtractor';
import { scoringApiKey, SCORING_KEY_VARS } from '../../src/scoring/apiKey';
import { runScoring, type SheetCase, type DrawingType } from '../../src/scoring/run';
import { runReport } from '../../src/scoring/report';

const args = process.argv.slice(2);
const dry = args.includes('--dry');
const only = args.includes('--only') ? args[args.indexOf('--only') + 1]!.split(',') : null;

interface Entry { id: string; type: DrawingType; golden: string; crops: string[]; notes?: string; verified: boolean }
const manifest = JSON.parse(readFileSync('scripts/score/sheets.json', 'utf8')) as { sheets: Entry[] };
const tmp = mkdtempSync(join(tmpdir(), 'score-'));

/** A crop as the app would send it: a PDF page rendered to fit MAX_IMAGE_DIM, with its text layer. */
function crop(path: string, n: number): { blob: Blob; label: string; text: string } {
  const full = join('fixtures', path);
  if (!existsSync(full)) throw new Error(`${full} is missing: regenerate the synthetic sheets (see scripts/score/sheets.json) or upload the PDF.`);
  const out = join(tmp, `crop-${n}`);
  if (full.endsWith('.pdf')) {
    execFileSync('pdftoppm', ['-png', '-singlefile', '-scale-to', String(MAX_IMAGE_DIM), full, out]);
    const text = execFileSync('pdftotext', ['-layout', full, '-'], { encoding: 'utf8' });
    return { blob: new Blob([readFileSync(`${out}.png`)], { type: 'image/png' }), label: `${path} (whole page)`, text };
  }
  execFileSync('convert', [full, '-resize', `${MAX_IMAGE_DIM}x${MAX_IMAGE_DIM}>`, `${out}.png`]);
  return { blob: new Blob([readFileSync(`${out}.png`)], { type: 'image/png' }), label: path, text: '' };
}

const cases: SheetCase[] = manifest.sheets
  .filter((e) => !only || only.includes(e.id))
  .map((e, i) => {
    const g = parseFaithful(JSON.parse(readFileSync(join('tests/fixtures', e.golden), 'utf8')));
    if (!g.ok) throw new Error(`${e.golden}: ${g.issues.join('; ')}`);
    const crops = e.crops.map((c, k) => crop(c, i * 10 + k));
    return {
      id: e.id,
      type: e.type,
      golden: g.model,
      crops: crops.map((c) => ({ label: c.label, blob: c.blob })),
      pdfText: crops.filter((c) => c.text.trim()).map((c) => ({ label: c.label, text: c.text })),
      notes: e.notes,
      verified: e.verified,
    };
  });

const tokens = { input: 0, output: 0 };
let extractor: Extractor;
if (dry) {
  // plays the golden model back: checks crops, prompt, parsing and scoring without the API
  let k = 0;
  const order = cases.flatMap((c) => [c, c, c]);
  extractor = { available: async () => true, maxImages: async () => null, run: async () => JSON.stringify({ model: order[k++]!.golden }) };
} else {
  const apiKey = scoringApiKey(process.env);
  if (!apiKey) {
    console.error(`No API key: set ${SCORING_KEY_VARS.join(' or ')} (see docs/SPEC.md, "Test set, rulebook and agents"), or run with --dry.`);
    process.exit(2);
  }
  extractor = apiExtractor(new Anthropic({ apiKey }), { onUsage: (u) => ((tokens.input += u.input_tokens), (tokens.output += u.output_tokens)) });
}
// keep every raw reply beside the crops, so a miss can be traced to what the model actually wrote
let replyNo = 0;
const inner = extractor;
extractor = { ...inner, run: async (...a: Parameters<Extractor['run']>) => {
  const reply = await inner.run(...a);
  writeFileSync(join(tmp, `reply-${++replyNo}.json`), typeof reply === 'string' ? reply : JSON.stringify(reply));
  return reply;
} };
console.log(`Crops and raw replies: ${tmp}`);

const result = await runScoring(cases, extractor, {
  includeUnverified: args.includes('--unverified'),
  onRead: (id, n, r) => console.log(`${id} #${n}: ${r.ok ? `${r.score.misses.length} misses, ${r.score.silent.length} silent` : `failed: ${r.error}`} (${Math.round(r.ms / 1000)} s)`),
});
const date = new Date().toISOString().slice(0, 10);
const md = runReport(result, { date, tokens });
const reportPath = dry ? join(tmp, 'report.md') : `docs/reports/${date}-scored-run.md`;
writeFileSync(reportPath, md);
if (!dry) {
  for (const line of md.split('\n').filter((l) => /^\| (?!Type|---)/.test(l))) appendFileSync('docs/reports/SCOREBOARD.md', `| ${date} ${line.slice(2)}\n`);
}
console.log(`\n${md}\nReport: ${reportPath}`);
