import { z } from 'zod';
import { num, choice, flag, list, text } from '../core/fields';
import { defineSubtype, type Derived, type DisciplineModule, type SceneSpec, type Solid, type Tag, type Dimension, type MaterialKey, type Vec2 } from '../core/types';
import { boundsOf, fmtElev, fmtPct, fmtFtIn, round, IN, lerp } from '../core/geom';

/* ---------------------------------------------------------------- shared */

const PIPE_MATERIALS = ['RCP', 'PVC', 'DIP', 'HDPE', 'CMP'] as const;
type PipeMaterial = (typeof PIPE_MATERIALS)[number];

/** Approximate outside diameter in inches for a nominal inside diameter. */
export function outsideDiameterIn(idIn: number, material: PipeMaterial): number {
  switch (material) {
    case 'RCP':
      return idIn + 2 * (idIn / 12 + 1); // ASTM C76 Wall B
    case 'DIP':
      return idIn + 1.0;
    case 'PVC':
      return idIn * 1.06 + 0.4;
    case 'HDPE':
      return idIn * 1.15; // corrugated dual wall
    case 'CMP':
      return idIn + 1.0;
  }
}

const MAT: Record<PipeMaterial, MaterialKey> = { RCP: 'rcp', PVC: 'pvc', DIP: 'dip', HDPE: 'hdpe', CMP: 'steel' };

const CROSSING_TYPES = ['gas', 'water', 'electric', 'telecom', 'sewer', 'reclaimed'] as const;
const APWA: Record<(typeof CROSSING_TYPES)[number], MaterialKey> = {
  gas: 'apwaYellow',
  water: 'apwaBlue',
  electric: 'apwaRed',
  telecom: 'apwaOrange',
  sewer: 'apwaGreen',
  reclaimed: 'apwaPurple',
};

/* ---------------------------------------------------------------- gravity run */

const structureItem = z.object({
  name: text('Name'),
  kind: choice('Type', ['manhole', 'catch-basin'] as const),
  station: num('Station', 'ft', 0, 100000, { step: 0.01, help: 'Station in feet, e.g. 1+25.50 = 125.5' }),
  rimElev: num('Rim / grate elev.', 'ft', -100, 15000, { step: 0.01 }),
  sizeFt: num('Inside diameter / width', 'ft', 2, 10, { step: 0.5 }),
  sumpFt: num('Sump below lowest invert', 'ft', 0, 4, { step: 0.25 }),
});

const pipeItem = z.object({
  diameterIn: num('Diameter', 'in', 4, 144, { step: 1 }),
  material: choice('Material', PIPE_MATERIALS),
  invUp: num('Upstream invert (out)', 'ft', -100, 15000, { step: 0.01 }),
  invDown: num('Downstream invert (in)', 'ft', -100, 15000, { step: 0.01 }),
});

const crossingItem = z.object({
  utility: choice('Utility', CROSSING_TYPES),
  station: num('Station', 'ft', 0, 100000, { step: 0.01 }),
  diameterIn: num('Outside diameter', 'in', 1, 72, { step: 1 }),
  centerElev: num('Centerline elev.', 'ft', -100, 15000, { step: 0.01 }),
});

const gravitySchema = z.object({
  system: choice('System', ['storm', 'sanitary'] as const, { group: 'Run' }),
  structures: list('Structures (upstream to downstream)', structureItem, 2, 8, { group: 'Structures' }),
  pipes: list('Pipes (structure i to i+1)', pipeItem, 1, 7, { group: 'Pipes' }),
  crossings: list('Utility crossings', crossingItem, 0, 6, { group: 'Crossings' }),
  minSlopePct: num('Minimum slope', '%', 0, 5, { group: 'Criteria', step: 0.05 }),
  minCoverFt: num('Minimum cover', 'ft', 0, 10, { group: 'Criteria', step: 0.25 }),
  minClearanceIn: num('Minimum crossing clearance', 'in', 0, 36, { group: 'Criteria', step: 1 }),
  trenchWidthFt: num('Trench width (0 = OD + 2 ft)', 'ft', 0, 20, { group: 'Display', step: 0.5 }),
  showTrench: flag('Show trench cut-away', { group: 'Display' }),
});

type Gravity = z.infer<typeof gravitySchema>;

