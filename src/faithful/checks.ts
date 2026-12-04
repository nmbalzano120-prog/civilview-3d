import type { Phase, Vec2 } from '../core/types';
import { visibleIn, type Stage } from '../core/phase';
import { fmtFtIn } from '../core/geom';
import type { DimensionString, Element, FaithfulModel, View } from './ir';
import { TOL, distToPolyline, insidePolygon, properlyCross, segmentsTouch, signedArea, tessellate } from './path';
import { elementPolygon } from './sweep';

export type WarningCode =
  | 'noArea'
  | 'selfIntersect'
  | 'dimMismatch'
  | 'chainSum'
  | 'dimOffOutline'
  | 'labelMismatch'
  | 'overlap'
  | 'duplicateId'
  | 'emptyView'
  | 'levelMismatch'
  | 'phaseVsName'
  | 'bareName'
  | 'viewNotPlaced'
  | 'widthMismatch'
  | 'lengthMismatch'
  | 'heightMismatch';

/** A check result: something on the model disagrees with itself or with the drawing. Never fatal. */
export interface FaithfulWarning {
  code: WarningCode;
  message: string;
  /** Ids of the elements, dimension strings or views involved. */
  ids: string[];
}

const FINE = 1e-9;

function selfIntersects(poly: Vec2[]): boolean {
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue; // adjacent through the closing edge
      if (segmentsTouch(poly[i]!, poly[(i + 1) % n]!, poly[j]!, poly[(j + 1) % n]!, FINE)) return true;
    }
  }
  return false;
}

/** Points that lie in A's interior: vertices, edge midpoints, and edge midpoints nudged inward. */
function probes(poly: Vec2[]): Vec2[] {
  const out: Vec2[] = [...poly];
  const inward = signedArea(poly) > 0 ? 1 : -1; // CCW: interior is to the left of each edge
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const mid: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    out.push(mid);
    if (len > 4 * TOL) {
      const k = (inward * 2 * TOL) / len;
      out.push([mid[0] - (b[1] - a[1]) * k, mid[1] + (b[0] - a[0]) * k]);
    }
  }
  return out;
}

function strictlyInside(p: Vec2, poly: Vec2[]): boolean {
  return distToPolyline(p, poly, true) > TOL && insidePolygon(p, poly);
}

/**
 * Edges that cross count only where the crossing goes deeper than the tolerance: a barrier whose base
 * dips 0.005" into a deck it sits on (rounding) is touching, not overlapping.
 */
function overlaps(a: Vec2[], b: Vec2[]): boolean {
  for (let i = 0; i < a.length; i++)
    for (let j = 0; j < b.length; j++) {
      const [p, q, r, s] = [a[i]!, a[(i + 1) % a.length]!, b[j]!, b[(j + 1) % b.length]!];
      if (properlyCross(p, q, r, s) && (strictlyInside(p, b) || strictlyInside(q, b) || strictlyInside(r, a) || strictlyInside(s, a))) return true;
    }
  return probes(a).some((p) => strictlyInside(p, b)) || probes(b).some((p) => strictlyInside(p, a));
}

/** Two phases are compared only when some stage shows both (a new wall may fill the space of a removed one). */
function sameStage(p: Phase, q: Phase): boolean {
  return (['before', 'after'] as Stage[]).some((s) => visibleIn(p, s) && visibleIn(q, s));
}

const FRACTION: Record<string, number> = { '½': 1 / 2, '¼': 1 / 4, '¾': 3 / 4, '⅛': 1 / 8, '⅜': 3 / 8, '⅝': 5 / 8, '⅞': 7 / 8 };
/** Inches as written: a whole number, a fraction (1/2 or ½), or both. */
const INCHES = String.raw`(\d+(?:\.\d+)?)?\s*(?:(\d+)\/(\d+)|([½¼¾⅛⅜⅝⅞]))?`;
const LABEL = new RegExp(String.raw`^\*?\s*(?:[A-Z]{1,3}\s+)?(?:${INCHES}\s*'(?:\s*-?\s*${INCHES}\s*")?|${INCHES}\s*")`);

/** A whole number, a fraction (1/2 or ½), or both, as written; null when nothing is there. */
const amount = (whole?: string, num?: string, den?: string, glyph?: string): number | null => {
  if (whole === undefined && num === undefined && glyph === undefined) return null;
  return (whole ? Number(whole) : 0) + (num && den && Number(den) ? Number(num) / Number(den) : 0) + (glyph ? FRACTION[glyph]! : 0);
};

/**
 * The measurement a dimension label states, in feet, read from its start: 1'-6⅞", 1 1/2" COV., R 11'-9",
 * NB 3.18', and feet written with a fraction (9½'). Null for a label that states no single measurement
 * (H, VARIES, 6 SPACES @ 8'-6" = 51'-0").
 */
