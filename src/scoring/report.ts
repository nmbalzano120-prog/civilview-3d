import type { RunResult } from './run';
import type { Score } from './score';

const frac = (a: number, b: number) => `${a}/${b}`;
const sum = (scores: Score[], f: (s: Score) => [number, number]) => scores.reduce<[number, number]>((t, s) => [t[0] + f(s)[0], t[1] + f(s)[1]], [0, 0]);

/**
 * A scored run as markdown for docs/reports/ (Q22): silent failures first, since any one fails the
 * run; then the score per drawing type from each sheet's worst read; then every read.
 */
export function runReport(r: RunResult, meta: { date: string; tokens: { input: number; output: number } }): string {
  const out: string[] = [`# Scored run, ${meta.date}`, ''];
  out.push(`${r.readsUsed} reads, ${meta.tokens.input.toLocaleString('en-US')} input and ${meta.tokens.output.toLocaleString('en-US')} output tokens.`);
  if (r.notRun.length) out.push('', `Not run (read cap): ${r.notRun.join(', ')}.`);
  if (r.skippedUnverified.length) out.push('', `Skipped (golden model not yet verified by the user): ${r.skippedUnverified.join(', ')}.`);

  out.push('', '## Silent failures', '');
  const silent = r.sheets.flatMap((s) => (s.worst?.silent ?? []).map((m) => `- ${s.id}: ${m.kind} "${m.what}" in ${m.view}`));
  const failed = r.sheets.filter((s) => s.failedReads).map((s) => `- ${s.id}: ${s.failedReads} of ${s.reads.length} reads failed outright`);
  out.push(...(silent.length || failed.length ? [...failed, ...silent] : ['None: every miss was reported to the user.']));

  out.push('', '## By drawing type', '', 'From each sheet\'s worst read.', '', '| Type | Sheets | Elements found | Phases right | Dimensions within tolerance | Callouts linked | Silent failures |', '|---|---|---|---|---|---|---|');
  for (const type of [...new Set(r.sheets.map((s) => s.type))]) {
    const sheets = r.sheets.filter((s) => s.type === type);
    const scores = sheets.flatMap((s) => (s.worst ? [s.worst] : []));
    const [ef, eg] = sum(scores, (s) => [s.elements.found, s.elements.golden]);
    const [pr, pg] = sum(scores, (s) => [s.phases.right, s.phases.golden]);
    const [dw, dg] = sum(scores, (s) => [s.dimensions.within, s.dimensions.golden]);
    const [cl, cr] = sum(scores, (s) => [s.callouts.linked, s.callouts.read]);
    const silentN = scores.reduce((n, s) => n + s.silent.length, 0) + sheets.filter((s) => s.failedReads).length;
    out.push(`| ${type} | ${sheets.length} | ${frac(ef, eg)} | ${frac(pr, pg)} | ${frac(dw, dg)} | ${frac(cl, cr)} | ${silentN} |`);
  }

  out.push('', '## Each read', '');
  for (const s of r.sheets)
    s.reads.forEach((read, i) =>
      out.push(
        read.ok
          ? `- ${s.id} #${i + 1} (${Math.round(read.ms / 1000)} s): elements ${frac(read.score.elements.found, read.score.elements.golden)}, dimensions ${frac(read.score.dimensions.within, read.score.dimensions.golden)}, ${read.score.misses.length} misses (${read.score.silent.length} silent)`
          : `- ${s.id} #${i + 1} (${Math.round(read.ms / 1000)} s): failed: ${read.error}`,
      ),
    );
  return out.join('\n') + '\n';
}
