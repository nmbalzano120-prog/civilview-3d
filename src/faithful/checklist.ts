import type { Callout, FaithfulModel, Vertex } from './ir';

export interface ChecklistRow extends Callout {}

export interface ChecklistView {
  viewId: string;
  title: string;
  type: string;
  /** Which attached crop (1-based) it was read from. */
  image?: number;
  rows: ChecklistRow[];
  /** Values measured off the image: verify these first. */
  scaled: { id: string; what: string }[];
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

/** The side-by-side checklist (build Q13): every callout per crop, what became of it, and what to verify. */
export function buildChecklist(model: FaithfulModel): Checklist {
  const counts = { modeled: 0, labeled: 0, flagged: 0 };
  const problems: string[] = [];
  // what is drawn as a solid: elements, and bars (drawn as cylinders)
  const elements = new Set(model.views.flatMap((v) => [...v.elements.map((e) => e.id), ...v.bars.map((b) => b.id)]));
  const others = new Set(
    model.views.flatMap((v) => [...v.annotations.map((a) => a.id), ...v.dimensions.map((d) => d.id), ...v.flags.map((f) => f.id), ...v.bars.map((b) => b.id), ...v.levels.map((l) => l.id)]),
  );
  const views = model.views.map((v): ChecklistView => {
    for (const c of v.callouts) {
      counts[c.status]++;
      const missing = c.ids.filter((id) => !elements.has(id) && !others.has(id));
      if (missing.length || !c.ids.length) problems.push(`"${c.text}" is marked ${c.status} but links to nothing in the ${v.type} (${missing.join(', ') || 'no ids'}).`);
      else if (c.status === 'modeled' && !c.ids.some((id) => elements.has(id))) problems.push(`"${c.text}" is marked modeled but links only to lines, dimensions or flags.`);
    }
    const scaled: ChecklistView['scaled'] = [];
    const named = (e: { id: string; name: string }) => (v.elements.filter((x) => x.name === e.name).length > 1 ? `${e.name} (${e.id})` : e.name);
    for (const e of v.elements) {
      const n = scaledEdges(e.outline ?? e.band?.path ?? []);
      if (n) scaled.push({ id: e.id, what: `${named(e)}: ${n} edge${n === 1 ? '' : 's'} scaled` });
    }
    for (const d of v.dimensions) if (d.conf === 'scaled') scaled.push({ id: d.id, what: `${d.labels.join(' ')} (scaled)` });
    return { viewId: v.id, title: v.title ?? v.id, type: v.type, image: v.image, rows: v.callouts, scaled };
  });
  const references = model.views.flatMap((v) => v.references.map((r) => ({ viewId: v.id, id: r.id, text: r.text, target: r.target, ...(r.flag ? { flag: r.flag } : {}) })));
  return { views, counts, references, problems };
}
