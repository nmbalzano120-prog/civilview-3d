import {
  MATERIAL_KEYS,
  type Dimension,
  type ExtrudeSolid,
  type LineKind,
  type MaterialKey,
  type MeshSolid,
  type Phase,
  type SceneLine,
  type SceneSpec,
  type Solid,
  type Tag,
  type Vec2,
  type Vec3,
} from '../core/types';
import { boundsOf } from '../core/geom';
import type { Annotation, Bar, DimensionString, Element, FaithfulModel, View } from './ir';
import type { FaithfulWarning } from './checks';
import { TOL, distToPolyline, insidePolygon, tessellate } from './path';
import { bandOffsets, elementPolygon, pathLength, pathStations, profiledPrism, projectOnPath, railPoint, sweep, tangentAt } from './sweep';
import { placeViews, type Placement } from './register';

/** Length a section is shown at when the drawing states none (build Q8). */
export const TYPICAL_SLICE_FT = 2;
export const TYPICAL_SLICE_LABEL = 'Typical section, length not shown on drawing';

const LINE_LABEL: Record<LineKind, string> = {
  groundLine: 'Ground line',
  centerline: '℄',
  edge: '',
  sawCut: 'Saw cut',
  constructionJoint: 'Construction joint',
  waterstop: 'Waterstop',
  limit: 'Limit',
  other: '',
  outline: '',
};

const KNOWN = new Set<string>(MATERIAL_KEYS);

/** A material the drawing names but the library lacks stays generic: never the "nearest" material. */
function materialKey(m: string): MaterialKey {
  return KNOWN.has(m) ? (m as MaterialKey) : 'generic';
}

const elementText = (el: Element, material: MaterialKey) => `${el.name}${el.note ? ` — ${el.note}` : ''}${material === 'generic' ? ` (${el.material})` : ''}`;
const flagText = (text: string) => `⚑ ${text}`;

/** The interior point farthest from the boundary on a grid: a label spot that is inside even for crescents. */
function labelPoint(poly: Vec2[]): Vec2 {
  const us = poly.map((p) => p[0]);
  const vs = poly.map((p) => p[1]);
  const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
  let best: Vec2 = poly[0]!;
  let bestD = -1;
  const N = 32;
  for (let i = 1; i < N; i++) {
    for (let j = 1; j < N; j++) {
      const p: Vec2 = [u0 + ((u1 - u0) * i) / N, v0 + ((v1 - v0) * j) / N];
      if (!insidePolygon(p, poly)) continue;
      const d = distToPolyline(p, poly, true);
      if (d > bestD) {
        bestD = d;
        best = p;
      }
    }
  }
  return best;
}

/** Plan (u east, v north) and height h in the world: X = u, Y = h, Z = -v (seen from above, not mirrored). */
const planToWorld = ([u, v]: Vec2, h: number): Vec3 => [u, h, -v];

interface Out {
  solids: Solid[];
  tags: Tag[];
  dims: Dimension[];
  lines: SceneLine[];
  warnings: FaithfulWarning[];
}

/** How a view's own 2D points sit in the world, plus the world direction of its +u and +v. */
interface Frame {
  at: (p: Vec2) => Vec3;
  /** World direction of +u at a view point (for dimension offsets). */
  uDir: (p: Vec2) => Vec3;
  vDir: Vec3;
}

/** A dimension shows while anything it measures is visible; one that measures only reference lines always shows. */
function dimPhases(view: View, polys: Vec2[][], points: Vec2[]): Phase[] | undefined {
  const phased = view.annotations.filter((a) => a.phase).map((a) => ({ phase: a.phase!, pts: tessellate(a.path, false) }));
  const set = new Set<Phase>();
  for (const p of points) {
    view.elements.forEach((el, i) => polys[i] && distToPolyline(p, polys[i]!, true) <= TOL && set.add(el.phase));
    for (const a of phased) if (distToPolyline(p, a.pts, false) <= TOL) set.add(a.phase);
  }
  return set.size ? [...set] : undefined;
}

