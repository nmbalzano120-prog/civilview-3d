import { useState } from 'react';
import type { FaithfulModel, View } from '../faithful/ir';
import type { Phase } from '../core/types';
import { PHASES, PHASE_LABEL } from '../core/phase';
import { parseFtIn, remove, rename, setDimensionValue, setPhase } from '../faithful/corrections';

const input = 'w-full rounded border border-slate-600 bg-slate-950 px-1 py-0.5 text-[11px] text-slate-100 focus:border-sky-400 focus:outline-none';
const del = 'shrink-0 rounded px-1 text-slate-400 hover:bg-red-900/60 hover:text-red-200';

/** Text that commits on blur or Enter, so every keystroke isn't a correction. */
function CommitInput({ value, onCommit, label, invalid }: { value: string; onCommit: (v: string) => boolean | void; label: string; invalid?: boolean }) {
  const [draft, setDraft] = useState(value);
  const [bad, setBad] = useState(false);
  const commit = () => {
    if (draft === value) return;
    const ok = onCommit(draft);
    setBad(ok === false);
  };
  return (
    <input
      aria-label={label}
      className={`${input} ${bad || invalid ? 'border-red-500' : ''}`}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
    />
  );
}

/**
 * Corrections for one view (build Q4, Q16): rename, change phase, delete, and fix a dimension value.
 * A corrected dimension stretches the drawing along it, so the geometry follows.
 */
export function CorrectionTable({ model, view, onChange }: { model: FaithfulModel; view: View; onChange: (m: FaithfulModel) => void }) {
  const phaseSelect = (id: string, value: Phase | undefined, allowNone: boolean) => (
    <select
      aria-label={`Phase of ${id}`}
      className="rounded border border-slate-600 bg-slate-950 px-0.5 py-0.5 text-[11px] text-slate-200"
      value={value ?? ''}
      onChange={(e) => e.target.value && onChange(setPhase(model, view.id, id, e.target.value as Phase))}
    >
      {allowNone && <option value="">reference</option>}
      {PHASES.map((p) => (
        <option key={p} value={p}>
          {PHASE_LABEL[p]}
        </option>
      ))}
    </select>
  );
  return (
    <div className="space-y-2 rounded border border-sky-800/70 bg-sky-950/20 p-1.5 text-[11px] text-slate-300" aria-label={`Corrections for ${view.title ?? view.id}`}>
      {view.elements.length > 0 && (
        <div className="space-y-1">
          <p className="font-semibold text-slate-400">Elements</p>
          {view.elements.map((e) => (
            <div key={e.id} className="flex items-center gap-1">
              <CommitInput key={e.name} label={`Name of ${e.id}`} value={e.name} onCommit={(t) => (t.trim() ? onChange(rename(model, view.id, e.id, t.trim())) : false)} />
              {phaseSelect(e.id, e.phase, false)}
              <button className={del} aria-label={`Delete ${e.name}`} onClick={() => onChange(remove(model, view.id, e.id))}>
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
      {view.dimensions.length > 0 && (
        <div className="space-y-1">
          <p className="font-semibold text-slate-400">Dimensions (type the value as written; the drawing stretches to match)</p>
          {view.dimensions.map((d) => (
            <div key={d.id} className="flex items-center gap-1">
              <div className="grid min-w-0 flex-1 grid-cols-3 gap-1">
                {d.labels.map((l, i) => (
                  <CommitInput
                    key={`${i}:${l}`}
                    label={`${d.id} segment ${i + 1}`}
                    value={l}
                    onCommit={(t) => {
                      const ft = parseFtIn(t.replace(/\s*\((?:MIN|MAX|TYP)\.?\)\s*/gi, ' ').trim());
                      if (ft === null) return false;
                      onChange(setDimensionValue(model, view.id, d.id, i, ft, t.trim()));
                    }}
                  />
                ))}
              </div>
              <button className={del} aria-label={`Delete dimension ${d.labels.join(' ')}`} onClick={() => onChange(remove(model, view.id, d.id))}>
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
      {view.annotations.length > 0 && (
        <div className="space-y-1">
          <p className="font-semibold text-slate-400">Lines</p>
          {view.annotations.map((a) => (
            <div key={a.id} className="flex items-center gap-1">
              <CommitInput key={a.label ?? ''} label={`Label of ${a.id}`} value={a.label ?? ''} onCommit={(t) => onChange(rename(model, view.id, a.id, t.trim()))} />
              {phaseSelect(a.id, a.phase, true)}
              <button className={del} aria-label={`Delete line ${a.label ?? a.id}`} onClick={() => onChange(remove(model, view.id, a.id))}>
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
      {view.bars.length > 0 && (
        <div className="space-y-1">
          <p className="font-semibold text-slate-400">Bars</p>
          {view.bars.map((b) => (
            <div key={b.id} className="flex items-center gap-1">
              <CommitInput key={b.label ?? b.mark ?? ''} label={`Label of ${b.id}`} value={b.label ?? b.mark ?? ''} onCommit={(t) => (t.trim() ? onChange(rename(model, view.id, b.id, t.trim())) : false)} />
              {phaseSelect(b.id, b.phase, false)}
              <button className={del} aria-label={`Delete bar ${b.mark ?? b.label ?? b.id}`} onClick={() => onChange(remove(model, view.id, b.id))}>
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
      {view.flags.length > 0 && (
        <div className="space-y-1">
          <p className="font-semibold text-slate-400">Flags</p>
          {view.flags.map((f) => (
            <div key={f.id} className="flex items-center gap-1">
              <CommitInput key={f.text} label={`Flag ${f.id}`} value={f.text} onCommit={(t) => (t.trim() ? onChange(rename(model, view.id, f.id, t.trim())) : false)} />
              <button className={del} aria-label={`Delete flag ${f.id}`} onClick={() => onChange(remove(model, view.id, f.id))}>
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