export interface PipeCalc {
  length: number;
  slopePct: number;
  odFt: number;
  coverUp: number;
  coverDown: number;
}

export function pipeSlopePct(invUp: number, invDown: number, length: number): number {
  return length > 0 ? ((invUp - invDown) / length) * 100 : 0;
}

export function deriveGravity(p: Gravity): Derived & { pipes: PipeCalc[] } {
  const warnings: string[] = [];
  const pipes: PipeCalc[] = [];
  const nPipes = Math.min(p.pipes.length, p.structures.length - 1);
  if (p.pipes.length !== p.structures.length - 1)
    warnings.push(`There are ${p.structures.length} structures but ${p.pipes.length} pipes; expected ${p.structures.length - 1}.`);
  for (let i = 0; i < nPipes; i++) {
    const pipe = p.pipes[i]!;
    const a = p.structures[i]!;
    const b = p.structures[i + 1]!;
    const length = Math.abs(b.station - a.station);
    const slope = pipeSlopePct(pipe.invUp, pipe.invDown, length);
    const od = outsideDiameterIn(pipe.diameterIn, pipe.material) * IN;
    const coverUp = a.rimElev - (pipe.invUp + od - (od - pipe.diameterIn * IN) / 2);
    const coverDown = b.rimElev - (pipe.invDown + od - (od - pipe.diameterIn * IN) / 2);
    pipes.push({ length, slopePct: slope, odFt: od, coverUp, coverDown });
    const tag = `${a.name}→${b.name}`;
    if (length <= 0) warnings.push(`${tag}: structures are at the same station.`);
    if (slope <= 0) warnings.push(`${tag}: pipe runs uphill or flat (${fmtPct(slope)}). Check inverts.`);
    else if (slope < p.minSlopePct - 1e-6) warnings.push(`${tag}: slope ${fmtPct(slope)} is below the ${fmtPct(p.minSlopePct)} minimum.`);
    if (Math.min(coverUp, coverDown) < p.minCoverFt) warnings.push(`${tag}: cover ${round(Math.min(coverUp, coverDown), 2)}' is less than ${p.minCoverFt}' minimum.`);
    if (i > 0) {
      const prev = p.pipes[i - 1]!;
      if (pipe.invUp > prev.invDown + 1e-6) warnings.push(`${a.name}: outlet invert ${pipe.invUp.toFixed(2)} is above inlet invert ${prev.invDown.toFixed(2)}.`);
      if (pipe.diameterIn < prev.diameterIn) warnings.push(`${a.name}: pipe size decreases downstream (${prev.diameterIn}" to ${pipe.diameterIn}").`);
    }
    if (b.station <= a.station) warnings.push(`${tag}: structures should be listed upstream to downstream with increasing stations.`);
  }
  // Crossings
  const crossingClear: number[] = [];
  for (const c of p.crossings) {
    let found = false;
    for (let i = 0; i < nPipes; i++) {
      const a = p.structures[i]!;
      const b = p.structures[i + 1]!;
      if (c.station < Math.min(a.station, b.station) || c.station > Math.max(a.station, b.station)) continue;
      found = true;
      const pipe = p.pipes[i]!;
      const t = (c.station - a.station) / (b.station - a.station || 1);
      const inv = lerp(pipe.invUp, pipe.invDown, t);
      const pc = pipes[i]!;
      const wall = (pc.odFt - pipe.diameterIn * IN) / 2;
      const mainBottom = inv - wall;
      const mainTop = mainBottom + pc.odFt;
      const r = (c.diameterIn * IN) / 2;
      const clr = c.centerElev - r >= mainTop ? c.centerElev - r - mainTop : mainBottom - (c.centerElev + r);
      crossingClear.push(clr);
      if (clr < p.minClearanceIn * IN) warnings.push(`${c.utility} crossing at sta ${c.station}: clearance ${fmtFtIn(Math.max(clr, 0))} is less than ${p.minClearanceIn}" (${clr < 0 ? 'CONFLICT' : 'tight'}).`);
    }
    if (!found) warnings.push(`${c.utility} crossing at sta ${c.station} is outside the pipe run.`);
  }
  const values: Record<string, number> = {};
  pipes.forEach((pc, i) => {
    values[`slopePct${i}`] = round(pc.slopePct, 3);
    values[`length${i}`] = round(pc.length, 2);
  });
  crossingClear.forEach((c, i) => (values[`clearanceIn${i}`] = round(c * 12, 1)));
  return {
    pipes,
    values,
    warnings,
    rows: [
      ...pipes.map((pc, i) => ({
        key: `pipe${i}`,
        label: `${p.structures[i]!.name}→${p.structures[i + 1]!.name}`,
        value: `${p.pipes[i]!.diameterIn}" ${p.pipes[i]!.material}, ${round(pc.length, 1)}' @ ${fmtPct(pc.slopePct)}`,
      })),
      ...crossingClear.map((c, i) => ({ key: `cr${i}`, label: `Crossing ${i + 1} clearance`, value: round(c * 12, 1), unit: 'in' })),
    ],
  };
}