function addDims(out: Out, view: View, frame: Frame, polys: Vec2[][]) {
  const all = polys.flat();
  const vMax = Math.max(0, ...all.map((p) => p[1]));
  const uMax = Math.max(0, ...all.map((p) => p[0]));
  const scale = (d: Vec3, k: number): Vec3 => [d[0] * k, d[1] * k, d[2] * k];
  for (const d of view.dimensions as DimensionString[]) {
    const phases = dimPhases(view, polys, d.points);
    for (let i = 0; i < d.values.length; i++) {
      const p = d.points[i]!;
      const q = d.points[i + 1]!;
      const label = d.labels[i]!;
      if (d.axis === 'u') {
        const line = d.line ?? vMax + 1;
        dims.call(out, frame.at(p), frame.at([q[0], p[1]]), scale(frame.vDir, line - p[1]), label, phases, d);
      } else if (d.axis === 'v') {
        const line = d.line ?? uMax + 1;
        dims.call(out, frame.at(p), frame.at([p[0], q[1]]), scale(frame.uDir(p), line - p[0]), label, phases, d);
      } else if (d.axis === 'aligned') {
        const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
        const off = d.line ?? 0;
        // to the left of p→q
        const n: Vec2 = [(-(q[1] - p[1]) / len) * off, ((q[0] - p[0]) / len) * off];
        const a = frame.at(p);
        const b = frame.at(q);
        const o = frame.at([p[0] + n[0], p[1] + n[1]]);
        dims.call(out, a, b, [o[0] - a[0], o[1] - a[1], o[2] - a[2]], label, phases, d);
      } else dims.call(out, frame.at(p), frame.at(q), [0, 0, 0], label, phases, d);
    }
  }
}

function dims(this: Out, a: Vec3, b: Vec3, offset: Vec3, label: string, phases: Phase[] | undefined, d: DimensionString) {
  this.dims.push({ a, b, offset, label, phases, conf: d.conf, ref: d.id });
}

function addFlags(out: Out, view: View, frame: Frame, fallback: Vec3) {
  for (const f of view.flags) out.tags.push({ at: f.at ? frame.at(f.at) : fallback, text: flagText(f.text), kind: 'flag', ref: f.id });
}

function annotationLabel(a: Annotation): string {
  return a.label ?? LINE_LABEL[a.kind];
}

// ---------------------------------------------------------------- standalone section (no plan)

/** Bar diameter in feet from its size number (#5 = 5/8"). An unstated size is drawn as #4 and flagged. */
const barRadius = (size: number | undefined) => (size ?? 4) / 8 / 2 / 12;

function barName(b: Bar): string {
  return b.mark ?? b.label ?? 'Bar';
}

/** A bar's label, plus flags for what the drawing leaves open. */
function barTags(out: Out, b: Bar, labelAt: Vec3, flagAt: Vec3, spacingNeeded: boolean) {
  const name = barName(b);
  out.tags.push({ at: labelAt, text: `${name}${b.spacing ? ` @ ${b.spacing.label}` : ''}${b.decoded ? ` — ${b.decoded}` : ''}`, kind: 'note', phase: b.phase, ref: b.id, layer: 'rebar' });
  const missing = [...(spacingNeeded && !b.spacing ? ['spacing not shown'] : []), ...(b.size === undefined ? ['size not shown (drawn as #4)'] : [])];
  if (missing.length) out.tags.push({ at: flagAt, text: flagText(`${name}: ${missing.join('; ')}.`), kind: 'flag', ref: b.id, layer: 'rebar' });
  if (b.mark && !b.decoded) out.tags.push({ at: flagAt, text: flagText(`${b.mark}: not decoded; add the bar list (or its legend) as a crop.`), kind: 'flag', ref: b.id, layer: 'rebar' });
}

const barBase = (b: Bar) => ({ kind: 'cylinder' as const, radius: barRadius(b.size), material: 'steel' as const, name: barName(b), phase: b.phase, ref: b.id, layer: 'rebar' as const, segments: 10 });

