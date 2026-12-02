import { z } from 'zod';
import { num, int } from '../core/fields';
import { defineSubtype, type Derived, type DisciplineModule, type SceneSpec, type Solid, type Tag, type Dimension, type Vec2, type Vec3 } from '../core/types';
import { boundsOf, fmtElev, fmtFtIn, round, IN, rect } from '../core/geom';

const ACROSS: Vec3 = [0, Math.PI / 2, 0]; // profile u -> world X, extrusion -> world -Z

/** Wall slab whose plan direction is (dx, dz) from `origin`, with a top that varies along its length. */
function wingwall(origin: Vec3, dx: number, dz: number, length: number, bottom: number, topStart: number, topEnd: number, thickness: number, name: string): Solid {
  const len = Math.hypot(dx, dz) || 1;
  const theta = Math.atan2(dx / len, dz / len);
  const profile: Vec2[] = [
    [0, bottom],
    [length, bottom],
    [length, topEnd],
    [0, topStart],
  ];
  return { kind: 'extrude', profile, x0: -thickness / 2, x1: thickness / 2, position: origin, rotation: [0, theta, 0], material: 'concrete', name };
}

/* ================================================================ cantilever retaining wall */

const wallSchema = z.object({
  topOfWallElev: num('Top of wall elevation', 'ft', -100, 15000, { group: 'Stem', step: 0.01 }),
  stemHeight: num('Stem height (top of footing to top of wall)', 'ft', 2, 40, { group: 'Stem', step: 0.25 }),
  stemTopIn: num('Stem thickness at top', 'in', 8, 36, { group: 'Stem', step: 1 }),
  stemBottomIn: num('Stem thickness at bottom', 'in', 8, 72, { group: 'Stem', step: 1 }),
  frontBatterInPerFt: num('Front face batter', 'in/ft', 0, 3, { group: 'Stem', step: 0.125, help: 'Horizontal inches per foot of height; 0 = vertical face' }),
  toeFt: num('Toe length', 'ft', 0, 15, { group: 'Footing', step: 0.25 }),
  heelFt: num('Heel length', 'ft', 0, 25, { group: 'Footing', step: 0.25 }),
  footingThickFt: num('Footing thickness', 'ft', 1, 6, { group: 'Footing', step: 0.25 }),
  keyDepthFt: num('Shear key depth (0 = none)', 'ft', 0, 4, { group: 'Footing', step: 0.25 }),
  keyWidthFt: num('Shear key width', 'ft', 0.5, 4, { group: 'Footing', step: 0.25 }),
  fgFrontElev: num('Finished grade at toe', 'ft', -100, 15000, { group: 'Grades', step: 0.01 }),
  fgBackElev: num('Finished grade behind wall', 'ft', -100, 15000, { group: 'Grades', step: 0.01 }),
  minEmbedmentFt: num('Min. embedment / frost depth', 'ft', 0, 8, { group: 'Grades', step: 0.25 }),
  length: num('Wall length shown', 'ft', 10, 300, { group: 'Display', step: 5 }),
  jointSpacing: num('Expansion joint spacing', 'ft', 10, 120, { group: 'Display', step: 5 }),
});
type Wall = z.infer<typeof wallSchema>;

export function deriveWall(p: Wall): Derived {
  const warnings: string[] = [];
  const tb = p.stemBottomIn * IN;
  const tt = p.stemTopIn * IN;
  const frontRun = (p.frontBatterInPerFt * p.stemHeight) * IN;
  const backRun = tb - tt - frontRun;
  const B = p.toeFt + tb + p.heelFt;
  const topF = p.topOfWallElev - p.stemHeight;
  const botF = topF - p.footingThickFt;
  const Ht = p.stemHeight + p.footingThickFt;
  const embed = p.fgFrontElev - botF;
  if (backRun < -1e-6)
    warnings.push(`Stem bottom (${p.stemBottomIn}") is thinner than the top (${p.stemTopIn}") plus the front batter (${round(frontRun * 12, 2)}"); the back face would lean forward.`);
  if (B / Ht < 0.4) warnings.push(`Footing width / wall height = ${round(B / Ht, 2)}; cantilever walls are usually 0.4 to 0.7. Check overturning and sliding.`);
  if (p.heelFt < p.toeFt * 0.5) warnings.push('Heel is short relative to the toe; most cantilever walls carry the heel longer than the toe.');
  if (embed < p.minEmbedmentFt - 1e-6) warnings.push(`Footing embedment ${round(embed, 2)}' is less than the ${p.minEmbedmentFt}' minimum / frost depth.`);
  if (p.fgFrontElev < topF - 1e-6) warnings.push('Finished grade at the toe is below the top of footing (exposed footing).');
  if (p.fgBackElev > p.topOfWallElev + 1e-6) warnings.push('Backfill grade is above the top of wall.');
  const values = {
    footingWidth: round(B, 3),
    totalHeight: round(Ht, 3),
    baseRatio: round(B / Ht, 3),
    embedment: round(embed, 3),
    frontBatterRun: round(frontRun, 4),
    backBatterRun: round(backRun, 4),
    topOfFooting: round(topF, 2),
    bottomOfFooting: round(botF, 2),
    retainedHeight: round(p.fgBackElev - p.fgFrontElev, 2),
  };
  return {
    values,
    warnings,
    rows: [
      { key: 'footingWidth', label: 'Footing width B', value: fmtFtIn(B) },
      { key: 'totalHeight', label: 'Total height (stem + footing)', value: fmtFtIn(Ht) },
      { key: 'baseRatio', label: 'B / H', value: values.baseRatio },
      { key: 'retainedHeight', label: 'Retained height', value: values.retainedHeight, unit: 'ft' },
      { key: 'topOfFooting', label: 'Top of footing', value: values.topOfFooting, unit: 'ft' },
      { key: 'bottomOfFooting', label: 'Bottom of footing', value: values.bottomOfFooting, unit: 'ft' },
      { key: 'embedment', label: 'Embedment below toe grade', value: values.embedment, unit: 'ft' },
      { key: 'batter', label: 'Front / back batter run', value: `${round(frontRun * 12, 2)}" / ${round(backRun * 12, 2)}"` },
    ],
  };
}