function buildGravity(p: Gravity, d: Derived & { pipes: PipeCalc[] }): SceneSpec {
  const solids: Solid[] = [];
  const tags: Tag[] = [];
  const dims: Dimension[] = [];
  const s0 = p.structures[0]!.station;
  const X = (sta: number) => sta - s0;
  const minInv = Math.min(...p.pipes.flatMap((q) => [q.invUp, q.invDown]));
  const bottom = Math.floor(minInv - 6);
  const xLast = X(p.structures[p.structures.length - 1]!.station);
  const halfW = 14;

  // Ground: profile through rims, extended 20 ft each end; translucent.
  const groundPts: Vec2[] = [[-20, p.structures[0]!.rimElev], ...p.structures.map((s) => [X(s.station), s.rimElev] as Vec2), [xLast + 20, p.structures[p.structures.length - 1]!.rimElev]];
  const groundAt = (x: number) => {
    for (let i = 0; i < groundPts.length - 1; i++) {
      const a = groundPts[i]!;
      const b = groundPts[i + 1]!;
      if (x >= a[0] && x <= b[0]) return lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0] || 1));
    }
    return groundPts[groundPts.length - 1]![1];
  };
  // Profile in (x, y) extruded across z: rotation [0, PI/2, 0] maps local u -> world x, local x -> world -z.
  solids.push({ kind: 'extrude', profile: [...groundPts.map(([x, y]) => [x, y - 0.4] as Vec2), [xLast + 20, bottom], [-20, bottom]], x0: -halfW, x1: halfW, rotation: [0, Math.PI / 2, 0], material: 'earthGhost', name: 'Existing ground (cut-away)' });
  solids.push({ kind: 'extrude', profile: [...groundPts, ...[...groundPts].reverse().map(([x, y]) => [x, y - 0.4] as Vec2)], x0: -halfW, x1: -3, rotation: [0, Math.PI / 2, 0], material: 'asphalt', name: 'Surface (far side only, cut-away)' });

  // Pipes, bedding, trench
  p.pipes.slice(0, d.pipes.length).forEach((pipe, i) => {
    const a = p.structures[i]!;
    const b = p.structures[i + 1]!;
    const pc = d.pipes[i]!;
    const r = (pipe.diameterIn * IN) / 2;
    const wall = (pc.odFt - pipe.diameterIn * IN) / 2;
    const ra = a.sizeFt / 2;
    const rb = b.sizeFt / 2;
    const xa = X(a.station) + ra;
    const xb = X(b.station) - rb;
    const ya = lerp(pipe.invUp, pipe.invDown, ra / (pc.length || 1)) + r;
    const yb = lerp(pipe.invUp, pipe.invDown, 1 - rb / (pc.length || 1)) + r;
    solids.push({ kind: 'cylinder', start: [xa, ya, 0], end: [xb, yb, 0], radius: r + wall, material: MAT[pipe.material], segments: 32, name: `${pipe.diameterIn}" ${pipe.material}` });
    // flow line (water) inside for storm/sanitary
    solids.push({ kind: 'beam', start: [xa, ya - r + r * 0.25, 0], end: [xb, yb - r + r * 0.25, 0], width: r * 1.2, height: 0.02, material: 'water', name: 'Flow' });
    const bed = 0.5;
    solids.push({ kind: 'beam', start: [xa, ya - r - wall - bed / 2, 0], end: [xb, yb - r - wall - bed / 2, 0], width: pc.odFt + 1.5, height: bed, material: 'stone', name: 'Pipe bedding (crushed stone)' });
    if (p.showTrench) {
      const tw = p.trenchWidthFt > 0 ? p.trenchWidthFt : pc.odFt + 2;
      const xm = (xa + xb) / 2;
      const topMid = groundAt(xm) - 0.4;
      const botA = ya - r - wall - bed;
      const botB = yb - r - wall - bed;
      // trench outline as translucent box walls on far side for cut-away depth cue
      solids.push({
        kind: 'extrude',
        profile: [
          [xa, botA],
          [xb, botB],
          [xb, groundAt(xb) - 0.4],
          [xm, topMid],
          [xa, groundAt(xa) - 0.4],
        ],
        x0: -tw / 2,
        x1: tw / 2,
        rotation: [0, Math.PI / 2, 0],
        material: 'earthCut',
        name: 'Trench limits',
      });
    }
    const xm = (X(a.station) + X(b.station)) / 2;
    const ym = (pipe.invUp + pipe.invDown) / 2;
    tags.push({ at: [xm, ym + r * 2 + 2.5, -1], text: `${round(pc.length, 1)}' - ${pipe.diameterIn}" ${pipe.material} @ ${fmtPct(pc.slopePct)}`, kind: 'note' });
    tags.push({ at: [X(a.station) + ra + 2, pipe.invUp - 0.6, 1.5], text: `INV OUT ${pipe.invUp.toFixed(2)}`, kind: 'elev' });
    tags.push({ at: [X(b.station) - rb - 2, pipe.invDown - 0.6, 1.5], text: `INV IN ${pipe.invDown.toFixed(2)}`, kind: 'elev' });
    dims.push({ a: [X(a.station), a.rimElev, 0], b: [X(b.station), b.rimElev, 0], offset: [0, 5, 0], label: `${round(pc.length, 2)}'` });
  });

  // Structures
  p.structures.forEach((s, i) => {
    const x = X(s.station);
    const invs = [p.pipes[i - 1]?.invDown, p.pipes[i]?.invUp].filter((v): v is number => v !== undefined);
    const low = Math.min(...invs);
    const base = low - s.sumpFt - 0.67;
    const wall = 0.5;
    if (s.kind === 'manhole') {
      const coneH = Math.min(3, Math.max(0, s.rimElev - low - 4));
      const barrelTop = s.rimElev - 0.75 - coneH;
      solids.push({ kind: 'cylinder', start: [x, base, 0], end: [x, base + 0.67, 0], radius: s.sizeFt / 2 + wall + 0.5, material: 'concrete', name: `${s.name} base` });
      solids.push({ kind: 'cylinder', start: [x, base + 0.67, 0], end: [x, barrelTop, 0], radius: s.sizeFt / 2 + wall, material: 'concrete', segments: 32, name: `${s.name} barrel` });
      if (coneH > 0) {
        const steps = 4;
        for (let k = 0; k < steps; k++) {
          const r0 = lerp(s.sizeFt / 2 + wall, 1.5, k / steps);
          solids.push({ kind: 'cylinder', start: [x, barrelTop + (k * coneH) / steps, 0], end: [x, barrelTop + ((k + 1) * coneH) / steps, 0], radius: r0, material: 'concrete', segments: 32, name: `${s.name} cone` });
        }
      }
      solids.push({ kind: 'cylinder', start: [x, s.rimElev - 0.75, 0], end: [x, s.rimElev + 0.02, 0], radius: 1.4, material: 'castIron', segments: 32, name: `${s.name} frame & cover` });
    } else {
      const w = s.sizeFt + 2 * wall;
      const h = s.rimElev - 0.5 - base;
      solids.push({ kind: 'box', center: [x, base + h / 2, 0], size: [w, h, w], material: 'concrete', name: `${s.name} catch basin` });
      solids.push({ kind: 'box', center: [x, s.rimElev - 0.25, 0], size: [2.5, 0.52, 2.0], material: 'castIron', name: `${s.name} grate` });
    }
    tags.push({ at: [x, s.rimElev + 2.2, 0], text: `${s.name} ${s.kind === 'manhole' ? 'MH' : 'CB'} STA ${staFmt(s.station)}`, kind: 'note' });
    tags.push({ at: [x, s.rimElev + 0.9, 0], text: `RIM ${fmtElev(s.rimElev)}`, kind: 'elev' });
    dims.push({ a: [x, s.rimElev, -s.sizeFt / 2 - 1], b: [x, low, -s.sizeFt / 2 - 1], offset: [0, 0, -3], label: `${round(s.rimElev - low, 2)}' DEEP` });
  });

  // Crossings
  for (const c of p.crossings) {
    const x = X(c.station);
    const r = (c.diameterIn * IN) / 2;
    solids.push({ kind: 'cylinder', start: [x, c.centerElev, -halfW], end: [x, c.centerElev, halfW], radius: r, material: APWA[c.utility], segments: 24, name: `${c.utility} crossing` });
    tags.push({ at: [x, c.centerElev + r + 0.8, -halfW + 3], text: `${c.diameterIn}" ${c.utility.toUpperCase()} ${fmtElev(c.centerElev)}`, kind: 'note' });
  }
  d.rows
    .filter((r) => r.key.startsWith('cr'))
    .forEach((r, i) => {
      const c = p.crossings[i];
      if (!c) return;
      tags.push({ at: [X(c.station) + 2, c.centerElev - 1.5, 2], text: `CLR ${r.value}"`, kind: 'note' });
    });

  const bounds = boundsOf(solids);
  const midX = xLast / 2;
  return {
    solids,
    dims,
    tags,
    bounds,
    datum: bottom,
    suggestedVE: 5,
    sectionAxis: 'z',
    eye: { position: [-25, p.structures[0]!.rimElev + 5.5, -18], target: [midX, minInv, 0] },
  };
}