function addBars(out: Out, view: View, L: number, at: (x: number, p: Vec2) => Vec3) {
  for (const b of view.bars) {
    const base = barBase(b);
    if (b.endOn || b.points.length === 1) {
      // seen end-on: each dot is a bar along the whole length
      for (const p of b.points) out.solids.push({ ...base, start: at(0, p), end: at(L, p) });
    } else {
      const xs: number[] = [];
      if (b.spacing) for (let k = 0; b.spacing.value * (k + 0.5) < L; k++) xs.push(round6(b.spacing.value * (k + 0.5)));
      else xs.push(L / 2);
      for (const x of xs) for (let i = 0; i + 1 < b.points.length; i++) out.solids.push({ ...base, start: at(x, b.points[i]!), end: at(x, b.points[i + 1]!) });
    }
    const p0 = b.points[0]!;
    barTags(out, b, at(0, p0), at(L / 2, p0), !b.endOn && b.points.length > 1);
  }
}

/**
 * Bars in an elevation are drawn once, in the elevation's plane, as drawn. Bars seen end-on there, and
 * bars in a plan or a swept section, are labeled and flagged rather than drawn: their run isn't shown.
 */
function addViewBars(out: Out, view: View, at: (p: Vec2) => Vec3, draw: boolean) {
  const notDrawn: string[] = [];
  for (const b of view.bars) {
    const legs = draw && !b.endOn && b.points.length > 1;
    if (legs) for (let i = 0; i + 1 < b.points.length; i++) out.solids.push({ ...barBase(b), start: at(b.points[i]!), end: at(b.points[i + 1]!) });
    else notDrawn.push(barName(b));
    barTags(out, b, at(b.points[0]!), at(b.points[0]!), false);
  }
  if (notDrawn.length)
    out.tags.push({ at: at(view.bars[0]!.points[0]!), text: flagText(`${notDrawn.join(', ')}: labeled but not drawn; their run isn't shown in this ${view.type}.`), kind: 'flag', layer: 'rebar' });
}

function addLevels(out: Out, view: View, at: (p: Vec2) => Vec3) {
  for (const lv of view.levels) out.tags.push({ at: at(lv.at), text: lv.label, kind: 'elev', ref: lv.id });
}

const round6 = (x: number) => Math.round(x * 1e6) / 1e6;

/**
 * A section extruded on its own (no plan). Several sections of the same cut share the extrusion,
 * each shifted by its anchor offset; an element already drawn by an earlier one is not drawn again.
 */
function standaloneSection(out: Out, view: View, opts: { offset: Vec2; drawn: Set<string>; L: number; first: boolean }) {
  const { L } = opts;
  const [du, dv] = opts.offset;
  const sh = ([u, v]: Vec2): Vec2 => [round6(u + du), round6(v + dv)];
  const at = (x: number, p: Vec2): Vec3 => {
    const [u, v] = sh(p);
    return [x, v, u];
  };
  const polys: Vec2[][] = [];
  for (const el of view.elements) {
    const own = elementPolygon(el);
    polys.push(own);
    if (opts.drawn.has(el.id)) continue;
    opts.drawn.add(el.id);
    const material = materialKey(el.material);
    out.solids.push({ kind: 'extrude', profile: own.map(sh), x0: 0, x1: L, material, name: el.name, phase: el.phase, ref: el.id } satisfies ExtrudeSolid);
    out.tags.push({ at: at(0, labelPoint(own)), text: elementText(el, material), kind: 'note', phase: el.phase, ref: el.id });
  }
  for (const a of view.annotations) {
    const pts = tessellate(a.path, false);
    for (const x of [0, L]) out.lines.push({ points: pts.map((p) => at(x, p)), kind: a.kind, phase: a.phase, ref: a.id });
    // Carry the line along the length where it meets an element; a point in the air is not carried.
    for (const v of a.path) if (polys.some((o) => distToPolyline(v.at, o, true) <= TOL)) out.lines.push({ points: [at(0, v.at), at(L, v.at)], kind: a.kind, phase: a.phase, ref: a.id });
    const label = annotationLabel(a);
    if (label) out.tags.push({ at: at(0, pts[0]!), text: label, kind: 'note', phase: a.phase, ref: a.id });
  }
  addBars(out, view, L, at);
  addLevels(out, view, (p) => at(0, p));
  const frame: Frame = { at: (p) => at(0, p), uDir: () => [0, 0, 1], vDir: [0, 1, 0] };
  addDims(out, view, frame, polys);
  const all = polys.flat().map(sh);
  const vMax = Math.max(0, ...all.map((p) => p[1]));
  const us = all.map((p) => p[0]);
  const cu = us.length ? (Math.min(...us) + Math.max(...us)) / 2 : 0;
  if (opts.first && !view.length) out.tags.push({ at: [L / 2, vMax + 0.6, cu], text: TYPICAL_SLICE_LABEL, kind: 'note' });
  addFlags(out, view, frame, [0, vMax + 1, cu]);
}

