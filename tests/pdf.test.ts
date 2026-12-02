import { describe, it, expect } from 'vitest';
import { chooseRenderScale, cropSizePt, cropToPixels, isBlankPixels, rectFromDrag, selectTextInRegion, WHOLE_PAGE, type TextItemLike } from '../src/extraction/pdfGeometry';

const LETTER = { width: 612, height: 792 };
const SHEET_36x24 = { width: 36 * 72, height: 24 * 72 };

describe('chooseRenderScale', () => {
  it('renders a 4" × 3" detail at the full 200 dpi target', () => {
    const plan = chooseRenderScale({ width: 288, height: 216 }, 200, 2400);
    expect(plan.dpi).toBeCloseTo(200);
    expect(plan.limited).toBe(false);
    expect(288 * plan.scale).toBeCloseTo(800);
  });

  it('caps a whole 36" × 24" sheet at the 2400 px image limit (about 67 dpi)', () => {
    const plan = chooseRenderScale(SHEET_36x24, 200, 2400);
    expect(SHEET_36x24.width * plan.scale).toBeCloseTo(2398);
    expect(plan.dpi).toBeCloseTo(66.6, 1);
    expect(plan.limited).toBe(true);
  });

  it('a 10" crop of that sheet keeps the full 200 dpi', () => {
    const plan = chooseRenderScale(cropSizePt(SHEET_36x24, { x: 0.5, y: 0.25, w: 10 / 36, h: 0.25 }), 200, 2400);
    expect(plan.dpi).toBeCloseTo(200);
    expect(plan.limited).toBe(false);
  });

  it('the rounded pixel crop never exceeds the limit, wherever the crop sits', () => {
    for (const x of [0, 0.0613, 0.1234567, 0.333]) {
      const rect = { x, y: 0.2917, w: 0.4528, h: 0.1667 };
      const plan = chooseRenderScale(cropSizePt(SHEET_36x24, rect), 200, 2400);
      const px = cropToPixels(SHEET_36x24, rect, plan.scale);
      expect(Math.max(px.w, px.h)).toBeLessThanOrEqual(2400);
    }
  });

  it('also respects the canvas area limit', () => {
    const plan = chooseRenderScale({ width: 1000, height: 1000 }, 200, 100_000, 1_000_000);
    expect(plan.scale).toBeCloseTo(1);
    expect(plan.dpi).toBeCloseTo(72);
    expect(plan.limited).toBe(true);
  });
});

describe('crop rectangles', () => {
  it('converts a normalized crop to whole pixels at a render scale', () => {
    expect(cropToPixels(LETTER, { x: 0.5, y: 0.25, w: 0.25, h: 0.5 }, 2)).toEqual({ x: 612, y: 396, w: 306, h: 792 });
  });

  it('rounds outward and never exceeds the page', () => {
    const px = cropToPixels(LETTER, WHOLE_PAGE, 1.5);
    expect(px).toEqual({ x: 0, y: 0, w: 918, h: 1188 });
    const edge = cropToPixels(LETTER, { x: 0.999, y: 0.999, w: 0.001, h: 0.001 }, 1);
    expect(edge.x + edge.w).toBeLessThanOrEqual(612);
    expect(edge.w).toBeGreaterThanOrEqual(1);
  });

  it('crop size in points scales with the page', () => {
    expect(cropSizePt(LETTER, { x: 0, y: 0, w: 0.5, h: 0.25 })).toEqual({ width: 306, height: 198 });
  });

  it('builds a crop from a drag in any direction, clamped to the page', () => {
    expect(rectFromDrag({ x: 0.8, y: 0.9 }, { x: 0.2, y: -0.5 })).toEqual({ x: 0.2, y: 0, w: expect.closeTo(0.6), h: 0.9 });
    expect(rectFromDrag({ x: 0.5, y: 0.5 }, { x: 0.502, y: 0.7 })).toBeNull();
  });
});

describe('selectTextInRegion', () => {
  // A letter page at scale 1: PDF y-up → viewport y-down.
  const vt = [1, 0, 0, -1, 0, 792];
  const item = (str: string, x: number, y: number, width: number, size = 10): TextItemLike => ({ str, transform: [size, 0, 0, size, x, y], width, height: size });
  const items: TextItemLike[] = [
    item('2.0%', 150, 650, 20),
    item('LANE', 200, 702, 24),
    item("12'-0\"", 100, 700, 30),
    // Vertical dimension text, rotated 90° (reads bottom-to-top).
    { str: '6"', transform: [0, 10, -10, 0, 300, 600], width: 10, height: 10 },
    item(' ', 120, 700, 3),
    item('TITLE BLOCK', 500, 60, 60),
  ];

  it('keeps items inside the crop, top-to-bottom then left-to-right, one line per row', () => {
    const text = selectTextInRegion(items, vt, LETTER, { x: 0.1, y: 0, w: 0.5, h: 0.3 });
    expect(text).toBe("12'-0\" LANE\n2.0%\n6\"");
  });

  it('excludes items whose centre is outside the crop', () => {
    const text = selectTextInRegion(items, vt, LETTER, { x: 0.75, y: 0.85, w: 0.25, h: 0.15 });
    expect(text).toBe('TITLE BLOCK');
  });

  it('is independent of the viewport scale', () => {
    const vt2 = [2, 0, 0, -2, 0, 1584];
    const text = selectTextInRegion(items, vt2, { width: 1224, height: 1584 }, { x: 0.1, y: 0, w: 0.5, h: 0.3 });
    expect(text).toBe("12'-0\" LANE\n2.0%\n6\"");
  });

  it('returns an empty string for a scanned page with no text layer', () => {
    expect(selectTextInRegion([], vt, LETTER, WHOLE_PAGE)).toBe('');
  });
});

describe('isBlankPixels', () => {
  const white = (n: number) => new Uint8ClampedArray(n * 4).fill(255);

  it('treats an all-white render as blank', () => {
    expect(isBlankPixels(white(10_000))).toBe(true);
  });

  it('sees a single dark pixel of linework', () => {
    const d = white(10_000);
    d.set([0, 0, 0, 255], 7_777 * 4);
    expect(isBlankPixels(d)).toBe(false);
  });

  it('ignores near-white anti-aliasing noise', () => {
    const d = white(100);
    d.set([250, 252, 251, 255], 40);
    expect(isBlankPixels(d)).toBe(true);
  });
});