function buildWall(p: Wall, d: Derived): SceneSpec {
  const solids: Solid[] = [];
  const tags: Tag[] = [];
  const dims: Dimension[] = [];
  const tb = p.stemBottomIn * IN;
  const tt = p.stemTopIn * IN;
  const H = p.stemHeight;
  const fr = d.values.frontBatterRun!;
  const topF = d.values.topOfFooting!;
  const botF = d.values.bottomOfFooting!;
  const TOW = p.topOfWallElev;
  const L = p.length;
  const heelEnd = tb + p.heelFt;
  const zEnd = heelEnd + 20;
  const zStart = -p.toeFt - 20;
  const ground = botF - 5;
  const frontFace = (y: number) => (fr * (y - topF)) / H;
  const backFace = (y: number) => tb + ((fr + tt - tb) * (y - topF)) / H;

  // Concrete, split at expansion joints so joints read in 3D
  const footing = rect(-p.toeFt, botF, heelEnd, topF);
  const stem: Vec2[] = [
    [0, topF],
    [tb, topF],
    [fr + tt, TOW],
    [fr, TOW],
  ];
  for (let x = 0; x < L - 1e-6; x += p.jointSpacing) {
    const x1 = Math.min(x + p.jointSpacing, L) - (x + p.jointSpacing < L ? 0.06 : 0);
    solids.push({ kind: 'extrude', profile: footing, x0: x, x1, material: 'concrete', name: 'Footing' });
    solids.push({ kind: 'extrude', profile: stem, x0: x, x1, material: 'concrete', name: 'Stem' });
  }
  if (p.keyDepthFt > 0) solids.push({ kind: 'extrude', profile: rect(tb - p.keyWidthFt, botF - p.keyDepthFt, tb, botF), x0: 0, x1: L, material: 'concrete', name: 'Shear key' });

  // Soil
  solids.push({ kind: 'extrude', profile: rect(zStart, ground, zEnd, botF), x0: 0, x1: L, material: 'earthExisting', name: 'Foundation soil' });
  const fgF = Math.max(p.fgFrontElev, topF);
  solids.push({
    kind: 'extrude',
    profile: [
      [zStart, botF],
      [-p.toeFt, botF],
      [-p.toeFt, topF],
      [0, topF],
      [frontFace(fgF), fgF],
      [zStart, fgF],
    ],
    x0: 0,
    x1: L,
    material: 'earthExisting',
    name: 'Front soil',
  });
  const drainW = 1.5;
  const yd = p.fgBackElev - 1;
  const hasDrain = p.heelFt > drainW + 0.2 && yd > topF + 1;
  if (hasDrain) {
    solids.push({
      kind: 'extrude',
      profile: [
        [backFace(topF), topF],
        [backFace(topF) + drainW, topF],
        [backFace(yd) + drainW, yd],
        [backFace(yd), yd],
      ],
      x0: 0,
      x1: L,
      material: 'stone',
      name: 'Drainage stone',
    });
  }
  const off = hasDrain ? drainW : 0;
  const yb = hasDrain ? yd : topF;
  solids.push({
    kind: 'extrude',
    profile: [
      [backFace(topF) + off, topF],
      [heelEnd, topF],
      [heelEnd, botF],
      [zEnd, botF],
      [zEnd, p.fgBackElev],
      [backFace(p.fgBackElev), p.fgBackElev],
      ...(hasDrain ? ([[backFace(yb), yb], [backFace(yb) + off, yb]] as Vec2[]) : []),
    ],
    x0: 0,
    x1: L,
    material: 'earthFill',
    name: 'Structural backfill',
  });
  // Weep holes
  const wy = Math.max(fgF + 0.5, topF + 0.5);
  if (wy < TOW - 0.5) for (let x = 5; x < L; x += 10) solids.push({ kind: 'cylinder', start: [x, wy, frontFace(wy) - 0.02], end: [x, wy, backFace(wy) + 0.02], radius: 1.5 * IN, material: 'pvc', segments: 12, name: '3" PVC weep hole' });

  // Dimensions (x = 0 face)
  dims.push({ a: [0, topF, frontFace(topF)], b: [0, TOW, frontFace(TOW)], offset: [0, 0, -p.toeFt - 3], label: `${fmtFtIn(H)} STEM` });
  dims.push({ a: [0, botF, -p.toeFt], b: [0, botF, heelEnd], offset: [0, -3, 0], label: `B = ${fmtFtIn(d.values.footingWidth!)}` });
  dims.push({ a: [0, botF, -p.toeFt], b: [0, botF, 0], offset: [0, -1.5, 0], label: `TOE ${fmtFtIn(p.toeFt)}` });
  dims.push({ a: [0, botF, tb], b: [0, botF, heelEnd], offset: [0, -1.5, 0], label: `HEEL ${fmtFtIn(p.heelFt)}` });
  dims.push({ a: [0, botF, heelEnd], b: [0, topF, heelEnd], offset: [0, 0, 2], label: `${fmtFtIn(p.footingThickFt)}` });
  dims.push({ a: [0, TOW, fr], b: [0, TOW, fr + tt], offset: [0, 1.5, 0], label: `${p.stemTopIn}"` });
  dims.push({ a: [0, topF, 0], b: [0, topF, tb], offset: [0, 0.01, 0], label: `${p.stemBottomIn}"` });
  if (p.keyDepthFt > 0) dims.push({ a: [0, botF, tb - p.keyWidthFt], b: [0, botF - p.keyDepthFt, tb - p.keyWidthFt], offset: [0, 0, -1.5], label: `KEY ${fmtFtIn(p.keyDepthFt)}` });

  tags.push({ at: [0, TOW + 0.7, fr + tt / 2], text: `TOW ${fmtElev(TOW)}`, kind: 'elev' });
  tags.push({ at: [0, topF + 0.4, -p.toeFt - 1.5], text: `TOP FTG ${fmtElev(topF)}`, kind: 'elev' });
  tags.push({ at: [0, botF - 0.5, heelEnd + 2.5], text: `BOT FTG ${fmtElev(botF)}`, kind: 'elev' });
  tags.push({ at: [0, p.fgFrontElev + 0.6, zStart + 6], text: `FG ${fmtElev(p.fgFrontElev)}`, kind: 'elev' });
  tags.push({ at: [0, p.fgBackElev + 0.6, zEnd - 6], text: `FG ${fmtElev(p.fgBackElev)}`, kind: 'elev' });
  if (p.frontBatterInPerFt > 0) tags.push({ at: [0, (topF + TOW) / 2, frontFace((topF + TOW) / 2) - 1.2], text: `BATTER ${p.frontBatterInPerFt}"/FT`, kind: 'note' });
  if (hasDrain) tags.push({ at: [L * 0.3, (topF + yd) / 2, backFace((topF + yd) / 2) + drainW + 1], text: 'DRAINAGE STONE', kind: 'note' });

  return {
    solids,
    dims,
    tags,
    bounds: boundsOf(solids),
    datum: Math.floor(ground),
    sectionAxis: 'x',
    eye: { position: [-15, p.fgFrontElev + 5.5, zStart + 4], target: [L / 2, (topF + TOW) / 2, 0] },
  };
}