// ---------------------------------------------------------------- plan

function meshSolid(m: { positions: number[]; indices: number[] }, el: Element, material: MaterialKey): MeshSolid {
  const positions: number[] = [];
  for (let i = 0; i < m.positions.length; i += 3) positions.push(...planToWorld([m.positions[i]!, m.positions[i + 1]!], m.positions[i + 2]!));
  return { kind: 'mesh', positions, indices: m.indices, material, name: el.name, phase: el.phase, ref: el.id };
}

/** Bottom and top of an elevation outline at u = s (a vertical scan through it). */
function scan(poly: Vec2[], s: number): [number, number] | null {
  const hits: number[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    if ((a[0] - s) * (b[0] - s) > 0 || a[0] === b[0]) continue;
    hits.push(a[1] + ((s - a[0]) / (b[0] - a[0])) * (b[1] - a[1]));
  }
  return hits.length ? [Math.min(...hits), Math.max(...hits)] : null;
}

interface HeightSource {
  view: View;
  el: Element;
  path: Placement & { kind: 'unfolded' };
}

function plan(out: Out, view: View, model: FaithfulModel, placements: Map<string, Placement>) {
  const frame: Frame = { at: (p) => planToWorld(p, 0), uDir: () => [1, 0, 0], vDir: [0, 0, -1] };
  const swept = model.views.filter((v) => placements.get(v.id)?.kind === 'swept' && (placements.get(v.id) as { planId: string }).planId === view.id);
  const sweptIds = new Set(swept.flatMap((v) => v.elements.map((e) => e.id)));
  const heightSources = new Map<string, HeightSource>();
  for (const v of model.views) {
    const p = placements.get(v.id);
    if (p?.kind !== 'unfolded' || p.planId !== view.id) continue;
    for (const el of v.elements) heightSources.set(el.id, { view: v, el, path: p });
  }

  const polys: Vec2[][] = [];
  const flatNames = new Map<string, Vec3>();
  for (const el of view.elements) {
    const poly = elementPolygon(el);
    polys.push(poly);
    if (sweptIds.has(el.id)) continue; // its section is swept along the plan instead
    const material = materialKey(el.material);
    const src = heightSources.get(el.id);
    if (el.band && src) {
      const elevPoly = elementPolygon(src.el);
      const us = elevPoly.map((p) => p[0]);
      const [s0, s1] = [Math.min(...us), Math.max(...us)];
      const holdStart = src.el.continues === 'start' || src.el.continues === 'both';
      const holdEnd = src.el.continues === 'end' || src.el.continues === 'both';
      const len = pathLength(el.band.path);
      const sAt = (t: number) => projectOnPath(src.path.path, railPoint(el.band!.path, t, 0));
      let held = false;
      const heights = (t: number): [number, number] => {
        let s = sAt(t);
        if (s < s0 || s > s1) {
          if (!(s < s0 ? holdStart : holdEnd)) held = true;
          s = Math.min(s1 - 1e-9, Math.max(s0 + 1e-9, s));
        }
        return scan(elevPoly, s) ?? [0, 0];
      };
      const [o0, o1] = bandOffsets(el.band);
      const section: Vec2[] = [
        [Math.min(o0, o1), 0],
        [Math.max(o0, o1), 0],
        [Math.max(o0, o1), 1],
        [Math.min(o0, o1), 1],
      ];
      const stations = us.filter((s) => s > 0 && s < len);
      out.solids.push(meshSolid(sweep(section, el.band.path, { heights, stations }), el, material));
      const mid = len / 2;
      const top = heights(mid)[1];
      out.tags.push({ at: planToWorld(railPoint(el.band.path, mid, (o0 + o1) / 2), top + 0.4), text: elementText(el, material), kind: 'note', phase: el.phase, ref: el.id });
      if (held)
        out.tags.push({
          at: planToWorld(railPoint(el.band.path, len, (o0 + o1) / 2), top + 0.4),
          text: flagText(`${el.name}: the elevation doesn't cover its whole length, so its last drawn height is carried on.`),
          kind: 'flag',
        });
      continue;
    }
    if (!el.band && src) {
      // A plan shape (a pedestal, a skewed backwall) raised between the bottom and top its elevation draws.
      const elevPoly = elementPolygon(src.el);
      const us = elevPoly.map((p) => p[0]);
      const [s0, s1] = [Math.min(...us), Math.max(...us)];
      const sOf = (p: Vec2) => projectOnPath(src.path.path, p);
      const ss = poly.map(sOf);
      const held = Math.min(...ss) < s0 - TOL || Math.max(...ss) > s1 + TOL;
      const heights = (x: number): [number, number] => scan(elevPoly, Math.min(s1 - 1e-9, Math.max(s0 + 1e-9, x))) ?? [0, 0];
      const m = profiledPrism(poly, sOf, heights, us);
      out.solids.push(meshSolid(m, el, material));
      const c = labelPoint(poly);
      const top = heights(sOf(c))[1];
      out.tags.push({ at: planToWorld(c, top + 0.4), text: elementText(el, material), kind: 'note', phase: el.phase, ref: el.id });
      if (held) out.tags.push({ at: planToWorld(c, top + 0.9), text: flagText(`${el.name}: the elevation doesn't cover its whole length in plan, so its end heights are carried on.`), kind: 'flag' });
      continue;
    }
    // No height anywhere on the drawing: draw it flat on the ground and say so.
    out.lines.push({ points: [...poly, poly[0]!].map((p) => planToWorld(p, 0)), kind: 'outline', phase: el.phase, ref: el.id });
    if (!flatNames.has(el.name)) flatNames.set(el.name, planToWorld(labelPoint(poly), 0));
  }
  for (const [name, at] of flatNames) out.tags.push({ at, text: flagText(`${name}: height not shown on drawing; drawn flat.`), kind: 'flag' });

  for (const a of view.annotations) {
    const pts = tessellate(a.path, false);
    out.lines.push({ points: pts.map((p) => planToWorld(p, 0)), kind: a.kind, phase: a.phase, ref: a.id });
    const label = annotationLabel(a);
    if (label) out.tags.push({ at: planToWorld(pts[0]!, 0), text: label, kind: 'note', phase: a.phase, ref: a.id });
  }
  addViewBars(out, view, frame.at, false);
  addLevels(out, view, frame.at);
  addDims(out, view, frame, polys);
  addFlags(out, view, frame, planToWorld([0, 0], 0));
}

