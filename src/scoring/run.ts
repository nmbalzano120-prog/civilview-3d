import { MODULES } from '../modules';
import { extractFaithful, type Extractor } from '../extraction/extract';
import { buildFaithfulPrompt, type PdfTextRegion } from '../extraction/prompt';
import type { FaithfulModel } from '../faithful/ir';
import { scoreRead, type Score } from './score';

/** The drawing types the scoreboard keeps a score for (SPEC "Test set, rulebook and agents", Q9). */
export type DrawingType = 'structures' | 'roadway' | 'mpt' | 'utilities' | 'drainage' | 'standard' | 'scan';

/** One sheet to read: its golden model and the crops a user would give the app. */
export interface SheetCase {
  id: string;
  type: DrawingType;
  golden: FaithfulModel;
  crops: { label: string; blob: Blob }[];
  notes?: string;
  pdfText?: PdfTextRegion[];
  /** Checked by the user against the sheet; unverified golden models don't count (Q11). */
  verified: boolean;
}

export type ReadResult = { ok: true; score: Score; ms: number } | { ok: false; error: string; ms: number };

export interface SheetResult {
  id: string;
  type: DrawingType;
  reads: ReadResult[];
  failedReads: number;
  /** The worst read's score; null when a read failed outright (a failed read is the worst). */
  worst: Score | null;
}

export interface RunResult {
  sheets: SheetResult[];
  readsUsed: number;
  /** Sheets left out because the read cap would be passed. */
  notRun: string[];
  skippedUnverified: string[];
}

/** Reads per sheet: Claude's reads vary, so each sheet is read 3 times and scored on the worst (Q13). */
export const READS_PER_SHEET = 3;
/** Reads per run (Q19); an agent asks the user before going past it. */
export const READ_CAP = 48;

/** Overall share found: elements, phases and dimensions together. */
const share = (s: Score) => {
  const got = s.elements.found + s.phases.right + s.dimensions.within;
  const all = s.elements.golden + s.phases.golden + s.dimensions.golden;
  return all ? got / all : 1;
};

/** The worse of two scores: more silent failures first, then less found. */
const worse = (a: Score, b: Score) => (a.silent.length !== b.silent.length ? (a.silent.length > b.silent.length ? a : b) : share(a) <= share(b) ? a : b);

export async function runScoring(
  cases: SheetCase[],
  extractor: Extractor,
  opts: { cap?: number; includeUnverified?: boolean; now?: () => number; onRead?: (sheet: string, n: number, r: ReadResult) => void } = {},
): Promise<RunResult> {
  const cap = opts.cap ?? READ_CAP;
  const now = opts.now ?? Date.now;
  const run = cases.filter((c) => c.verified || opts.includeUnverified);
  const result: RunResult = { sheets: [], readsUsed: 0, notRun: [], skippedUnverified: cases.filter((c) => !run.includes(c)).map((c) => c.id) };
  for (const c of run) {
    // never start a sheet the cap won't let finish: a partial sheet can't be scored on its worst read
    if (result.readsUsed + READS_PER_SHEET > cap) {
      result.notRun.push(c.id);
      continue;
    }
    const prompt = buildFaithfulPrompt(MODULES, c.notes ?? '', c.crops.map((x) => x.label), c.pdfText ?? []);
    const reads: ReadResult[] = [];
    for (let n = 1; n <= READS_PER_SHEET; n++) {
      const t0 = now();
      let r: ReadResult;
      try {
        const ex = await extractFaithful(extractor, prompt, { images: c.crops.map((x) => x.blob), notes: c.notes ?? '', mode: 'accurate' }, MODULES);
        r = { ok: true, score: scoreRead(c.golden, ex.model), ms: now() - t0 };
      } catch (e) {
        r = { ok: false, error: e instanceof Error ? e.message : String(e), ms: now() - t0 };
      }
      result.readsUsed++;
      reads.push(r);
      opts.onRead?.(c.id, n, r);
    }
    const scores = reads.flatMap((r) => (r.ok ? [r.score] : []));
    const failedReads = reads.length - scores.length;
    result.sheets.push({ id: c.id, type: c.type, reads, failedReads, worst: failedReads ? null : scores.reduce(worse) });
  }
  return result;
}