function staFmt(sta: number): string {
  const h = Math.floor(sta / 100);
  const r = sta - h * 100;
  return `${h}+${r.toFixed(2).padStart(5, '0')}`;
}

/* ---------------------------------------------------------------- trench detail */

const trenchSchema = z.object({
  diameterIn: num('Pipe inside diameter', 'in', 4, 120, { group: 'Pipe', step: 1 }),
  material: choice('Pipe material', PIPE_MATERIALS, { group: 'Pipe' }),
  invertElev: num('Invert elevation', 'ft', -100, 15000, { group: 'Pipe', step: 0.01 }),
  groundElev: num('Finished grade elevation', 'ft', -100, 15000, { group: 'Pipe', step: 0.01 }),
  trenchWidthFt: num('Trench width', 'ft', 1.5, 20, { group: 'Trench', step: 0.25 }),
  beddingIn: num('Bedding depth below pipe', 'in', 0, 24, { group: 'Trench', step: 1 }),
  initialBackfillIn: num('Initial backfill above crown', 'in', 0, 36, { group: 'Trench', step: 1 }),
  haunchTo: choice('Haunching up to', ['springline', 'crown'] as const, { group: 'Trench' }),
  pavementIn: num('Pavement restoration thickness', 'in', 0, 18, { group: 'Trench', step: 0.5 }),
  useTrenchBox: flag('Trench box / shield', { group: 'Protection' }),
  trenchBoxHeightFt: num('Trench box height', 'ft', 4, 16, { group: 'Protection', step: 0.5 }),
  length: num('Model length', 'ft', 8, 80, { group: 'Display', step: 2 }),
});