// ---------------------------------------------------------------- section swept along a plan line

function sweptSection(out: Out, view: View, p: Placement & { kind: 'swept' }, cutLabel: string) {
  const flip = p.flip ? -1 : 1;
  const mirror = (q: Vec2): Vec2 => [q[0] * flip, q[1]];
  const at = (q: Vec2): Vec3 => planToWorld(railPoint(p.path, 0, q[0] * flip), q[1]);
  const n0 = (() => {
    const a = railPoint(p.path, 0, 0);
    const b = railPoint(p.path, 0, flip);
    return planToWorld([b[0] - a[0], b[1] - a[1]], 0);
  })();
  const frame: Frame = { at, uDir: () => n0, vDir: [0, 1, 0] };
  const polys: Vec2[][] = [];
  const uncut: string[] = [];
  let endAt: Vec3 | null = null;
  for (const el of view.elements) {
    const poly = elementPolygon(el);
    polys.push(poly);
    const material = materialKey(el.material);
    const m = sweep(poly.map(mirror), p.path, { endCut: p.endCut });
    out.solids.push(meshSolid(m, el, material));
    if (m.uncut.length) {
      uncut.push(el.name);
      endAt = planToWorld(railPoint(p.path, m.length, 0), 0.5);
    }
    out.tags.push({ at: at(labelPoint(poly)), text: elementText(el, material), kind: 'note', phase: el.phase, ref: el.id });
  }
  if (uncut.length && endAt)
    out.tags.push({
      at: endAt,
      text: flagText(`Parts of ${uncut.join(' and ')} don't reach ${cutLabel}; the drawing doesn't show where they end, so they stop square to the path where the last part meets it.`),
      kind: 'flag',
    });

  const T = pathLength(p.path);
  const st = pathStations(p.path);
  for (const a of view.annotations) {
    const pts = tessellate(a.path, false);
    out.lines.push({ points: pts.map(at), kind: a.kind, phase: a.phase, ref: a.id });
    for (const v of a.path)
      if (polys.some((o) => distToPolyline(v.at, o, true) <= TOL))
        out.lines.push({ points: st.filter((t) => t <= T).map((t) => planToWorld(railPoint(p.path, t, v.at[0] * flip), v.at[1])), kind: a.kind, phase: a.phase, ref: a.id });
    const label = annotationLabel(a);
    if (label) out.tags.push({ at: at(pts[0]!), text: label, kind: 'note', phase: a.phase, ref: a.id });
  }
  addViewBars(out, view, at, false);
  addLevels(out, view, at);
  addDims(out, view, frame, polys);
  addFlags(out, view, frame, at([0, 1]));
}