export function parseDimensionLabel(label: string): number | null {
  // a range (± …, VARIES, 1'-6" TO 2'-0") states no single measurement. A limit (MIN., MAX.) does:
  // its value is the number as written, so it is compared like any other.
  if (/=|±|\bVARIES\b|\bTO\b/i.test(label)) return null;
  const m = LABEL.exec(label.trim());
  if (!m) return null;
  const feet = amount(m[1], m[2], m[3], m[4]);
  if (feet !== null) return feet + (amount(m[5], m[6], m[7], m[8]) ?? 0) / 12;
  const inch = amount(m[9], m[10], m[11], m[12]);
  return inch === null ? null : inch / 12;
}

function checkDimension(d: DimensionString, outlines: Vec2[][], paths: Vec2[][]): FaithfulWarning[] {
  const out: FaithfulWarning[] = [];
  const measure = (p: Vec2, q: Vec2) => (d.axis === 'u' ? Math.abs(q[0] - p[0]) : d.axis === 'v' ? Math.abs(q[1] - p[1]) : Math.hypot(q[0] - p[0], q[1] - p[1]));
  for (let i = 0; i < d.values.length; i++) {
    const measured = measure(d.points[i]!, d.points[i + 1]!);
    if (Math.abs(measured - d.values[i]!) > TOL)
      out.push({ code: 'dimMismatch', ids: [d.id], message: `Dimension ${d.labels[i]} is drawn as ${fmtFtIn(measured)} between its witness points.` });
    const said = parseDimensionLabel(d.labels[i]!);
    if (said !== null && Math.abs(said - d.values[i]!) > TOL)
      out.push({ code: 'labelMismatch', ids: [d.id], message: `Dimension ${d.labels[i]} is read as ${fmtFtIn(d.values[i]!)}, but its label says ${fmtFtIn(said)}.` });
  }
  if (d.overall) {
    const sum = d.values.reduce((s, v) => s + v, 0);
    if (Math.abs(sum - d.overall.value) > TOL)
      out.push({ code: 'chainSum', ids: [d.id], message: `Dimensions ${d.labels.join(' + ')} add up to ${fmtFtIn(sum)}, not the overall ${d.overall.label}.` });
  }
  // A radius's centre is a construction point: only the end on the arc must touch the drawing.
  const witnesses = d.axis === 'radius' ? d.points.slice(1) : d.points;
  // One warning per stray point, so a point already off doesn't hide another going off.
  const first = d.axis === 'radius' ? 1 : 0;
  witnesses.forEach((p, k) => {
    if (outlines.some((o) => distToPolyline(p, o, true) <= TOL) || paths.some((o) => distToPolyline(p, o, false) <= TOL)) return;
    out.push({ code: 'dimOffOutline', ids: [d.id, `${d.id}:${k + first}`], message: `Witness point ${k + first + 1} of ${d.labels.join(', ')} is not on any element or construction line.` });
  });
  return out;
}

const GEOMETRIC = new Set<View['type']>(['section', 'plan', 'elevation']);

/** An id used twice for one kind of thing in a view: two elements, lines or dimensions read as one. */
function duplicateIds(view: View): FaithfulWarning[] {
  const out: FaithfulWarning[] = [];
  for (const [kind, items] of [
    ['elements', view.elements],
    ['lines', view.annotations],
    ['dimension strings', view.dimensions],
    ['bars', view.bars],
    ['levels', view.levels],
  ] as const) {
    const seen = new Set<string>();
    for (const x of items as readonly { id: string }[]) {
      if (seen.has(x.id)) out.push({ code: 'duplicateId', ids: [x.id], message: `Two ${kind} in ${view.title ?? view.id} share the id "${x.id}": one may be read twice.` });
      seen.add(x.id);
    }
  }
  return out;
}

/** The elevation a level's label states (EL. 203.28), or null. */
const levelValue = (label: string): number | null => {
  const m = /(-?\d+(?:\.\d+)?)/.exec(label.replace(/,/g, ''));
  return m ? Number(m[1]) : null;
};

/**
 * In a section or elevation, levels differ in height as their labels do. The offset (label − height)
 * most levels agree on is taken as right; a level off it by more than the tolerance is reported.
 */
