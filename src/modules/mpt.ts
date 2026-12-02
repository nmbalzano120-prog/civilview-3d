import { z } from 'zod';
import { num, int, choice, flag } from '../core/fields';
import { defineSubtype, type Derived, type DisciplineModule, type SceneSpec, type Solid, type Tag, type Dimension } from '../core/types';
import { boundsOf, fmtFt, round, IN } from '../core/geom';

/* ---------------------------------------------------------------- MUTCD tables */

/** MUTCD Table 6C-3 merging taper length L for lateral shift W (ft) at speed S (mph). */
export function mutcdTaperLength(speedMph: number, offsetFt: number): number {
  return speedMph <= 40 ? (offsetFt * speedMph ** 2) / 60 : offsetFt * speedMph;
}

/** MUTCD Table 6C-2 (2009) longitudinal buffer space by speed (stopping sight distance), ft. */
const BUFFER_TABLE: [number, number][] = [
  [20, 115],
  [25, 155],
  [30, 200],
  [35, 250],
  [40, 305],
  [45, 360],
  [50, 425],
  [55, 495],
  [60, 570],
  [65, 645],
  [70, 730],
  [75, 820],
];

export function mutcdBufferLength(speedMph: number): number {
  const first = BUFFER_TABLE[0]!;
  const last = BUFFER_TABLE[BUFFER_TABLE.length - 1]!;
  if (speedMph <= first[0]) return first[1];
  if (speedMph >= last[0]) return last[1];
  for (let i = 0; i < BUFFER_TABLE.length - 1; i++) {
    const [s0, b0] = BUFFER_TABLE[i]!;
    const [s1, b1] = BUFFER_TABLE[i + 1]!;
    if (speedMph >= s0 && speedMph <= s1) return Math.round(b0 + ((b1 - b0) * (speedMph - s0)) / (s1 - s0));
  }
  return last[1];
}

/** MUTCD Table 6C-1 advance warning sign spacing A, B, C (ft) by road type. */
export const SIGN_SPACING: Record<RoadType, [number, number, number]> = {
  'urban-low': [100, 100, 100],
  'urban-high': [350, 350, 350],
  rural: [500, 500, 500],
  expressway: [1000, 1500, 2640],
};

/** Approximate AASHTO Roadside Design Guide barrier flare rates (beyond shy line), as X:1, by design speed. */
const FLARE_TABLE: [number, number][] = [
  [30, 13],
  [40, 16],
  [45, 18],
  [50, 21],
  [55, 24],
  [60, 26],
  [70, 30],
  [80, 32],
];

export function barrierFlareRate(speedMph: number): number {
  const first = FLARE_TABLE[0]!;
  if (speedMph <= first[0]) return first[1];
  for (let i = 0; i < FLARE_TABLE.length - 1; i++) {
    const [s0, f0] = FLARE_TABLE[i]!;
    const [s1, f1] = FLARE_TABLE[i + 1]!;
    if (speedMph >= s0 && speedMph <= s1) return Math.round(f0 + ((f1 - f0) * (speedMph - s0)) / (s1 - s0));
  }
  return FLARE_TABLE[FLARE_TABLE.length - 1]![1];
}

const ROAD_TYPES = ['urban-low', 'urban-high', 'rural', 'expressway'] as const;
type RoadType = (typeof ROAD_TYPES)[number];

/* ---------------------------------------------------------------- schema */

