import { describe, it, expect } from 'vitest';
import { legendPhases } from '../src/core/phase';
import { drawPhaseLegend } from '../src/ui/titleBlock';
import type { SceneSpec, Solid } from '../src/core/types';

const box = (phase?: Solid['phase'], layer?: 'rebar'): Solid => ({ kind: 'box', center: [0, 0, 0], size: [1, 1, 1], material: 'concrete', phase, layer }) as Solid;
const scene = (solids: Solid[]): SceneSpec => ({ solids, tags: [], dims: [], lines: [], bounds: { min: [0, 0, 0], max: [1, 1, 1] } }) as unknown as SceneSpec;

describe('phase legend (build Q21)', () => {
  it('lists the phases present, in a fixed order', () => {
    expect(legendPhases(scene([box('new'), box('existing'), box('remove')]), 'both')).toEqual(['existing', 'remove', 'new']);
  });

  it('follows the stage shown: Before has no new work, After has nothing removed', () => {
    const s = scene([box('existing'), box('remove'), box('new'), box('temporary')]);
    expect(legendPhases(s, 'before')).toEqual(['existing', 'remove']);
    expect(legendPhases(s, 'after')).toEqual(['existing', 'new', 'temporary']);
  });

  it('is empty for a subtype model with no phases, so nothing is drawn', () => {
    expect(legendPhases(scene([box(), box()]), 'both')).toEqual([]);
  });
});

/** A 2D context that records what is written. */
function recorder() {
  const text: string[] = [];
  const rects: number[][] = [];
  const ctx = new Proxy({} as Record<string, unknown>, {
    get(t, k) {
      if (k === 'fillText') return (s: string) => text.push(s);
      if (k === 'fillRect') return (...a: number[]) => rects.push(a);
      if (k === 'measureText') return (s: string) => ({ width: s.length * 8 });
      return k in t ? t[k as string] : () => {};
    },
    set(t, k, v) {
      t[k as string] = v;
      return true;
    },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, text, rects };
}

describe('drawing the legend on the export', () => {
  it('writes a title and one row per phase', () => {
    const r = recorder();
    drawPhaseLegend(r.ctx, 1920, 1080, 'bottom-right', ['existing', 'remove', 'new']);
    expect(r.text).toEqual(['PHASES', 'Existing to remain', 'Existing to remove', 'New']);
  });

  it('sits in the corner opposite the title block', () => {
    const r = recorder();
    drawPhaseLegend(r.ctx, 1920, 1080, 'bottom-right', ['new']);
    expect(r.rects[0]![0]!).toBeLessThan(960);
    const l = recorder();
    drawPhaseLegend(l.ctx, 1920, 1080, 'top-left', ['new']);
    expect(l.rects[0]![0]!).toBeGreaterThan(960);
  });

  it('draws nothing when there are no phases', () => {
    const r = recorder();
    drawPhaseLegend(r.ctx, 1920, 1080, 'bottom-right', []);
    expect(r.text).toEqual([]);
  });
});
