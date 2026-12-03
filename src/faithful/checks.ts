import type { Phase, Vec2 } from '../core/types';
import { visibleIn, type Stage } from '../core/phase';
import { fmtFtIn } from '../core/geom';
import type { DimensionString, Element, FaithfulModel, View } from './ir';
import { TOL, distToPolyline, insidePolygon, properlyCross, segmentsTouch, signedArea, tessellate } from './path';
import { elementPolygon } from './sweep';

export type WarningCode = 'noArea' | 'selfIntersect' | 'dimMismatch' | 'chainSum' | 'dimOffOutline' | 'overlap' | 'viewNotPlaced' | 'widthMismatch' | 'lengthMismatch' | 'heightMismatch';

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

function checkDimension(d: DimensionString, outlines: Vec2[][], paths: Vec2[][]): FaithfulWarning[] {
  const out: FaithfulWarning[] = [];
  const measure = (p: Vec2, q: Vec2) => (d.axis === 'u' ? Math.abs(q[0] - p[0]) : d.axis === 'v' ? Math.abs(q[1] - p[1]) : Math.hypot(q[0] - p[0], q[1] - p[1]));
  for (let i = 0; i < d.values.length; i++) {
    const measured = measure(d.points[i]!, d.points[i + 1]!);
    if (Math.abs(measured - d.values[i]!) > TOL)
      out.push({ code: 'dimMismatch', ids: [d.id], message: `Dimension ${d.labels[i]} is drawn as ${fmtFtIn(measured)} between its witness points.` });
  }
  if (d.overall) {
    const sum = d.values.reduce((s, v) => s + v, 0);
    if (Math.abs(sum - d.overall.value) > TOL)
      out.push({ code: 'chainSum', ids: [d.id], message: `Dimensions ${d.labels.join(' + ')} add up to ${fmtFtIn(sum)}, not the overall ${d.overall.label}.` });
  }
  // A radius's centre is a construction point: only the end on the arc must touch the drawing.
  const witnesses = d.axis === 'radius' ? d.points.slice(1) : d.points;
  const off = witnesses.filter((p) => !outlines.some((o) => distToPolyline(p, o, true) <= TOL) && !paths.some((o) => distToPolyline(p, o, false) <= TOL));
  if (off.length)
    out.push({ code: 'dimOffOutline', ids: [d.id], message: `${off.length} witness point(s) of ${d.labels.join(', ')} are not on any element or construction line.` });
  return out;
}

function checkView(view: View): FaithfulWarning[] {
  const out: FaithfulWarning[] = [];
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