function levelMismatches(view: View): FaithfulWarning[] {
  if (view.type === 'plan') return [];
  const lv = view.levels.map((l) => ({ l, off: levelValue(l.label) === null ? null : levelValue(l.label)! - l.at[1] })).filter((x): x is { l: (typeof view.levels)[number]; off: number } => x.off !== null);
  if (lv.length < 2) return [];
  const agree = (o: number) => lv.filter((x) => Math.abs(x.off - o) <= TOL).length;
  const best = lv.reduce((a, b) => (agree(b.off) > agree(a.off) ? b : a)).off;
  if (agree(best) < 2) return [];
  return lv
    .filter((x) => Math.abs(x.off - best) > TOL)
    .map(({ l, off }) => ({ code: 'levelMismatch' as const, ids: [l.id], message: `${l.label} sits ${fmtFtIn(Math.abs(off - best))} ${off > best ? 'below' : 'above'} where the other levels put it.` }));
}

const PHASE_WORDS: [RegExp, Phase[]][] = [
  [/\b(?:remove|removed|removal)\b/, ['remove']],
  [/\b(?:temporary|temp\.)/, ['temporary']],
  [/\bexisting\b|\bexist\.|\(e\)/, ['existing', 'remove']],
  [/\b(?:proposed|new)\b|\(n\)/, ['new', 'temporary']],
];

/**
 * The phase a name states, if it states one: "Existing …", "Proposed …", "Temporary …", "… to be removed".
 * The name's first phase word is its own; a later one names what it sits on ("New overlay on existing
 * deck"). "Existing … to be removed" is the exception: removal is said after what is removed.
 */
function namedPhases(name: string): Phase[] | null {
  const n = name.toLowerCase().replace(/new jersey/g, '');
  if (/\bexisting\b.*\b(?:to be )?removed\b/.test(n)) return ['remove'];
  const hits = PHASE_WORDS.map(([re, phases]) => ({ at: n.search(re), phases })).filter((h) => h.at >= 0);
  return hits.length ? hits.reduce((a, b) => (b.at < a.at ? b : a)).phases : null;
}

function phaseVsName(view: View): FaithfulWarning[] {
  return view.elements.flatMap((el) => {
    const ok = namedPhases(el.name);
    return ok && !ok.includes(el.phase) ? [{ code: 'phaseVsName' as const, ids: [el.id], message: `${el.name} is marked ${el.phase}, which its name contradicts.` }] : [];
  });
}

/** A part named only by a number or a mark ("1", "(2)", "#3"): the sheet's placement circle is not a name. */
function bareName(view: View): FaithfulWarning[] {
  return view.elements.flatMap((el) =>
    /^[\s(#①-⑳]*[0-9]+[\s).]*$/.test(el.name) || /^[①-⑳]$/.test(el.name.trim())
      ? [{ code: 'bareName' as const, ids: [el.id], message: `Part "${el.name}" is named only by a number: say what it is (footing, stem, backwall...).` }]
      : [],
  );
}

function checkView(view: View): FaithfulWarning[] {
  const out: FaithfulWarning[] = [...duplicateIds(view), ...levelMismatches(view), ...phaseVsName(view), ...bareName(view)];
  if (GEOMETRIC.has(view.type) && !view.elements.length && !view.annotations.length && !view.dimensions.length && !view.bars.length && !view.levels.length)
    out.push({ code: 'emptyView', ids: [view.id], message: `${view.title ?? view.id} (${view.type}) has nothing drawn in it.` });
  const polys = new Map<Element, Vec2[]>();
  for (const el of view.elements) {
    const poly = elementPolygon(el);
    if (selfIntersects(poly)) {
      out.push({ code: 'selfIntersect', ids: [el.id], message: `${el.name}'s outline crosses itself.` });
      continue;
    }
    if (Math.abs(signedArea(poly)) < 1e-6) {
      out.push({ code: 'noArea', ids: [el.id], message: `${el.name} has no area.` });
      continue;
    }
    polys.set(el, poly);
  }
  const placed = [...polys.keys()];
  // Overlap only means something in a cut (a section). A plan or an elevation is a projection, where
  // elements at different heights or depths overlap as drawn (a pedestal in front of a backwall, ST-21).
  const cut = view.type === 'section';
  for (let i = 0; cut && i < placed.length; i++) {
    for (let j = i + 1; j < placed.length; j++) {
      const a = placed[i]!;
      const b = placed[j]!;
      if (sameStage(a.phase, b.phase) && overlaps(polys.get(a)!, polys.get(b)!))
        out.push({ code: 'overlap', ids: [a.id, b.id], message: `${a.name} and ${b.name} overlap.` });
    }
  }
  const outlines = [...polys.values()];
  const paths = [...view.annotations.map((a) => tessellate(a.path, false)), ...view.bars.filter((b) => !b.endOn && b.points.length > 1).map((b) => b.points)];
  for (const d of view.dimensions) out.push(...checkDimension(d, outlines, paths));
  return out;
}

/** Every pure check on a faithful model. An empty list means the model agrees with itself. */
export function checkModel(model: FaithfulModel): FaithfulWarning[] {
  return model.views.flatMap(checkView);
}
