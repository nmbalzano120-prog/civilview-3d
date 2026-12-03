import type { Vec2 } from '../core/types';
import { TOL, signedArea, tessellate } from './path';

/**
 * Sweeping a 2D section along a plan path made of lines and circular arcs.
 *
 * Plan coordinates are (u east, v north) in feet. A section's u is measured to the right of the
 * direction of travel and its v is height, so a swept mesh comes out in plan-3D (u, v, h).
 */

interface PathVertex {
  at: Vec2;
  arcMid?: Vec2;
}

type Seg =
  | { kind: 'line'; a: Vec2; d: Vec2; len: number; t0: number }
  | { kind: 'arc'; c: Vec2; R: number; th0: number; dir: 1 | -1; len: number; t0: number };

const TAU = 2 * Math.PI;
const norm = (a: number) => ((a % TAU) + TAU) % TAU;
const cross2 = (a: Vec2, b: Vec2) => a[0] * b[1] - a[1] * b[0];

function circumcenter(a: Vec2, b: Vec2, c: Vec2): Vec2 | null {
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  if (Math.abs(d) < 1e-12) return null;
  const a2 = a[0] ** 2 + a[1] ** 2;
  const b2 = b[0] ** 2 + b[1] ** 2;
  const c2 = c[0] ** 2 + c[1] ** 2;
  return [(a2 * (b[1] - c[1]) + b2 * (c[1] - a[1]) + c2 * (a[1] - b[1])) / d, (a2 * (c[0] - b[0]) + b2 * (a[0] - c[0]) + c2 * (b[0] - a[0])) / d];
}

function lineSeg(a: Vec2, b: Vec2, t0: number): Seg {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return { kind: 'line', a, d: len ? [(b[0] - a[0]) / len, (b[1] - a[1]) / len] : [1, 0], len, t0 };
}

/** The path's segments, each knowing where it starts along the path. */
export function segments(path: readonly PathVertex[]): Seg[] {
  const out: Seg[] = [];
  let t = 0;
  for (let i = 0; i + 1 < path.length; i++) {
    const { at: a, arcMid: m } = path[i]!;
    const b = path[i + 1]!.at;
    const c = m && circumcenter(a, m, b);
    let s: Seg;
    if (m && c) {
      const R = Math.hypot(a[0] - c[0], a[1] - c[1]);
      const th0 = Math.atan2(a[1] - c[1], a[0] - c[0]);
      const ccw = norm(Math.atan2(b[1] - c[1], b[0] - c[0]) - th0);
      const isCcw = norm(Math.atan2(m[1] - c[1], m[0] - c[0]) - th0) < ccw;
      const sweepAng = isCcw ? ccw : TAU - ccw;
      s = { kind: 'arc', c, R, th0, dir: isCcw ? 1 : -1, len: R * sweepAng, t0: t };
    } else s = lineSeg(a, b, t);
    out.push(s);
    t += s.len;
  }
  return out;
}

const segEnd = (s: Seg) => s.t0 + s.len;

/** Point and unit tangent at local distance `l` along a segment; `l` may run past either end (extension). */
function onSeg(s: Seg, l: number): { p: Vec2; tan: Vec2 } {
  if (s.kind === 'line') return { p: [s.a[0] + s.d[0] * l, s.a[1] + s.d[1] * l], tan: s.d };
  const th = s.th0 + (s.dir * l) / s.R;
  return { p: [s.c[0] + s.R * Math.cos(th), s.c[1] + s.R * Math.sin(th)], tan: [-s.dir * Math.sin(th), s.dir * Math.cos(th)] };
}

const right = (tan: Vec2): Vec2 => [tan[1], -tan[0]];

export function pathLength(path: readonly PathVertex[]): number {
  const s = segments(path);
  return s.length ? segEnd(s[s.length - 1]!) : 0;
}

function railOnSegs(segs: Seg[], t: number, u: number): Vec2 {
  const last = segs.length - 1;
  for (let k = 0; k < last; k++) {
    const s = segs[k]!;
    const end = segEnd(s);
    if (Math.abs(t - end) < 1e-9) {
      // a joint: the mitre point lies on both offset rails
      const n1 = right(onSeg(s, s.len).tan);
      const n2 = right(onSeg(segs[k + 1]!, 0).tan);
      const den = 1 + n1[0] * n2[0] + n1[1] * n2[1];
      const m: Vec2 = den > 1e-6 ? [(n1[0] + n2[0]) / den, (n1[1] + n2[1]) / den] : n1;
      const p = onSeg(s, s.len).p;
      return [p[0] + m[0] * u, p[1] + m[1] * u];
    }
    if (t < end) {
      const { p, tan } = onSeg(s, t - s.t0);
      const n = right(tan);
      return [p[0] + n[0] * u, p[1] + n[1] * u];
    }
  }
  const s = segs[last]!;
  const { p, tan } = onSeg(s, t - s.t0);
  const n = right(tan);
  return [p[0] + n[0] * u, p[1] + n[1] * u];
}