/* ================================================================ box culvert */

const culvertSchema = z.object({
  cells: int('Number of cells', 'ea', 1, 4, { group: 'Barrel' }),
  spanFt: num('Clear span (each cell)', 'ft', 3, 20, { group: 'Barrel', step: 0.5 }),
  riseFt: num('Clear rise', 'ft', 2, 16, { group: 'Barrel', step: 0.5 }),
  extWallIn: num('Exterior wall thickness', 'in', 6, 24, { group: 'Barrel', step: 1 }),
  intWallIn: num('Interior wall thickness', 'in', 6, 24, { group: 'Barrel', step: 1 }),
  topSlabIn: num('Top slab thickness', 'in', 6, 24, { group: 'Barrel', step: 1 }),
  botSlabIn: num('Bottom slab thickness', 'in', 6, 24, { group: 'Barrel', step: 1 }),
  lengthFt: num('Barrel length', 'ft', 10, 400, { group: 'Barrel', step: 1 }),
  invertInElev: num('Inlet invert elevation', 'ft', -100, 15000, { group: 'Hydraulics', step: 0.01 }),
  slopePct: num('Barrel slope', '%', 0, 10, { group: 'Hydraulics', step: 0.05 }),
  fillFt: num('Fill over top slab (to road)', 'ft', 0, 40, { group: 'Embankment', step: 0.25 }),
  parapetFt: num('Headwall parapet above top slab', 'ft', 0.5, 6, { group: 'Headwalls', step: 0.25 }),
  wingAngleDeg: num('Wingwall flare angle from barrel axis', 'deg', 0, 90, { group: 'Headwalls', step: 5 }),
  wingLengthFt: num('Wingwall length', 'ft', 4, 40, { group: 'Headwalls', step: 0.5 }),
  wingThickIn: num('Wingwall thickness', 'in', 8, 24, { group: 'Headwalls', step: 1 }),
  embankmentSlopeH: num('Embankment slope (H:1V)', 'H:1', 1.5, 6, { group: 'Embankment', step: 0.5 }),
});
type Culvert = z.infer<typeof culvertSchema>;