type Trench = z.infer<typeof trenchSchema>;

export function deriveTrench(p: Trench): Derived {
  const warnings: string[] = [];
  const od = outsideDiameterIn(p.diameterIn, p.material) * IN;
  const wall = (od - p.diameterIn * IN) / 2;
  const bottom = p.invertElev - wall - p.beddingIn * IN;
  const depth = p.groundElev - bottom;
  const crown = p.invertElev - wall + od;
  const cover = p.groundElev - crown;
  const minWidth = od * 1.25 + 1; // common spec: 1.25 OD + 12"
  if (cover < 0) warnings.push('Pipe crown is above finished grade.');
  if (p.trenchWidthFt < od + 1) warnings.push(`Trench width ${p.trenchWidthFt}' leaves less than 6" each side of the pipe (OD ${round(od, 2)}').`);
  if (depth >= 5 && !p.useTrenchBox) warnings.push(`Trench is ${round(depth, 1)}' deep: OSHA 29 CFR 1926.652 requires a protective system at 5' or more (sloping, shoring, or trench box).`);
  if (p.useTrenchBox && p.trenchBoxHeightFt < depth - 2) warnings.push('Trench box top is more than 2 ft below grade; adjacent soil above the box must be sloped or the box stacked.');
  if (p.useTrenchBox && p.trenchBoxHeightFt > depth + 4) warnings.push('Trench box is much taller than the trench depth.');
  const values = { od: round(od, 3), trenchDepth: round(depth, 2), cover: round(cover, 2), bottomElev: round(bottom, 2), minWidth: round(minWidth, 2) };
  return {
    values,
    warnings,
    rows: [
      { key: 'od', label: 'Pipe outside diameter', value: fmtFtIn(od) },
      { key: 'trenchDepth', label: 'Trench depth', value: values.trenchDepth, unit: 'ft' },
      { key: 'cover', label: 'Cover over crown', value: values.cover, unit: 'ft' },
      { key: 'bottomElev', label: 'Trench bottom elev.', value: values.bottomElev, unit: 'ft' },
      { key: 'minWidth', label: 'Typical min. width (1.25·OD + 1\')', value: values.minWidth, unit: 'ft' },
    ],
  };
}

