import { z } from 'zod';
import { num, int } from '../core/fields';
import { defineSubtype, type Derived, type DisciplineModule, type SceneSpec, type Solid, type Vec2, type Tag, type Dimension } from '../core/types';
import { boundsOf, fmtElev, fmtFt, fmtPct, round, IN } from '../core/geom';
import { earthBodies, sampleLine } from '../core/section';

/* ---------------------------------------------------------------- schema */

const common = {
  lanesPerSide: int('Lanes per side', 'ea', 1, 4, { group: 'Travelway' }),
  laneWidth: num('Lane width', 'ft', 9, 15, { group: 'Travelway', step: 0.5 }),
  laneSlopePct: num('Lane cross-slope', '%', 0, 8, { group: 'Travelway', step: 0.1, help: 'Down and away from the crown / profile grade line' }),
  shoulderWidth: num('Outside paved shoulder', 'ft', 0, 14, { group: 'Shoulders', step: 0.5 }),
  shoulderSlopePct: num('Paved shoulder slope', '%', 0, 10, { group: 'Shoulders', step: 0.1 }),
  gradedWidth: num('Graded (unpaved) shoulder', 'ft', 0, 12, { group: 'Shoulders', step: 0.5 }),
  gradedSlopePct: num('Graded shoulder slope', '%', 0, 12, { group: 'Shoulders', step: 0.1 }),
  surfaceIn: num('Surface (top) course', 'in', 0.75, 4, { group: 'Pavement', step: 0.25 }),
  binderIn: num('Binder / intermediate', 'in', 0, 6, { group: 'Pavement', step: 0.25 }),
  baseIn: num('Base course', 'in', 0, 12, { group: 'Pavement', step: 0.5 }),
  subbaseIn: num('Subbase (crushed stone)', 'in', 0, 24, { group: 'Pavement', step: 1 }),
  pglElev: num('Profile grade elevation', 'ft', -100, 15000, { group: 'Grading', step: 0.01, help: 'Finished grade at the crown / profile grade line' }),
  egElevCL: num('Existing ground at CL', 'ft', -100, 15000, { group: 'Grading', step: 0.01 }),
  egSlopePct: num('Existing ground cross-slope', '%', -50, 50, { group: 'Grading', step: 0.5, help: '+ rises to the right' }),
  fillSlopeH: num('Fill slope (H:1V)', 'H:1', 1, 10, { group: 'Grading', step: 0.5 }),
  cutForeslopeH: num('Cut ditch foreslope (H:1V)', 'H:1', 1, 10, { group: 'Grading', step: 0.5 }),
  ditchDepth: num('Ditch depth below hinge', 'ft', 0, 8, { group: 'Grading', step: 0.25 }),
  ditchWidth: num('Ditch bottom width', 'ft', 0, 12, { group: 'Grading', step: 0.5 }),
  cutBackslopeH: num('Cut backslope (H:1V)', 'H:1', 0.5, 10, { group: 'Grading', step: 0.5 }),
  length: num('Model length', 'ft', 20, 1000, { group: 'Display', step: 10 }),
};

const crownedSchema = z.object({ ...common });

const dividedSchema = z.object({
  ...common,
  medianWidth: num('Median width (between inside shoulders)', 'ft', 4, 120, { group: 'Median', step: 1 }),
  medianDepth: num('Median depth below inside shoulder', 'ft', 0, 10, { group: 'Median', step: 0.25 }),
  insideShoulderWidth: num('Inside paved shoulder', 'ft', 0, 12, { group: 'Median', step: 0.5 }),
});

type Common = z.infer<typeof crownedSchema>;
type Divided = z.infer<typeof dividedSchema>;

/* ---------------------------------------------------------------- math */

export interface Segment {
  width: number;
  /** Slope in %, positive = falls going outward. */
  slopePct: number;
  paved: boolean;
  kind: 'lane' | 'shoulder' | 'graded';
}