export function deriveCulvert(p: Culvert): Derived {
  const warnings: string[] = [];
  const ext = p.extWallIn * IN;
  const int_ = p.intWallIn * IN;
  const W = p.cells * p.spanFt + 2 * ext + (p.cells - 1) * int_;
  const H = p.riseFt + (p.topSlabIn + p.botSlabIn) * IN;
  const invOut = p.invertInElev - (p.slopePct / 100) * p.lengthFt;
  const invMid = (p.invertInElev + invOut) / 2;
  const roadElev = invMid + p.riseFt + p.topSlabIn * IN + p.fillFt;
  const hwTopIn = p.invertInElev + p.riseFt + p.topSlabIn * IN + p.parapetFt;
  const run = Math.max(0, p.embankmentSlopeH * (roadElev - hwTopIn));
  const crest = p.lengthFt - 2 * run;
  if (crest < 24) warnings.push(`Embankment crest over the culvert is only ${round(crest, 1)}' wide; lengthen the barrel or raise the headwalls.`);
  if (p.fillFt < p.parapetFt) warnings.push('Fill is less than the parapet height; the roadway would be below the top of the headwall.');
  if (p.slopePct > 3) warnings.push('Barrel slope over 3%; check outlet velocity and energy dissipation.');
  const values = {
    outsideWidth: round(W, 3),
    outsideHeight: round(H, 3),
    waterwayArea: round(p.cells * p.spanFt * p.riseFt, 2),
    invertOut: round(invOut, 2),
    roadElev: round(roadElev, 2),
    crestWidth: round(crest, 2),
  };
  return {
    values,
    warnings,
    rows: [
      { key: 'size', label: 'Cell size', value: `${p.cells} @ ${p.spanFt}' × ${p.riseFt}'` },
      { key: 'outsideWidth', label: 'Out-to-out width', value: fmtFtIn(W) },
      { key: 'outsideHeight', label: 'Out-to-out height', value: fmtFtIn(H) },
      { key: 'waterwayArea', label: 'Waterway area', value: values.waterwayArea, unit: 'sf' },
      { key: 'invertOut', label: 'Outlet invert', value: values.invertOut, unit: 'ft' },
      { key: 'roadElev', label: 'Road grade at CL', value: values.roadElev, unit: 'ft' },
      { key: 'crestWidth', label: 'Embankment crest width', value: values.crestWidth, unit: 'ft' },
    ],
  };
}