function buildTrench(p: Trench, d: Derived): SceneSpec {
  const solids: Solid[] = [];
  const tags: Tag[] = [];
  const dims: Dimension[] = [];
  const od = d.values.od!;
  const wall = (od - p.diameterIn * IN) / 2;
  const r = od / 2;
  const cy = p.invertElev - wall + r;
  const bot = d.values.bottomElev!;
  const hw = p.trenchWidthFt / 2;
  const L = p.length;
  const g = p.groundElev;
  const pav = p.pavementIn * IN;
  const side = 12;
  const datum = Math.floor(bot - 4);
  const half = L / 2;
  // Soil either side (cut-away block, back half only so the section reads)
  solids.push({ kind: 'extrude', profile: [[-hw - side, datum], [-hw, datum], [-hw, g - pav], [-hw - side, g - pav]], x0: 0, x1: L, material: 'earthExisting', name: 'Undisturbed soil' });
  solids.push({ kind: 'extrude', profile: [[hw, datum], [hw + side, datum], [hw + side, g - pav], [hw, g - pav]], x0: 0, x1: L, material: 'earthExisting', name: 'Undisturbed soil' });
  solids.push({ kind: 'extrude', profile: [[-hw - side, datum - 0.01], [hw + side, datum - 0.01], [hw + side, datum], [-hw - side, datum]], x0: 0, x1: L, material: 'earthExisting', name: 'Soil' });
  if (pav > 0) {
    solids.push({ kind: 'extrude', profile: [[-hw - side, g - pav], [-hw, g - pav], [-hw, g], [-hw - side, g]], x0: 0, x1: L, material: 'asphalt', name: 'Existing pavement' });
    solids.push({ kind: 'extrude', profile: [[hw, g - pav], [hw + side, g - pav], [hw + side, g], [hw, g]], x0: 0, x1: L, material: 'asphalt', name: 'Existing pavement' });
    solids.push({ kind: 'extrude', profile: [[-hw, g - pav], [hw, g - pav], [hw, g], [-hw, g]], x0: half, x1: L, material: 'binder', name: 'Pavement restoration' });
  }
  // Zones (only the back half of the trench is filled so the pipe shows in section)
  const bedTop = cy - r;
  const haunchTop = p.haunchTo === 'springline' ? cy : cy + r;
  const initTop = cy + r + p.initialBackfillIn * IN;
  const fillTop = g - pav;
  solids.push({ kind: 'extrude', profile: [[-hw, bot], [hw, bot], [hw, bedTop], [-hw, bedTop]], x0: 0, x1: L, material: 'stone', name: 'Bedding (crushed stone)' });
  solids.push({ kind: 'extrude', profile: [[-hw, bedTop], [hw, bedTop], [hw, haunchTop], [-hw, haunchTop]], x0: half, x1: L, material: 'stone', name: 'Haunching' });
  solids.push({ kind: 'extrude', profile: [[-hw, haunchTop], [hw, haunchTop], [hw, initTop], [-hw, initTop]], x0: half, x1: L, material: 'subbase', name: 'Initial backfill' });
  if (fillTop > initTop) solids.push({ kind: 'extrude', profile: [[-hw, initTop], [hw, initTop], [hw, fillTop], [-hw, fillTop]], x0: half + 2, x1: L, material: 'earthFill', name: 'Final backfill' });
  // Pipe
  solids.push({ kind: 'cylinder', start: [-1, cy, 0], end: [L + 1, cy, 0], radius: r, material: MAT[p.material], segments: 48, name: `${p.diameterIn}" ${p.material}` });
  solids.push({ kind: 'cylinder', start: [-1.01, cy, 0], end: [-1, cy, 0], radius: (p.diameterIn * IN) / 2, material: 'castIron', segments: 48, name: 'Pipe bore' });
  // Trench box
  if (p.useTrenchBox) {
    const t = 0.33;
    const boxL = Math.min(L - 4, 20);
    const xb = 2;
    for (const s of [-1, 1]) {
      solids.push({ kind: 'box', center: [xb + boxL / 2, bot + p.trenchBoxHeightFt / 2, s * (hw - t / 2 - 0.05)], size: [boxL, p.trenchBoxHeightFt, t], material: 'steel', name: 'Trench box side panel' });
    }
    for (const xs of [xb + 2, xb + boxL - 2]) {
      for (const yy of [bot + p.trenchBoxHeightFt * 0.45, bot + p.trenchBoxHeightFt * 0.85]) {
        if (yy < cy + r + 0.5) continue;
        solids.push({ kind: 'cylinder', start: [xs, yy, -hw + t], end: [xs, yy, hw - t], radius: 0.25, material: 'orange', name: 'Trench box spreader' });
      }
    }
    tags.push({ at: [xb, bot + p.trenchBoxHeightFt + 0.8, -hw], text: `TRENCH BOX ${p.trenchBoxHeightFt}' H`, kind: 'note' });
  }
  // Dims on the x = 0 face
  dims.push({ a: [0, g, -hw], b: [0, g, hw], offset: [0, 2.5, 0], label: `${round(p.trenchWidthFt, 2)}' TRENCH WIDTH` });
  dims.push({ a: [0, g, hw + side - 1], b: [0, bot, hw + side - 1], offset: [0, 0, 2.5], label: `${d.values.trenchDepth}' DEPTH` });
  dims.push({ a: [0, cy + r, hw + 1], b: [0, g, hw + 1], offset: [0, 0, 1.5], label: `${d.values.cover}' COVER` });
  if (p.beddingIn > 0) dims.push({ a: [0, bot, -hw - 0.5], b: [0, bedTop, -hw - 0.5], offset: [0, 0, -2], label: `${p.beddingIn}" BEDDING` });
  if (p.initialBackfillIn > 0) dims.push({ a: [0, cy + r, -hw - 0.5], b: [0, initTop, -hw - 0.5], offset: [0, 0, -2], label: `${p.initialBackfillIn}" INITIAL` });
  tags.push({ at: [0, p.invertElev - 0.3, 0], text: `INV ${fmtElev(p.invertElev)}`, kind: 'elev' });
  tags.push({ at: [0, g + 0.8, -hw - 4], text: `FG ${fmtElev(g)}`, kind: 'elev' });
  tags.push({ at: [0, bot - 0.6, 0], text: `TRENCH BOT ${fmtElev(bot)}`, kind: 'elev' });
  tags.push({ at: [L * 0.75, (haunchTop + bedTop) / 2, hw - 0.6], text: p.haunchTo === 'springline' ? 'HAUNCH TO SPRINGLINE' : 'HAUNCH TO CROWN', kind: 'note' });
  return {
    solids,
    dims,
    tags,
    bounds: boundsOf(solids),
    datum,
    sectionAxis: 'x',
    eye: { position: [-12, g + 5.5, hw + 8], target: [L / 2, cy, 0] },
  };
}