/** The point `u` to the right of the path at distance `t` along it (mitred at joints, extended past the end). */
export function railPoint(path: readonly PathVertex[], t: number, u: number): Vec2 {
  return railOnSegs(segments(path), t, u);
}

/** Unit tangent at distance `t` along the path. */
export function tangentAt(path: readonly PathVertex[], t: number): Vec2 {
  const segs = segments(path);
  const s = segs.find((x) => t < segEnd(x) - 1e-9) ?? segs[segs.length - 1]!;
  return onSeg(s, t - s.t0).tan;
}

/** Distance along the path of the path point nearest to `p`. */
export function projectOnPath(path: readonly PathVertex[], p: Vec2): number {
  let best = Infinity;
  let bestT = 0;
  for (const s of segments(path)) {
    let l: number;
    if (s.kind === 'line') l = Math.max(0, Math.min(s.len, (p[0] - s.a[0]) * s.d[0] + (p[1] - s.a[1]) * s.d[1]));
    else {
      const dth = norm(s.dir * (Math.atan2(p[1] - s.c[1], p[0] - s.c[0]) - s.th0));
      const ang = s.len / s.R;
      l = dth <= ang ? dth * s.R : dth - ang < TAU - dth ? s.len : 0;
    }
    const q = onSeg(s, l).p;
    const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (d < best - 1e-12) {
      best = d;
      bestT = s.t0 + l;
    }
  }
  return bestT;
}

/** Where the rail `u` to the right of the last segment (extended) first meets the infinite line ab. */
function railCrossing(seg: Seg, u: number, [a, b]: [Vec2, Vec2]): number | null {
  const w: Vec2 = [b[0] - a[0], b[1] - a[1]];
  if (seg.kind === 'line') {
    const n = right(seg.d);
    const o: Vec2 = [seg.a[0] + n[0] * u, seg.a[1] + n[1] * u];
    const den = cross2(seg.d, w);
    if (Math.abs(den) < 1e-12) return null;
    const l = cross2([a[0] - o[0], a[1] - o[1]], w) / den;
    return l >= -1e-9 ? seg.t0 + l : null;
  }
  const rho = seg.R + seg.dir * u;
  if (rho <= 1e-9) return null;
  // |a + w s - c| = rho
  const f: Vec2 = [a[0] - seg.c[0], a[1] - seg.c[1]];
  const A = w[0] ** 2 + w[1] ** 2;
  const B = 2 * (f[0] * w[0] + f[1] * w[1]);
  const C = f[0] ** 2 + f[1] ** 2 - rho * rho;
  const disc = B * B - 4 * A * C;
  if (A < 1e-12 || disc < 0) return null;
  let best: number | null = null;
  for (const sgn of [-1, 1]) {
    const s = (-B + sgn * Math.sqrt(disc)) / (2 * A);
    const q: Vec2 = [a[0] + w[0] * s, a[1] + w[1] * s];
    const dth = norm(seg.dir * (Math.atan2(q[1] - seg.c[1], q[0] - seg.c[0]) - seg.th0));
    const l = (dth > TAU - 1e-9 ? 0 : dth) * seg.R;
    if (best === null || l < best) best = l;
  }
  return best === null ? null : seg.t0 + best;
}