function buildCulvert(p: Culvert, d: Derived): SceneSpec {
  const solids: Solid[] = [];
  const tags: Tag[] = [];
  const dims: Dimension[] = [];
  const ext = p.extWallIn * IN;
  const iw = p.intWallIn * IN;
  const ts = p.topSlabIn * IN;
  const bs = p.botSlabIn * IN;
  const W = d.values.outsideWidth!;
  const L = p.lengthFt;
  const tilt = -Math.atan(p.slopePct / 100);
  const invIn = p.invertInElev;
  const invOut = d.values.invertOut!;

  // Barrel (relative to inlet invert, tilted down the slope)
  const outer = rect(-W / 2, -bs, W / 2, p.riseFt + ts);
  const holes: Vec2[][] = [];
  for (let c = 0; c < p.cells; c++) {
    const z0 = -W / 2 + ext + c * (p.spanFt + iw);
    holes.push(rect(z0, 0, z0 + p.spanFt, p.riseFt));
  }
  solids.push({ kind: 'extrude', profile: outer, holes, x0: 0, x1: L, position: [0, invIn, 0], rotation: [0, 0, tilt], material: 'concrete', name: 'Box culvert barrel' });
  // Water in each cell
  for (let c = 0; c < p.cells; c++) {
    const zc = -W / 2 + ext + c * (p.spanFt + iw) + p.spanFt / 2;
    const depth = Math.min(1.2, p.riseFt * 0.25);
    solids.push({ kind: 'beam', start: [-12, invIn + depth / 2, zc], end: [L + 12, invOut + depth / 2, zc], width: p.spanFt - 0.05, height: depth, material: 'water', name: 'Flow' });
  }

  // Headwalls & wingwalls at each end
  const hwT = 1;
  const wt = p.wingThickIn * IN;
  const alpha = (p.wingAngleDeg * Math.PI) / 180;
  for (const end of ['in', 'out'] as const) {
    const x = end === 'in' ? 0 : L;
    const inv = end === 'in' ? invIn : invOut;
    const dir = end === 'in' ? -1 : 1;
    const top = inv + p.riseFt + ts + p.parapetFt;
    const bottom = inv - bs - 1;
    solids.push({ kind: 'box', center: [x + (dir * hwT) / 2, (inv + p.riseFt + top) / 2, 0], size: [hwT, top - inv - p.riseFt, W + 2 * wt], material: 'concrete', name: 'Headwall' });
    for (const s of [-1, 1]) {
      const dx = dir * Math.cos(alpha);
      const dz = s * Math.sin(alpha);
      const tEnd = Math.max(inv + 1.5, top - p.wingLengthFt / p.embankmentSlopeH);
      solids.push(wingwall([x, 0, s * (W / 2 + wt / 2)], dx, dz, p.wingLengthFt, bottom, top, tEnd, wt, 'Wingwall'));
    }
    // Riprap apron
    solids.push({ kind: 'box', center: [x + dir * 7, inv - 0.5, 0], size: [14, 1, W + 2 * p.wingLengthFt * Math.sin(alpha) + 2], material: 'stone', name: 'Riprap apron' });
    tags.push({ at: [x + dir * 3, inv + 0.4, -W / 2 - 3], text: `INV ${end.toUpperCase()} ${fmtElev(inv)}`, kind: 'elev' });
  }

  // Embankment (profile along X, extruded across Z), ghosted so the barrel reads through it
  const road = d.values.roadElev!;
  const hwIn = invIn + p.riseFt + ts + p.parapetFt;
  const hwOut = invOut + p.riseFt + ts + p.parapetFt;
  const runIn = Math.min(L / 2 - 1, Math.max(0, p.embankmentSlopeH * (road - hwIn)));
  const runOut = Math.min(L / 2 - 1, Math.max(0, p.embankmentSlopeH * (road - hwOut)));
  const span = W / 2 + 40;
  const bed = Math.min(invIn, invOut) - bs - 1;
  solids.push({
    kind: 'extrude',
    profile: [
      [0, bed],
      [L, bed],
      [L, hwOut],
      [L - runOut, road - 0.5],
      [runIn, road - 0.5],
      [0, hwIn],
    ],
    x0: -span,
    x1: span,
    rotation: ACROSS,
    material: 'earthGhost',
    name: 'Roadway embankment',
  });
  // Roadway shown on the far half only so the barrel reads in the cut-away
  solids.push({ kind: 'box', center: [L / 2, road - 0.25, span / 2], size: [Math.max(1, L - runIn - runOut), 0.5, span], material: 'asphalt', name: 'Roadway over culvert (half, cut-away)' });
  // Channel bed
  const chW = W + 2 * p.wingLengthFt * Math.sin(alpha) + 30;
  solids.push({ kind: 'extrude', profile: [[-40, bed - 4], [L + 40, bed - 4], [L + 40, invOut - 1], [-40, invIn - 1]], x0: -chW / 2, x1: chW / 2, rotation: ACROSS, material: 'earthExisting', name: 'Channel bed' });

  // Dimensions at the inlet face (x = 0)
  dims.push({ a: [0, invIn - bs, -W / 2], b: [0, invIn - bs, W / 2], offset: [-2, -2.5, 0], label: `${fmtFtIn(W)} O/O` });
  const z0 = -W / 2 + ext;
  dims.push({ a: [0, invIn, z0], b: [0, invIn, z0 + p.spanFt], offset: [-2, p.riseFt * 0.45, 0], label: `${fmtFtIn(p.spanFt)} SPAN` });
  dims.push({ a: [0, invIn, z0 + 0.6], b: [0, invIn + p.riseFt, z0 + 0.6], offset: [-2, 0, 0], label: `${fmtFtIn(p.riseFt)} RISE` });
  dims.push({ a: [0, invIn + p.riseFt + ts, W / 2], b: [0, road, W / 2], offset: [-2, 0, 4], label: `${fmtFtIn(p.fillFt)} FILL` });
  dims.push({ a: [0, invIn + p.riseFt + ts + 0.1, W / 2 + 6], b: [L, invOut + p.riseFt + ts + 0.1, W / 2 + 6], offset: [0, 0, 6], label: `${fmtFtIn(L)} BARREL @ ${p.slopePct.toFixed(2)}%` });
  tags.push({ at: [L / 2, road + 1, -W / 2 - 8], text: `ROAD ${fmtElev(road)}`, kind: 'elev' });
  tags.push({ at: [0, invIn + p.riseFt + ts + 0.5, 0], text: `TOP SLAB ${fmtElev(invIn + p.riseFt + ts)}`, kind: 'elev' });
  tags.push({ at: [-2, invIn + p.riseFt + 1.6, W / 2 + 2], text: `${p.topSlabIn}" TOP / ${p.botSlabIn}" BOT / ${p.extWallIn}" WALLS`, kind: 'note' });

  return {
    solids,
    dims,
    tags,
    bounds: boundsOf(solids),
    datum: Math.floor(bed - 4),
    sectionAxis: 'x',
    eye: { position: [-45, invIn + 5.5, -W / 2 - 18], target: [0, invIn + p.riseFt / 2, 0] },
  };
}

/* ================================================================ bridge abutment */

const abutSchema = z.object({
  seatElev: num('Bridge seat elevation', 'ft', -100, 15000, { group: 'Stem', step: 0.01 }),
  stemHeight: num('Stem height (top of footing to seat)', 'ft', 2, 40, { group: 'Stem', step: 0.25 }),
  stemThickFt: num('Stem thickness', 'ft', 2, 8, { group: 'Stem', step: 0.25 }),
  backwallHeight: num('Backwall height above seat', 'ft', 1, 12, { group: 'Stem', step: 0.25 }),
  backwallThickFt: num('Backwall thickness', 'ft', 1, 3, { group: 'Stem', step: 0.25 }),
  toeFt: num('Footing toe', 'ft', 0, 15, { group: 'Footing', step: 0.25 }),
  heelFt: num('Footing heel', 'ft', 0, 20, { group: 'Footing', step: 0.25 }),
  footingThickFt: num('Footing thickness', 'ft', 1.5, 8, { group: 'Footing', step: 0.25 }),
  abutLength: num('Abutment length (along bearings)', 'ft', 16, 150, { group: 'Footing', step: 1 }),
  wingLengthFt: num('Wingwall length', 'ft', 4, 50, { group: 'Wingwalls', step: 0.5 }),
  wingAngleDeg: num('Wingwall angle from roadway (0 = U-wing)', 'deg', 0, 90, { group: 'Wingwalls', step: 5 }),
  wingThickFt: num('Wingwall thickness', 'ft', 1, 4, { group: 'Wingwalls', step: 0.25 }),
  bearingIn: num('Bearing height', 'in', 1, 12, { group: 'Superstructure', step: 0.25 }),
  girderDepthIn: num('Girder depth', 'in', 12, 120, { group: 'Superstructure', step: 1 }),
  girderSpacingFt: num('Girder spacing', 'ft', 4, 14, { group: 'Superstructure', step: 0.25 }),
  deckThickIn: num('Deck thickness (incl. haunch)', 'in', 6, 14, { group: 'Superstructure', step: 0.25 }),
  lowerGradeElev: num('Feature grade under bridge', 'ft', -100, 15000, { group: 'Clearance', step: 0.01 }),
  minVertClearanceFt: num('Required vertical clearance', 'ft', 0, 25, { group: 'Clearance', step: 0.25 }),
});
type Abut = z.infer<typeof abutSchema>;

