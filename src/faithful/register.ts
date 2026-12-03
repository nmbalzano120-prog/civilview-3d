import type { Vec2 } from '../core/types';
import { fmtFtIn } from '../core/geom';
import type { Band, FaithfulModel, Vertex, View } from './ir';
import type { FaithfulWarning } from './checks';
import { TOL } from './path';
import { elementPolygon, pathLength, projectOnPath } from './sweep';

/**
 * Where each view goes in the model (build Q6–Q7). The first geometric view is the origin: a plan,
 * or a lone section extruded on its own. Every later view names, in its anchor, a line or band of
 * an earlier plan; a view that can't be anchored is reported and left out, never placed by guesswork.
 */
export type Placement =
  | { kind: 'plan' }
  | { kind: 'standalone' }
  /** A section swept along a plan line, its +u to the right of the line unless flipped. */
  | { kind: 'swept'; planId: string; path: Vertex[]; endCut?: [Vec2, Vec2]; flip: boolean }
  /** An elevation unfolded along a plan line or band face: its u is distance along the path. */
  | { kind: 'unfolded'; planId: string; path: Vertex[] }
  /** Another section of the same cut, shifted so its line "self" lands on the earlier view's line "ref". */
  | { kind: 'aligned'; baseId: string; offset: Vec2 }
  /**
   * A later section or elevation that names no anchor: an enlarged detail (ST-32's fascia and stud
   * details). It is drawn on its own beside the model and labeled so, never fitted into it.
   */
  | { kind: 'detail' };

const GEOMETRIC = new Set<View['type']>(['section', 'plan', 'elevation']);

function findRef(plan: View, ref: string): { path: Vertex[]; band?: Band } | null {
  const a = plan.annotations.find((x) => x.id === ref);
  if (a) return { path: a.path };
  const e = plan.elements.find((x) => x.id === ref && x.band);
  return e?.band ? { path: e.band.path, band: e.band } : null;
}

const extentU = (poly: Vec2[]) => Math.max(...poly.map((p) => p[0])) - Math.min(...poly.map((p) => p[0]));

function crossCheck(view: View, plan: View, path: Vertex[]): FaithfulWarning[] {
  const out: FaithfulWarning[] = [];
  for (const el of view.elements) {
    const span = extentU(elementPolygon(el));
    const shape = plan.elements.find((x) => x.id === el.id && !x.band);
    if (shape && view.type === 'elevation') {
      // A plan shape raised by its elevation: as long along the line in both.
      const ss = elementPolygon(shape).map((p) => projectOnPath(path, p));
      const len = Math.max(...ss) - Math.min(...ss);
      if (Math.abs(span - len) > TOL)
        out.push({ code: 'lengthMismatch', ids: [el.id], message: `${el.name} runs ${fmtFtIn(span)} in ${view.title ?? view.id} but ${fmtFtIn(len)} in plan.` });
    }
    const twin = plan.elements.find((x) => x.id === el.id && x.band);
    if (!twin?.band) continue;
    if (view.type === 'section' && Math.abs(span - twin.band.width) > TOL)
      out.push({ code: 'widthMismatch', ids: [el.id], message: `${el.name} is ${fmtFtIn(span)} wide in ${view.title ?? view.id} but ${fmtFtIn(twin.band.width)} in plan.` });
    const len = pathLength(twin.band.path);
    if (view.type === 'elevation' && span > len + TOL)
      out.push({ code: 'lengthMismatch', ids: [el.id], message: `${el.name} runs ${fmtFtIn(span)} in ${view.title ?? view.id} but only ${fmtFtIn(len)} in plan.` });
  }
  return out;
}

const round6 = (x: number) => Math.round(x * 1e6) / 1e6;