// ---------------------------------------------------------------- elevation unfolded along a plan line

function unfolded(out: Out, view: View, p: Placement & { kind: 'unfolded' }, planIds: Set<string>) {
  const at = (q: Vec2): Vec3 => planToWorld(railPoint(p.path, q[0], 0), q[1]);
  const uDir = (q: Vec2): Vec3 => planToWorld(tangentAt(p.path, q[0]), 0);
  const frame: Frame = { at, uDir, vDir: [0, 1, 0] };
  const polys = view.elements.map((el) => elementPolygon(el));
  // Follow the path's bends when a line runs along it.
  const follow = (pts: Vec2[]): Vec3[] => {
    const outPts: Vec3[] = [];
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a, b] = [pts[i]!, pts[i + 1]!];
      const n = Math.max(1, Math.ceil(Math.abs(b[0] - a[0]) / 0.25));
      for (let k = 0; k < n; k++) outPts.push(at([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]));
    }
    outPts.push(at(pts[pts.length - 1]!));
    return outPts;
  };
  // An element with no plan shape has no depth to draw: outline it on the elevation and say so.
  view.elements.forEach((el, i) => {
    if (planIds.has(el.id)) return;
    const poly = polys[i]!;
    out.lines.push({ points: follow([...poly, poly[0]!]), kind: 'outline', phase: el.phase, ref: el.id });
    const c = labelPoint(poly);
    out.tags.push({ at: at(c), text: elementText(el, materialKey(el.material)), kind: 'note', phase: el.phase, ref: el.id });
    out.tags.push({ at: at([c[0], c[1] + 0.5]), text: flagText(`${el.name} is drawn only in the elevation; its plan shape isn't on the crops, so it is outlined, not modeled.`), kind: 'flag' });
  });
  for (const a of view.annotations) {
    const pts = tessellate(a.path, false);
    out.lines.push({ points: follow(pts), kind: a.kind, phase: a.phase, ref: a.id });
    const label = annotationLabel(a);
    if (label) out.tags.push({ at: at(pts[0]!), text: label, kind: 'note', phase: a.phase, ref: a.id });
  }
  addViewBars(out, view, at, true);
  addLevels(out, view, at);
  addDims(out, view, frame, polys);
  addFlags(out, view, frame, at([0, 1]));
}