export interface DaylightResult {
  condition: 'cut' | 'fill';
  /** Points from the hinge (exclusive) to the daylight point, outward. */
  points: Vec2[];
  daylight: Vec2;
  /** Horizontal distance from hinge to daylight. */
  hingeToDaylight: number;
  /** Fill height or cut depth at the hinge (always positive). */
  heightAtHinge: number;
  daylightFound: boolean;
}

const MAX_RUN = 400;

/**
 * Finds where the side slope from a hinge meets existing ground.
 * `s` = +1 working right, -1 working left. `egSlope` is rise per ft toward +Z.
 */
export function daylight(
  s: 1 | -1,
  hinge: Vec2,
  eg: (z: number) => number,
  egSlope: number,
  p: Pick<Common, 'fillSlopeH' | 'cutForeslopeH' | 'ditchDepth' | 'ditchWidth' | 'cutBackslopeH'>,
): DaylightResult {
  const [zH, yH] = hinge;
  const diff = yH - eg(zH);
  if (diff >= 0) {
    const denom = 1 / p.fillSlopeH + s * egSlope;
    const found = denom > 1e-9;
    const dz = found ? diff / denom : MAX_RUN;
    const run = Math.min(dz, MAX_RUN);
    const pt: Vec2 = [zH + s * run, yH - run / p.fillSlopeH];
    return { condition: 'fill', points: [pt], daylight: pt, hingeToDaylight: run, heightAtHinge: diff, daylightFound: found && dz <= MAX_RUN };
  }
  const z1 = zH + s * p.ditchDepth * p.cutForeslopeH;
  const y1 = yH - p.ditchDepth;
  const z2 = z1 + s * p.ditchWidth;
  const y2 = y1;
  const num_ = eg(z2) - y2;
  const denom = 1 / p.cutBackslopeH - s * egSlope;
  const found = denom > 1e-9;
  const dz = num_ <= 0 ? 0 : found ? num_ / denom : MAX_RUN;
  const run = Math.min(dz, MAX_RUN);
  const pt: Vec2 = [z2 + s * run, y2 + run / p.cutBackslopeH];
  const pts: Vec2[] = [[z1, y1]];
  if (p.ditchWidth > 0) pts.push([z2, y2]);
  pts.push(pt);
  return {
    condition: 'cut',
    points: pts,
    daylight: pt,
    hingeToDaylight: Math.abs(pt[0] - zH),
    heightAtHinge: -diff,
    daylightFound: found && dz <= MAX_RUN,
  };
}

function sideSegments(p: Common): Segment[] {
  const segs: Segment[] = [];
  for (let i = 0; i < p.lanesPerSide; i++) segs.push({ width: p.laneWidth, slopePct: p.laneSlopePct, paved: true, kind: 'lane' });
  if (p.shoulderWidth > 0) segs.push({ width: p.shoulderWidth, slopePct: p.shoulderSlopePct, paved: true, kind: 'shoulder' });
  if (p.gradedWidth > 0) segs.push({ width: p.gradedWidth, slopePct: p.gradedSlopePct, paved: false, kind: 'graded' });
  return segs;
}

interface SideGeometry {
  /** Finished grade vertices from the start point outward (start included). */
  top: Vec2[];
  pavedEdge: number;
  hinge: Vec2;
  day: DaylightResult;
  segEdges: { z: number; kind: Segment['kind'] }[];
}

function walkSide(s: 1 | -1, start: Vec2, segs: Segment[], eg: (z: number) => number, egSlope: number, p: Common): SideGeometry {
  const top: Vec2[] = [start];
  let [z, y] = start;
  let pavedEdge = z;
  const segEdges: SideGeometry['segEdges'] = [];
  for (const seg of segs) {
    z += s * seg.width;
    y -= (seg.width * seg.slopePct) / 100;
    top.push([z, y]);
    segEdges.push({ z, kind: seg.kind });
    if (seg.paved) pavedEdge = z;
  }
  const hinge: Vec2 = [z, y];
  const day = daylight(s, hinge, eg, egSlope, p);
  return { top, pavedEdge, hinge, day, segEdges };
}

