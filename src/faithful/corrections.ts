import type { Phase, Vec2 } from '../core/types';
import { fmtFtIn } from '../core/geom';
import type { FaithfulModel, View, Vertex } from './ir';
import { TOL } from './path';

/**
 * Corrections (build Q4, Q16): edit a value, relabel, change a phase, delete. Each returns a new model.
 * Freeform 3D editing is out of scope.
 */

const round6 = (x: number) => Math.round(x * 1e6) / 1e6;

/** Feet from text as written on drawings: 1'-4", 4'-1 1/2", 9", 2', 1' 6", or plain decimal feet. */
export function parseFtIn(text: string): number | null {
  const t = text.trim();
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t);
  const m = t.match(/^(?:(\d+(?:\.\d+)?)\s*')?\s*-?\s*(?:(\d+(?:\.\d+)?)(?:\s+(\d+)\/(\d+))?\s*")?$/);
  if (!m || (m[1] === undefined && m[2] === undefined)) return null;
  const ft = m[1] ? Number(m[1]) : 0;
  const inch = (m[2] ? Number(m[2]) : 0) + (m[3] && m[4] && Number(m[4]) ? Number(m[3]) / Number(m[4]) : 0);
  return ft + inch / 12;
}

function inView(model: FaithfulModel, viewId: string, edit: (v: View) => void): FaithfulModel {
  const next = structuredClone(model);
  const v = next.views.find((x) => x.id === viewId);
  if (v) edit(v);
  return next;
}

function eachPoint(v: View, f: (p: Vec2) => void, line: (axis: 0 | 1, get: () => number | undefined, set: (x: number) => void) => void) {
  const verts = (path: Vertex[]) => path.forEach((x) => (f(x.at), x.arcMid && f(x.arcMid)));
  for (const e of v.elements) {
    if (e.outline) verts(e.outline);
    if (e.band) verts(e.band.path);
  }
  for (const a of v.annotations) verts(a.path);
  for (const d of v.dimensions) {
    d.points.forEach(f);
    if (d.axis === 'u' || d.axis === 'v') {
      // a u-chain's line is a v coordinate, a v-chain's a u coordinate
      line(d.axis === 'u' ? 1 : 0, () => d.line, (x) => (d.line = x));
    }
  }
  for (const fl of v.flags) if (fl.at) f(fl.at);
  for (const b of v.bars) b.points.forEach(f);
  for (const l of v.levels) f(l.at);
}

/**
 * Set one segment of a dimension string. Along u or v the drawing is stretched: everything at or beyond
 * the segment's far witness point moves by the change, so the geometry follows the corrected value.
 * Aligned and radius values change only the number; the checks then show any disagreement.
 */
export function setDimensionValue(model: FaithfulModel, viewId: string, dimId: string, segment: number, value: number, label?: string): FaithfulModel {
  return inView(model, viewId, (v) => {
    const d = v.dimensions.find((x) => x.id === dimId);
    if (!d || segment < 0 || segment >= d.values.length) return;
    if (d.axis === 'u' || d.axis === 'v') {
      const k = d.axis === 'u' ? 0 : 1;
      const p = d.points[segment]!;
      const q = d.points[segment + 1]!;
      const sign = Math.sign(q[k] - p[k]) || 1;
      const delta = sign * (value - Math.abs(q[k] - p[k]));
      const edge = q[k];
      const beyond = (c: number) => (c - edge) * sign >= -TOL;
      eachPoint(
        v,
        (pt) => {
          if (beyond(pt[k])) pt[k] = round6(pt[k] + delta);
        },
        (axis, get, set) => {
          const x = get();
          if (axis === k && x !== undefined && beyond(x)) set(round6(x + delta));
        },
      );
    }
    d.values[segment] = value;
    d.labels[segment] = label ?? fmtFtIn(value);
    d.conf = 'labeled';
  });
}

/** Rename an element, or relabel a line or a flag. */
export function rename(model: FaithfulModel, viewId: string, id: string, text: string): FaithfulModel {
  return inView(model, viewId, (v) => {
    const e = v.elements.find((x) => x.id === id);
    if (e) e.name = text;
    const a = v.annotations.find((x) => x.id === id);
    if (a) a.label = text;
    const f = v.flags.find((x) => x.id === id);
    if (f) f.text = text;
    const b = v.bars.find((x) => x.id === id);
    if (b) b.label = text;
    const l = v.levels.find((x) => x.id === id);
    if (l) l.label = text;
  });
}

export function setPhase(model: FaithfulModel, viewId: string, id: string, phase: Phase): FaithfulModel {
  return inView(model, viewId, (v) => {
    const e = v.elements.find((x) => x.id === id);
    if (e) e.phase = phase;
    const a = v.annotations.find((x) => x.id === id);
    if (a) a.phase = phase;
    const b = v.bars.find((x) => x.id === id);
    if (b) b.phase = phase;
  });
}

/** Delete an element, line, dimension string or flag. Its callouts stay on the checklist, unlinked and flagged. */
export function remove(model: FaithfulModel, viewId: string, id: string): FaithfulModel {
  const next = inView(model, viewId, (v) => {
    v.elements = v.elements.filter((x) => x.id !== id);
    v.annotations = v.annotations.filter((x) => x.id !== id);
    v.dimensions = v.dimensions.filter((x) => x.id !== id);
    v.flags = v.flags.filter((x) => x.id !== id);
    v.bars = v.bars.filter((x) => x.id !== id);
    v.levels = v.levels.filter((x) => x.id !== id);
  });
  for (const v of next.views)
    for (const c of v.callouts) {
      if (!c.ids.includes(id)) continue;
      c.ids = c.ids.filter((x) => x !== id);
      if (!c.ids.length) c.status = 'flagged';
    }
  return next;
}