export function deriveAbutment(p: Abut): Derived {
  const warnings: string[] = [];
  const topF = p.seatElev - p.stemHeight;
  const botF = topF - p.footingThickFt;
  const B = p.toeFt + p.stemThickFt + p.heelFt;
  const superDepth = (p.bearingIn + p.girderDepthIn + p.deckThickIn) * IN;
  const lowChord = p.seatElev + p.bearingIn * IN;
  const deckTop = p.seatElev + superDepth;
  const clearance = lowChord - p.lowerGradeElev;
  const seatWidth = p.stemThickFt - p.backwallThickFt;
  if (Math.abs(p.backwallHeight - superDepth) > 0.25)
    warnings.push(`Backwall height ${fmtFtIn(p.backwallHeight)} does not match the superstructure depth ${fmtFtIn(superDepth)} (bearing + girder + deck).`);
  if (clearance < p.minVertClearanceFt - 1e-6) warnings.push(`Vertical clearance ${fmtFtIn(clearance)} is less than the required ${fmtFtIn(p.minVertClearanceFt)}.`);
  if (seatWidth < 1.5) warnings.push(`Bridge seat is only ${fmtFtIn(seatWidth)} wide; check minimum support length.`);
  if (p.lowerGradeElev < topF) warnings.push('Grade in front of the abutment is below the top of footing.');
  const values = {
    topOfFooting: round(topF, 2),
    bottomOfFooting: round(botF, 2),
    footingWidth: round(B, 3),
    superDepth: round(superDepth, 3),
    lowChord: round(lowChord, 3),
    deckTop: round(deckTop, 3),
    vertClearance: round(clearance, 3),
    seatWidth: round(seatWidth, 3),
  };
  return {
    values,
    warnings,
    rows: [
      { key: 'vertClearance', label: 'Vertical clearance (low chord to grade)', value: fmtFtIn(clearance) },
      { key: 'lowChord', label: 'Low chord elev.', value: round(lowChord, 2), unit: 'ft' },
      { key: 'deckTop', label: 'Top of deck elev.', value: round(deckTop, 2), unit: 'ft' },
      { key: 'footingWidth', label: 'Footing width', value: fmtFtIn(B) },
      { key: 'seatWidth', label: 'Bridge seat width', value: fmtFtIn(seatWidth) },
      { key: 'topOfFooting', label: 'Top / bottom of footing', value: `${values.topOfFooting} / ${values.bottomOfFooting}`, unit: 'ft' },
    ],
  };
}

