import { describe, it, expect } from 'vitest';
import { parseFaithfulExtraction, FaithfulReplyError } from '../src/extraction/extract';
import { evaluateFaithful } from '../src/faithful';
import { buildChecklist } from '../src/faithful/checklist';
import { fmtFtIn } from '../src/core/geom';
import { MODULES } from '../src/modules';

/**
 * Reply fuzzing (.claude/agents/reply-fuzzer.md): start from good replies, break them, and prove the
 * break is caught. Each seed is a golden model (wrapped as a reply, {"model": …}) or a real reply. Each
 * mutation goes through the app's own path: parseFaithfulExtraction → evaluateFaithful → buildChecklist.
 *
 * A mutation is caught when the reply is rejected, or when something new (a warning, a flag or a
 * checklist problem that the unmutated seed doesn't have) points at the mutated item. Anything else is a
 * silent failure: a wrong model shown as a good one.
 *
 * Every mutation is seeded (mulberry32 keyed on kind + seed name), so each run breaks the same thing.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

const GLOBS = {
  ...import.meta.glob<{ default: unknown }>('./fixtures/*.json', { eager: true }),
  ...import.meta.glob<{ default: unknown }>('./fixtures/generalization/*.json', { eager: true }),
  ...import.meta.glob<{ default: unknown }>('./fixtures/real/*.json', { eager: true }),
};

interface Seed {
  name: string;
  /** The reply as Claude sends it: {"model": …}. Golden models are wrapped. */
  reply: Json;
}

const SEEDS: Seed[] = Object.entries(GLOBS)
  .map(([path, mod]) => {
    const name = path.split('/').pop()!.replace('.json', '');
    const json = mod.default as Json;
    return { name, reply: path.includes('/real/') ? json : { model: json } };
  })
  .sort((a, b) => a.name.localeCompare(b.name));

/* ------------------------------------------------------------------ the pipeline and "caught" */

interface Seen {
  warnings: string[];
  flags: { text: string; ref?: string }[];
  problems: string[];
}

function run(text: string): Seen | 'rejected' {
  let model;
  try {
    model = parseFaithfulExtraction(text, MODULES).model;
  } catch (e) {
    if (e instanceof FaithfulReplyError) return 'rejected';
    throw e;
  }
  const r = evaluateFaithful(model);
  if (!r.ok) return 'rejected';
  return {
    // a warning is keyed by what it is and what it names: a message that only changes wording isn't new
    warnings: r.warnings.map((w) => `${w.code}|${w.ids.join(',')}`),
    flags: r.scene.tags.filter((t) => t.kind === 'flag').map((t) => ({ text: t.text, ref: t.ref })),
    problems: buildChecklist(r.model).problems,
  };
}

const BASELINE = new Map<string, Seen>();
function baseline(seed: Seed): Seen {
  let b = BASELINE.get(seed.name);
  if (!b) {
    const r = run(JSON.stringify(seed.reply));
    if (r === 'rejected') throw new Error(`${seed.name}: the unmutated seed is rejected`);
    BASELINE.set(seed.name, (b = r));
  }
  return b;
}

/** What is new in `after` compared with `before`, counting repeats. */
function added(before: string[], after: string[]): string[] {
  const left = new Map<string, number>();
  for (const s of before) left.set(s, (left.get(s) ?? 0) + 1);
  return after.filter((s) => {
    const n = left.get(s) ?? 0;
    if (n > 0) {
      left.set(s, n - 1);
      return false;
    }
    return true;
  });
}

interface Mutant {
  /** The mutated reply text. */
  text: string;
  /** Ids of the mutated item(s): a new warning, flag or problem must name one of them. */
  ids: string[];
  /** Text that names the mutated item (an element name, a callout's quoted text). */
  names: string[];
  /** What was broken, for the report. */
  what: string;
}

/**
 * rejected / caught: the user is told. knock-on: something new is shown, but it names another item
 * (an elevation that lost its plan, a dimension that lost its object), so the mutated item itself goes
 * unreported: counted as silent. silent: nothing new at all.
 */
