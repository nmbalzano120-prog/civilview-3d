import type { FaithfulModel, View } from '../faithful/ir';
import { evaluateFaithful } from '../faithful';
import { buildChecklist } from '../faithful/checklist';

/**
 * Scoring a read against its golden model (SPEC "Test set, rulebook and agents", Q8 and Q21). Test
 * tooling only: the app never imports it.
 *
 * A **miss** is something in the golden model the read lacks or gets wrong. It is **caught** when the
 * app tells the user: a check's warning on the item, a flag, or a checklist problem that names it.
 * A miss that nothing reports is a **silent failure**, which fails a run outright.
 */
export interface Miss {
  kind: 'view' | 'element' | 'phase' | 'dimension' | 'scaled';
  /** The golden view's id. */
  view: string;
  /** What was missed, as the golden model names it (element name, dimension label, view title). */
  what: string;
  caught: boolean;
}

export interface Score {
  views: { golden: number; found: number };
  elements: { golden: number; found: number };
  phases: { golden: number; right: number };
  dimensions: { golden: number; within: number };
  /** The read's own callouts, and how many link to something in it. */
  callouts: { read: number; linked: number };
  misses: Miss[];
  silent: Miss[];
}

/** A labeled dimension must match to 1/16" (Q21). */
export const LABELED_TOL = 1 / 192;
/** A scaled one within 5% or 1", whichever is larger. */
export const scaledTol = (value: number) => Math.max(0.05 * Math.abs(value), 1 / 12);

const DIM_CODES = new Set(['dimMismatch', 'labelMismatch', 'chainSum', 'dimOffOutline']);

const words = (t: string) => new Set(t.toUpperCase().split(/[^A-Z0-9]+/).filter((w) => w.length > 1));
const norm = (t: string) => t.toUpperCase().replace(/\s+/g, ' ').trim();

/** Phase words in a name ("Existing girder G8"): the phase is scored on its own, so pairing ignores them. */
const PHASE_WORDS = new Set(['EXISTING', 'EXIST', 'EX', 'PROPOSED', 'PROP', 'NEW', 'TEMPORARY', 'TEMP', 'REMOVE', 'REMOVED']);
const nameWords = (t: string) => {
  const all = words(t);
  const kept = new Set([...all].filter((w) => !PHASE_WORDS.has(w)));
  return kept.size ? kept : all;
};

/** Share of a's words that b has: 1 when every word of a name appears in b. Used to pair elements. */
function covered(a: string, b: string): number {
  const wa = nameWords(a);
  if (!wa.size) return 0;
  const wb = nameWords(b);
  return [...wa].filter((w) => wb.has(w)).length / wa.size;
}

/**
 * Does `text` tell the user about `item`? Only when it leads with it, the way the app's flags and
 * problems are written: `Proposed pedestal: height not shown`, `Proposed pedestal is drawn only…`,
 * `"4'-0" MIN." is linked to…`. A word shared in passing ("bottom of footing") names nothing.
 */
function leadsWith(text: string, item: string): boolean {
  const t = norm(text).replace(/^⚑\s*/, '');
  const i = norm(item);
  if (!i) return false;
  return t.startsWith(`"${i}"`) || [':', ' IS ', "'S ", ' (', ',', '.'].some((after) => t.startsWith(i + after)) || t === i;
}

type El = View['elements'][number];
/**
 * Golden to read elements, each read element used once: a maximum matching over pairs whose name fits
 * (half the golden words or more), tried best fit first so the closest name wins when both are possible.
 */
function pairElements(golden: El[], read: El[]): Map<El, El> {
  const fit = (ge: El, re: El) => covered(ge.name, re.name) + (re.id.toLowerCase() === ge.id.toLowerCase() ? 0.01 : 0);
  const options = new Map(golden.map((ge) => [ge, read.map((re) => ({ re, f: fit(ge, re) })).filter((c) => c.f >= 0.5).sort((a, b) => b.f - a.f).map((c) => c.re)]));
  const owner = new Map<El, El>(); // read -> golden
  const tryPair = (ge: El, seen: Set<El>): boolean => {
    for (const re of options.get(ge)!) {
      if (seen.has(re)) continue;
      seen.add(re);
      const held = owner.get(re);
      if (!held || tryPair(held, seen)) {
        owner.set(re, ge);
        return true;
      }
    }
    return false;
  };
  for (const ge of golden) tryPair(ge, new Set());
  return new Map([...owner].map(([re, ge]) => [ge, re]));
}

/** Pair each golden view with a read view of the same type: same title first, else in order. */
function matchViews(golden: View[], read: View[]): Map<View, View | undefined> {
  const used = new Set<View>();
  const out = new Map<View, View | undefined>();
  const take = (g: View, pick: (r: View) => boolean) => {
    const r = read.find((x) => !used.has(x) && x.type === g.type && pick(x));
    if (r) {
      used.add(r);
      out.set(g, r);
    }
    return r;
  };
  for (const g of golden) take(g, (r) => !!g.title && norm(r.title ?? '') === norm(g.title));
  for (const g of golden) if (!out.has(g)) take(g, () => true) ?? out.set(g, undefined);
  return out;
}