function buildAbutment(p: Abut, d: Derived): SceneSpec {
  const solids: Solid[] = [];
  const tags: Tag[] = [];
  const dims: Dimension[] = [];
  const topF = d.values.topOfFooting!;
  const botF = d.values.bottomOfFooting!;
  const st = p.stemThickFt;
  const bwT = p.backwallThickFt;
  const seat = p.seatElev;
  const bwTop = seat + p.backwallHeight;
  const La = p.abutLength;
  const zx0 = -La / 2;
  const zx1 = La / 2;
  const lowChord = d.values.lowChord!;
  const gd = p.girderDepthIn * IN;
  const deckT = p.deckThickIn * IN;
  const spanShown = 45;

  // Abutment concrete: profile in (x, y), extruded across the bearing line
  solids.push({ kind: 'extrude', profile: rect(-p.toeFt, botF, st + p.heelFt, topF), x0: zx0, x1: zx1, rotation: ACROSS, material: 'concrete', name: 'Abutment footing' });
  solids.push({ kind: 'extrude', profile: rect(0, topF, st, seat), x0: zx0, x1: zx1, rotation: ACROSS, material: 'concrete', name: 'Abutment stem' });
  solids.push({ kind: 'extrude', profile: rect(st - bwT, seat, st, bwTop), x0: zx0, x1: zx1, rotation: ACROSS, material: 'concrete', name: 'Backwall' });

  // Wingwalls from the back corners
  const alpha = (p.wingAngleDeg * Math.PI) / 180;
  for (const s of [-1, 1]) {
    const tEnd = Math.max(topF + 2, bwTop - p.wingLengthFt / 2);
    solids.push(wingwall([st, 0, s * (La / 2 - p.wingThickFt / 2)], Math.cos(alpha), s * Math.sin(alpha), p.wingLengthFt, botF, bwTop, tEnd, p.wingThickFt, 'Wingwall'));
  }

  // Superstructure stub
  const nG = Math.max(2, Math.floor((La - 4) / p.girderSpacingFt) + 1);
  const used = (nG - 1) * p.girderSpacingFt;
  const xg1 = st - bwT - 0.15;
  for (let i = 0; i < nG; i++) {
    const z = -used / 2 + i * p.girderSpacingFt;
    solids.push({ kind: 'box', center: [(st - bwT) / 2 - 0.2, seat + (p.bearingIn * IN) / 2, z], size: [1.2, p.bearingIn * IN, 1.6], material: 'steel', name: 'Bearing' });
    solids.push({ kind: 'box', center: [(xg1 - spanShown) / 2, lowChord + gd / 2, z], size: [xg1 + spanShown, gd, Math.max(1, Math.min(2.5, gd / 2.5))], material: 'concreteNew', name: 'Girder' });
  }
  solids.push({ kind: 'box', center: [(xg1 - spanShown) / 2, lowChord + gd + deckT / 2, 0], size: [xg1 + spanShown, deckT, La], material: 'concreteNew', name: 'Deck' });
  solids.push({ kind: 'box', center: [(xg1 - spanShown) / 2, lowChord + gd + deckT + 1.4, -La / 2 + 0.75], size: [xg1 + spanShown, 2.8, 1.5], material: 'concrete', name: 'Parapet' });
  solids.push({ kind: 'box', center: [(xg1 - spanShown) / 2, lowChord + gd + deckT + 1.4, La / 2 - 0.75], size: [xg1 + spanShown, 2.8, 1.5], material: 'concrete', name: 'Parapet' });

  // Approach fill & pavement
  const approachEnd = st + Math.max(p.heelFt, p.wingLengthFt * Math.cos(alpha)) + 25;
  solids.push({ kind: 'extrude', profile: [[st, topF], [st + p.heelFt, topF], [st + p.heelFt, botF], [approachEnd, botF], [approachEnd, bwTop - 1.2], [st, bwTop - 1.2]], x0: zx0 + 0.5, x1: zx1 - 0.5, rotation: ACROSS, material: 'earthGhost', name: 'Approach backfill' });
  solids.push({ kind: 'extrude', profile: rect(st, bwTop - 1.2, approachEnd, bwTop), x0: zx0 + 1, x1: zx1 - 1, rotation: ACROSS, material: 'asphalt', name: 'Approach slab / pavement' });

  // Ground in front, lower feature
  const g = p.lowerGradeElev;
  solids.push({ kind: 'extrude', profile: [[-spanShown, botF - 5], [approachEnd, botF - 5], [approachEnd, botF], [-p.toeFt, botF], [-p.toeFt, Math.min(g, topF)], [-spanShown, Math.min(g, topF)]], x0: zx0 - 20, x1: zx1 + 20, rotation: ACROSS, material: 'earthExisting', name: 'Ground' });
  if (g > topF) solids.push({ kind: 'extrude', profile: [[-spanShown, topF], [-p.toeFt, topF], [-p.toeFt, topF], [0, topF], [0, g], [-spanShown, g]], x0: zx0 - 20, x1: zx1 + 20, rotation: ACROSS, material: 'earthExisting', name: 'Ground in front' });
  solids.push({ kind: 'box', center: [-spanShown + 15, g + 0.1, 0], size: [24, 0.2, La + 40], material: 'asphalt', name: 'Lower roadway' });

  // Dims on the z = +La/2 face
  const zf = La / 2 + 2;
  const xc = -spanShown + 15;
  dims.push({ a: [xc, g, zf], b: [xc, lowChord, zf], offset: [0, 0, 4], label: `VERT CLR ${fmtFtIn(d.values.vertClearance!)}` });
  dims.push({ a: [0, topF, zf], b: [0, seat, zf], offset: [-4, 0, 0], label: `${fmtFtIn(p.stemHeight)} STEM` });
  dims.push({ a: [-p.toeFt, botF, zf], b: [st + p.heelFt, botF, zf], offset: [0, -2.5, 0], label: `FTG ${fmtFtIn(d.values.footingWidth!)}` });
  dims.push({ a: [st, seat, zf], b: [st, bwTop, zf], offset: [3, 0, 0], label: `${fmtFtIn(p.backwallHeight)} BACKWALL` });
  dims.push({ a: [0, seat, zf], b: [st - bwT, seat, zf], offset: [0, -1.2, 0], label: `SEAT ${fmtFtIn(d.values.seatWidth!)}` });
  tags.push({ at: [-1, seat + 0.5, -La / 2 + 3], text: `BRG SEAT ${fmtElev(seat)}`, kind: 'elev' });
  tags.push({ at: [-p.toeFt - 1, topF + 0.5, zf], text: `TOP FTG ${fmtElev(topF)}`, kind: 'elev' });
  tags.push({ at: [st + p.heelFt, botF - 0.6, zf], text: `BOT FTG ${fmtElev(botF)}`, kind: 'elev' });
  tags.push({ at: [-10, d.values.deckTop! + 4, 0], text: `TOP DECK ${fmtElev(d.values.deckTop!)}`, kind: 'elev' });
  tags.push({ at: [xc, g + 0.8, -La / 2 - 8], text: `GRADE ${fmtElev(g)}`, kind: 'elev' });

  return {
    solids,
    dims,
    tags,
    bounds: boundsOf(solids),
    datum: Math.floor(botF - 5),
    sectionAxis: 'z',
    eye: { position: [-spanShown - 10, g + 3.5, -La / 2 - 20], target: [0, seat, 0] },
  };
}

/* ================================================================ module */