export function pavementDepthFt(p: Common): number {
  return (p.surfaceIn + p.binderIn + p.baseIn + p.subbaseIn) * IN;
}

interface Layout {
  /** Finished grade, z ascending, from left daylight to right daylight. */
  fg: Vec2[];
  paved: [number, number][];
  left: SideGeometry;
  right: SideGeometry;
  /** Additional sides for a divided roadway (inside edges), not used for crowned. */
  medianPts: Vec2[];
  egSlope: number;
  eg: (z: number) => number;
}

function layoutCrowned(p: Common): Layout {
  const egSlope = p.egSlopePct / 100;
  const eg = (z: number) => p.egElevCL + egSlope * z;
  const segs = sideSegments(p);
  const right = walkSide(1, [0, p.pglElev], segs, eg, egSlope, p);
  const left = walkSide(-1, [0, p.pglElev], segs, eg, egSlope, p);
  const leftPts = [...left.day.points].reverse().concat([...left.top].reverse());
  const fg: Vec2[] = [...leftPts, ...right.top.slice(1), ...right.day.points];
  return { fg, paved: [[left.pavedEdge, right.pavedEdge]], left, right, medianPts: [], egSlope, eg };
}

function layoutDivided(p: Divided): Layout {
  const egSlope = p.egSlopePct / 100;
  const eg = (z: number) => p.egElevCL + egSlope * z;
  const half = p.medianWidth / 2;
  const isw = p.insideShoulderWidth;
  // Profile grade at the inside edge of travel lanes; inside shoulder slopes toward the median at the shoulder slope.
  const zPgl = half + isw;
  const yShoulderIn = p.pglElev - (isw * p.shoulderSlopePct) / 100;
  const segs = sideSegments(p);
  const right = walkSide(1, [zPgl, p.pglElev], segs, eg, egSlope, p);
  const left = walkSide(-1, [-zPgl, p.pglElev], segs, eg, egSlope, p);
  const medianBottom = yShoulderIn - p.medianDepth;
  const medianPts: Vec2[] = [
    [-half, yShoulderIn],
    [0, medianBottom],
    [half, yShoulderIn],
  ];
  const leftPts = [...left.day.points].reverse().concat([...left.top].reverse());
  const fg: Vec2[] = [...leftPts, ...medianPts, ...right.top, ...right.day.points];
  return {
    fg,
    paved: [
      [left.pavedEdge, -half],
      [half, right.pavedEdge],
    ],
    left,
    right,
    medianPts,
    egSlope,
    eg,
  };
}