type Outcome = 'rejected' | 'caught' | 'knock-on' | 'silent';

const flagKey = (f: { text: string; ref?: string }) => `${f.ref ?? ''}|${f.text}`;

function outcome(seed: Seed, m: Mutant): Outcome {
  const r = run(m.text);
  if (r === 'rejected') return 'rejected';
  const b = baseline(seed);
  const names = m.names.filter((n) => n.length > 2);
  const warnings = added(b.warnings, r.warnings);
  const flags = added(b.flags.map(flagKey), r.flags.map(flagKey));
  const problems = added(b.problems, r.problems);
  const warn = warnings.some((w) => w.split('|')[1]!.split(',').some((id) => m.ids.includes(id)));
  // a flag names its item by ref, or in its text by the item's name
  const flag = flags.some((f) => m.ids.includes(f.split('|')[0]!) || names.some((n) => f.includes(n)));
  // a checklist problem quotes the callout and ends with the ids it links to: "… (a, b)."
  const problem = problems.some((p) => names.some((n) => p.startsWith(`"${n}"`)) || (/\(([^()]*)\)\.$/.exec(p)?.[1] ?? '').split(', ').some((id) => m.ids.includes(id)));
  if (warn || flag || problem) return 'caught';
  return warnings.length || flags.length || problems.length ? 'knock-on' : 'silent';
}

/* ------------------------------------------------------------------ seeded choice */

function mulberry32(a: number) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
type Rnd = () => number;
const pick = <T,>(xs: readonly T[], rnd: Rnd): T => xs[Math.floor(rnd() * xs.length)]!;

/* ------------------------------------------------------------------ model helpers */

const GEOMETRIC = ['section', 'plan', 'elevation'];
const views = (r: Json): Json[] => r.model.views;
const all = (r: Json, key: string): { view: Json; item: Json }[] => views(r).flatMap((view) => (view[key] ?? []).map((item: Json) => ({ view, item })));
const wrap = (r: Json, ids: string[], names: string[], what: string): Mutant => ({ text: JSON.stringify(r), ids, names, what });

/** Every vertex-like point of an element: outline or band path, arc midpoints included. */
function mapElement(el: Json, f: (p: [number, number]) => [number, number]) {
  for (const v of el.outline ?? el.band?.path ?? []) {
    v.at = f(v.at);
    if (v.arcMid) v.arcMid = f(v.arcMid);
  }
}
function elementPoints(el: Json): [number, number][] {
  return (el.outline ?? el.band?.path ?? []).map((v: Json) => v.at);
}

/** Shift the witness points after segment i along the dimension's axis, so the segment measures `delta` more. */
function stretchAfter(d: Json, i: number, delta: number) {
  const [a, b] = [d.points[i], d.points[i + 1]];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const dir: [number, number] = d.axis === 'u' ? [Math.sign(b[0] - a[0]) || 1, 0] : d.axis === 'v' ? [0, Math.sign(b[1] - a[1]) || 1] : [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  for (let k = i + 1; k < d.points.length; k++) d.points[k] = [d.points[k][0] + dir[0] * delta, d.points[k][1] + dir[1] * delta];
}

/* ------------------------------------------------------------------ mutations */

type Mutation = (seed: Seed, rnd: Rnd) => Mutant | null;

/** Positions of commas between JSON tokens (outside strings). */
function structuralCommas(text: string): number[] {
  const out: number[] = [];
  let inStr = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inStr) {
      if (c === '\\') i++;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === ',') out.push(i);
  }
  return out;
}