const common = {
  speedMph: num('Posted / pre-construction speed', 'mph', 15, 80, { group: 'Traffic', step: 5 }),
  roadType: choice('Road type (sign spacing)', ROAD_TYPES, { group: 'Traffic', help: 'MUTCD Table 6C-1 A/B/C spacing' }),
  lanesTotal: int('Lanes in direction of travel', 'ea', 1, 5, { group: 'Traffic' }),
  laneWidth: num('Lane width', 'ft', 9, 14, { group: 'Traffic', step: 0.5 }),
  shoulderWidth: num('Right shoulder width', 'ft', 0, 14, { group: 'Traffic', step: 0.5 }),
  leftShoulderWidth: num('Left shoulder width', 'ft', 0, 14, { group: 'Traffic', step: 0.5 }),
  workLength: num('Work area length', 'ft', 20, 5000, { group: 'Closure', step: 10 }),
  taperRatioOverride: num('Taper rate override (X:1, 0 = MUTCD)', ':1', 0, 100, { group: 'Overrides', step: 1, help: 'e.g. 20 for a 20:1 flare' }),
  taperLengthOverride: num('Taper length override (0 = MUTCD)', 'ft', 0, 3000, { group: 'Overrides', step: 10 }),
  bufferOverride: num('Buffer length override (0 = MUTCD 6C-2)', 'ft', 0, 2000, { group: 'Overrides', step: 10 }),
  spacingTaperOverride: num('Device spacing in taper (0 = S ft)', 'ft', 0, 200, { group: 'Overrides', step: 5 }),
  spacingTangentOverride: num('Device spacing in tangent (0 = 2S ft)', 'ft', 0, 400, { group: 'Overrides', step: 5 }),
};

const laneClosureSchema = z.object({
  ...common,
  lanesClosed: int('Lanes closed (right side)', 'ea', 1, 4, { group: 'Closure' }),
  useBarrier: flag('Precast concrete barrier along work area', { group: 'Barrier' }),
  barrierShape: choice('Barrier shape', ['new-jersey', 'f-shape'] as const, { group: 'Barrier' }),
  barrierSegment: num('Barrier segment length', 'ft', 10, 30, { group: 'Barrier', step: 0.5 }),
  barrierOffset: num('Barrier offset from open lane edge', 'ft', 0, 6, { group: 'Barrier', step: 0.5, help: 'Shy distance' }),
  flareOffset: num('Barrier end flare lateral offset', 'ft', 0, 12, { group: 'Barrier', step: 0.5 }),
  flareRateOverride: num('Barrier flare rate override (0 = AASHTO)', ':1', 0, 60, { group: 'Barrier', step: 1 }),
});

const shoulderClosureSchema = z.object({ ...common });

type Common = z.infer<typeof shoulderClosureSchema>;
type LaneClosure = z.infer<typeof laneClosureSchema>;

/* ---------------------------------------------------------------- derive */

interface ZoneLayout {
  signX: [number, number, number];
  taperStart: number;
  tapers: { x0: number; x1: number; zFrom: number; zTo: number }[];
  bufferStart: number;
  workStart: number;
  workEnd: number;
  endTaperEnd: number;
  closureZ: number;
  edgeZ: number;
}