function deriveFrom(p: Common, L: Layout): Derived {
  const warnings: string[] = [];
  const depth = pavementDepthFt(p);
  if (p.laneSlopePct < 1.5) warnings.push(`Lane cross-slope ${fmtPct(p.laneSlopePct)} is below the 1.5% typically needed for drainage.`);
  if (p.laneSlopePct > 4) warnings.push(`Lane cross-slope ${fmtPct(p.laneSlopePct)} exceeds a normal crown (check: superelevated section?).`);
  if (p.shoulderWidth > 0 && p.shoulderSlopePct < p.laneSlopePct)
    warnings.push('Paved shoulder slope is flatter than the lane slope; shoulders usually slope equal to or steeper than lanes.');
  for (const [name, side] of [
    ['Left', L.left],
    ['Right', L.right],
  ] as const) {
    if (!side.day.daylightFound) warnings.push(`${name} side slope never meets existing ground within ${MAX_RUN} ft. Check slopes and existing ground.`);
    if (side.day.condition === 'fill' && p.fillSlopeH < 2) warnings.push(`${name} fill slope steeper than 2H:1V; check stability and roadside barrier need.`);
    if (side.day.condition === 'cut' && p.cutBackslopeH < 1) warnings.push(`${name} cut backslope steeper than 1H:1V; usually only in rock.`);
  }
  const values: Record<string, number> = {
    pavementDepthIn: round(depth * 12, 2),
    travelwayWidth: p.lanesPerSide * p.laneWidth * 2,
    leftDaylightOffset: round(Math.abs(L.left.day.daylight[0]), 2),
    rightDaylightOffset: round(Math.abs(L.right.day.daylight[0]), 2),
    leftHingeToDaylight: round(L.left.day.hingeToDaylight, 2),
    rightHingeToDaylight: round(L.right.day.hingeToDaylight, 2),
    leftHingeElev: round(L.left.hinge[1], 2),
    rightHingeElev: round(L.right.hinge[1], 2),
    leftHeight: round(L.left.day.heightAtHinge, 2),
    rightHeight: round(L.right.day.heightAtHinge, 2),
    edgeOfTravelwayElev: round(L.right.top[p.lanesPerSide]![1], 2),
  };
  return {
    values,
    warnings,
    rows: [
      { key: 'pavementDepthIn', label: 'Total pavement depth', value: values.pavementDepthIn!, unit: 'in' },
      { key: 'travelwayWidth', label: 'Travelway width (both sides)', value: values.travelwayWidth!, unit: 'ft' },
      { key: 'edgeOfTravelwayElev', label: 'Edge of travelway elev.', value: values.edgeOfTravelwayElev!, unit: 'ft' },
      { key: 'leftCond', label: 'Left side', value: `${L.left.day.condition.toUpperCase()} ${round(L.left.day.heightAtHinge, 2)}' at hinge` },
      { key: 'rightCond', label: 'Right side', value: `${L.right.day.condition.toUpperCase()} ${round(L.right.day.heightAtHinge, 2)}' at hinge` },
      { key: 'leftDaylightOffset', label: 'Left daylight offset from CL', value: values.leftDaylightOffset!, unit: 'ft' },
      { key: 'rightDaylightOffset', label: 'Right daylight offset from CL', value: values.rightDaylightOffset!, unit: 'ft' },
    ],
  };
}

/* ---------------------------------------------------------------- geometry */

function stripe(fg: Vec2[], z0: number, z1: number, x0: number, x1: number, material: 'stripeWhite' | 'stripeYellow'): Solid {
  const a = sampleLine(fg, z0);
  const b = sampleLine(fg, z1);
  return {
    kind: 'extrude',
    profile: [
      [z0, a + 0.003],
      [z1, b + 0.003],
      [z1, b + 0.03],
      [z0, a + 0.03],
    ],
    x0,
    x1,
    material,
    name: 'Pavement marking',
  };
}

function dashed(fg: Vec2[], zc: number, len: number, out: Solid[]) {
  const w = 4 * IN;
  for (let x = 5; x + 10 <= len; x += 40) out.push(stripe(fg, zc - w / 2, zc + w / 2, x, x + 10, 'stripeWhite'));
}

function solidLine(fg: Vec2[], zc: number, len: number, mat: 'stripeWhite' | 'stripeYellow', out: Solid[]) {
  const w = (mat === 'stripeWhite' ? 6 : 4) * IN;
  out.push(stripe(fg, zc - w / 2, zc + w / 2, 0, len, mat));
}

