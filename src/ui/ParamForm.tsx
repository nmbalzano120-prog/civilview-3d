import { useEffect, useState } from 'react';
import type { z } from 'zod';
import { describeObject, type FieldInfo } from '../core/fields';
import type { Params, ParamValue } from '../core/types';
import type { FieldSource } from '../extraction/extract';

const inputCls =
  'w-full rounded border border-slate-600 bg-slate-900 px-2 py-1 text-sm text-slate-100 focus:border-sky-400 focus:outline-none';

function NumberInput({ value, onCommit, min, max, step, invalid }: { value: number; onCommit: (v: number) => void; min: number; max: number; step?: number; invalid: boolean }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  return (
    <input
      type="number"
      inputMode="decimal"
      className={`${inputCls} ${invalid ? 'border-red-500' : ''}`}
      value={draft}
      min={Number.isFinite(min) ? min : undefined}
      max={Number.isFinite(max) ? max : undefined}
      step={step ?? 'any'}
      onChange={(e) => {
        setDraft(e.target.value);
        const n = parseFloat(e.target.value);
        if (Number.isFinite(n)) onCommit(n);
      }}
      onBlur={() => setDraft(String(value))}
    />
  );
}

function SourceDot({ source }: { source?: FieldSource }) {
  if (!source || source === 'user' || source === 'preset') return null;
  const cls = source === 'ai' ? 'bg-emerald-400' : 'bg-amber-400';
  const title = source === 'ai' ? 'Read from the drawing by Claude' : 'Not found on the drawing: default value, please verify';
  return <span title={title} className={`ml-1 inline-block h-2 w-2 shrink-0 rounded-full ${cls}`} />;
}

function FieldControl({ f, value, onChange, invalid }: { f: FieldInfo; value: ParamValue | undefined; onChange: (v: ParamValue) => void; invalid: boolean }) {
  switch (f.type.kind) {
    case 'number':
      return <NumberInput value={typeof value === 'number' ? value : 0} onCommit={onChange} min={f.type.min} max={f.type.max} step={f.meta.step} invalid={invalid} />;
    case 'enum':
      return (
        <select className={inputCls} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)}>
          {f.type.options.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      );
    case 'boolean':
      return <input type="checkbox" className="h-4 w-4 accent-sky-400" checked={!!value} onChange={(e) => onChange(e.target.checked)} />;
    case 'string':
      return <input className={inputCls} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} />;
    case 'list':
      return <ListControl f={f} value={Array.isArray(value) ? value : []} onChange={onChange} />;
  }
}

function ListControl({ f, value, onChange }: { f: FieldInfo; value: Record<string, unknown>[]; onChange: (v: ParamValue) => void }) {
  if (f.type.kind !== 'list') return null;
  const { item, min, max } = f.type;
  const fields = describeObject(item);
  const update = (i: number, key: string, v: ParamValue) => onChange(value.map((row, j) => (j === i ? { ...row, [key]: v } : row)));
  return (
    <div className="space-y-2">
      {value.map((row, i) => (
        <div key={i} className="rounded border border-slate-700 bg-slate-900/60 p-2">
          <div className="mb-1 flex items-center justify-between text-xs text-slate-400">
            <span>#{i + 1}</span>
            {value.length > min && (
              <button className="text-red-300 hover:text-red-200" onClick={() => onChange(value.filter((_, j) => j !== i))}>
                Remove
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-x-2 gap-y-1">
            {fields.map((sf) => (
              <label key={sf.key} className="block text-[11px] text-slate-400">
                {sf.meta.label}
                {sf.meta.unit ? ` (${sf.meta.unit})` : ''}
                <FieldControl f={sf} value={row[sf.key] as ParamValue} onChange={(v) => update(i, sf.key, v)} invalid={false} />
              </label>
            ))}
          </div>
        </div>
      ))}
      {value.length < max && (
        <button
          className="w-full rounded border border-dashed border-slate-600 py-1 text-xs text-slate-300 hover:border-sky-400"
          onClick={() => onChange([...value, structuredClone(value[value.length - 1] ?? {})])}
        >
          + Add {f.meta.label.toLowerCase().replace(/\s*\(.*\)/, '')}
        </button>
      )}
    </div>
  );
}

export function ParamForm({
  schema,
  params,
  onChange,
  sources,
  invalidPaths,
}: {
  schema: z.AnyZodObject;
  params: Params;
  onChange: (key: string, v: ParamValue) => void;
  sources: Record<string, FieldSource>;
  invalidPaths: Set<string>;
}) {
  const fields = describeObject(schema);
  const groups = new Map<string, FieldInfo[]>();
  for (const f of fields) {
    const g = f.meta.group ?? 'General';
    groups.set(g, [...(groups.get(g) ?? []), f]);
  }
  return (
    <div className="space-y-3">
      {[...groups.entries()].map(([g, fs]) => (
        <details key={g} open className="rounded border border-slate-700 bg-slate-800/50">
          <summary className="cursor-pointer select-none px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">{g}</summary>
          <div className="space-y-2 px-3 pb-3">
            {fs.map((f) => (
              <label key={f.key} className={`block text-xs text-slate-300 ${f.type.kind === 'boolean' ? 'flex items-center justify-between gap-2' : ''}`} title={f.meta.help}>
                <span className="flex items-center">
                  {f.meta.label}
                  {f.meta.unit && f.type.kind !== 'list' ? <span className="ml-1 text-slate-500">({f.meta.unit})</span> : null}
                  <SourceDot source={sources[f.key]} />
                </span>
                <FieldControl f={f} value={params[f.key]} onChange={(v) => onChange(f.key, v)} invalid={invalidPaths.has(f.key)} />
              </label>
            ))}
          </div>
        </details>
      ))}
    </div>
  );
}
