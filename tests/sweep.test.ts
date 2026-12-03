import { describe, it, expect } from 'vitest';
import { sweep, prism, profiledPrism, triangulate, pathLength, projectOnPath, railPoint, bandPolygon } from '../src/faithful/sweep';
import { signedArea } from '../src/faithful/path';
import type { Vec2 } from '../src/core/types';

const rect = (u0: number, v0: number, u1: number, v1: number): Vec2[] => [
  [u0, v0],
  [u1, v0],
  [u1, v1],
  [u0, v1],
];
const P = (...pts: Vec2[]) => pts.map((at) => ({ at }));

/** Signed volume of a closed triangle mesh: positive when every face points outward. */
function volume(m: { positions: number[]; indices: number[] }): number {
  let v = 0;
  const p = (i: number) => [m.positions[3 * i]!, m.positions[3 * i + 1]!, m.positions[3 * i + 2]!];
  for (let k = 0; k < m.indices.length; k += 3) {
    const [a, b, c] = [p(m.indices[k]!), p(m.indices[k + 1]!), p(m.indices[k + 2]!)];
    v += a[0]! * (b[1]! * c[2]! - b[2]! * c[1]!) - a[1]! * (b[0]! * c[2]! - b[2]! * c[0]!) + a[2]! * (b[0]! * c[1]! - b[1]! * c[0]!);
  }
  return v / 6;
}

describe('triangulate', () => {
  it('splits a square into two triangles', () => {
    expect(triangulate(rect(0, 0, 1, 1)).length).toBe(6);
  });

  it('covers a concave outline exactly, whichever way it winds', () => {
    const L: Vec2[] = [[0, 0], [3, 0], [3, 1], [1, 1], [1, 3], [0, 3]];
    for (const poly of [L, [...L].reverse()]) {
      const t = triangulate(poly);
      expect(t.length).toBe(3 * (poly.length - 2));
      let area = 0;
      for (let k = 0; k < t.length; k += 3) area += Math.abs(signedArea([poly[t[k]!]!, poly[t[k + 1]!]!, poly[t[k + 2]!]!]));
      expect(area).toBeCloseTo(5, 9);
    }
  });

  it('copes with collinear vertices', () => {
    const poly: Vec2[] = [[0, 0], [1, 0], [2, 0], [2, 1], [1, 1], [0, 1]];
    let area = 0;
    const t = triangulate(poly);
    for (let k = 0; k < t.length; k += 3) area += Math.abs(signedArea([poly[t[k]!]!, poly[t[k + 1]!]!, poly[t[k + 2]!]!]));
    expect(area).toBeCloseTo(2, 9);
  });
});

describe('paths', () => {
  it('measures lines and arcs', () => {
    expect(pathLength(P([0, 0], [3, 4]))).toBeCloseTo(5, 12);
    // quarter circle radius 10 through its midpoint
    const q = [{ at: [10, 0] as Vec2, arcMid: [10 * Math.SQRT1_2, 10 * Math.SQRT1_2] as Vec2 }, { at: [0, 10] as Vec2 }];
    expect(pathLength(q)).toBeCloseTo((Math.PI / 2) * 10, 9);
  });

  it('projects a point to its distance along the path', () => {
    expect(projectOnPath(P([0, 0], [10, 0], [10, 10]), [10.4, 6])).toBeCloseTo(16, 9);
    expect(projectOnPath(P([0, 0], [10, 0]), [-3, 1])).toBe(0);
  });

  it('offsets to the right of travel, mitring at a corner', () => {
    const L = P([0, 0], [10, 0], [10, 10]);
    expect(railPoint(L, 5, 1)).toEqual([5, -1]);
    const c = railPoint(L, 10, 1);
    expect(c[0]).toBeCloseTo(11, 12);
    expect(c[1]).toBeCloseTo(-1, 12);
  });

  it('offsets an anticlockwise arc outward and a clockwise arc inward', () => {
    const ccw = [{ at: [10, 0] as Vec2, arcMid: [10 * Math.SQRT1_2, 10 * Math.SQRT1_2] as Vec2 }, { at: [0, 10] as Vec2 }];
    const p = railPoint(ccw, 0, 2);
    expect(p[0]).toBeCloseTo(12, 9);
    const cw = [{ at: [0, 10] as Vec2, arcMid: [10 * Math.SQRT1_2, 10 * Math.SQRT1_2] as Vec2 }, { at: [10, 0] as Vec2 }];
    expect(railPoint(cw, 0, 2)[1]).toBeCloseTo(8, 9);
  });
});

describe('prism', () => {
  it('raises a plan outline between two heights as a closed solid with outward faces', () => {
    expect(volume(prism(rect(0, 0, 2, 3), 1, 5))).toBeCloseTo(24, 9);
    expect(volume(prism(rect(0, 0, 2, 3).reverse(), 1, 5))).toBeCloseTo(24, 9);
  });

  it('works on a skewed (rotated) outline', () => {
    const c = Math.cos(0.445), s = Math.sin(0.445);
    const sq: Vec2[] = [[0, 0], [4 * c, 4 * s], [4 * c - 4 * s, 4 * s + 4 * c], [-4 * s, 4 * c]];
    expect(volume(prism(sq, 0, 2))).toBeCloseTo(32, 9);
  });

  it('follows a crowned top when cut at the crown (a backwall under a crowned deck)', () => {
    const crown = (s: number): [number, number] => [0, 2 - Math.abs(s - 5) / 5];
    const m = profiledPrism(rect(0, 0, 10, 1), (p) => p[0], crown, [5]);
    expect(volume(m)).toBeCloseTo(15, 9);
    expect(Math.max(...m.positions.filter((_, i) => i % 3 === 2))).toBeCloseTo(2, 9);
  });

  it('cuts a skewed outline at a station and stays closed', () => {
    const para: Vec2[] = [[0, 0], [10, 0], [10.5, 1], [0.5, 1]];
    expect(volume(profiledPrism(para, (p) => p[0], () => [0, 3], [2, 5, 10.2]))).toBeCloseTo(30, 9);
  });
});