export function deriveMpt(p: Common, closedLanes: number, shoulderOnly: boolean): Derived & { layout: ZoneLayout } {
  const warnings: string[] = [];
  const W = shoulderOnly ? p.shoulderWidth : p.laneWidth;
  const mutcdL = mutcdTaperLength(p.speedMph, W);
  const minL = shoulderOnly ? mutcdL / 3 : mutcdL;
  let L = minL;
  let method = shoulderOnly ? 'MUTCD shoulder taper (L/3)' : p.speedMph <= 40 ? 'MUTCD L = WS²/60' : 'MUTCD L = WS';
  if (p.taperLengthOverride > 0) {
    L = p.taperLengthOverride;
    method = 'Manual length';
  } else if (p.taperRatioOverride > 0) {
    L = p.taperRatioOverride * W;
    method = `${p.taperRatioOverride}:1 rate`;
  }
  if (L < minL - 0.5) warnings.push(`Taper ${round(L, 0)} ft is shorter than the MUTCD minimum ${round(minL, 0)} ft for ${p.speedMph} mph.`);
  const buffer = p.bufferOverride > 0 ? p.bufferOverride : mutcdBufferLength(p.speedMph);
  if (p.bufferOverride > 0 && buffer < mutcdBufferLength(p.speedMph))
    warnings.push(`Buffer ${buffer} ft is shorter than MUTCD Table 6C-2 (${mutcdBufferLength(p.speedMph)} ft at ${p.speedMph} mph).`);
  const spTaper = p.spacingTaperOverride > 0 ? p.spacingTaperOverride : p.speedMph;
  const spTangent = p.spacingTangentOverride > 0 ? p.spacingTangentOverride : 2 * p.speedMph;
  if (spTaper > p.speedMph) warnings.push(`Taper device spacing ${spTaper} ft exceeds the MUTCD maximum of ${p.speedMph} ft (1.0 × S).`);
  if (spTangent > 2 * p.speedMph) warnings.push(`Tangent device spacing ${spTangent} ft exceeds the MUTCD maximum of ${2 * p.speedMph} ft (2.0 × S).`);
  if (!shoulderOnly && closedLanes >= p.lanesTotal) warnings.push('All lanes are closed: this is a road closure / detour, not a lane closure.');
  if (shoulderOnly && p.shoulderWidth <= 0) warnings.push('Shoulder width is 0; nothing to close.');

  const [A, B, C] = SIGN_SPACING[p.roadType as RoadType];
  const lead = 150;
  const taperStart = lead + A + B + C;
  const signX: [number, number, number] = [taperStart - A - B - C, taperStart - A - B, taperStart - A];
  const totalWidth = p.lanesTotal * p.laneWidth;
  const edgeZ = totalWidth / 2; // right edge of travelway
  const tapers: ZoneLayout['tapers'] = [];
  let x = taperStart;
  let zCur = shoulderOnly ? edgeZ + p.shoulderWidth : edgeZ;
  const n = shoulderOnly ? 1 : closedLanes;
  for (let i = 0; i < n; i++) {
    const zTo = zCur - W;
    tapers.push({ x0: x, x1: x + L, zFrom: zCur, zTo });
    x += L;
    zCur = zTo;
    if (i < n - 1) x += 2 * L; // MUTCD: tangent of about 2L between successive merging tapers
  }
  const bufferStart = x;
  const workStart = bufferStart + buffer;
  const workEnd = workStart + p.workLength;
  const endTaper = shoulderOnly ? 50 : 100;
  const endTaperEnd = workEnd + endTaper;
  const layout: ZoneLayout = { signX, taperStart, tapers, bufferStart, workStart, workEnd, endTaperEnd, closureZ: zCur, edgeZ };

  const taperDevices = Math.ceil(L / spTaper) + 1;
  const tangentDevices = Math.ceil((buffer + p.workLength) / spTangent);
  const values: Record<string, number> = {
    taperLength: round(L, 1),
    mutcdTaperLength: round(minL, 1),
    shiftWidth: W,
    bufferLength: buffer,
    spacingTaper: spTaper,
    spacingTangent: spTangent,
    devicesPerTaper: taperDevices,
    tangentDevices,
    signA: A,
    signB: B,
    signC: C,
    zoneLength: round(endTaperEnd - signX[0], 0),
    endTaperLength: endTaper,
  };
  return {
    layout,
    values,
    warnings,
    rows: [
      { key: 'taperLength', label: shoulderOnly ? 'Shoulder taper length' : 'Merging taper length L', value: values.taperLength!, unit: 'ft' },
      { key: 'method', label: 'Taper basis', value: method },
      { key: 'mutcdTaperLength', label: 'MUTCD minimum taper', value: values.mutcdTaperLength!, unit: 'ft' },
      { key: 'bufferLength', label: 'Longitudinal buffer', value: buffer, unit: 'ft' },
      { key: 'spacing', label: 'Device spacing taper / tangent', value: `${spTaper} / ${spTangent}`, unit: 'ft' },
      { key: 'signs', label: 'Sign spacing A / B / C', value: `${A} / ${B} / ${C}`, unit: 'ft' },
      { key: 'zoneLength', label: 'Total TTC zone length', value: values.zoneLength!, unit: 'ft' },
    ],
  };
}

/* ---------------------------------------------------------------- geometry */