function buildFrom(p: Common, L: Layout, _d: Derived, divided: Divided | null): SceneSpec {
  const len = p.length;
  const solids: Solid[] = [];
  const dims: Dimension[] = [];
  const tags: Tag[] = [];
  const depth = pavementDepthFt(p);
  const fg = L.fg;
  const top = (z: number) => sampleLine(fg, z);

  // Pavement layers per paved run
  const layers: { inches: number; mat: Solid['material']; name: string }[] = [
    { inches: p.surfaceIn, mat: 'asphalt', name: 'Surface course' },
    { inches: p.binderIn, mat: 'binder', name: 'Binder course' },
    { inches: p.baseIn, mat: 'base', name: 'Base course' },
    { inches: p.subbaseIn, mat: 'subbase', name: 'Subbase' },
  ];
  for (const [za, zb] of L.paved) {
    const zs = fg.map(([z]) => z).filter((z) => z > za + 1e-6 && z < zb - 1e-6);
    const run = [za, ...zs, zb];
    let c = 0;
    for (const layer of layers) {
      if (layer.inches <= 0) continue;
      const t = layer.inches * IN;
      const upper: Vec2[] = run.map((z) => [z, top(z) - c]);
      const lower: Vec2[] = run.map((z) => [z, top(z) - c - t]).reverse() as Vec2[];
      solids.push({ kind: 'extrude', profile: [...upper, ...lower], x0: 0, x1: len, material: layer.mat, name: layer.name });
      c += t;
    }
  }

  // Design subgrade line for earthwork: pavement bottom within paved runs.
  const isPaved = (z: number) => L.paved.some(([a, b]) => z >= a - 1e-9 && z <= b + 1e-9);
  const design: Vec2[] = [];
  const eps = 0.01;
  for (const [z, y] of fg) {
    const edgeL = L.paved.find(([a]) => Math.abs(a - z) < 1e-9);
    const edgeR = L.paved.find(([, b]) => Math.abs(b - z) < 1e-9);
    if (edgeL) {
      design.push([z - eps, y], [z, y - depth]);
    } else if (edgeR) {
      design.push([z, y - depth], [z + eps, y]);
    } else design.push([z, isPaved(z) ? y - depth : y]);
  }
  const zMin = L.left.day.daylight[0] - 20;
  const zMax = L.right.day.daylight[0] + 20;
  const minY = Math.min(...design.map(([, y]) => y), L.eg(zMin), L.eg(zMax));
  const bottom = Math.floor(minY - 6);
  solids.push(...earthBodies(design, L.eg, zMin, zMax, bottom, 0, len));

  // Markings
  const lw = p.laneWidth;
  const n = p.lanesPerSide;
  if (!divided) {
    solids.push(stripe(fg, -0.42, -0.08, 0, len, 'stripeYellow'), stripe(fg, 0.08, 0.42, 0, len, 'stripeYellow'));
    for (const s of [-1, 1]) {
      for (let i = 1; i < n; i++) dashed(fg, s * i * lw, len, solids);
      solidLine(fg, s * (n * lw - 0.35), len, 'stripeWhite', solids);
    }
  } else {
    const zp = divided.medianWidth / 2 + divided.insideShoulderWidth;
    for (const s of [-1, 1]) {
      solidLine(fg, s * (zp + 0.3), len, 'stripeYellow', solids);
      for (let i = 1; i < n; i++) dashed(fg, s * (zp + i * lw), len, solids);
      solidLine(fg, s * (zp + n * lw - 0.35), len, 'stripeWhite', solids);
    }
  }

  // Dimensions (on the x = 0 face)
  const dimY = Math.max(...fg.map(([, y]) => y)) + 2.5;
  const addWidthDim = (za: number, zb: number, label: string, tier: number) => {
    dims.push({ a: [0, top(za), za], b: [0, top(zb), zb], offset: [0, dimY + tier * 3 - Math.max(top(za), top(zb)), 0], label });
  };
  for (const side of [L.left, L.right]) {
    let prev = side.top[0]![0];
    for (const e of side.segEdges) {
      const label = e.kind === 'lane' ? `${fmtFt(lw)} LANE` : e.kind === 'shoulder' ? `${fmtFt(p.shoulderWidth)} SHLD` : `${fmtFt(p.gradedWidth)} GRADED`;
      addWidthDim(Math.min(prev, e.z), Math.max(prev, e.z), label, e.kind === 'shoulder' ? 1 : 0);
      prev = e.z;
    }
  }
  addWidthDim(L.left.pavedEdge, L.right.pavedEdge, `${fmtFt(L.right.pavedEdge - L.left.pavedEdge)} PAVED WIDTH`, 2);
  if (divided) addWidthDim(-divided.medianWidth / 2, divided.medianWidth / 2, `${fmtFt(divided.medianWidth)} MEDIAN`, 0);
  const zE = L.right.pavedEdge;
  dims.push({ a: [0, top(zE), zE], b: [0, top(zE) - depth, zE], offset: [0, 0, 3], label: `${round(depth * 12, 2)}" PVMT` });

  // Tags
  const layerNote = layers
    .filter((l) => l.inches > 0)
    .map((l) => `${l.inches}" ${l.name}`)
    .join(' / ');
  tags.push({ at: [len * 0.35, top(zE) - depth - 2.2, 0], text: layerNote, kind: 'note' });
  const crownZ = divided ? divided.medianWidth / 2 + divided.insideShoulderWidth : 0;
  tags.push({ at: [0, p.pglElev + 0.5, crownZ], text: `PGL ${fmtElev(p.pglElev)}`, kind: 'elev' });
  if (divided) tags.push({ at: [0, p.pglElev + 0.5, -crownZ], text: `PGL ${fmtElev(p.pglElev)}`, kind: 'elev' });
  tags.push({ at: [0, top((n * lw) / 2 + crownZ) + 1.2, (n * lw) / 2 + crownZ], text: `${fmtPct(p.laneSlopePct)}`, kind: 'note' });
  for (const [side, s] of [
    [L.left, -1],
    [L.right, 1],
  ] as const) {
    tags.push({ at: [0, side.hinge[1] - 1.6, side.hinge[0] + s * 1.5], text: `HINGE ${fmtElev(side.hinge[1])}`, kind: 'elev' });
    tags.push({ at: [0, side.day.daylight[1] - 1.6, side.day.daylight[0] + s * 2], text: `DAYLIGHT ${fmtElev(side.day.daylight[1])}`, kind: 'elev' });
    const mid = side.day.points[side.day.points.length - 1]!;
    const slopeText = side.day.condition === 'fill' ? `${p.fillSlopeH}:1 FILL` : `${p.cutBackslopeH}:1 CUT`;
    tags.push({ at: [0, (side.hinge[1] + mid[1]) / 2 + 1.5, (side.hinge[0] + mid[0]) / 2 + s * 1], text: slopeText, kind: 'note' });
  }
  tags.push({ at: [0, L.eg(zMax - 6) - 2.5, zMax - 6], text: `EX. GROUND ${fmtPct(p.egSlopePct)}`, kind: 'note' });

  const bounds = boundsOf(solids);
  const laneZ = (divided ? crownZ : 0) + lw * (n - 0.5);
  return {
    solids,
    dims,
    tags,
    bounds,
    datum: bottom,
    sectionAxis: 'x',
    eye: { position: [-20, top(laneZ) + 3.5, laneZ], target: [len, top(laneZ) + 2.5, laneZ] },
  };
}

