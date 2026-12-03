import type { Vec2, Vec3, SceneSpec, Solid } from './types';

export const IN = 1 / 12;

export function round(v: number, places = 2): number {
  const f = 10 ** places;
  return Math.round(v * f) / f;
}

export function fmtFt(v: number): string {
  return `${round(v, 2)}'`;
}

/** Feet-inches format, e.g. 1'-6". */
export function fmtFtIn(ft: number): string {
  const sign = ft < 0 ? '-' : '';
  let total = Math.round(Math.abs(ft) * 12 * 4) / 4;
  const f = Math.floor(total / 12);
  total -= f * 12;
  const inches = round(total, 2);
  if (f === 0) return `${sign}${inches}"`;
  return `${sign}${f}'-${inches}"`;
}

export function fmtElev(v: number): string {
  return `EL ${v.toFixed(2)}`;
}

export function fmtPct(v: number): string {
  return `${round(v, 2).toFixed(2)}%`;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Compute bounds over all solids' key points. */
export function boundsOf(solids: Solid[], extra: Vec3[] = []): { min: Vec3; max: Vec3 } {
  const pts: Vec3[] = [...extra];
  for (const s of solids) {
    switch (s.kind) {
      case 'box':
        pts.push(
          [s.center[0] - s.size[0] / 2, s.center[1] - s.size[1] / 2, s.center[2] - s.size[2] / 2],
          [s.center[0] + s.size[0] / 2, s.center[1] + s.size[1] / 2, s.center[2] + s.size[2] / 2],
        );
        break;
      case 'cylinder':
        pts.push(s.start, s.end);
        break;
      case 'beam':
        pts.push(s.start, s.end);
        break;
      case 'mesh':
        for (let i = 0; i + 2 < s.positions.length; i += 3) pts.push([s.positions[i]!, s.positions[i + 1]!, s.positions[i + 2]!]);
        break;
      case 'extrude': {
        const pos = s.position ?? [0, 0, 0];
        const ry = s.rotation?.[1] ?? 0;
        const rz = s.rotation?.[2] ?? 0;
        for (const [u, v] of s.profile) {
          for (const x of [s.x0, s.x1]) {
            // local (x, v, u) -> rotate Z then Y
            let lx = x;
            let ly = v;
            const lz = u;
            const cz = Math.cos(rz);
            const sz = Math.sin(rz);
            const x1 = lx * cz - ly * sz;
            const y1 = lx * sz + ly * cz;
            lx = x1;
            ly = y1;
            const cy = Math.cos(ry);
            const sy = Math.sin(ry);
            const x2 = lx * cy + lz * sy;
            const z2 = -lx * sy + lz * cy;
            pts.push([x2 + pos[0], ly + pos[1], z2 + pos[2]]);
          }
        }
        break;
      }
    }
  }
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const p of pts) {
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, p[i]!);
      max[i] = Math.max(max[i]!, p[i]!);
    }
  }
  if (!Number.isFinite(min[0])) return { min: [0, 0, 0], max: [1, 1, 1] };
  return { min, max };
}

/** Rotation about Y that points local +Z along horizontal direction (dx, dz). */
export function yawToward(dx: number, dz: number): number {
  return Math.atan2(dx, dz);
}

/** Polygon in (u, v) offset vertically. */
export function shiftV(poly: Vec2[], dv: number): Vec2[] {
  return poly.map(([u, v]) => [u, v + dv] as Vec2);
}

export function rect(u0: number, v0: number, u1: number, v1: number): Vec2[] {
  return [
    [u0, v0],
    [u1, v0],
    [u1, v1],
    [u0, v1],
  ];
}

export function emptyScene(): SceneSpec {
  return {
    solids: [],
    dims: [],
    tags: [],
    bounds: { min: [0, 0, 0], max: [1, 1, 1] },
    datum: 0,
    sectionAxis: 'x',
    eye: { position: [0, 5, 0], target: [10, 5, 0] },
  };
}

/**
 * Vertical exaggeration about the scene datum: every elevation y becomes datum + (y - datum) * ve.
 * Pipe radii stay true so circular sections stay circular; labels are unaffected.
 */
export function exaggerate(scene: SceneSpec, ve: number): SceneSpec {
  if (ve === 1) return scene;
  const d = scene.datum;
  const Y = (y: number) => d + (y - d) * ve;
  const P = (p: Vec3): Vec3 => [p[0], Y(p[1]), p[2]];
  const solids: Solid[] = scene.solids.map((s) => {
    switch (s.kind) {
      case 'extrude': {
        const pos = s.position ?? [0, 0, 0];
        const rot = s.rotation ?? [0, 0, 0];
        return {
          ...s,
          profile: s.profile.map(([u, v]) => [u, v * ve] as Vec2),
          holes: s.holes?.map((h) => h.map(([u, v]) => [u, v * ve] as Vec2)),
          position: [pos[0], pos[1] * ve + d * (1 - ve), pos[2]],
          rotation: [rot[0], rot[1], Math.atan(Math.tan(rot[2]) * ve)],
        };
      }
      case 'box':
        return { ...s, center: P(s.center), size: [s.size[0], s.size[1] * ve, s.size[2]] };
      case 'cylinder':
        return { ...s, start: P(s.start), end: P(s.end) };
      case 'beam':
        return { ...s, start: P(s.start), end: P(s.end), height: s.height * ve };
      case 'mesh':
        return { ...s, positions: s.positions.map((x, i) => (i % 3 === 1 ? Y(x) : x)) };
    }
  });
  return {
    ...scene,
    solids,
    dims: scene.dims.map((x) => ({ ...x, a: P(x.a), b: P(x.b), offset: [x.offset[0], x.offset[1] * ve, x.offset[2]] })),
    tags: scene.tags.map((t) => ({ ...t, at: P(t.at) })),
    lines: scene.lines?.map((l) => ({ ...l, points: l.points.map(P) })),
    bounds: { min: P(scene.bounds.min), max: P(scene.bounds.max) },
    focus: scene.focus && { min: P(scene.focus.min), max: P(scene.focus.max) },
    eye: { position: P(scene.eye.position), target: P(scene.eye.target) },
  };
}