/** Ear-clipping triangulation. Returns index triples into `poly`, wound anticlockwise. */
export function triangulate(poly: readonly Vec2[]): number[] {
  const idx = poly.map((_, i) => i);
  if (signedArea(poly as Vec2[]) < 0) idx.reverse();
  const out: number[] = [];
  const eps = 1e-12;
  const crossAt = (o: Vec2, a: Vec2, b: Vec2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  let guard = 0;
  while (idx.length > 3 && guard++ < 10000) {
    let clipped = false;
    for (let k = 0; k < idx.length && !clipped; k++) {
      const [i0, i1, i2] = [idx[(k + idx.length - 1) % idx.length]!, idx[k]!, idx[(k + 1) % idx.length]!];
      const [a, b, c] = [poly[i0]!, poly[i1]!, poly[i2]!];
      if (crossAt(a, b, c) <= eps) continue;
      const blocked = idx.some((j) => {
        if (j === i0 || j === i1 || j === i2) return false;
        const p = poly[j]!;
        if ((p[0] === a[0] && p[1] === a[1]) || (p[0] === b[0] && p[1] === b[1]) || (p[0] === c[0] && p[1] === c[1])) return false;
        return crossAt(a, b, p) >= -eps && crossAt(b, c, p) >= -eps && crossAt(c, a, p) >= -eps;
      });
      if (blocked) continue;
      out.push(i0, i1, i2);
      idx.splice(k, 1);
      clipped = true;
    }
    if (!clipped) {
      // No convex ear: drop a collinear vertex as a zero-area triangle, or fall back to a fan.
      const k = idx.findIndex((_, k2) => Math.abs(crossAt(poly[idx[(k2 + idx.length - 1) % idx.length]!]!, poly[idx[k2]!]!, poly[idx[(k2 + 1) % idx.length]!]!)) <= 1e-9);
      if (k < 0) break;
      out.push(idx[(k + idx.length - 1) % idx.length]!, idx[k]!, idx[(k + 1) % idx.length]!);
      idx.splice(k, 1);
    }
  }
  for (let k = 1; k + 1 < idx.length; k++) out.push(idx[0]!, idx[k]!, idx[k + 1]!);
  return out;
}

export interface SweepOptions {
  /** Plan line the far end is cut along (rails run on, or stop short, to meet it). */
  endCut?: [Vec2, Vec2];
  /** Bottom and top height at distance s along the path; the section's v range is stretched onto it. */
  heights?: (s: number) => [number, number];
  /** Extra distances along the path that need a ring (profile breakpoints). */
  stations?: number[];
}

export interface SweptMesh {
  /** Plan-3D (u, v, h) triples. */
  positions: number[];
  indices: number[];
  /** Section vertex indices whose rails never meet the end cut. */
  uncut: number[];
  /** Distance along the path at which the sweep ends. */
  length: number;
}

/** Sweep a closed section along a plan path into a closed, outward-facing triangle mesh. */
export function sweep(section: readonly Vec2[], path: readonly PathVertex[], opts: SweepOptions = {}): SweptMesh {
  const segs = segments(path);
  const T = segs.length ? segEnd(segs[segs.length - 1]!) : 0;
  const ccw = signedArea(section as Vec2[]) >= 0;
  const order = section.map((_, i) => i);
  if (!ccw) order.reverse();
  const prof = order.map((i) => section[i]!);
  const n = prof.length;

  // Where each rail ends.
  const ends = new Array<number>(n).fill(T);
  const uncut: number[] = [];
  if (opts.endCut && segs.length) {
    const last = segs[segs.length - 1]!;
    const hit = prof.map(([u]) => railCrossing(last, u, opts.endCut!));
    const reached = hit.filter((x): x is number => x !== null);
    const stop = reached.length ? Math.max(...reached) : T;
    hit.forEach((x, i) => {
      ends[i] = x ?? stop;
      if (x === null) uncut.push(order[i]!);
    });
  }
  const length = Math.max(0, ...ends);

  // Rings: joints, arc subdivisions, profile breakpoints and rail ends.
  const umax = Math.max(...prof.map(([u]) => Math.abs(u)));
  const st = new Set<number>([0, length, ...ends, ...(opts.stations ?? []).filter((s) => s > 0 && s < length)]);
  for (const s of segs) {
    if (s.t0 > 0 && s.t0 < length) st.add(s.t0);
    if (s.kind === 'arc') {
      const r = s.R + umax;
      const step = Math.min(2 * Math.acos(Math.max(-1, 1 - TOL / 4 / r)), Math.PI / 60) * s.R;
      const to = s === segs[segs.length - 1] ? length : Math.min(segEnd(s), length);
      for (let t = s.t0 + step; t < to - 1e-9; t += step) st.add(t);
    }
  }
  const stations = [...st].filter((t) => t >= 0 && t <= length).sort((a, b) => a - b);
  const rings = stations.filter((t, i) => i === 0 || t - stations[i - 1]! > 1e-9);

  const vs = prof.map(([, v]) => v);
  const [v0, v1] = [Math.min(...vs), Math.max(...vs)];
  const positions: number[] = [];
  for (const t of rings) {
    for (let i = 0; i < n; i++) {
      const ti = Math.min(t, ends[i]!);
      const [u, v] = prof[i]!;
      const p = railOnSegs(segs, ti, u);
      let h = v;
      if (opts.heights) {
        const [b, top] = opts.heights(ti);
        h = v1 > v0 ? b + ((v - v0) / (v1 - v0)) * (top - b) : b;
      }
      positions.push(p[0], p[1], h);
    }
  }

  const indices: number[] = [];
  const cap = triangulate(prof);
  for (let k = 0; k < cap.length; k += 3) indices.push(cap[k]!, cap[k + 1]!, cap[k + 2]!);
  const lastRing = (rings.length - 1) * n;
  for (let k = 0; k < cap.length; k += 3) indices.push(lastRing + cap[k]!, lastRing + cap[k + 2]!, lastRing + cap[k + 1]!);
  for (let r = 0; r + 1 < rings.length; r++) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const [a, b, c, d] = [r * n + i, r * n + j, (r + 1) * n + j, (r + 1) * n + i];
      indices.push(a, c, b, a, d, c);
    }
  }
  return { positions, indices, uncut, length };
}