describe('sweep', () => {
  it('a unit square along a 10 ft line is a closed 10 cu ft solid with outward faces', () => {
    expect(volume(sweep(rect(-0.5, 0, 0.5, 1), P([0, 0], [10, 0])))).toBeCloseTo(10, 9);
  });

  it('gives the same solid whichever way the section winds', () => {
    expect(volume(sweep(rect(-0.5, 0, 0.5, 1).reverse(), P([0, 0], [10, 0])))).toBeCloseTo(10, 9);
  });

  it('puts plan (u, v) and section height in (x, y, h) order', () => {
    const m = sweep(rect(-0.5, 0, 0.5, 1), P([0, 0], [10, 0]));
    const hs = m.positions.filter((_, i) => i % 3 === 2);
    expect(Math.min(...hs)).toBe(0);
    expect(Math.max(...hs)).toBe(1);
  });

  it('follows an arc (Pappus: section area times centroid path length)', () => {
    const q = [{ at: [10, 0] as Vec2, arcMid: [10 * Math.SQRT1_2, 10 * Math.SQRT1_2] as Vec2 }, { at: [0, 10] as Vec2 }];
    const v = volume(sweep(rect(-1, 0, 1, 1), q));
    expect(v / (2 * (Math.PI / 2) * 10)).toBeCloseTo(1, 3);
  });

  it('mitres a corner (band 1 ft wide on the right: rail at 0.5 ft is 21 ft)', () => {
    expect(volume(sweep(rect(0, 0, 1, 1), P([0, 0], [10, 0], [10, 10])))).toBeCloseTo(21, 9);
  });

  it('ends every rail on a slanted cut line', () => {
    // cut through (10, 0) rising 10 per 4: rails at y = +1 end at x = 10.4, y = -1 at x = 9.6
    const m = sweep(rect(-1, 0, 1, 1), P([0, 0], [10, 0]), { endCut: [[8, -5], [12, 5]] });
    expect(volume(m)).toBeCloseTo(20, 9);
    const xs = m.positions.filter((_, i) => i % 3 === 0);
    expect(Math.max(...xs)).toBeCloseTo(10.4, 9);
  });

  it('extends an arc rail past the path end to reach the cut', () => {
    // quarter arc radius 10 from (10,0) to (0,10); cut along x = -1: outer rail (r = 11) must run on past the end
    const q = [{ at: [10, 0] as Vec2, arcMid: [10 * Math.SQRT1_2, 10 * Math.SQRT1_2] as Vec2 }, { at: [0, 10] as Vec2 }];
    const m = sweep(rect(-1, 0, 1, 1), q, { endCut: [[-1, 0], [-1, 20]] });
    const xs = m.positions.filter((_, i) => i % 3 === 0);
    expect(Math.min(...xs)).toBeCloseTo(-1, 9);
    expect(m.uncut).toEqual([]);
  });

  it('reports rails that never meet the cut line and stops them with the last rail that does', () => {
    // arc radius 10 about the origin, cut along y = -10.5: rails inside r = 10.5 never reach it
    const half = [{ at: [-10, 0] as Vec2, arcMid: [-10 * Math.SQRT1_2, -10 * Math.SQRT1_2] as Vec2 }, { at: [0, -10] as Vec2 }];
    const m = sweep(rect(-1, 0, 1, 1), half, { endCut: [[-20, -10.5], [20, -10.5]] });
    expect(m.uncut.length).toBe(2);
    const ys = m.positions.filter((_, i) => i % 3 === 1);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(-10.5 - 1e-9);
  });

  it('maps section height onto a bottom/top profile along the path', () => {
    // top ramps from 0 to 1 over the first 5 ft, then holds: volume 1 ft wide = 2.5 + 5
    const heights = (s: number): [number, number] => [0, Math.min(1, s / 5)];
    const m = sweep(rect(0, 0, 1, 1), P([0, 0], [10, 0]), { heights, stations: [5] });
    expect(volume(m)).toBeCloseTo(7.5, 9);
  });
});

describe('band polygons', () => {
  it('a band beside a straight path is width × length, on the stated side', () => {
    const poly = bandPolygon({ path: P([0, 0], [10, 0]), width: 0.5, side: 'left', offset: 0 });
    expect(Math.abs(signedArea(poly))).toBeCloseTo(5, 9);
    expect(Math.max(...poly.map((p) => p[1]))).toBeCloseTo(0.5, 9);
    expect(Math.min(...poly.map((p) => p[1]))).toBeCloseTo(0, 9);
  });

  it('starts at the offset from the path', () => {
    const poly = bandPolygon({ path: P([0, 0], [10, 0]), width: 0.5, side: 'right', offset: 5 / 12 });
    expect(Math.max(...poly.map((p) => p[1]))).toBeCloseTo(-5 / 12, 9);
    expect(Math.min(...poly.map((p) => p[1]))).toBeCloseTo(-11 / 12, 9);
  });

  it('mitres round a corner', () => {
    // 1 ft band outside an L: centre-rail length 10.5 + 10.5
    const poly = bandPolygon({ path: P([0, 0], [10, 0], [10, 10]), width: 1, side: 'right', offset: 0 });
    expect(Math.abs(signedArea(poly))).toBeCloseTo(21, 9);
  });
});
