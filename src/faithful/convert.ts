import { MATERIAL_KEYS, type Dimension, type Phase, type ExtrudeSolid, type LineKind, type MaterialKey, type SceneLine, type SceneSpec, type Tag, type Vec2, type Vec3 } from '../core/types';
import { boundsOf } from '../core/geom';
import type { FaithfulModel, View } from './ir';
import type { FaithfulWarning } from './checks';
import { TOL, distToPolyline, insidePolygon, tessellate } from './path';

/** Length a section is shown at when the drawing states none (build Q8). */
export const TYPICAL_SLICE_FT = 2;
export const TYPICAL_SLICE_LABEL = 'Typical section, length not shown on drawing';

const LINE_LABEL: Record<LineKind, string> = {
  groundLine: 'Ground line',
  centerline: '℄',
  sawCut: 'Saw cut',
  constructionJoint: 'Construction joint',
  waterstop: 'Waterstop',
  limit: 'Limit',
  other: '',
};

const KNOWN = new Set<string>(MATERIAL_KEYS);

/** A material the drawing names but the library lacks stays generic: never the "nearest" material. */
function materialKey(m: string): MaterialKey {
  return KNOWN.has(m) ? (m as MaterialKey) : 'generic';
}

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

/** A section's (u, v) is world (Z, Y); x runs along the extrusion. */
const at = (x: number, [u, v]: Vec2): Vec3 => [x, v, u];

function sectionScene(view: View): Omit<SceneSpec, 'bounds' | 'eye'> {
  const L = view.length?.value ?? TYPICAL_SLICE_FT;
  const solids: ExtrudeSolid[] = [];
  const tags: Tag[] = [];
  const dims: Dimension[] = [];
  const lines: SceneLine[] = [];
  const outlines: Vec2[][] = [];

  for (const el of view.elements) {
    const profile = tessellate(el.outline, true);
    outlines.push(profile);
    const material = materialKey(el.material);
    solids.push({ kind: 'extrude', profile, x0: 0, x1: L, material, name: el.name, phase: el.phase });
    const text = `${el.name}${el.note ? ` — ${el.note}` : ''}${material === 'generic' ? ` (${el.material})` : ''}`;
    tags.push({ at: at(0, labelPoint(profile)), text, kind: 'note', phase: el.phase });
  }

  for (const a of view.annotations) {
    const pts = tessellate(a.path, false);
    for (const x of [0, L]) lines.push({ points: pts.map((p) => at(x, p)), kind: a.kind, phase: a.phase });
    // Carry the line along the length where it meets an element; a point in the air is not carried.
    for (const v of a.path)
      if (outlines.some((o) => distToPolyline(v.at, o, true) <= TOL)) lines.push({ points: [at(0, v.at), at(L, v.at)], kind: a.kind, phase: a.phase });
    const label = a.label ?? LINE_LABEL[a.kind];
    if (label) tags.push({ at: at(0, pts[0]!), text: label, kind: 'note', phase: a.phase });
  }

  // A dimension shows while anything it measures is visible. Reference lines don't count;
  // a dimension that measures only reference lines always shows.
  const phasedPaths = view.annotations.filter((a) => a.phase).map((a) => ({ phase: a.phase!, pts: tessellate(a.path, false) }));
  const dimPhases = (points: Vec2[]): Phase[] | undefined => {
    const set = new Set<Phase>();
    for (const p of points) {
      view.elements.forEach((el, i) => distToPolyline(p, outlines[i]!, true) <= TOL && set.add(el.phase));
      for (const a of phasedPaths) if (distToPolyline(p, a.pts, false) <= TOL) set.add(a.phase);
    }
    return set.size ? [...set] : undefined;
  };

  const all = outlines.flat();
  const vMax = Math.max(0, ...all.map((p) => p[1]));
  const uMax = Math.max(0, ...all.map((p) => p[0]));
  for (const d of view.dimensions) {
    const phases = dimPhases(d.points);
    for (let i = 0; i < d.values.length; i++) {
      const p = d.points[i]!;
      const q = d.points[i + 1]!;
      if (d.axis === 'u') {
        const line = d.line ?? vMax + 1;
        dims.push({ a: at(0, p), b: at(0, [q[0], p[1]]), offset: [0, line - p[1], 0], label: d.labels[i]!, phases });
      } else {
        const line = d.line ?? uMax + 1;
        dims.push({ a: at(0, p), b: at(0, [p[0], q[1]]), offset: [0, 0, line - p[0]], label: d.labels[i]!, phases });
      }
    }
  }

  if (!view.length) {
    const us = all.map((p) => p[0]);
    const cu = us.length ? (Math.min(...us) + Math.max(...us)) / 2 : 0;
    tags.push({ at: [L / 2, vMax + 0.6, cu], text: TYPICAL_SLICE_LABEL, kind: 'note' });
  }

  return { solids, tags, dims, lines, datum: 0, sectionAxis: 'x' };
}

const GEOMETRIC = new Set<View['type']>(['section', 'plan', 'elevation']);

/** Turn a faithful model into a SceneSpec. Views it can't place yet are reported, never guessed at. */
export function toSceneSpec(model: FaithfulModel): { scene: SceneSpec; warnings: FaithfulWarning[] } {
  const warnings: FaithfulWarning[] = [];
  const geometric = model.views.filter((v) => GEOMETRIC.has(v.type));
  const placed = geometric.find((v) => v.type === 'section');
  for (const v of geometric)
    if (v !== placed) warnings.push({ code: 'viewNotPlaced', ids: [v.id], message: `${v.title ?? v.id} (${v.type}) can't be combined with the section yet, so it isn't shown.` });

  const base = placed ? sectionScene(placed) : { solids: [], tags: [], dims: [], lines: [], datum: 0, sectionAxis: 'x' as const };
  const extra: Vec3[] = [
    ...(base.lines ?? []).flatMap((l) => l.points),
    ...base.dims.flatMap((d) => [d.a, d.b, [d.a[0] + d.offset[0], d.a[1] + d.offset[1], d.a[2] + d.offset[2]] as Vec3]),
    ...base.tags.map((t) => t.at),
  ];
  const bounds = base.solids.length || extra.length ? boundsOf(base.solids, extra) : { min: [0, 0, 0] as Vec3, max: [1, 1, 1] as Vec3 };
  const cy = (bounds.min[1] + bounds.max[1]) / 2;
  const cz = (bounds.min[2] + bounds.max[2]) / 2;
  const span = Math.max(bounds.max[2] - bounds.min[2], bounds.max[1] - bounds.min[1], 4);
  const eye = { position: [bounds.min[0] - span, bounds.max[1] + span * 0.4, cz] as Vec3, target: [(bounds.min[0] + bounds.max[0]) / 2, cy, cz] as Vec3 };
  return { scene: { ...base, bounds, eye }, warnings };
}