/** NJ / F-shape barrier profile, 32" tall, 24" base, 6" top, centered on u = 0. */
function barrierProfile(shape: 'new-jersey' | 'f-shape'): [number, number][] {
  const toe = shape === 'new-jersey' ? 13 : 10; // break point height, in
  const prof: [number, number][] = [
    [-12, 0],
    [12, 0],
    [12, 3],
    [9.5, toe],
    [3, 32],
    [-3, 32],
    [-9.5, toe],
    [-12, 3],
  ];
  return prof.map(([u, v]) => [u * IN, v * IN]);
}

function drum(x: number, z: number, out: Solid[]) {
  const r = 0.75; // 18" drum
  const h = 3;
  out.push({ kind: 'cylinder', start: [x, 0, z], end: [x, 0.15, z], radius: 1.0, material: 'castIron', segments: 16, name: 'Drum base' });
  const bands = 5;
  for (let i = 0; i < bands; i++) {
    const y0 = 0.15 + (i * (h - 0.15)) / bands;
    const y1 = 0.15 + ((i + 1) * (h - 0.15)) / bands;
    out.push({ kind: 'cylinder', start: [x, y0, z], end: [x, y1, z], radius: r, material: i % 2 === 0 ? 'orange' : 'stripeWhite', segments: 16, name: 'Channelizing drum' });
  }
}

function sign(x: number, z: number, label: string, out: Solid[], tags: Tag[]) {
  out.push({ kind: 'cylinder', start: [x, 0, z], end: [x, 7, z], radius: 0.12, material: 'steel', name: 'Sign post' });
  out.push({ kind: 'box', center: [x - 0.1, 7 + 2.1, z], size: [0.1, 4.2, 4.2], rotationY: 0, material: 'signFace', name: label });
  // diamond look: rotate box 45 deg about X is not supported; place a rotated inner panel via extrude instead
  tags.push({ at: [x, 12, z], text: label, kind: 'note' });
}