const wall = defineSubtype({ id: 'cantilever-wall', label: 'Cantilever retaining wall', schema: wallSchema, derive: deriveWall, build: buildWall });
const culvert = defineSubtype({ id: 'box-culvert', label: 'Precast / CIP box culvert', schema: culvertSchema, derive: deriveCulvert, build: buildCulvert });
const abutment = defineSubtype({ id: 'abutment', label: 'Bridge abutment (cantilever, with wingwalls)', schema: abutSchema, derive: deriveAbutment, build: buildAbutment });

export const structuresModule: DisciplineModule = {
  id: 'structures',
  label: 'Structures',
  description: 'Concrete structures: retaining walls, box culverts, bridge abutments with wingwalls and clearances.',
  types: [wall, culvert, abutment],
  extractionHints:
    'Concrete details are usually dimensioned in feet-inches (convert 1\'-6" to 1.5 ft, or keep inches for fields in inches). ' +
    'Batter written "1/4\\" per ft" or "1:48" is frontBatterInPerFt (1:48 = 0.25). TOW = top of wall. "B" is footing width = toe + stem bottom + heel. ' +
    'Box culvert size "2 @ 8\' × 5\'" means cells=2, spanFt=8, riseFt=5.',
  presets: [
    {
      id: 'wall-14',
      label: 'Cantilever wall, 14\' stem, battered face with shear key',
      type: 'cantilever-wall',
      params: {
        topOfWallElev: 120.0,
        stemHeight: 14,
        stemTopIn: 12,
        stemBottomIn: 24,
        frontBatterInPerFt: 0.25,
        toeFt: 3,
        heelFt: 6.5,
        footingThickFt: 2,
        keyDepthFt: 1.5,
        keyWidthFt: 1.5,
        fgFrontElev: 108.0,
        fgBackElev: 119.5,
        minEmbedmentFt: 4,
        length: 60,
        jointSpacing: 30,
      },
    },
    {
      id: 'wall-8',
      label: 'Cantilever wall, 8\' stem, vertical face',
      type: 'cantilever-wall',
      params: {
        topOfWallElev: 56.0,
        stemHeight: 8,
        stemTopIn: 12,
        stemBottomIn: 15,
        frontBatterInPerFt: 0,
        toeFt: 2,
        heelFt: 3,
        footingThickFt: 1.5,
        keyDepthFt: 0,
        keyWidthFt: 1,
        fgFrontElev: 50.0,
        fgBackElev: 55.5,
        minEmbedmentFt: 3.5,
        length: 40,
        jointSpacing: 20,
      },
    },
    {
      id: 'box-10x6',
      label: 'Single-cell 10\' × 6\' box culvert, 45° wingwalls',
      type: 'box-culvert',
      params: {
        cells: 1,
        spanFt: 10,
        riseFt: 6,
        extWallIn: 12,
        intWallIn: 12,
        topSlabIn: 12,
        botSlabIn: 12,
        lengthFt: 80,
        invertInElev: 251.0,
        slopePct: 0.5,
        fillFt: 4,
        parapetFt: 1.5,
        wingAngleDeg: 45,
        wingLengthFt: 18,
        wingThickIn: 12,
        embankmentSlopeH: 2,
      },
    },
    {
      id: 'box-2x8x5',
      label: 'Twin-cell 8\' × 5\' box culvert, 30° wingwalls',
      type: 'box-culvert',
      params: {
        cells: 2,
        spanFt: 8,
        riseFt: 5,
        extWallIn: 10,
        intWallIn: 9,
        topSlabIn: 10,
        botSlabIn: 10,
        lengthFt: 64,
        invertInElev: 87.5,
        slopePct: 0.75,
        fillFt: 2.5,
        parapetFt: 1.5,
        wingAngleDeg: 30,
        wingLengthFt: 14,
        wingThickIn: 10,
        embankmentSlopeH: 2,
      },
    },
    {
      id: 'abut-overpass',
      label: 'Overpass abutment, 54" girders, 16\'-9" clearance, U-wings',
      type: 'abutment',
      params: {
        seatElev: 125.0,
        stemHeight: 18,
        stemThickFt: 3.5,
        backwallHeight: 5.5,
        backwallThickFt: 1.5,
        toeFt: 4,
        heelFt: 8,
        footingThickFt: 3,
        abutLength: 44,
        wingLengthFt: 20,
        wingAngleDeg: 0,
        wingThickFt: 1.5,
        bearingIn: 3,
        girderDepthIn: 54,
        girderSpacingFt: 8,
        deckThickIn: 9,
        lowerGradeElev: 108.5,
        minVertClearanceFt: 16.5,
      },
    },
    {
      id: 'abut-flared',
      label: 'Stream crossing abutment, 36" girders, 45° flared wings',
      type: 'abutment',
      params: {
        seatElev: 612.4,
        stemHeight: 10,
        stemThickFt: 3,
        backwallHeight: 3.875,
        backwallThickFt: 1.25,
        toeFt: 3,
        heelFt: 6,
        footingThickFt: 2.5,
        abutLength: 36,
        wingLengthFt: 16,
        wingAngleDeg: 45,
        wingThickFt: 1.25,
        bearingIn: 2.5,
        girderDepthIn: 36,
        girderSpacingFt: 7,
        deckThickIn: 8,
        lowerGradeElev: 604.0,
        minVertClearanceFt: 6,
      },
    },
  ],
};
