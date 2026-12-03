import type { Phase } from '../core/types';
import type { Callout, FaithfulModel, Vertex, View } from './ir';
import { parseDimensionLabel } from './checks';

/** A callout, with the phases of the elements it links to so a wrong phase is in plain sight. */
export interface ChecklistRow extends Callout {
  phases: Phase[];
}

export interface ChecklistView {
  viewId: string;
  title: string;
  type: string;
  /** Which attached crop (1-based) it was read from. */
  image?: number;
  rows: ChecklistRow[];
  /** Values measured off the image: verify these first. */
  scaled: { id: string; what: string }[];
  /** Elements drawn that no callout names: check each is on the drawing. */
  uncalled: { id: string; what: string }[];
}

export interface ChecklistReference {
  viewId: string;
  id: string;
  text: string;
  target: string;
  flag?: string;
}

export interface Checklist {
  views: ChecklistView[];
  counts: Record<Callout['status'], number>;
  references: ChecklistReference[];
  /** Callouts that don't link to what they claim. */
  problems: string[];
}

const scaledEdges = (path: readonly Vertex[]) => path.filter((v) => v.conf === 'scaled').length;
const norm = (t: string) => t.toUpperCase().replace(/\s+/g, ' ').trim();

/** Tokens shaped like a bar mark (5BAG06, 6BG1, 7BAG02). */
const MARK = /\b\d{1,2}[A-Z]{1,4}\d{0,3}\b/g;

/**
 * A callout that states a measurement and is linked only to dimension strings must read like one of
 * them; one that names a bar mark and is linked only to bars must name theirs. A link to the wrong
 * existing item is otherwise invisible. Words written along a dimension (TRAVEL LANE, PAY LIMITS) and
 * notes about a bar are linked rightly without matching, so they aren't compared.
 */
function linkMismatch(c: Callout, v: View): string | null {
  const dims = c.ids.map((id) => v.dimensions.find((d) => d.id === id));
  const said = parseDimensionLabel(c.text);
  if (c.ids.length && dims.every(Boolean) && said !== null) {
    const text = norm(c.text);
    const reads = dims.some((d) => {
      const labels = [...d!.labels, ...(d!.overall ? [d!.overall.label] : [])].map(norm);
      return labels.some((l) => text.includes(l) || l.includes(text)) || (said !== null && [...d!.values, d!.overall?.value].some((x) => x !== undefined && Math.abs(x - said) < 1e-6));
    });
    return reads ? null : `"${c.text}" is linked to dimension ${dims.map((d) => d!.labels.join(' + ')).join(', ')}, which reads differently (${c.ids.join(', ')}).`;
  }
  const bars = c.ids.map((id) => v.bars.find((b) => b.id === id));
  if (c.ids.length && bars.every((b) => b?.mark) && norm(c.text).match(MARK)) {
    const text = norm(c.text);
    return bars.some((b) => text.includes(norm(b!.mark!))) ? null : `"${c.text}" is linked to bar ${bars.map((b) => b!.mark).join(', ')}, which it doesn't name (${c.ids.join(', ')}).`;
  }
  return null;
}

/** The side-by-side checklist (build Q13): every callout per crop, what became of it, and what to verify. */
export function buildChecklist(model: FaithfulModel): Checklist {
  const counts = { modeled: 0, labeled: 0, flagged: 0 };
  const problems: string[] = [];
  // what is drawn as a solid: elements, and bars (drawn as cylinders)
  const elements = new Set(model.views.flatMap((v) => [...v.elements.map((e) => e.id), ...v.bars.map((b) => b.id)]));
  const others = new Set(
    model.views.flatMap((v) => [...v.annotations.map((a) => a.id), ...v.dimensions.map((d) => d.id), ...v.flags.map((f) => f.id), ...v.bars.map((b) => b.id), ...v.levels.map((l) => l.id)]),
  );
  // an element is called out when any callout in any view links it (one element, several views)
  const linked = new Set(model.views.flatMap((v) => v.callouts.flatMap((c) => c.ids)));
  const views = model.views.map((v): ChecklistView => {
    for (const c of v.callouts) {
      counts[c.status]++;
      const missing = c.ids.filter((id) => !elements.has(id) && !others.has(id));
      if (missing.length || !c.ids.length) problems.push(`"${c.text}" is marked ${c.status} but links to nothing in the ${v.type} (${missing.join(', ') || 'no ids'}).`);
      else if (c.status === 'modeled' && !c.ids.some((id) => elements.has(id))) problems.push(`"${c.text}" is marked modeled but links only to lines, dimensions or flags.`);
      else {
        const wrong = linkMismatch(c, v);
        if (wrong) problems.push(wrong);
      }
    }
    const scaled: ChecklistView['scaled'] = [];
    const named = (e: { id: string; name: string }) => (v.elements.filter((x) => x.name === e.name).length > 1 ? `${e.name} (${e.id})` : e.name);
    for (const e of v.elements) {
      const n = scaledEdges(e.outline ?? e.band?.path ?? []);
      if (n) scaled.push({ id: e.id, what: `${named(e)}: ${n} edge${n === 1 ? '' : 's'} scaled` });
    }
    for (const d of v.dimensions) if (d.conf === 'scaled') scaled.push({ id: d.id, what: `${d.labels.join(' ')} (scaled)` });
    const phaseOf = new Map(model.views.flatMap((x) => x.elements.map((e) => [e.id, e.phase] as const)));
    const rows = v.callouts.map((c) => ({ ...c, phases: [...new Set(c.ids.flatMap((id) => (phaseOf.has(id) ? [phaseOf.get(id)!] : [])))] }));
    const uncalled = v.elements.filter((e) => !linked.has(e.id)).map((e) => ({ id: e.id, what: named(e) }));
    return { viewId: v.id, title: v.title ?? v.id, type: v.type, image: v.image, rows, scaled, uncalled };
  });
  const references = model.views.flatMap((v) => v.references.map((r) => ({ viewId: v.id, id: r.id, text: r.text, target: r.target, ...(r.flag ? { flag: r.flag } : {}) })));
  return { views, counts, references, problems };
}