export function scoreRead(golden: FaithfulModel, read: FaithfulModel): Score {
  const ev = evaluateFaithful(read);
  const warnings = ev.ok ? ev.warnings : [];
  const sceneFlags = ev.ok ? ev.scene.tags.filter((t) => t.kind === 'flag').map((t) => t.text) : [];
  const checklist = buildChecklist(read);
  // everything the app tells the user in words
  const said = [...sceneFlags, ...read.views.flatMap((v) => v.flags.map((f) => f.text)), ...checklist.problems, ...warnings.map((w) => w.message)];
  const mentioned = (item: string) => said.some((t) => leadsWith(t, item));

  const misses: Miss[] = [];
  const score: Score = {
    views: { golden: golden.views.length, found: 0 },
    elements: { golden: 0, found: 0 },
    phases: { golden: 0, right: 0 },
    dimensions: { golden: 0, within: 0 },
    callouts: { read: 0, linked: 0 },
    misses,
    silent: [],
  };

  for (const [g, r] of matchViews(golden.views, read.views)) {
    score.elements.golden += g.elements.length;
    score.phases.golden += g.elements.length;
    score.dimensions.golden += g.dimensions.reduce((n, d) => n + d.values.length, 0);
    if (!r) {
      misses.push({ kind: 'view', view: g.id, what: g.title ?? g.id, caught: mentioned(g.title ?? g.id) });
      continue;
    }
    score.views.found++;

    // elements: by what they are called, every word of the golden name in the read's. Pair as many as can
    // be paired, best fit first: one greedy pick ("G8" taken by a read "GIRDER (between G8 and G14)") must
    // not leave another golden element unpaired when a full pairing exists
    const pairs = pairElements(g.elements, r.elements);
    // a sheet with no existing/proposed marking shows the final condition: a read that says so, and so gives
    // every element one phase, has told the user the phases are not on the sheet (rule "phase-not-stated")
    const phaseUnstated =
      r.flags.some((f) => /^PHASE NOT STATED\b/.test(norm(f.text))) && new Set(r.elements.map((e) => e.phase)).size <= 1;
    for (const ge of g.elements) {
      const re = pairs.get(ge);
      if (!re) {
        misses.push({ kind: 'element', view: g.id, what: ge.name, caught: mentioned(ge.name) });
        continue;
      }
      score.elements.found++;
      if (re.phase === ge.phase) score.phases.right++;
      else misses.push({ kind: 'phase', view: g.id, what: ge.name, caught: phaseUnstated || warnings.some((w) => w.code === 'phaseVsName' && w.ids.includes(re.id)) });
    }

    // dimension segments: a read segment on the same axis with the value, to the tolerance; each read
    // segment answers one golden segment, so a second 12'-0" read wrong can't hide behind the first
    const usedSeg = new Set<string>();
    for (const gd of g.dimensions) {
      gd.values.forEach((value, i) => {
        const label = gd.labels[i]!;
        const tol = gd.conf === 'scaled' ? scaledTol(value) : LABELED_TOL;
        let hit: (typeof r.dimensions)[number] | undefined;
        for (const d of r.dimensions.filter((x) => x.axis === gd.axis)) {
          const k = d.values.findIndex((v, j) => !usedSeg.has(`${d.id}#${j}`) && Math.abs(v - value) <= tol);
          if (k >= 0) {
            usedSeg.add(`${d.id}#${k}`);
            hit = d;
            break;
          }
        }
        if (hit) {
          score.dimensions.within++;
          if (gd.conf === 'scaled' && hit.conf !== 'scaled') misses.push({ kind: 'scaled', view: g.id, what: label, caught: false });
          return;
        }
        // caught when a dimension check fires on the read's dimension in the golden one's place
        const near = r.dimensions.filter((d) => d.axis === gd.axis && (d.labels.some((l) => norm(l) === norm(label)) || Math.hypot(d.points[0]![0] - gd.points[0]![0], d.points[0]![1] - gd.points[0]![1]) <= 2));
        const caught = warnings.some((w) => DIM_CODES.has(w.code) && near.some((d) => w.ids.includes(d.id))) || mentioned(label);
        misses.push({ kind: 'dimension', view: g.id, what: label, caught });
      });
    }
  }

  const ids = new Set(read.views.flatMap((v) => [...v.elements, ...v.annotations, ...v.dimensions, ...v.bars, ...v.levels, ...v.flags].map((x) => x.id)));
  for (const c of read.views.flatMap((v) => v.callouts)) {
    score.callouts.read++;
    if (c.ids.length && c.ids.every((id) => ids.has(id))) score.callouts.linked++;
  }
  score.silent = misses.filter((m) => !m.caught);
  return score;
}