function buildMpt(p: Common, d: Derived & { layout: ZoneLayout }, lc: LaneClosure | null, shoulderOnly: boolean): SceneSpec {
  const solids: Solid[] = [];
  const tags: Tag[] = [];
  const dims: Dimension[] = [];
  const L = d.layout;
  const xEnd = L.endTaperEnd + 300;
  const x0 = L.signX[0] - 100;
  const tw = p.lanesTotal * p.laneWidth;
  const zl = -tw / 2;
  const zr = tw / 2;
  const t = 0.35; // pavement slab thickness shown

  // Pavement & shoulders
  solids.push({ kind: 'extrude', profile: [[zl - p.leftShoulderWidth, -t], [zr + p.shoulderWidth, -t], [zr + p.shoulderWidth, 0], [zl - p.leftShoulderWidth, 0]], x0, x1: xEnd, material: 'asphalt', name: 'Pavement' });
  // Grass verges
  solids.push({ kind: 'extrude', profile: [[zr + p.shoulderWidth, -t - 0.5], [zr + p.shoulderWidth + 30, -t - 1.5], [zr + p.shoulderWidth + 30, -t - 0.1], [zr + p.shoulderWidth, -0.05]], x0, x1: xEnd, material: 'earthExisting', name: 'Roadside' });
  solids.push({ kind: 'extrude', profile: [[zl - p.leftShoulderWidth - 30, -t - 1.5], [zl - p.leftShoulderWidth, -t - 0.5], [zl - p.leftShoulderWidth, -0.05], [zl - p.leftShoulderWidth - 30, -t - 0.1]], x0, x1: xEnd, material: 'earthExisting', name: 'Roadside' });

  const stripe = (zc: number, w: number, xa: number, xb: number, mat: 'stripeWhite' | 'stripeYellow') =>
    solids.push({ kind: 'box', center: [(xa + xb) / 2, 0.015, zc], size: [xb - xa, 0.03, w], material: mat, name: 'Marking' });
  stripe(zl + 0.3, 4 * IN, x0, xEnd, 'stripeYellow');
  stripe(zr - 0.3, 6 * IN, x0, xEnd, 'stripeWhite');
  for (let i = 1; i < p.lanesTotal; i++) {
    const zc = zl + i * p.laneWidth;
    for (let x = x0; x + 10 < xEnd; x += 40) stripe(zc, 4 * IN, x, x + 10, 'stripeWhite');
  }

  // Signs (right side, beyond shoulder)
  const signZ = zr + p.shoulderWidth + 6;
  const labels = shoulderOnly ? ['ROAD WORK AHEAD', 'SHOULDER WORK', 'RIGHT SHOULDER CLOSED'] : ['ROAD WORK AHEAD', `RIGHT LANE${(lc?.lanesClosed ?? 1) > 1 ? 'S' : ''} CLOSED AHEAD`, 'LANE ENDS MERGE LEFT'];
  L.signX.forEach((sx, i) => sign(sx, signZ, labels[i]!, solids, tags));
  tags.push({ at: [L.signX[0] - 40, 8, signZ], text: `SPEED ${p.speedMph} MPH`, kind: 'note' });

  // Devices: tapers
  const spT = d.values.spacingTaper!;
  const spG = d.values.spacingTangent!;
  for (const tp of L.tapers) {
    const len = tp.x1 - tp.x0;
    const count = Math.max(2, Math.ceil(len / spT) + 1);
    for (let i = 0; i < count; i++) {
      const f = i / (count - 1);
      drum(tp.x0 + f * len, tp.zFrom + (tp.zTo - tp.zFrom) * f - 0.5, solids);
    }
    // tangent drums between successive tapers
  }
  for (let i = 0; i < L.tapers.length - 1; i++) {
    const a = L.tapers[i]!;
    const b = L.tapers[i + 1]!;
    for (let x = a.x1 + spG; x < b.x0; x += spG) drum(x, a.zTo - 0.5, solids);
  }
  const lineZ = L.closureZ - 0.5;
  const useBarrier = !!lc?.useBarrier;
  const tangentEnd = useBarrier ? L.workStart : L.workEnd;
  for (let x = L.bufferStart + spG; x < tangentEnd; x += spG) drum(x, lineZ, solids);
  // downstream taper
  const dn = 5;
  for (let i = 0; i <= dn; i++) drum(L.workEnd + ((L.endTaperEnd - L.workEnd) * i) / dn, lineZ + ((L.edgeZ + (shoulderOnly ? p.shoulderWidth : 0) - 0.5 - lineZ) * i) / dn, solids);

  // Closed area hatch & work zone
  const closedW = (shoulderOnly ? L.edgeZ + p.shoulderWidth : L.edgeZ) - L.closureZ;
  solids.push({ kind: 'box', center: [(L.workStart + L.workEnd) / 2, 0.02, L.closureZ + closedW / 2 + (useBarrier ? 1.5 : 0.5)], size: [L.workEnd - L.workStart, 0.04, Math.max(1, closedW - (useBarrier ? 3 : 1))], material: 'workZone', name: 'Work area' });

  // Barrier
  if (lc && useBarrier) {
    const prof = barrierProfile(lc.barrierShape);
    const bz = L.closureZ + lc.barrierOffset + 1; // centerline of barrier
    const flareRate = lc.flareRateOverride > 0 ? lc.flareRateOverride : barrierFlareRate(p.speedMph);
    const flareLen = lc.flareOffset * flareRate;
    const flareStart = L.workStart - flareLen;
    // flared approach segments
    if (lc.flareOffset > 0) {
      const ang = Math.atan2(lc.flareOffset, flareLen);
      const segLenH = lc.barrierSegment * Math.cos(ang);
      for (let x = flareStart; x < L.workStart - 1e-6; x += segLenH) {
        const xe = Math.min(x + segLenH, L.workStart);
        const zA = bz + lc.flareOffset * (1 - (x - flareStart) / flareLen);
        const zB = bz + lc.flareOffset * (1 - (xe - flareStart) / flareLen);
        const segLen = Math.hypot(xe - x, zB - zA);
        solids.push({ kind: 'extrude', profile: prof, x0: 0, x1: segLen - 0.05, position: [x, 0, zA], rotation: [0, Math.atan2(-(zB - zA), xe - x), 0], material: 'concreteNew', name: 'Precast concrete barrier (flared end)' });
      }
    }
    for (let x = L.workStart; x < L.workEnd; x += lc.barrierSegment) {
      solids.push({ kind: 'extrude', profile: prof.map(([u, v]) => [u + bz, v]), x0: x, x1: Math.min(x + lc.barrierSegment, L.workEnd) - 0.05, material: 'concreteNew', name: 'Precast concrete barrier' });
    }
    tags.push({ at: [flareStart, 4, bz + lc.flareOffset], text: `BARRIER FLARE ${flareRate}:1`, kind: 'note' });
    dims.push({ a: [flareStart, 0, bz + lc.flareOffset + 1], b: [L.workStart, 0, bz + lc.flareOffset + 1], offset: [0, 0, 6], label: `FLARE ${fmtFt(round(flareLen, 0))}` });
  }

  // Dimensions along the right edge
  const dz = L.edgeZ + p.shoulderWidth + 14;
  for (const [i, tp] of L.tapers.entries()) {
    dims.push({ a: [tp.x0, 0, dz], b: [tp.x1, 0, dz], offset: [0, 0, 0], label: `${shoulderOnly ? 'SHOULDER ' : ''}TAPER L=${fmtFt(round(tp.x1 - tp.x0, 0))}${L.tapers.length > 1 ? ` (${i + 1})` : ''}` });
  }
  dims.push({ a: [L.bufferStart, 0, dz], b: [L.workStart, 0, dz], offset: [0, 0, 0], label: `BUFFER ${fmtFt(d.values.bufferLength!)}` });
  dims.push({ a: [L.workStart, 0, dz], b: [L.workEnd, 0, dz], offset: [0, 0, 0], label: `WORK AREA ${fmtFt(p.workLength)}` });
  dims.push({ a: [L.workEnd, 0, dz], b: [L.endTaperEnd, 0, dz], offset: [0, 0, 0], label: `${d.values.endTaperLength} TERM.` });
  dims.push({ a: [L.signX[0], 0, dz + 10], b: [L.signX[1], 0, dz + 10], offset: [0, 0, 0], label: `C=${d.values.signC}'` });
  dims.push({ a: [L.signX[1], 0, dz + 10], b: [L.signX[2], 0, dz + 10], offset: [0, 0, 0], label: `B=${d.values.signB}'` });
  dims.push({ a: [L.signX[2], 0, dz + 10], b: [L.taperStart, 0, dz + 10], offset: [0, 0, 0], label: `A=${d.values.signA}'` });
  dims.push({ a: [L.workStart, 0.1, L.closureZ], b: [L.workStart, 0.1, L.closureZ + closedW], offset: [-8, 0, 0], label: `CLOSED ${fmtFt(round(closedW, 1))}` });

  tags.push({ at: [L.tapers[0]!.x0 + 10, 4.5, L.tapers[0]!.zFrom], text: `TAPER ${d.values.spacingTaper}' O.C.`, kind: 'note' });
  tags.push({ at: [L.bufferStart + 20, 4.5, lineZ], text: `DRUMS ${d.values.spacingTangent}' O.C.`, kind: 'note' });
  tags.push({ at: [(L.workStart + L.workEnd) / 2, 3, L.closureZ + closedW / 2], text: 'WORK AREA', kind: 'note' });

  // Driver in the open lane next to the closure (or the right lane for a shoulder closure)
  const openLaneZ = Math.max(zl + p.laneWidth / 2, L.closureZ - p.laneWidth / 2);
  const bounds = boundsOf(solids);
  const focusLen = Math.min(L.bufferStart - L.taperStart, 420);
  const focus = { min: [L.taperStart - 40, -1, zl - 10] as [number, number, number], max: [L.taperStart + focusLen, 6, signZ + 4] as [number, number, number] };
  return {
    solids,
    dims,
    tags,
    bounds,
    focus,
    datum: -2,
    sectionAxis: 'x',
    eye: { position: [L.taperStart - 90, 3.75, openLaneZ], target: [L.taperStart + 220, 1.2, openLaneZ + 3] },
  };
}