/* ---------------------------------------------------------------- module */

const crowned = defineSubtype({
  id: 'crowned',
  label: 'Undivided crowned section',
  schema: crownedSchema,
  derive: (p) => deriveFrom(p, layoutCrowned(p)),
  build: (p, d) => buildFrom(p, layoutCrowned(p), d, null),
});

const divided = defineSubtype({
  id: 'divided',
  label: 'Divided highway with depressed median',
  schema: dividedSchema,
  derive: (p) => {
    const d = deriveFrom(p, layoutDivided(p));
    if (p.medianDepth > 0 && p.medianWidth / 2 / p.medianDepth < 4)
      d.warnings.push('Median foreslopes are steeper than 4H:1V; consider median barrier per roadside design criteria.');
    return d;
  },
  build: (p, d) => buildFrom(p, layoutDivided(p), d, p),
});

export const roadwayModule: DisciplineModule = {
  id: 'roadway',
  label: 'Roadway',
  description: 'Typical sections and grading: lanes, shoulders, pavement layers, cross-slopes, cut/fill daylight.',
  types: [crowned, divided],
  extractionHints:
    'Typical section. Slopes like "2.0%" are cross-slopes in percent; side slopes like "2:1" or "1V:2H" mean fillSlopeH=2 (horizontal per 1 vertical). ' +
    'Pavement layer thicknesses are in inches. "Profile grade" / "PGL" elevation is pglElev. If only one side is detailed assume symmetry. ' +
    'Use type "divided" only when a median is shown.',
  presets: [
    {
      id: 'rural-2lane',
      label: 'Rural 2-lane highway in fill (12\' lanes, 8\' shoulders)',
      type: 'crowned',
      params: {
        lanesPerSide: 1,
        laneWidth: 12,
        laneSlopePct: 2,
        shoulderWidth: 8,
        shoulderSlopePct: 4,
        gradedWidth: 2,
        gradedSlopePct: 6,
        surfaceIn: 1.5,
        binderIn: 2.5,
        baseIn: 6,
        subbaseIn: 12,
        pglElev: 412.5,
        egElevCL: 406.0,
        egSlopePct: -2,
        fillSlopeH: 3,
        cutForeslopeH: 4,
        ditchDepth: 2,
        ditchWidth: 4,
        cutBackslopeH: 2,
        length: 200,
      },
    },
    {
      id: 'sidehill-2lane',
      label: 'Side-hill 2-lane (cut left with ditch, fill right)',
      type: 'crowned',
      params: {
        lanesPerSide: 1,
        laneWidth: 11,
        laneSlopePct: 2,
        shoulderWidth: 4,
        shoulderSlopePct: 4,
        gradedWidth: 2,
        gradedSlopePct: 6,
        surfaceIn: 1.5,
        binderIn: 2,
        baseIn: 4,
        subbaseIn: 12,
        pglElev: 1250.0,
        egElevCL: 1250.5,
        egSlopePct: -12,
        fillSlopeH: 2,
        cutForeslopeH: 3,
        ditchDepth: 2.5,
        ditchWidth: 3,
        cutBackslopeH: 1.5,
        length: 200,
      },
    },
    {
      id: 'urban-4lane',
      label: 'Suburban 4-lane undivided (11\' lanes) in cut',
      type: 'crowned',
      params: {
        lanesPerSide: 2,
        laneWidth: 11,
        laneSlopePct: 2,
        shoulderWidth: 6,
        shoulderSlopePct: 4,
        gradedWidth: 4,
        gradedSlopePct: 8,
        surfaceIn: 1.5,
        binderIn: 2.5,
        baseIn: 5,
        subbaseIn: 12,
        pglElev: 98.75,
        egElevCL: 103.0,
        egSlopePct: 0,
        fillSlopeH: 2,
        cutForeslopeH: 4,
        ditchDepth: 2,
        ditchWidth: 4,
        cutBackslopeH: 2,
        length: 240,
      },
    },
    {
      id: 'interstate-divided',
      label: 'Interstate 4-lane divided, 60\' depressed median',
      type: 'divided',
      params: {
        lanesPerSide: 2,
        laneWidth: 12,
        laneSlopePct: 2,
        shoulderWidth: 10,
        shoulderSlopePct: 4,
        gradedWidth: 4,
        gradedSlopePct: 6,
        surfaceIn: 1.5,
        binderIn: 3,
        baseIn: 9,
        subbaseIn: 12,
        pglElev: 520.0,
        egElevCL: 512.0,
        egSlopePct: 1,
        fillSlopeH: 4,
        cutForeslopeH: 4,
        ditchDepth: 2,
        ditchWidth: 4,
        cutBackslopeH: 3,
        length: 300,
        medianWidth: 60,
        medianDepth: 4,
        insideShoulderWidth: 4,
      },
    },
  ],
};