const MUTATIONS: Record<string, Mutation> = {
  /* ---------------- broken */

  'cut off mid-reply': (seed, rnd) => {
    const text = JSON.stringify(seed.reply, null, 1);
    const cut = Math.floor(text.length * (0.05 + 0.9 * rnd()));
    return { text: text.slice(0, cut), ids: [], names: [], what: `reply cut at character ${cut} of ${text.length}` };
  },

  'invalid JSON': (seed, rnd) => {
    const text = JSON.stringify(seed.reply);
    const at = pick(structuralCommas(text), rnd);
    return { text: text.slice(0, at) + text.slice(at + 1), ids: [], names: [], what: `comma at ${at} removed` };
  },

  'missing model': (seed, rnd) => {
    const { model, ...rest } = seed.reply;
    const r = rnd() < 0.5 ? { ...rest, modle: model } : model; // misspelt key, or the model sent bare
    return { text: JSON.stringify(r), ids: [], names: [], what: r === model ? 'model sent without the wrapper' : '"model" misspelt' };
  },

  'wrong types': (seed, rnd) => {
    const r = structuredClone(seed.reply);
    const options: (() => string)[] = [];
    const els = all(r, 'elements').filter((x) => x.item.outline);
    if (els.length) options.push(() => ((pick(els, rnd).item.outline[0].at = '0, 0'), 'an outline vertex given as a string'));
    const dims = all(r, 'dimensions');
    if (dims.length)
      options.push(() => {
        const d = pick(dims, rnd).item;
        d.values[0] = d.labels[0];
        return `a dimension value given as its label "${d.labels[0]}"`;
      });
    options.push(() => ((pick(views(r), rnd).type = 'detail'), 'a view type outside the list'));
    options.push(() => ((r.model.views = Object.fromEntries(views(r).map((v) => [v.id, v]))), 'views as an object keyed by id'));
    const what = pick(options, rnd)();
    return wrap(r, [], [], what);
  },

  'empty view': (seed, rnd) => {
    const r = structuredClone(seed.reply);
    const vs = views(r);
    const i = vs.indexOf(pick(vs.filter((v) => GEOMETRIC.includes(v.type)), rnd));
    const v = vs[i];
    vs[i] = { id: v.id, type: v.type, ...(v.title ? { title: v.title } : {}), ...(v.image ? { image: v.image } : {}), ...(v.anchor ? { anchor: v.anchor } : {}) };
    return wrap(r, [v.id], [v.title ?? v.id], `${v.type} "${v.title ?? v.id}" emptied`);
  },

  /* ---------------- subtly wrong */

  'feet and inches mixed up (value)': (seed, rnd) => {
    const r = structuredClone(seed.reply);
    const dims = all(r, 'dimensions').filter((x) => x.item.values.some((v: number) => v > 0));
    if (!dims.length) return null;
    const d = pick(dims, rnd).item;
    const i = pick([...d.values.keys()].filter((k) => d.values[k] > 0), rnd);
    d.values[i] = d.values[i] * 12; // inches read as feet; label and geometry kept
    return wrap(r, [d.id], [], `${d.id} segment ${i} "${d.labels[i]}": value ×12`);
  },

  'feet and inches mixed up (label)': (seed, rnd) => {
    const r = structuredClone(seed.reply);
    const dims = all(r, 'dimensions').filter((x) => x.item.labels.some((l: string) => /['"]/.test(l)));
    if (!dims.length) return null;
    const d = pick(dims, rnd).item;
    const i = pick([...d.labels.keys()].filter((k) => /['"]/.test(d.labels[k])), rnd);
    const was = d.labels[i];
    d.labels[i] = was.replace(/['"]/g, (c: string) => (c === "'" ? '"' : "'")); // 1'-6" written as 1"-6'
    return wrap(r, [d.id], [], `${d.id} label "${was}" → "${d.labels[i]}", value kept`);
  },

  'dimension value changed (string no longer adds up)': (seed, rnd) => {
    const r = structuredClone(seed.reply);
    const dims = all(r, 'dimensions').filter((x) => x.item.axis !== 'radius');
    if (!dims.length) return null;
    const withOverall = dims.filter((x) => x.item.overall);
    const d = pick(withOverall.length ? withOverall : dims, rnd).item;
    const i = Math.floor(rnd() * d.values.length);
    const delta = 3 / 12;
    d.values[i] += delta;
    d.labels[i] = fmtFtIn(d.values[i]);
    stretchAfter(d, i, delta); // the reply agrees with itself: value, label and witness points all moved
    return wrap(r, [d.id], [], `${d.id} segment ${i} +3" (value, label and witness points)${d.overall ? `, overall ${d.overall.label} kept` : ''}`);
  },

  'witness points moved off the objects': (seed, rnd) => {
    const r = structuredClone(seed.reply);
    const dims = all(r, 'dimensions');
    if (!dims.length) return null;
    const { view, item: d } = pick(dims, rnd);
    const k = d.axis === 'radius' ? 1 + Math.floor(rnd() * (d.points.length - 1)) : Math.floor(rnd() * d.points.length);
    const p = d.points[k];
    // Onto the dimension line, the reply's usual mistake: perpendicular to the measured direction (so
    // the value still measures right) and out past everything drawn in the view. A short shift would
    // only slide the point along the edge it measures, which is harmless.
    const pts: [number, number][] = [
      ...view.elements.flatMap(elementPoints),
      ...(view.annotations ?? []).flatMap((a: Json) => a.path.map((v: Json) => v.at)),
      ...(view.dimensions ?? []).flatMap((x: Json) => x.points),
    ];
    const maxU = Math.max(...pts.map((q) => q[0]));
    const maxV = Math.max(...pts.map((q) => q[1]));
    d.points[k] = d.axis === 'u' ? [p[0], maxV + 1] : d.axis === 'v' ? [maxU + 1, p[1]] : [maxU + 1, maxV + 1];
    return wrap(r, [d.id], [], `${d.id} witness point ${k} moved from ${JSON.stringify(p)} to ${JSON.stringify(d.points[k])}, past the drawing`);
  },

  "element's phase swapped": (seed, rnd) => {
    const r = structuredClone(seed.reply);
    const els = all(r, 'elements');
    if (!els.length) return null;
    const el = pick(els, rnd).item;
    const from = el.phase ?? 'new';
    const to = pick(['existing', 'remove', 'new', 'temporary'].filter((p) => p !== from), rnd);
    for (const { item } of els) if (item.id === el.id) item.phase = to; // read wrong in every view it is in
    return wrap(r, [el.id], [el.name], `${el.id} "${el.name}" ${from} → ${to}`);
  },

  'element deleted': (seed, rnd) => {
    const r = structuredClone(seed.reply);
    const els = all(r, 'elements');
    if (!els.length) return null;
    const { view, item } = pick(els, rnd);
    view.elements = view.elements.filter((e: Json) => e !== item);
    return wrap(r, [item.id], [item.name], `${item.id} "${item.name}" deleted from ${view.id}`);
  },

  'element duplicated': (seed, rnd) => {
    const r = structuredClone(seed.reply);
    const els = all(r, 'elements');
    if (!els.length) return null;
    const { view, item } = pick(els, rnd);
    view.elements.push(structuredClone(item));
    return wrap(r, [item.id], [item.name], `${item.id} "${item.name}" duplicated in ${view.id}`);
  },

  "callout's link dangling": (seed, rnd) => {
    const r = structuredClone(seed.reply);
    const cs = all(r, 'callouts').filter((x) => x.item.ids?.length);
    if (!cs.length) return null;
    const c = pick(cs, rnd).item;
    const k = Math.floor(rnd() * c.ids.length);
    const was = c.ids[k];
    c.ids[k] = `${was}-x`;
    return wrap(r, [c.ids[k]], [c.text], `"${c.text}" link ${was} → ${c.ids[k]} (no such id)`);
  },

  "callout's link pointing at the wrong id": (seed, rnd) => {
    const r = structuredClone(seed.reply);
    const cs = all(r, 'callouts').filter((x) => x.item.ids?.length);
    if (!cs.length) return null;
    const { view, item: c } = pick(cs, rnd);
    const k = Math.floor(rnd() * c.ids.length);
    const was = c.ids[k];
    const same = (key: string) => (view[key] ?? []).map((x: Json) => x.id as string);
    const kinds = ['elements', 'dimensions', 'annotations', 'flags', 'bars', 'levels'];
    const kind = kinds.find((key) => same(key).includes(was));
    const others = (kind ? same(kind) : kinds.flatMap(same)).filter((id: string) => !c.ids.includes(id));
    if (!others.length) return null;
    c.ids[k] = pick(others, rnd);
    return wrap(r, [was, c.ids[k]], [c.text], `"${c.text}" link ${was} → ${c.ids[k]} (another ${kind ?? 'item'} in ${view.id})`);
  },

  'anchor naming nothing': (seed, rnd) => {
    const r = structuredClone(seed.reply);
    const geo = views(r).filter((v) => GEOMETRIC.includes(v.type));
    const anchored = geo.filter((v) => v.anchor);
    const v = pick(anchored.length ? anchored : geo, rnd);
    v.anchor = { ...(v.anchor ?? {}), ref: 'nowhere' };
    return wrap(r, [v.id], [v.title ?? v.id], `${v.id} anchored to "nowhere"`);
  },

  'two views disagree on a shared width': (seed, rnd) => {
    const r = structuredClone(seed.reply);
    const geo = views(r).filter((v) => GEOMETRIC.includes(v.type));
    const later = geo.slice(1).flatMap((view) => view.elements.filter((e: Json) => geo.some((w) => w !== view && w.elements.some((x: Json) => x.id === e.id))).map((e: Json) => ({ view, e })));
    if (!later.length) return null;
    const { view, e } = pick(later, rnd);
    if (e.band) e.band.width *= 1.25;
    else {
      const u0 = Math.min(...elementPoints(e).map((p) => p[0]));
      mapElement(e, ([u, v]) => [u0 + (u - u0) * 1.25, v]);
    }
    return wrap(r, [e.id], [e.name], `${e.id} "${e.name}" 25% wider in ${view.id} than elsewhere`);
  },

  'two views disagree on a shared height': (seed, rnd) => {
    const r = structuredClone(seed.reply);
    const geo = views(r).filter((v) => GEOMETRIC.includes(v.type));
    // a plan draws no height: the height is shared only by two sections, or a section and its elevation
    const later = geo
      .slice(1)
      .filter((view) => view.type !== 'plan')
      .flatMap((view) => view.elements.filter((e: Json) => !e.band && geo.some((w) => w !== view && w.type !== 'plan' && w.elements.some((x: Json) => x.id === e.id))).map((e: Json) => ({ view, e })));
    if (!later.length) return null;
    const { view, e } = pick(later, rnd);
    const v0 = Math.min(...elementPoints(e).map((p) => p[1]));
    mapElement(e, ([u, v]) => [u, v0 + (v - v0) * 1.25]);
    return wrap(r, [e.id], [e.name], `${e.id} "${e.name}" 25% taller in ${view.id} than elsewhere`);
  },

  "arc's midpoint flipped": (seed, rnd) => {
    const r = structuredClone(seed.reply);
    const owners: { id: string; name?: string; path: Json[]; closed: boolean }[] = [
      ...all(r, 'elements').map(({ item }) => ({ id: item.id, name: item.name, path: item.outline ?? item.band.path, closed: !!item.outline })),
      ...all(r, 'annotations').map(({ item }) => ({ id: item.id, name: item.label, path: item.path, closed: false })),
    ];
    const arcs = owners.flatMap((o) => o.path.map((_, i) => ({ o, i })).filter(({ i }) => o.path[i].arcMid && (o.closed || i + 1 < o.path.length)));
    if (!arcs.length) return null;
    const { o, i } = pick(arcs, rnd);
    const [a, b, m] = [o.path[i].at, o.path[(i + 1) % o.path.length].at, o.path[i].arcMid];
    // reflect the midpoint across the chord: the arc bulges the other way
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const t = ((m[0] - a[0]) * dx + (m[1] - a[1]) * dy) / (dx * dx + dy * dy);
    const foot = [a[0] + t * dx, a[1] + t * dy];
    o.path[i].arcMid = [2 * foot[0]! - m[0], 2 * foot[1]! - m[1]];
    return wrap(r, [o.id], o.name ? [o.name] : [], `${o.id} arc from vertex ${i} flipped across its chord`);
  },

  'bar size dropped': (seed, rnd) => {
    const r = structuredClone(seed.reply);
    const bars = all(r, 'bars').filter((x) => x.item.size !== undefined);
    if (!bars.length) return null;
    const b = pick(bars, rnd).item;
    const was = b.size;
    delete b.size;
    return wrap(r, [b.id], [b.mark ?? b.label ?? b.id], `${b.id} size #${was} dropped`);
  },

  'level moved': (seed, rnd) => {
    const r = structuredClone(seed.reply);
    const lv = all(r, 'levels');
    if (!lv.length) return null;
    const l = pick(lv, rnd).item;
    l.at = [l.at[0], l.at[1] + 2];
    return wrap(r, [l.id], [], `${l.id} "${l.label}" moved 2'-0" up`);
  },
};

function mutate(kind: string, seed: Seed): Mutant | null {
  return MUTATIONS[kind]!(seed, mulberry32(hash(`${kind}|${seed.name}`)));
}

/* ------------------------------------------------------------------ the suite */

const ALL = SEEDS.map((s) => s.name);
const REJECTED = ['cut off mid-reply', 'invalid JSON', 'missing model', 'wrong types'];

/**
 * The known silent failures: for each mutation kind, the seeds where the break reaches the user
 * looking right today (silent, or only a knock-on warning about another item). Each is an `it.fails`
 * below; when a check starts catching one, that `it.fails` goes red: move the seed out of this list.
 * `couldCatch` says which check or rule could catch it. Details: docs/reports/2026-12-03-reply-fuzzer.md.
 */
const SILENT: Record<string, { seeds: string[]; couldCatch: string }> = {
  'empty view': {
    // A lone emptied section gives an empty scene with no word at all; an emptied plan or first
    // section shows up only as the next view "shown apart" (knock-on), never as "this view is empty".
    seeds: ALL,
    couldCatch: 'a new check: a section, plan or elevation with nothing in it',
  },
  'feet and inches mixed up (label)': {
    // No check reads a label: 1\'-6" written as 1"-6\' (or 6" as 6\') with the value kept passes.
    seeds: ALL,
    couldCatch: 'a new check: each dimension label, parsed, equals its value',
  },
  'dimension value changed (string no longer adds up)': {
    // test1-st26 ex-seat: no overall, and the moved witness point still lands on an outline.
    // st32-reply-1 t2: the dimension already had a dimOffOutline warning, so nothing new is raised.
    seeds: ['st32-reply-1', 'test1-st26'],
    couldCatch: 'an overall (chainSum) or a second dimension over the same span; witness points on the object the dimension names',
  },
  'witness points moved off the objects': {
    // st32-reply-1 t4 already carries dimOffOutline (one of the real reply's 25), so moving another
    // point off adds nothing new: an existing warning masks the new break.
    seeds: ['st32-reply-1'],
    couldCatch: 'dimOffOutline per witness point instead of one per dimension',
  },
  "element's phase swapped": {
    // Nothing ties a phase to anything else, and the checklist rows don't show it.
    seeds: ALL,
    couldCatch: 'a rule: phase agrees with the element name ("Existing", "Proposed", "Temporary") and the legend callouts; phase shown in the checklist row',
  },
  'element deleted': {
    // st23 pier-cap: no callout links it (its own flag just disappears). st32-transverse g12: no callout
    // links it; only the girder dimension goes dimOffOutline (knock-on).
    seeds: ['st23-pier-pedestal', 'st32-transverse'],
    couldCatch: 'every element linked from at least one callout (an unlinked element is a checklist problem)',
  },
  'element duplicated': {
    // Overlap is only checked in sections (projections overlap as drawn, ST-21), and nothing checks
    // that ids are unique within a view.
    seeds: ['st21-abutment-stages', 'st23-pier-pedestal', 'st24-pedestal', 'st25-pedestal-skewed', 'test2-st55'],
    couldCatch: 'a new check: ids unique within a view',
  },
  "callout's link pointing at the wrong id": {
    // The checklist only checks that a link names something that exists, and that "modeled" links
    // reach an element: a link to the wrong existing dimension, flag, bar or element passes.
    seeds: ALL.filter((s) => s !== 'st32-transverse'),
    couldCatch: "checklist: a dimension callout's text matches the linked dimension's labels, a bar callout names the bar's mark",
  },
  'two views disagree on a shared width': {
    // ST-55 curb taper: a band element's elevation is only checked for running longer than the band
    // path (register.ts crossCheck); a curb drawn 25% longer but still shorter than the path passes.
    seeds: ['test2-st55'],
    couldCatch: "register.ts crossCheck: the elevation of a band element says which stretch of the path it covers, and its span is checked against that stretch, not only against the whole path",
  },
  "arc's midpoint flipped": {
    // The stone fill's sag flipped into a crown: no dimension measures the sag, and the flipped arc
    // overlaps nothing.
    seeds: ['test2-gutter-section', 'test2-st55'],
    couldCatch: "a dimension on the arc's rise checked like any other, or a thickness check between stacked elements",
  },
  'level moved': {
    // A level's point is drawn, never checked.
    seeds: ['st21-abutment-stages', 'test1-st26'],
    couldCatch: 'a new check: label differences between levels equal their v differences; a level sits on an outline or line',
  },
};

const OUTCOMES = new Map<string, Map<string, Outcome | 'n/a'>>();
function outcomes(kind: string): Map<string, Outcome | 'n/a'> {
  let o = OUTCOMES.get(kind);
  if (!o) {
    o = new Map(
      SEEDS.map((s): [string, Outcome | 'n/a'] => {
        const m = mutate(kind, s);
        return [s.name, m ? outcome(s, m) : 'n/a'];
      }),
    );
    OUTCOMES.set(kind, o);
  }
  return o;
}

describe('reply fuzzing', () => {
  it('has the seeds: three acceptance models, ten generalization models, the real reply; each reads as it is', () => {
    expect(SEEDS.length).toBe(14);
    for (const s of SEEDS) expect(() => baseline(s)).not.toThrow();
  });

  it('is deterministic: a kind and a seed always break the same thing', () => {
    for (const kind of Object.keys(MUTATIONS)) for (const s of SEEDS) expect(mutate(kind, s)?.text).toBe(mutate(kind, s)?.text);
  });

  it('runs every mutation kind over every seed, and every kind applies to at least one', () => {
    for (const kind of Object.keys(MUTATIONS)) {
      const o = outcomes(kind);
      expect(o.size).toBe(SEEDS.length);
      expect([...o.values()].some((x) => x !== 'n/a')).toBe(true);
    }
  });
});

describe('broken replies are rejected', () => {
  for (const kind of REJECTED)
    it(kind, () => {
      for (const [seed, o] of outcomes(kind)) expect(`${seed}: ${o}`).toBe(`${seed}: rejected`);
    });
});

describe('subtly wrong replies are caught', () => {
  for (const kind of Object.keys(MUTATIONS).filter((k) => !REJECTED.includes(k))) {
    const silent = SILENT[kind]?.seeds ?? [];
    const guarded = () => [...outcomes(kind)].filter(([seed, o]) => o !== 'n/a' && !silent.includes(seed));
    // a guard wherever the kind applies to a seed that isn't a known silent failure
    if (SEEDS.some((s) => !silent.includes(s.name) && mutate(kind, s)))
      it(`${kind}${silent.length ? ' (except the known silent failures)' : ''}`, () => {
        expect(guarded().length).toBeGreaterThan(0);
        for (const [seed, o] of guarded()) expect(`${seed}: ${o}`).toMatch(/: (rejected|caught)$/);
      });
    // Known silent failure: SILENT[kind].couldCatch names the check or rule that would catch it.
    if (silent.length)
      it.fails(`SILENT: ${kind} on ${silent.length === ALL.length ? 'every seed' : silent.join(', ')}; could be caught by ${SILENT[kind]!.couldCatch}`, () => {
        for (const seed of silent) expect(`${seed}: ${outcomes(kind).get(seed)}`).toMatch(/: (rejected|caught)$/);
      });
  }
});