/* ---------------------------------------------------------------- module */

const gravity = defineSubtype({
  id: 'gravity-run',
  label: 'Gravity storm / sanitary run',
  schema: gravitySchema,
  derive: deriveGravity,
  build: (p, d) => buildGravity(p, d as ReturnType<typeof deriveGravity>),
});

const trench = defineSubtype({
  id: 'trench-detail',
  label: 'Pipe trench & bedding detail',
  schema: trenchSchema,
  derive: deriveTrench,
  build: buildTrench,
});

export const utilitiesModule: DisciplineModule = {
  id: 'utilities',
  label: 'Utilities',
  description: 'Underground utilities & drainage: pipe runs, inverts, slopes, structures, trench sections, crossings.',
  types: [gravity, trench],
  extractionHints:
    'Profiles list structures by station (convert "1+25.50" to 125.5) with rim and invert elevations ("INV IN", "INV OUT"). ' +
    'Pipe i connects structure i to i+1, upstream first; invUp = INV OUT of the upstream structure, invDown = INV IN of the downstream one. ' +
    'Pipe sizes in inches. Use type "trench-detail" for a typical trench / bedding detail with a single pipe.',
  presets: [
    {
      id: 'storm-run',
      label: 'Storm sewer: CB → MH → MH (15"–24" RCP) with gas & water crossings',
      type: 'gravity-run',
      params: {
        system: 'storm',
        structures: [
          { name: 'CB-1', kind: 'catch-basin', station: 1000, rimElev: 108.6, sizeFt: 3, sumpFt: 2 },
          { name: 'MH-2', kind: 'manhole', station: 1150, rimElev: 107.9, sizeFt: 4, sumpFt: 0 },
          { name: 'MH-3', kind: 'manhole', station: 1360, rimElev: 106.2, sizeFt: 5, sumpFt: 0 },
        ],
        pipes: [
          { diameterIn: 15, material: 'RCP', invUp: 103.6, invDown: 102.1 },
          { diameterIn: 24, material: 'RCP', invUp: 101.85, invDown: 99.75 },
        ],
        crossings: [
          { utility: 'gas', station: 1080, diameterIn: 6, centerElev: 105.6 },
          { utility: 'water', station: 1255, diameterIn: 9, centerElev: 98.2 },
        ],
        minSlopePct: 0.5,
        minCoverFt: 2,
        minClearanceIn: 12,
        trenchWidthFt: 0,
        showTrench: true,
      },
    },
    {
      id: 'sanitary-run',
      label: 'Sanitary sewer: 8" PVC at 0.40%, three manholes',
      type: 'gravity-run',
      params: {
        system: 'sanitary',
        structures: [
          { name: 'SMH-10', kind: 'manhole', station: 500, rimElev: 245.2, sizeFt: 4, sumpFt: 0 },
          { name: 'SMH-11', kind: 'manhole', station: 800, rimElev: 244.1, sizeFt: 4, sumpFt: 0 },
          { name: 'SMH-12', kind: 'manhole', station: 1100, rimElev: 243.6, sizeFt: 4, sumpFt: 0 },
        ],
        pipes: [
          { diameterIn: 8, material: 'PVC', invUp: 236.5, invDown: 235.3 },
          { diameterIn: 8, material: 'PVC', invUp: 235.2, invDown: 234.0 },
        ],
        crossings: [{ utility: 'water', station: 650, diameterIn: 8, centerElev: 239.5 }],
        minSlopePct: 0.4,
        minCoverFt: 4,
        minClearanceIn: 18,
        trenchWidthFt: 0,
        showTrench: true,
      },
    },
    {
      id: 'trench-36rcp',
      label: 'Trench detail: 36" RCP, 11\' deep with trench box',
      type: 'trench-detail',
      params: {
        diameterIn: 36,
        material: 'RCP',
        invertElev: 92.4,
        groundElev: 103.2,
        trenchWidthFt: 6.5,
        beddingIn: 6,
        initialBackfillIn: 12,
        haunchTo: 'springline',
        pavementIn: 8,
        useTrenchBox: true,
        trenchBoxHeightFt: 10,
        length: 30,
      },
    },
    {
      id: 'trench-8pvc',
      label: 'Trench detail: 8" PVC water service, 4.5\' deep',
      type: 'trench-detail',
      params: {
        diameterIn: 8,
        material: 'PVC',
        invertElev: 145.0,
        groundElev: 149.25,
        trenchWidthFt: 2.5,
        beddingIn: 4,
        initialBackfillIn: 12,
        haunchTo: 'crown',
        pavementIn: 0,
        useTrenchBox: false,
        trenchBoxHeightFt: 8,
        length: 20,
      },
    },
  ],
};
