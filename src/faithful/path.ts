import type { Vec2 } from '../core/types';

/** 1/8 inch in feet: the tolerance every faithful check uses. */
export const TOL = 1 / 96;

/** Largest gap allowed between a chord and its arc. */
const CHORD_ERROR = TOL / 4;

interface PathVertex {
  at: Vec2;
  arcMid?: Vec2;
}

function circumcenter(a: Vec2, b: Vec2, c: Vec2): Vec2 | null {
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  if (Math.abs(d) < 1e-12) return null;
  const a2 = a[0] ** 2 + a[1] ** 2;
  const b2 = b[0] ** 2 + b[1] ** 2;
  const c2 = c[0] ** 2 + c[1] ** 2;
  return [(a2 * (b[1] - c[1]) + b2 * (c[1] - a[1]) + c2 * (a[1] - b[1])) / d, (a2 * (c[0] - b[0]) + b2 * (a[0] - c[0]) + c2 * (b[0] - a[0])) / d];
}

const TAU = 2 * Math.PI;
const norm = (a: number) => ((a % TAU) + TAU) % TAU;

/**
 * Points along the arc from `a` through `m` to `b`, excluding `b`.
 * The segment count is even, so the arc's angular midpoint is always one of the points,
 * and the same arc traversed backwards gives the same points.
 */
function arcPoints(a: Vec2, m: Vec2, b: Vec2): Vec2[] {
  const c = circumcenter(a, m, b);
  if (!c) return [a];
  const r = Math.hypot(a[0] - c[0], a[1] - c[1]);
  const a0 = Math.atan2(a[1] - c[1], a[0] - c[0]);
  const ccw = norm(Math.atan2(b[1] - c[1], b[0] - c[0]) - a0);
  const sweep = norm(Math.atan2(m[1] - c[1], m[0] - c[0]) - a0) < ccw ? ccw : ccw - TAU;
  const step = Math.min(2 * Math.acos(Math.max(-1, 1 - CHORD_ERROR / r)), Math.PI / 18);
  let n = Math.max(2, Math.ceil(Math.abs(sweep) / step));
  if (n % 2) n++;
  // Sample the circle symmetrically about the midpoint so reversed arcs give identical points.
  const mid = a0 + sweep / 2;
  const out: Vec2[] = [a];
  for (let i = 1; i < n; i++) {
    const t = mid + (sweep / 2) * ((2 * i) / n - 1);
    out.push([c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)]);
  }
  return out;
}

/** A path as a polyline. A closed path omits the repeated first point. */
export function tessellate(path: readonly PathVertex[], closed: boolean): Vec2[] {
  const out: Vec2[] = [];
  const edges = closed ? path.length : path.length - 1;
  for (let i = 0; i < edges; i++) {
    const v = path[i]!;
    const next = path[(i + 1) % path.length]!;
    if (v.arcMid) out.push(...arcPoints(v.at, v.arcMid, next.at));
    else out.push(v.at);
  }
  if (!closed) out.push(path[path.length - 1]!.at);
  return out;
}

export function signedArea(poly: readonly Vec2[]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]!;
    const q = poly[(i + 1) % poly.length]!;
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}

export function distToSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

/** Distance from a point to a polyline (closed: includes the last-to-first edge). */
export function distToPolyline(p: Vec2, poly: readonly Vec2[], closed: boolean): number {
  let d = Infinity;
  const n = closed ? poly.length : poly.length - 1;
  for (let i = 0; i < n; i++) d = Math.min(d, distToSegment(p, poly[i]!, poly[(i + 1) % poly.length]!));
  return d;
}

/** Even-odd point-in-polygon. Points on the boundary may go either way; test distance first. */
export function insidePolygon(p: Vec2, poly: readonly Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

const cross = (o: Vec2, a: Vec2, b: Vec2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

/** True when segments ab and cd cross at a point interior to both (touching and collinear overlap don't count). */
export function properlyCross(a: Vec2, b: Vec2, c: Vec2, d: Vec2, eps = 1e-9): boolean {
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  return ((d1 > eps && d2 < -eps) || (d1 < -eps && d2 > eps)) && ((d3 > eps && d4 < -eps) || (d3 < -eps && d4 > eps));
}

/** True when segments ab and cd share any point, within `tol`. */
export function segmentsTouch(a: Vec2, b: Vec2, c: Vec2, d: Vec2, tol: number): boolean {
  if (properlyCross(a, b, c, d)) return true;
  return distToSegment(a, c, d) <= tol || distToSegment(b, c, d) <= tol || distToSegment(c, a, b) <= tol || distToSegment(d, a, b) <= tol;
}