interface BandLike {
  path: readonly PathVertex[];
  width: number;
  side: 'left' | 'right';
  offset: number;
}

/** Distances along the path fine enough to follow its arcs to the chord tolerance at offset `umax`. */
/** The part of a polygon where f(p) >= 0, for f linear along each edge (Sutherland-Hodgman). */
function clipBy(poly: Vec2[], f: (p: Vec2) => number): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 0; i < poly.length; i++) {
    const [a, b] = [poly[i]!, poly[(i + 1) % poly.length]!];
    const [fa, fb] = [f(a), f(b)];
    if (fa >= 0) out.push(a);
    if ((fa >= 0) !== (fb >= 0)) {
      const t = fa / (fa - fb);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

/**
 * A plan outline raised between a bottom and top that vary with s(p), its distance along a path:
 * a pedestal or backwall whose heights are drawn in an elevation. The outline is cut at each station
 * where the profile bends, so every piece is exact. Positions are (u, v, h) like `sweep`, faces outward.
 */
export function profiledPrism(poly: readonly Vec2[], s: (p: Vec2) => number, heights: (s: number) => [number, number], stations: readonly number[] = []): SweptMesh {
  const ring = signedArea(poly as Vec2[]) < 0 ? [...poly].reverse() : [...poly];
  let pieces: Vec2[][] = [ring];
  const cuts = [...new Set(stations)].sort((a, b) => a - b);
  for (const c of cuts)
    pieces = pieces.flatMap((pc) => [clipBy(pc, (p) => c - s(p)), clipBy(pc, (p) => s(p) - c)]).filter((pc) => pc.length >= 3 && Math.abs(signedArea(pc)) > 1e-12);
  const onCut = (a: Vec2, b: Vec2) => cuts.some((c) => Math.abs(s(a) - c) < 1e-9 && Math.abs(s(b) - c) < 1e-9);
  const positions: number[] = [];
  const indices: number[] = [];
  for (const pc of pieces) {
    const base = positions.length / 3;
    const n = pc.length;
    const hs = pc.map((p) => heights(s(p)));
    for (let k = 0; k < 2; k++) pc.forEach((p, i) => positions.push(p[0], p[1], hs[i]![k]!));
    const caps = triangulate(pc);
    for (let k = 0; k < caps.length; k += 3) {
      const [a, b, c] = [base + caps[k]!, base + caps[k + 1]!, base + caps[k + 2]!];
      indices.push(n + a, n + b, n + c, c, b, a);
    }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      if (onCut(pc[i]!, pc[j]!)) continue; // shared with the next piece: inside the solid
      indices.push(base + i, base + j, base + n + j, base + i, base + n + j, base + n + i);
    }
  }
  return { positions, indices, uncut: [], length: 0 };
}

/** A plan outline raised from height `bottom` to `top`. */
export function prism(poly: readonly Vec2[], bottom: number, top: number): SweptMesh {
  return profiledPrism(poly, () => 0, () => [bottom, top]);
}

export function pathStations(path: readonly PathVertex[], umax = 0): number[] {
  const segs = segments(path);
  const out: number[] = [0];
  for (const s of segs) {
    if (s.kind === 'arc') {
      const step = Math.min(2 * Math.acos(Math.max(-1, 1 - TOL / 4 / (s.R + umax))), Math.PI / 60) * s.R;
      const n = Math.max(1, Math.ceil(s.len / step));
      for (let i = 1; i < n; i++) out.push(s.t0 + (s.len * i) / n);
    }
    out.push(segEnd(s));
  }
  return out;
}

/** The band's near and far edge offsets as signed u (right of the path positive). */
export function bandOffsets(b: BandLike): [number, number] {
  const sgn = b.side === 'right' ? 1 : -1;
  return [sgn * b.offset, sgn * (b.offset + b.width)];
}

/** A band's outline in plan: near edge forward, far edge back. */
export function bandPolygon(b: BandLike): Vec2[] {
  const [u0, u1] = bandOffsets(b);
  const segs = segments(b.path);
  const st = pathStations(b.path, Math.abs(u1));
  return [...st.map((t) => railOnSegs(segs, t, u0)), ...[...st].reverse().map((t) => railOnSegs(segs, t, u1))];
}

/** An element's plan or section polygon, whether drawn as an outline or a band. */
export function elementPolygon(el: { outline?: readonly PathVertex[]; band?: BandLike }): Vec2[] {
  if (el.band) return bandPolygon(el.band);
  return tessellate(el.outline ?? [], true);
}