// ----------------------------------------------------------------

/** Turn a faithful model into a SceneSpec. Views it can't place are reported, never guessed at. */
export function toSceneSpec(model: FaithfulModel): { scene: SceneSpec; warnings: FaithfulWarning[] } {
  const { placements, warnings } = placeViews(model);
  const out: Out = { solids: [], tags: [], dims: [], lines: [], warnings };
  const drawn = new Set<string>();
  for (const view of model.views) {
    const p = placements.get(view.id);
    if (!p) continue;
    if (p.kind === 'standalone' || p.kind === 'aligned') {
      const base = model.views.find((v) => v.id === (p.kind === 'aligned' ? p.baseId : view.id))!;
      // sections of one cut share one length: the base section's stated length, else the typical slice
      standaloneSection(out, view, { offset: p.kind === 'aligned' ? p.offset : [0, 0], drawn, L: base.length?.value ?? TYPICAL_SLICE_FT, first: p.kind === 'standalone' });
    }
    else if (p.kind === 'plan') plan(out, view, model, placements);
    else if (p.kind === 'swept') {
      const planView = model.views.find((v) => v.id === p.planId);
      const cut = planView?.annotations.find((a) => a.id === view.anchor?.endCut);
      sweptSection(out, view, p, cut ? (cut.label ?? 'the end line') : 'the end line');
    } else if (p.kind === 'unfolded') {
      const planView = model.views.find((v) => v.id === p.planId)!;
      unfolded(out, view, p, new Set(planView.elements.map((e) => e.id)));
    }
  }

  // Details (views with no anchor after the first) go beside the model, each in its own space past
  // its far side, at their own scale: shown apart, never fitted in.
  for (const view of model.views) {
    if (placements.get(view.id)?.kind !== 'detail') continue;
    const here = out.solids.length || out.lines.length ? boundsOf(out.solids, out.lines.flatMap((l) => l.points)).max[2] : 0;
    const polys = view.elements.map((e) => elementPolygon(e));
    const us = [...polys.flat(), ...view.annotations.flatMap((a) => a.path.map((v) => v.at))].map((p) => p[0]);
    const u0 = us.length ? Math.min(...us) : 0;
    const gap = 3;
    const du = round6(here + gap - u0);
    standaloneSection(out, view, { offset: [du, 0], drawn: new Set(), L: view.length?.value ?? TYPICAL_SLICE_FT, first: false });
    const vs = polys.flat().map((p) => p[1]);
    out.tags.push({ at: [0, (vs.length ? Math.max(...vs) : 0) + 0.8, du + u0], text: `${view.title ?? view.id}: detail, shown apart (not placed in the model)`, kind: 'note' });
  }

  const extra: Vec3[] = [
    ...out.lines.flatMap((l) => l.points),
    ...out.dims.flatMap((d) => [d.a, d.b, [d.a[0] + d.offset[0], d.a[1] + d.offset[1], d.a[2] + d.offset[2]] as Vec3]),
    ...out.tags.map((t) => t.at),
  ];
  const bounds = out.solids.length || extra.length ? boundsOf(out.solids, extra) : { min: [0, 0, 0] as Vec3, max: [1, 1, 1] as Vec3 };
  const cy = (bounds.min[1] + bounds.max[1]) / 2;
  const cz = (bounds.min[2] + bounds.max[2]) / 2;
  const span = Math.max(bounds.max[2] - bounds.min[2], bounds.max[1] - bounds.min[1], 4);
  const eye = { position: [bounds.min[0] - span, bounds.max[1] + span * 0.4, cz] as Vec3, target: [(bounds.min[0] + bounds.max[0]) / 2, cy, cz] as Vec3 };
  return { scene: { solids: out.solids, tags: out.tags, dims: out.dims, lines: out.lines, bounds, eye, datum: 0, sectionAxis: 'x' }, warnings: out.warnings };
}
