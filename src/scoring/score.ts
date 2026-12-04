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

type Dim = View['dimensions'][number];
type Norm = (p: readonly [number, number]) => [number, number];
/** Places a point within its view's extent (0 to 1 each way), so a read's choice of origin and any scaling don't matter. */
function viewNorm(v: View): Norm {
  const pts = v.elements.flatMap((e) => (e.outline ?? e.band?.path ?? []).map((x) => x.at));
  if (!pts.length) return (p) => [p[0], p[1]];
  const [x0, x1] = [Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0]))];
  const [y0, y1] = [Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))];
  return (p) => [(p[0] - x0) / (x1 - x0 || 1), (p[1] - y0) / (y1 - y0 || 1)];
}
/** Concrete is concrete: "concrete" and "concreteNew" name one material (the phase says new or existing). */
const family = (m: string) => (m === 'concreteNew' ? 'concrete' : m);
/** The read's dimension string in the golden one's place: same axis, and the same label (however the read split
 *  the string) or the same number of segments with the same witness points, each placed within its own view:
 *  along the string's axis within 5% of the view for a u or v string, within 8% either way for an aligned one. */
const sameString = (g: Dim, d: Dim, gN: Norm, rN: Norm) =>
  d.axis === g.axis &&
  (g.labels.some((l) => l && d.labels.some((x) => norm(x) === norm(l))) ||
    (d.values.length === g.values.length &&
    g.points.every((p, i) => {
      if (!d.points[i]) return false;
      const [a, b] = [gN(p), rN(d.points[i]!)];
      // what a u or v string measures is its witnesses' place along that axis; where along the other they sit is free
      if (g.axis === 'u') return Math.abs(a[0] - b[0]) <= 0.05;
      if (g.axis === 'v') return Math.abs(a[1] - b[1]) <= 0.05;
      return Math.hypot(a[0] - b[0], a[1] - b[1]) <= 0.08;
    })));

type El = View['elements'][number];
/**
 * Golden to read elements, each read element used once: a maximum matching over pairs whose name fits
 * (half the golden words or more), tried best fit first so the closest name wins when both are possible;
 * then what is left pairs by material and place.
 */
function pairElements(golden: El[], read: El[], gN: Norm, rN: Norm): Map<El, El> {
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
  const pairs = new Map([...owner].map(([re, ge]) => [ge, re]));
  // a part the sheet does not name ("1", "base section (unlabeled)") can't pair by name: pair what is left by
  // material and place, each centre placed within its own view, so the read's origin and scale don't matter;
  // near means within 15% of the view
  const centre = (e: El, n: Norm): [number, number] | null => {
    const o = (e.outline ?? e.band?.path ?? []).map((v) => n(v.at));
    return o.length ? [o.reduce((t, p) => t + p[0], 0) / o.length, o.reduce((t, p) => t + p[1], 0) / o.length] : null;
  };
  const gAt = (e: El) => centre(e, gN), rAt = (e: El) => centre(e, rN);
  const takenRead = new Set(pairs.values());
  const near = golden
    .filter((ge) => !pairs.has(ge))
    .flatMap((ge) => read.filter((re) => !takenRead.has(re) && family(re.material) === family(ge.material)).map((re) => {
      const a = gAt(ge), b = rAt(re);
      return { ge, re, d: a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : Infinity };
    }))
    .filter((c) => c.d <= 0.15)
    .sort((a, b) => a.d - b.d);
  for (const { ge, re } of near) if (!pairs.has(ge) && !takenRead.has(re)) (pairs.set(ge, re), takenRead.add(re));
  return pairs;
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
    const gN = viewNorm(g), rN = viewNorm(r);
    const pairs = pairElements(g.elements, r.elements, gN, rN);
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
        // a value both sides had to measure off the drawing is reported when the read marks its own "scaled":
        // the app lists every scaled dimension for the user to verify
        const caught =
          warnings.some((w) => DIM_CODES.has(w.code) && near.some((d) => w.ids.includes(d.id))) ||
          mentioned(label) ||
          (gd.conf === 'scaled' && r.dimensions.some((d) => d.conf === 'scaled' && sameString(gd, d, gN, rN)));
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