/* ---------------------------------------------------------------- module */

const laneClosure = defineSubtype({
  id: 'lane-closure',
  label: 'Lane closure on multilane road',
  schema: laneClosureSchema,
  derive: (p) => {
    const d = deriveMpt(p, p.lanesClosed, false);
    if (p.useBarrier && p.flareRateOverride > 0 && p.flareRateOverride < barrierFlareRate(p.speedMph))
      d.warnings.push(`Barrier flare ${p.flareRateOverride}:1 is sharper than the recommended ${barrierFlareRate(p.speedMph)}:1 at ${p.speedMph} mph.`);
    return d;
  },
  build: (p, d) => buildMpt(p, d as ReturnType<typeof deriveMpt>, p, false),
});

const shoulderClosure = defineSubtype({
  id: 'shoulder-closure',
  label: 'Shoulder closure',
  schema: shoulderClosureSchema,
  derive: (p) => deriveMpt(p, 0, true),
  build: (p, d) => buildMpt(p, d as ReturnType<typeof deriveMpt>, null, true),
});

const base = {
  taperRatioOverride: 0,
  taperLengthOverride: 0,
  bufferOverride: 0,
  spacingTaperOverride: 0,
  spacingTangentOverride: 0,
};

export const mptModule: DisciplineModule = {
  id: 'mpt',
  label: 'MPT',
  description: 'Maintenance & protection of traffic: MUTCD tapers, buffers, channelizing devices, barrier, advance signs.',
  types: [laneClosure, shoulderClosure],
  extractionHints:
    'Temporary traffic control plan. Speeds in mph. Flare / taper rates written "20:1" go in taperRatioOverride=20 (leave 0 if the plan just cites MUTCD). ' +
    'Spacing "A/B/C" maps to roadType: 100\' urban-low, 350\' urban-high, 500\' rural, 1000\'+ expressway. Precast concrete barrier / "PCB" / "Jersey barrier" sets useBarrier=true.',
  presets: [
    {
      id: 'expressway-55',
      label: '55 mph expressway, right lane closed, PCB along work area',
      type: 'lane-closure',
      params: {
        ...base,
        speedMph: 55,
        roadType: 'expressway',
        lanesTotal: 3,
        laneWidth: 12,
        shoulderWidth: 10,
        leftShoulderWidth: 4,
        workLength: 800,
        lanesClosed: 1,
        useBarrier: true,
        barrierShape: 'new-jersey',
        barrierSegment: 20,
        barrierOffset: 2,
        flareOffset: 4,
        flareRateOverride: 0,
      },
    },
    {
      id: 'arterial-35',
      label: '35 mph urban arterial, right lane closed with drums',
      type: 'lane-closure',
      params: {
        ...base,
        speedMph: 35,
        roadType: 'urban-high',
        lanesTotal: 2,
        laneWidth: 11,
        shoulderWidth: 2,
        leftShoulderWidth: 1,
        workLength: 300,
        lanesClosed: 1,
        useBarrier: false,
        barrierShape: 'f-shape',
        barrierSegment: 12.5,
        barrierOffset: 2,
        flareOffset: 0,
        flareRateOverride: 0,
      },
    },
    {
      id: 'interstate-65-two',
      label: '65 mph interstate, two right lanes closed (sequential tapers)',
      type: 'lane-closure',
      params: {
        ...base,
        speedMph: 65,
        roadType: 'expressway',
        lanesTotal: 4,
        laneWidth: 12,
        shoulderWidth: 10,
        leftShoulderWidth: 10,
        workLength: 1200,
        lanesClosed: 2,
        useBarrier: true,
        barrierShape: 'f-shape',
        barrierSegment: 12.5,
        barrierOffset: 2,
        flareOffset: 6,
        flareRateOverride: 0,
      },
    },
    {
      id: 'rural-shoulder',
      label: '50 mph rural road, right shoulder closure',
      type: 'shoulder-closure',
      params: {
        ...base,
        speedMph: 50,
        roadType: 'rural',
        lanesTotal: 1,
        laneWidth: 12,
        shoulderWidth: 8,
        leftShoulderWidth: 8,
        workLength: 400,
      },
    },
  ],
};
