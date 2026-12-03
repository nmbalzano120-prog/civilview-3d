import { useEffect, useMemo, useRef, useState } from 'react';
import type { FaithfulModel, FaithfulWarning } from '../faithful';
import { buildChecklist } from '../faithful/checklist';
import { PHASE_LABEL } from '../core/phase';
import { PHASE_SWATCH } from '../render/materials';
import { CopyButton } from './CopyButton';
import { groupWarnings } from '../faithful/warnings';
import { CorrectionTable } from './CorrectionTable';

export interface CropThumb {
  label: string;
  url: string;
}

const STATUS_STYLE = {
  modeled: 'bg-emerald-900/60 text-emerald-200',
  labeled: 'bg-sky-900/60 text-sky-200',
  flagged: 'bg-amber-900/70 text-amber-200',
} as const;

const hits = (ids: readonly string[], set: ReadonlySet<string>) => ids.some((id) => set.has(id));

/**
 * The check against the drawing (build Q13, Q14, Q17): each crop with every callout on it and what
 * became of it, scaled values to verify, flags, and references the user can add as crops.
 * Clicking a row lights up what it became in 3D; picking in 3D lights up its rows here.
 */
export function FaithfulPanel({
  model,
  warnings,
  crops = [],
  highlight,
  onHighlight,
  onAddCrop,
  onCorrect,
  corrections = 0,
  onUndoAll,
}: {
  model: FaithfulModel;
  warnings: FaithfulWarning[];
  crops?: CropThumb[];
  highlight: ReadonlySet<string>;
  onHighlight: (ids: string[]) => void;
  onAddCrop?: (target: string) => void;
  /** A corrected model (rename, phase, delete, value). */
  onCorrect?: (m: FaithfulModel) => void;
  corrections?: number;
  onUndoAll?: () => void;
}) {
  const list = useMemo(() => buildChecklist(model), [model]);
  const [big, setBig] = useState<CropThumb | null>(null);
  const [editing, setEditing] = useState(false);
  const rows = useRef(new Map<string, HTMLElement>());

  // A pick in 3D scrolls the first matching row into view.
  useEffect(() => {
    for (const [key, el] of rows.current) {
      const ids = key.split('|')[1]!.split(',');
      if (hits(ids, highlight)) {
        el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        break;
      }
    }
  }, [highlight]);

  const total = list.counts.modeled + list.counts.labeled + list.counts.flagged;
  return (
    <section className="space-y-3" aria-label="Drawing-faithful model">
      <div>
        <h2 className="text-sm font-bold text-slate-100">{model.title ?? 'Drawing-faithful model'}</h2>
        <p className="text-[11px] text-slate-400">Modeled as drawn: no subtype, nothing added. Click a callout to find it in 3D, or click the model.</p>
        {onCorrect && (
          <div className="mt-1.5 flex gap-1">
            <button
              onClick={() => setEditing((e) => !e)}
              aria-pressed={editing}
              className={`flex-1 rounded px-2 py-1 text-xs font-semibold ${editing ? 'bg-sky-500 text-slate-950' : 'border border-sky-700 text-sky-200 hover:bg-sky-900/40'}`}
            >
              {editing ? 'Done correcting' : 'Correct the model'}
            </button>
            <CopyButton label="Copy model" getText={() => JSON.stringify({ model }, null, 1)} className="shrink-0" />
            {corrections > 0 && onUndoAll && (
              <button onClick={onUndoAll} className="rounded border border-slate-600 px-2 py-1 text-xs text-slate-300 hover:bg-slate-800" title="Back to the model as extracted">
                Undo all ({corrections})
              </button>
            )}
          </div>
        )}
      </div>

      {total > 0 && (
        <p className="flex flex-wrap gap-1 text-[11px]" aria-label="Callout summary">
          <span className={`rounded px-1.5 py-0.5 ${STATUS_STYLE.modeled}`}>{list.counts.modeled} modeled</span>
          <span className={`rounded px-1.5 py-0.5 ${STATUS_STYLE.labeled}`}>{list.counts.labeled} labeled</span>
          <span className={`rounded px-1.5 py-0.5 ${STATUS_STYLE.flagged}`}>{list.counts.flagged} flagged</span>
        </p>
      )}

      {warnings.length + list.problems.length > 0 ? (
        <div className="space-y-1">
          {[...groupWarnings(warnings), ...list.problems.map((p) => ({ title: undefined, items: [{ text: p, ids: [] as string[] }] }))].map((g, i) =>
            g.title ? (
              <details key={i} className="rounded border border-amber-700 bg-amber-950/50 p-2 text-[11px] text-amber-200">
                <summary className="cursor-pointer">⚠ {g.title}</summary>
                <div className="mt-1 space-y-0.5">
                  {g.items.map((w, j) => (
                    <button key={j} onClick={() => onHighlight(w.ids)} className="block w-full rounded px-1 py-0.5 text-left hover:bg-amber-900/40">
                      {w.text}
                    </button>
                  ))}
                </div>
              </details>
            ) : (
              <button
                key={i}
                onClick={() => onHighlight(g.items[0]!.ids)}
                className="block w-full rounded border border-amber-700 bg-amber-950/50 p-2 text-left text-[11px] text-amber-200 hover:bg-amber-900/40"
              >
                ⚠ {g.items[0]!.text}
              </button>
            ),
          )}
        </div>
      ) : (
        <p className="rounded border border-emerald-800 bg-emerald-950/40 p-2 text-[11px] text-emerald-200">✓ Outlines, dimensions and callouts agree with each other.</p>
      )}

      {list.references.length > 0 && (
        <div className="space-y-1">
          <h3 className="text-xs font-semibold text-amber-300">Referenced, not on your crops</h3>
          {list.references.map((r) => (
            <div key={`${r.viewId}/${r.id}`} className="rounded border border-amber-800/70 bg-amber-950/30 p-1.5 text-[11px] text-amber-100">
              <p>
                “{r.text}” → {r.target}
              </p>
              {onAddCrop && (
                <button className="mt-1 w-full rounded bg-amber-600 px-2 py-1 font-semibold text-slate-950 hover:bg-amber-500" onClick={() => onAddCrop(r.target)}>
                  Add crop for {r.target}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {model.views.some((v) => v.flags.length > 0) && (
        <div className="space-y-1">
          <h3 className="text-xs font-semibold text-amber-300">Flagged: not on the crops or not readable</h3>
          {model.views.flatMap((v) =>
            v.flags.map((f) => (
              <button
                key={`${v.id}/${f.id}`}
                onClick={() => onHighlight([f.id])}
                className={`block w-full rounded border p-1.5 text-left text-[11px] text-amber-100 ${highlight.has(f.id) ? 'border-sky-400 bg-sky-950/50' : 'border-amber-800/70 bg-amber-950/30'}`}
              >
                ⚑ {f.text}
              </button>
            )),
          )}
        </div>
      )}

      {list.views.map((cv) => {
        const view = model.views.find((v) => v.id === cv.viewId)!;
        const crop = cv.image ? crops[cv.image - 1] : undefined;
        return (
          <div key={cv.viewId} className="space-y-1.5 border-t border-slate-800 pt-2">
            <h3 className="text-xs font-semibold text-slate-300">
              {cv.title} <span className="font-normal text-slate-500">({cv.type}{view.scale ? `, ${view.scale}` : ''})</span>
            </h3>
            {crop && (
              <button onClick={() => setBig(crop)} className="block w-full rounded bg-white p-1" title="Show the crop larger">
                <img src={crop.url} alt={crop.label} className="mx-auto max-h-40 object-contain" />
              </button>
            )}
            {cv.rows.length > 0 && (
              <ul className="space-y-0.5" aria-label={`Callouts on ${cv.title}`}>
                {cv.rows.map((r, i) => (
                  <li key={i}>
                    <button
                      ref={(el) => {
                        const key = `${cv.viewId}/${i}|${r.ids.join(',')}`;
                        if (el) rows.current.set(key, el);
                        else rows.current.delete(key);
                      }}
                      onClick={() => onHighlight(r.ids)}
                      className={`flex w-full items-start gap-1.5 rounded px-1 py-0.5 text-left text-[11px] ${hits(r.ids, highlight) ? 'bg-sky-900/60 ring-1 ring-sky-400' : 'hover:bg-slate-800'}`}
                    >
                      <span className={`mt-px shrink-0 rounded px-1 text-[9px] font-semibold uppercase ${STATUS_STYLE[r.status]}`}>{r.status}</span>
                      <span className="min-w-0 flex-1 font-mono text-slate-200">{r.text}</span>
                      {/* the phase of what it became, to check against the drawing: no check can */}
                      {r.phases.map((p) => (
                        <span key={p} className="mt-px shrink-0 whitespace-nowrap text-[9px] text-slate-400" data-testid="row-phase">
                          <span className="mr-0.5 inline-block h-2 w-2 rounded-sm border border-slate-500 align-middle" style={{ background: PHASE_SWATCH[p] }} />
                          {PHASE_LABEL[p]}
                        </span>
                      ))}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {cv.scaled.length > 0 && (
              <div className="rounded border border-amber-800/60 p-1 text-[11px] text-amber-200">
                <p className="font-semibold">Scaled off the image: verify</p>
                {cv.scaled.map((s) => (
                  <button key={s.id} onClick={() => onHighlight([s.id])} className="block w-full text-left hover:underline">
                    ≈ {s.what}
                  </button>
                ))}
              </div>
            )}
            {cv.uncalled.length > 0 && (
              <div className="rounded border border-slate-700 p-1 text-[11px] text-slate-300" data-testid="uncalled">
                <p className="font-semibold">Drawn but not called out: check each is on the drawing</p>
                {cv.uncalled.map((u) => (
                  <button key={u.id} onClick={() => onHighlight([u.id])} className="block w-full text-left hover:underline">
                    {u.what}
                  </button>
                ))}
              </div>
            )}
            {editing && onCorrect && <CorrectionTable model={model} view={view} onChange={onCorrect} />}
            {!editing && view.elements.length > 0 && (
              <table className="w-full text-xs">
                <tbody>
                  {view.elements.map((e) => {
                    const scaled = (e.outline ?? e.band?.path ?? []).some((v) => v.conf === 'scaled');
                    return (
                      <tr
                        key={e.id}
                        onClick={() => onHighlight([e.id])}
                        className={`cursor-pointer border-b border-slate-800 ${highlight.has(e.id) ? 'bg-sky-900/50' : 'hover:bg-slate-800/60'} ${scaled ? 'outline outline-1 outline-amber-600' : ''}`}
                        title={scaled ? 'Some edges were scaled off the image' : undefined}
                      >
                        <td className="py-1 pr-2 text-slate-100">
                          {e.name}
                          {e.note && <span className="block text-[10px] text-slate-500">{e.note}</span>}
                        </td>
                        <td className="py-1 pr-2 text-slate-400">{e.material}</td>
                        <td className="py-1 text-right text-slate-300">
                          <span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm border border-slate-500 align-middle" style={{ background: PHASE_SWATCH[e.phase] }} />
                          {PHASE_LABEL[e.phase]}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        );
      })}

      {big && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4" role="dialog" aria-label={big.label} onClick={() => setBig(null)}>
          <img src={big.url} alt={big.label} className="max-h-full max-w-full rounded bg-white" />
        </div>
      )}
    </section>
  );
}
