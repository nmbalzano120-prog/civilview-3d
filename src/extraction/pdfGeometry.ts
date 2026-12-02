/**
 * Pure math for PDF crops: no pdf.js, no DOM, so it runs under Vitest in node.
 *
 * Coordinate conventions:
 * - A `NormRect` is a crop on the page as displayed (rotation applied, origin top-left),
 *   in fractions of the page's width and height (0..1). The UI works in these units,
 *   so the crop survives any display zoom.
 * - Page sizes are in PDF points of the displayed (rotated) page at scale 1. 72 pt = 1 in.
 * - A pdf.js viewport transform maps PDF user space to viewport pixels.
 */

export const POINTS_PER_INCH = 72;

export interface NormRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PixelRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PageSize {
  width: number;
  height: number;
}

export const WHOLE_PAGE: NormRect = { x: 0, y: 0, w: 1, h: 1 };

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Turns two drag points (any order, possibly outside the page) into a clamped crop. Null when it is too small to be a deliberate drag. */
export function rectFromDrag(a: { x: number; y: number }, b: { x: number; y: number }, minSize = 0.01): NormRect | null {
  const x0 = clamp01(Math.min(a.x, b.x));
  const x1 = clamp01(Math.max(a.x, b.x));
  const y0 = clamp01(Math.min(a.y, b.y));
  const y1 = clamp01(Math.max(a.y, b.y));
  if (x1 - x0 < minSize || y1 - y0 < minSize) return null;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Crop size in PDF points. */
export function cropSizePt(page: PageSize, rect: NormRect): PageSize {
  return { width: page.width * rect.w, height: page.height * rect.h };
}

export interface RenderPlan {
  /** pdf.js viewport scale (pixels per PDF point). */
  scale: number;
  /** Resolution the crop is actually rendered at. */
  dpi: number;
  /** True when maxPx forced the DPI below the target. */
  limited: boolean;
}

/**
 * Picks the render scale for a crop: the target DPI, unless that would make the crop's long side
 * exceed maxPx (the sample image limit) or its area exceed maxArea (canvas memory), in which case it shrinks to fit.
 */
export function chooseRenderScale(crop: PageSize, targetDpi: number, maxPx: number, maxArea = 16_000_000): RenderPlan {
  const wanted = targetDpi / POINTS_PER_INCH;
  const long = Math.max(crop.width, crop.height);
  // cropToPixels rounds each edge outward, which can add up to 2 px; keep that inside maxPx.
  const byLong = long > 0 ? Math.max(1, maxPx - 2) / long : wanted;
  const area = crop.width * crop.height;
  const byArea = area > 0 ? Math.sqrt(maxArea / area) : wanted;
  const scale = Math.min(wanted, byLong, byArea);
  return { scale, dpi: scale * POINTS_PER_INCH, limited: scale < wanted - 1e-9 };
}

/** The crop in pixels of a page rendered at `scale`, rounded outward to whole pixels, at least 1×1. */
export function cropToPixels(page: PageSize, rect: NormRect, scale: number): PixelRect {
  const W = page.width * scale;
  const H = page.height * scale;
  const x = Math.floor(rect.x * W);
  const y = Math.floor(rect.y * H);
  const x1 = Math.min(Math.ceil((rect.x + rect.w) * W), Math.ceil(W));
  const y1 = Math.min(Math.ceil((rect.y + rect.h) * H), Math.ceil(H));
  return { x, y, w: Math.max(1, x1 - x), h: Math.max(1, y1 - y) };
}

/* ---------------------------------------------------------------- text layer */

/** The fields of a pdf.js TextItem this module uses. */
export interface TextItemLike {
  str: string;
  /** [a, b, c, d, e, f] text matrix in PDF user space; (e, f) is the baseline origin. */
  transform: number[];
  /** Advance width in PDF user space. */
  width: number;
  /** Font height in PDF user space. */
  height: number;
}

export type Matrix = [number, number, number, number, number, number];

function apply(m: Matrix, x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

interface Placed {
  str: string;
  cx: number;
  cy: number;
  size: number;
}

/** Centre of a text item in viewport pixels (handles rotated text, such as vertical dimension strings). */
function place(item: TextItemLike, vt: Matrix): Placed | null {
  const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0] = item.transform;
  const along = Math.hypot(a, b);
  const up = Math.hypot(c, d);
  if (!along) return null;
  const ux = a / along;
  const uy = b / along;
  // Text "up" direction; fall back to the left-hand normal of the baseline.
  const vx = up ? c / up : -uy;
  const vy = up ? d / up : ux;
  const h = item.height || up;
  const px = e + ux * (item.width / 2) + vx * (h / 2);
  const py = f + uy * (item.width / 2) + vy * (h / 2);
  const [cx, cy] = apply(vt, px, py);
  const scale = Math.hypot(vt[0], vt[1]);
  return { str: item.str, cx, cy, size: Math.max(h * scale, 1) };
}

/**
 * The text inside a crop, in reading order: items whose centre falls in the rectangle,
 * grouped into lines top-to-bottom, each line left-to-right. Whitespace-only items are dropped.
 */
export function selectTextInRegion(items: readonly TextItemLike[], viewportTransform: readonly number[], viewport: PageSize, rect: NormRect): string {
  const vt = viewportTransform.slice(0, 6) as Matrix;
  const x0 = rect.x * viewport.width;
  const y0 = rect.y * viewport.height;
  const x1 = x0 + rect.w * viewport.width;
  const y1 = y0 + rect.h * viewport.height;
  const inside = items
    .filter((i) => i.str.trim())
    .map((i) => place(i, vt))
    .filter((p): p is Placed => !!p && p.cx >= x0 && p.cx <= x1 && p.cy >= y0 && p.cy <= y1)
    .sort((p, q) => p.cy - q.cy || p.cx - q.cx);

  const lines: Placed[][] = [];
  for (const p of inside) {
    const line = lines[lines.length - 1];
    const ref = line?.[0];
    if (line && ref && Math.abs(p.cy - ref.cy) <= Math.min(p.size, ref.size) * 0.5) line.push(p);
    else lines.push([p]);
  }
  return lines
    .map((l) =>
      l
        .sort((p, q) => p.cx - q.cx)
        .map((p) => p.str.trim())
        .join(' '),
    )
    .join('\n');
}

/* ---------------------------------------------------------------- blank check */

/**
 * True when an RGBA buffer has no visible content: every pixel is within `tolerance` of the first one
 * (a white, black or single-colour render). Scans every pixel, so a single thin line counts as content.
 */
export function isBlankPixels(data: ArrayLike<number>, tolerance = 8): boolean {
  const r = data[0] ?? 0;
  const g = data[1] ?? 0;
  const b = data[2] ?? 0;
  for (let i = 0; i + 3 < data.length; i += 4) {
    if (Math.abs(data[i]! - r) > tolerance || Math.abs(data[i + 1]! - g) > tolerance || Math.abs(data[i + 2]! - b) > tolerance) return false;
  }
  return true;
}
