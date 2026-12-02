import type { Vec2, Solid, MaterialKey } from './types';

/**
 * A finished-grade station across a section: `z` offset, `top` finished surface,
 * `bottom` bottom of pavement structure (equals top where there is no pavement).
 */
export interface GradePoint {
  z: number;
  top: number;
  bottom: number;
}

/** Linear interpolation of a polyline y(z). */
export function sampleLine(pts: Vec2[], z: number): number {
  if (pts.length === 0) return 0;
  const first = pts[0]!;
  const last = pts[pts.length - 1]!;
  if (z <= first[0]) return first[1];
  if (z >= last[0]) return last[1];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    if (z >= a[0] && z <= b[0]) {
      const t = b[0] === a[0] ? 0 : (z - a[0]) / (b[0] - a[0]);
      return a[1] + (b[1] - a[1]) * t;
    }
  }
  return last[1];
}

/**
 * Builds earthwork bodies between a design subgrade line (pavement bottom / finished grade)
 * and an existing-ground line: fill where design is above existing, ghosted cut where below,
 * plus an existing-ground block beneath everything.
 */
export function earthBodies(
  design: Vec2[],
  existing: (z: number) => number,
  zMin: number,
  zMax: number,
  bottomElev: number,
  x0: number,
  x1: number,
): Solid[] {
  const zs = new Set<number>([zMin, zMax]);
  for (const [z] of design) if (z > zMin && z < zMax) zs.add(z);
  const sorted = [...zs].sort((a, b) => a - b);
  // add crossings
  const all: number[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const z = sorted[i]!;
    all.push(z);
    const zn = sorted[i + 1];
    if (zn === undefined) continue;
    const d0 = sampleLine(design, z) - existing(z);
    const d1 = sampleLine(design, zn) - existing(zn);
    if (d0 * d1 < 0) {
      const t = d0 / (d0 - d1);
      all.push(z + (zn - z) * t);
    }
  }
  const solids: Solid[] = [];
  const ground: Vec2[] = [];
  const mk = (profile: Vec2[], material: MaterialKey, name: string): Solid => ({ kind: 'extrude', profile, x0, x1, material, name });
  for (let i = 0; i < all.length - 1; i++) {
    const za = all[i]!;
    const zb = all[i + 1]!;
    if (zb - za < 1e-6) continue;
    const da = sampleLine(design, za);
    const db = sampleLine(design, zb);
    const ea = existing(za);
    const eb = existing(zb);
    const mid = (za + zb) / 2;
    const dm = sampleLine(design, mid) - existing(mid);
    if (Math.abs(dm) > 1e-4) {
      const poly: Vec2[] = [
        [za, Math.min(da, ea)],
        [zb, Math.min(db, eb)],
        [zb, Math.max(db, eb)],
        [za, Math.max(da, ea)],
      ];
      solids.push(mk(poly, dm > 0 ? 'earthFill' : 'earthGhost', dm > 0 ? 'Embankment fill' : 'Excavation (cut)'));
    }
    ground.push([za, Math.min(da, ea)]);
    if (i === all.length - 2) ground.push([zb, Math.min(db, eb)]);
  }
  const groundPoly: Vec2[] = [...ground, [zMax, bottomElev], [zMin, bottomElev]];
  solids.push(mk(groundPoly, 'earthExisting', 'Existing ground'));
  return solids;
}
