import { describe, it, expect } from 'vitest';
import { MODULES, getSubtype, evaluate } from '../src/modules';
import { roadwayModule, daylight } from '../src/modules/roadway';
import { mptModule, mutcdTaperLength, mutcdBufferLength } from '../src/modules/mpt';
import { utilitiesModule, pipeSlopePct } from '../src/modules/utilities';
import { structuresModule } from '../src/modules/structures';
import type { DisciplineModule, Params } from '../src/core/types';

function derive(mod: DisciplineModule, type: string, params: Params) {
  const sub = getSubtype(mod, type);
  return sub.derive(sub.schema.parse(params) as Params);
}

function preset(mod: DisciplineModule, id: string): Params {
  const p = mod.presets.find((x) => x.id === id);
  if (!p) throw new Error(`no preset ${id}`);
  return structuredClone(p.params);
}

describe('every preset', () => {
  for (const mod of MODULES) {
    for (const p of mod.presets) {
      it(`${mod.id} / ${p.id} validates, builds, and has no warnings`, () => {
        const sub = getSubtype(mod, p.type);
        expect(sub.id).toBe(p.type);
        const r = evaluate(sub, p.params);
        if (!r.ok) throw new Error(JSON.stringify(r.issues));
        expect(r.derived.warnings).toEqual([]);
        expect(r.scene.solids.length).toBeGreaterThan(0);
        for (const v of [...r.scene.bounds.min, ...r.scene.bounds.max]) expect(Number.isFinite(v)).toBe(true);
      });
    }
  }
  it('every subtype has at least one preset', () => {
    for (const mod of MODULES) for (const t of mod.types) expect(mod.presets.some((p) => p.type === t.id)).toBe(true);
  });
});

describe('roadway math', () => {
  const slopes = { fillSlopeH: 2, cutForeslopeH: 4, ditchDepth: 2, ditchWidth: 4, cutBackslopeH: 2 };

  it('2:1 fill on flat ground with 6 ft fill height daylights 12 ft beyond the hinge', () => {
    const r = daylight(1, [20, 106], () => 100, 0, slopes);
    expect(r.condition).toBe('fill');
    expect(r.hingeToDaylight).toBeCloseTo(12, 6);
    expect(r.daylight).toEqual([32, 100]);
  });

  it('fill on ground falling away runs farther (side-hill)', () => {
    const r = daylight(1, [20, 106], (z) => 100 - 0.1 * (z - 20), -0.1, slopes);
    // 6 = dz (0.5 - 0.1) -> dz = 15
    expect(r.hingeToDaylight).toBeCloseTo(15, 6);
  });

  it('cut with ditch: foreslope, flat bottom, then backslope to daylight', () => {
    const r = daylight(-1, [-20, 100], () => 104, 0, slopes);
    expect(r.condition).toBe('cut');
    // ditch bottom at 98: z = -20 - 8 - 4 = -32 ; backslope rises 6 ft at 2:1 = 12 ft
    expect(r.daylight[0]).toBeCloseTo(-44, 6);
    expect(r.daylight[1]).toBeCloseTo(104, 6);
  });

  it('pavement depth and daylight offsets for the rural 2-lane preset', () => {
    const d = derive(roadwayModule, 'crowned', preset(roadwayModule, 'rural-2lane'));
    expect(d.values.pavementDepthIn).toBe(22);
    expect(d.values.travelwayWidth).toBe(24);
    // hinge: 12 @ 2% + 8 @ 4% + 2 @ 6% = 0.24 + 0.32 + 0.12 = 0.68 below PGL
    expect(d.values.rightHingeElev).toBeCloseTo(412.5 - 0.68, 6);
  });

  it('warns on flat cross-slope', () => {
    const p = preset(roadwayModule, 'rural-2lane');
    p.laneSlopePct = 1;
    expect(derive(roadwayModule, 'crowned', p).warnings.join(' ')).toMatch(/below the 1.5%/);
  });
});

