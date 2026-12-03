import type { FaithfulModel, FaithfulWarning } from '../faithful';
import { PHASE_LABEL } from '../core/phase';
import { PHASE_SWATCH } from '../render/materials';

/** Read-only summary of a drawing-faithful model: its views, elements and check warnings. */
export function FaithfulPanel({ model, warnings }: { model: FaithfulModel; warnings: FaithfulWarning[] }) {
  return (
    <section className="space-y-3" aria-label="Drawing-faithful model">
      <div>
        <h2 className="text-sm font-bold text-slate-100">{model.title ?? 'Drawing-faithful model'}</h2>
        <p className="text-[11px] text-slate-400">Modeled as drawn: no subtype, nothing added.</p>
      </div>
      {warnings.length > 0 ? (
        <div className="space-y-1">
          {warnings.map((w, i) => (
            <p key={i} className="rounded border border-amber-700 bg-amber-950/50 p-2 text-[11px] text-amber-200">
              ⚠ {w.message}
            </p>
          ))}
        </div>
      ) : (
        <p className="rounded border border-emerald-800 bg-emerald-950/40 p-2 text-[11px] text-emerald-200">✓ Outlines and dimensions agree with each other.</p>
      )}
      {model.views.some((v) => v.flags.length > 0) && (
        <div className="space-y-1">
          <h3 className="text-xs font-semibold text-amber-300">Flagged: not on the crops or not readable</h3>
          {model.views.flatMap((v) =>
            v.flags.map((f) => (
              <p key={`${v.id}/${f.id}`} className="rounded border border-amber-800/70 bg-amber-950/30 p-1.5 text-[11px] text-amber-100">
                ⚑ {f.text}
              </p>
            )),
          )}
        </div>
      )}
      {model.views.map((v) => (
        <div key={v.id} className="space-y-1">
          <h3 className="text-xs font-semibold text-slate-300">
            {v.title ?? v.id} <span className="font-normal text-slate-500">({v.type}{v.scale ? `, ${v.scale}` : ''})</span>
          </h3>
          <table className="w-full text-xs">
            <tbody>
              {v.elements.map((e) => (
                <tr key={e.id} className="border-b border-slate-800">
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
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </section>
  );
}