/** An element drawn in two sections of the same cut must be as wide in both. */
function crossCheckSections(view: View, earlier: View[]): FaithfulWarning[] {
  const out: FaithfulWarning[] = [];
  for (const el of view.elements) {
    const twin = earlier.flatMap((v) => v.elements).find((x) => x.id === el.id);
    if (!twin) continue;
    const [a, b] = [extentU(elementPolygon(el)), extentU(elementPolygon(twin))];
    if (Math.abs(a - b) > TOL) out.push({ code: 'widthMismatch', ids: [el.id], message: `${el.name} is ${fmtFtIn(a)} wide in ${view.title ?? view.id} but ${fmtFtIn(b)} in an earlier section.` });
  }
  return out;
}

export function placeViews(model: FaithfulModel): { placements: Map<string, Placement>; warnings: FaithfulWarning[] } {
  const placements = new Map<string, Placement>();
  const warnings: FaithfulWarning[] = [];
  const plans: View[] = [];
  const sections: { view: View; offset: Vec2; baseId: string }[] = [];
  const name = (v: View) => `${v.title ?? v.id} (${v.type})`;
  const notPlaced = (v: View, why: string) => warnings.push({ code: 'viewNotPlaced', ids: [v.id], message: `${name(v)} isn't shown: ${why}.` });

  for (const view of model.views) {
    if (!GEOMETRIC.has(view.type)) continue;
    if (placements.size === 0) {
      if (view.type === 'plan') {
        placements.set(view.id, { kind: 'plan' });
        plans.push(view);
      } else if (view.type === 'section' && !view.anchor) {
        placements.set(view.id, { kind: 'standalone' });
        sections.push({ view, offset: [0, 0], baseId: view.id });
      }
      else notPlaced(view, view.anchor ? `it is anchored to "${view.anchor.ref}" but no plan comes before it` : 'an elevation needs a plan to unfold along');
      continue;
    }
    if (!view.anchor) {
      if (view.type === 'plan') notPlaced(view, "it doesn't say how it lines up with the other views");
      else placements.set(view.id, { kind: 'detail' });
      continue;
    }
    const anchor = view.anchor;
    if (view.type === 'section' && anchor.self) {
      const own = view.annotations.find((a) => a.id === anchor.self);
      const base = sections.find((s) => s.view.annotations.some((a) => a.id === anchor.ref));
      const theirs = base?.view.annotations.find((a) => a.id === anchor.ref);
      if (!own || !base || !theirs) {
        notPlaced(view, !own ? `its own line "${anchor.self}" isn't in it` : `no section before it has a line "${anchor.ref}"`);
        continue;
      }
      const [a, b] = [theirs.path[0]!.at, own.path[0]!.at];
      const offset: Vec2 = [round6(a[0] + base.offset[0] - b[0]), round6(a[1] + base.offset[1] - b[1])];
      placements.set(view.id, { kind: 'aligned', baseId: base.baseId, offset });
      sections.push({ view, offset, baseId: base.baseId });
      warnings.push(...crossCheckSections(view, sections.filter((s) => s.view !== view).map((s) => s.view)));
      continue;
    }
    const plan = plans.find((p) => findRef(p, anchor.ref));
    const ref = plan && findRef(plan, anchor.ref);
    if (!plan || !ref) {
      notPlaced(view, `no plan before it has a line or band "${anchor.ref}"`);
      continue;
    }
    if (view.type === 'plan') {
      notPlaced(view, 'a second plan can only be combined once plans can be anchored to each other');
      continue;
    }
    if (view.type === 'section') {
      let endCut: [Vec2, Vec2] | undefined;
      if (anchor.endCut) {
        const cut = plan.annotations.find((x) => x.id === anchor.endCut);
        if (!cut) {
          notPlaced(view, `its end-cut line "${anchor.endCut}" isn't in ${name(plan)}`);
          continue;
        }
        endCut = [cut.path[0]!.at, cut.path[cut.path.length - 1]!.at];
      }
      placements.set(view.id, { kind: 'swept', planId: plan.id, path: ref.path, endCut, flip: anchor.flip });
    } else placements.set(view.id, { kind: 'unfolded', planId: plan.id, path: ref.path });
    warnings.push(...crossCheck(view, plan, ref.path));
  }
  return { placements, warnings };
}