describe('MPT math (MUTCD)', () => {
  it('55 mph, 12 ft shift -> 660 ft merging taper (L = WS)', () => {
    expect(mutcdTaperLength(55, 12)).toBe(660);
  });
  it('35 mph, 12 ft shift -> 245 ft (L = WS²/60)', () => {
    expect(mutcdTaperLength(35, 12)).toBe(245);
  });
  it('buffer follows Table 6C-2', () => {
    expect(mutcdBufferLength(55)).toBe(495);
    expect(mutcdBufferLength(35)).toBe(250);
  });

  it('derive uses MUTCD by default and spaces devices at S / 2S', () => {
    const d = derive(mptModule, 'lane-closure', preset(mptModule, 'expressway-55'));
    expect(d.values.taperLength).toBe(660);
    expect(d.values.bufferLength).toBe(495);
    expect(d.values.spacingTaper).toBe(55);
    expect(d.values.spacingTangent).toBe(110);
    expect(d.values.signA).toBe(1000);
  });

  it('20:1 override gives 240 ft for 12 ft and warns at 55 mph', () => {
    const p = preset(mptModule, 'expressway-55');
    p.taperRatioOverride = 20;
    const d = derive(mptModule, 'lane-closure', p);
    expect(d.values.taperLength).toBe(240);
    expect(d.warnings.join(' ')).toMatch(/shorter than the MUTCD minimum 660/);
  });

  it('shoulder taper is L/3', () => {
    const d = derive(mptModule, 'shoulder-closure', preset(mptModule, 'rural-shoulder'));
    // 50 mph, 8 ft shoulder: L = 400, L/3 = 133.3
    expect(d.values.taperLength).toBeCloseTo(133.3, 1);
  });

  it('warns when device spacing exceeds MUTCD maximum', () => {
    const p = preset(mptModule, 'arterial-35');
    p.spacingTangentOverride = 100;
    expect(derive(mptModule, 'lane-closure', p).warnings.join(' ')).toMatch(/exceeds the MUTCD maximum of 70/);
  });
});

describe('utilities math', () => {
  it('2.00 ft drop over 200 ft = 1.00%', () => {
    expect(pipeSlopePct(102, 100, 200)).toBeCloseTo(1, 10);
  });

  it('uphill invert produces a warning', () => {
    const p = preset(utilitiesModule, 'storm-run');
    (p.pipes as { invUp: number; invDown: number }[])[0]!.invDown = 104.0;
    expect(derive(utilitiesModule, 'gravity-run', p).warnings.join(' ')).toMatch(/uphill/);
  });

  it('reports slope and length per pipe', () => {
    const d = derive(utilitiesModule, 'gravity-run', preset(utilitiesModule, 'storm-run'));
    expect(d.values.length0).toBe(150);
    expect(d.values.slopePct0).toBeCloseTo(1.0, 6);
    expect(d.values.slopePct1).toBeCloseTo(1.0, 6);
  });

  it('flags a crossing conflict', () => {
    const p = preset(utilitiesModule, 'storm-run');
    (p.crossings as { centerElev: number }[])[0]!.centerElev = 103.6;
    expect(derive(utilitiesModule, 'gravity-run', p).warnings.join(' ')).toMatch(/CONFLICT/);
  });

  it('requires a protective system for trenches 5 ft or deeper (OSHA)', () => {
    const p = preset(utilitiesModule, 'trench-36rcp');
    p.useTrenchBox = false;
    expect(derive(utilitiesModule, 'trench-detail', p).warnings.join(' ')).toMatch(/OSHA/);
  });
});

describe('structures math', () => {
  it('wall footing width, B/H and batter', () => {
    const d = derive(structuresModule, 'cantilever-wall', preset(structuresModule, 'wall-14'));
    expect(d.values.footingWidth).toBeCloseTo(11.5, 6);
    expect(d.values.totalHeight).toBe(16);
    expect(d.values.frontBatterRun).toBeCloseTo(14 * 0.25 / 12, 3);
    expect(d.values.bottomOfFooting).toBe(104);
  });

  it('stem bottom thinner than top + batter warns', () => {
    const p = preset(structuresModule, 'wall-14');
    p.stemBottomIn = 12;
    expect(derive(structuresModule, 'cantilever-wall', p).warnings.join(' ')).toMatch(/back face would lean forward/);
  });

  it('box culvert out-to-out and outlet invert', () => {
    const d = derive(structuresModule, 'box-culvert', preset(structuresModule, 'box-2x8x5'));
    // 2*8 + 2*10/12 + 9/12 = 18.4167
    expect(d.values.outsideWidth).toBeCloseTo(18.417, 3);
    expect(d.values.invertOut).toBeCloseTo(87.5 - 0.0075 * 64, 6);
  });

  it('abutment vertical clearance check', () => {
    const p = preset(structuresModule, 'abut-overpass');
    const d = derive(structuresModule, 'abutment', p);
    expect(d.values.vertClearance).toBeCloseTo(125.25 - 108.5, 6);
    p.lowerGradeElev = 110;
    expect(derive(structuresModule, 'abutment', p).warnings.join(' ')).toMatch(/Vertical clearance/);
  });
});
