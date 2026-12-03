import { useEffect, useMemo, useRef, useState } from 'react';
import { MODULES, getModule, getSubtype, evaluate, type Evaluated } from './modules';
import type { DisciplineId, Params, ParamValue } from './core/types';
import type { FaithfulExtraction, FieldSource, PresetSuggestion } from './extraction/extract';
import { Viewport, gridSpacing, type CameraPreset, type ViewportHandle } from './render/Viewport';
import { ParamForm } from './ui/ParamForm';
import { ExtractionPanel } from './ui/ExtractionPanel';
import { loadTitleBlock, saveTitleBlock, drawTitleBlock, drawPhaseLegend, type TitleBlock, type Corner } from './ui/titleBlock';
import { LEGEND, materialColor, PHASE_SWATCH } from './render/materials';
import { exaggerate } from './core/geom';
import { evaluateFaithful, type FaithfulEvaluated } from './faithful';
import { FAITHFUL_SAMPLES } from './faithful/samples';
import { filterStage, legendPhases, PHASE_LABEL, type Stage } from './core/phase';
import { FaithfulPanel, type CropThumb } from './ui/FaithfulPanel';
import type { CropRequest } from './ui/ExtractionPanel';
import { ALL_LAYERS, type Layers } from './render/SceneView';
import { FAITHFUL_KEY, loadFaithful, saveFaithful } from './faithful/persist';
import type { FaithfulModel } from './faithful/ir';
import { storedImage } from './ui/storedImage';
import { replaceWarning } from './ui/confirmations';

type FaithfulState = FaithfulShown & {
  sampleId: string;
  suggestion?: PresetSuggestion;
  notes: string[];
  /** The model as extracted, for "Undo all". */
  original: FaithfulModel;
  corrections: number;
  /** Crops restored from storage on load. */
  savedCrops?: CropThumb[];
};

function initialFaithful(): FaithfulState | null {
  try {
    const saved = loadFaithful(localStorage.getItem(FAITHFUL_KEY), MODULES);
    if (!saved) return null;
    const ev = evaluateFaithful(saved.model);
    return ev.ok ? { ...ev, sampleId: '', notes: saved.notes, original: saved.original, corrections: saved.corrections, suggestion: saved.suggestion, savedCrops: saved.crops } : null;
  } catch {
    return null;
  }
}

type FaithfulShown = Extract<FaithfulEvaluated, { ok: true }>;

const STAGES: { id: Stage; label: string }[] = [
  { id: 'both', label: 'Both' },
  { id: 'before', label: 'Before' },
  { id: 'after', label: 'After' },
];

interface Saved {
  discipline: DisciplineId;
  type: string;
  params: Params;
}
const STATE_KEY = 'civilview3d.state.v1';

function initial(): Saved & { presetId: string } {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (raw) {
      const s = JSON.parse(raw) as Saved;
      const mod = getModule(s.discipline);
      const sub = getSubtype(mod, s.type);
      if (sub.schema.safeParse(s.params).success) return { ...s, presetId: '' };
    }
  } catch {
    /* ignore */
  }
  const p = MODULES[0]!.presets[0]!;
  return { discipline: MODULES[0]!.id, type: p.type, params: structuredClone(p.params), presetId: p.id };
}

const CAMERAS: { id: CameraPreset; label: string }[] = [
  { id: 'iso', label: 'Isometric' },
  { id: 'plan', label: 'Plan' },
  { id: 'section', label: 'Section' },
  { id: 'eye', label: 'Eye-Level' },
];

const RESOLUTIONS = [
  { id: '1920x1080', w: 1920, h: 1080, label: '1920 × 1080 (HD)' },
  { id: '2560x1440', w: 2560, h: 1440, label: '2560 × 1440' },
  { id: '3840x2160', w: 3840, h: 2160, label: '3840 × 2160 (4K)' },
  { id: '3300x2550', w: 3300, h: 2550, label: '3300 × 2550 (11×8.5 @300)' },
];

export default function App() {
  const init = useMemo(initial, []);
  const [discipline, setDiscipline] = useState<DisciplineId>(init.discipline);
  const [typeId, setTypeId] = useState(init.type);
  const [params, setParams] = useState<Params>(init.params);
  const [presetId, setPresetId] = useState(init.presetId);
  const [sources, setSources] = useState<Record<string, FieldSource>>({});
  const [presetIssues, setPresetIssues] = useState<string[]>([]);
  const [layers, setLayers] = useState<Layers>(ALL_LAYERS);
  const [highlight, setHighlight] = useState<ReadonlySet<string>>(new Set());
  const [cropRequest, setCropRequest] = useState<CropRequest | null>(null);
  const [showGrid, setShowGrid] = useState(true);
  const [camera, setCamera] = useState<{ preset: CameraPreset; nonce: number }>({ preset: 'iso', nonce: 1 });
  const [tb, setTb] = useState<TitleBlock>(loadTitleBlock);
  const [showTb, setShowTb] = useState(false);
  const [res, setRes] = useState(RESOLUTIONS[0]!.id);
  const [exportMsg, setExportMsg] = useState<string | null>(null);
  const [panel, setPanel] = useState<'inputs' | 'results'>('inputs');
  const [ve, setVe] = useState(() => {
    const r = evaluate(getSubtype(getModule(init.discipline), init.type), init.params);
    return r.ok ? (r.scene.suggestedVE ?? 1) : 1;
  });
  const viewport = useRef<ViewportHandle>(null);
  const [faithful, setFaithful] = useState<FaithfulState | null>(initialFaithful);
  // The crops beside the 3D view: restored from storage after a reload (Q21, Q17).
  const [faithfulCrops, setFaithfulCrops] = useState<CropThumb[]>(() => faithful?.savedCrops ?? []);
  const [stage, setStage] = useState<Stage>('both');
  const [faithfulError, setFaithfulError] = useState<string | null>(null);

  const mod = getModule(discipline);
  const sub = getSubtype(mod, typeId);
  const result = useMemo(() => evaluate(sub, params), [sub, params]);
  const lastGood = useRef<Evaluated | null>(null);
  if (result.ok) lastGood.current = result;
  const shown = result.ok ? result : lastGood.current;
  const displayScene = useMemo(() => {
    if (faithful) return exaggerate(filterStage(faithful.scene, stage), ve);
    return shown ? exaggerate(shown.scene, ve) : null;
  }, [faithful, stage, shown, ve]);
  // The phases on screen at this stage: the on-screen key and the exported PNG's legend (build Q21).
  const phasesShown = useMemo(() => (faithful ? legendPhases(faithful.scene, stage) : []), [faithful, stage]);
  const invalidPaths = useMemo(() => new Set(result.ok ? [] : result.issues.map((i) => i.path.split('.')[0]!)), [result]);

  useEffect(() => saveTitleBlock(tb), [tb]);
  // The last faithful model and its corrections survive a reload (build Q21).
  useEffect(() => {
    try {
      if (!faithful) {
        localStorage.removeItem(FAITHFUL_KEY);
        return;
      }
      const saved = { model: faithful.model, original: faithful.original, corrections: faithful.corrections, notes: faithful.notes, suggestion: faithful.suggestion };
      const crops = faithfulCrops.filter((c) => c.url.startsWith('data:image/'));
      try {
        localStorage.setItem(FAITHFUL_KEY, saveFaithful({ ...saved, crops }));
      } catch {
        // storage full: the model and corrections matter most, so keep them without the crops
        localStorage.setItem(FAITHFUL_KEY, saveFaithful(saved));
      }
    } catch {
      /* storage blocked */
    }
  }, [faithful, faithfulCrops]);

  const correct = (m: FaithfulModel, undo = false) =>
    setFaithful((f) => {
      if (!f) return f;
      const ev = evaluateFaithful(m);
      return ev.ok ? { ...f, ...ev, corrections: undo ? 0 : f.corrections + 1 } : f;
    });
  useEffect(() => {
    if (!result.ok) return;
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify({ discipline, type: typeId, params }));
    } catch {
      /* ignore */
    }
  }, [discipline, typeId, params, result.ok]);

  const reframe = (preset: CameraPreset = 'iso') => setCamera((c) => ({ preset, nonce: c.nonce + 1 }));
  const applySuggestedVE = (d: DisciplineId, t: string, prm: Params) => {
    const r = evaluate(getSubtype(getModule(d), t), prm);
    setVe(r.ok ? (r.scene.suggestedVE ?? 1) : 1);
  };

  const loadPreset = (d: DisciplineId, id: string) => {
    const m = getModule(d);
    const p = m.presets.find((x) => x.id === id) ?? m.presets[0]!;
    setDiscipline(d);
    setTypeId(p.type);
    setParams(structuredClone(p.params));
    setPresetId(p.id);
    setSources({});
    setPresetIssues([]);
    setFaithful(null);
    applySuggestedVE(d, p.type, p.params);
    reframe('iso');
  };

  const loadFaithfulSample = (id: string) => {
    const sample = FAITHFUL_SAMPLES.find((x) => x.id === id);
    if (!sample) return;
    const r = evaluateFaithful(sample.raw);
    if (!r.ok) {
      setFaithfulError(r.issues.join('; '));
      return;
    }
    setFaithfulError(null);
    setFaithful({ ...r, sampleId: id, notes: [], original: r.model, corrections: 0 });
    setFaithfulCrops([]);
    setHighlight(new Set());
    setStage('both');
    setPresetIssues([]);
    setPresetId('');
    setVe(1);
    reframe('iso');
  };

  const switchType = (t: string) => {
    const p = mod.presets.find((x) => x.type === t);
    if (p) loadPreset(discipline, p.id);
  };

  const setField = (key: string, v: ParamValue) => {
    setParams((prev) => ({ ...prev, [key]: v }));
    setSources((s) => ({ ...s, [key]: 'user' }));
    setPresetId('');
  };

  /** Extraction always gives a faithful model; a preset is used only if the user picks the suggestion. */
  const onExtract = (r: FaithfulExtraction, crops: CropThumb[]) => {
    const ev = evaluateFaithful(r.model);
    if (!ev.ok) {
      setFaithfulError(ev.issues.join('; '));
      return;
    }
    setFaithfulError(null);
    setFaithful({ ...ev, sampleId: '', suggestion: r.presetSuggestion, notes: r.notes, original: ev.model, corrections: 0 });
    setFaithfulCrops(crops);
    // Swap the page-only crop URLs for small stored images, so they survive a reload.
    void Promise.all(crops.map(async (c) => ({ label: c.label, url: await storedImage(c.url) })))
      .then((stored) => setFaithfulCrops((now) => (now === crops ? stored : now)))
      .catch(() => {
        /* keep the page-only crops */
      });
    setHighlight(new Set());
    setStage('both');
    setPresetIssues([]);
    setPresetId('');
    setVe(1);
    reframe('iso');
  };

  const applyPreset = (s: PresetSuggestion) => {
    const ask = faithful && replaceWarning('preset', faithful.corrections);
    if (ask && !window.confirm(ask)) return;
    setDiscipline(s.discipline);
    setTypeId(s.type);
    setParams(s.params);
    setSources(s.sources);
    setPresetIssues(s.issues);
    setFaithful(null);
    setPresetId('');
    setPanel('inputs');
    applySuggestedVE(s.discipline, s.type, s.params);
    reframe('iso');
  };

  const detailLabel = faithful ? `Drawing-faithful — ${faithful.model.title ?? 'detail'}` : `${mod.label} — ${sub.label}`;
  const scaleNote = faithful ? (ve !== 1 ? `VERT. EXAG. ${ve}×` : 'Not to scale: dimensions as drawn') : shown ? `Grid ${gridSpacing(shown.scene).section}' major / ${gridSpacing(shown.scene).cell}' minor${ve !== 1 ? ` — VERT. EXAG. ${ve}×` : ''}` : '';

  const doExport = async () => {
    const r = RESOLUTIONS.find((x) => x.id === res)!;
    const frame = viewport.current?.capture(r.w, r.h);
    if (!frame) {
      setExportMsg('Capture failed.');
      return;
    }
    const ctx = frame.getContext('2d')!;
    drawTitleBlock(ctx, r.w, r.h, tb, { discipline: detailLabel, scaleNote });
    drawPhaseLegend(ctx, r.w, r.h, tb.corner, phasesShown);
    const blob = await new Promise<Blob | null>((ok) => frame.toBlob(ok, 'image/png'));
    if (!blob) {
      setExportMsg('PNG encoding failed.');
      return;
    }
    const safe = (tb.project || 'civilview').replace(/[^\w-]+/g, '_').slice(0, 40);
    const filename = `${safe}_${faithful ? 'faithful' : discipline}_${camera.preset}_${r.w}x${r.h}.png`;
    try {
      const downloads = (await window.claude?.use('downloads')) as { save(req: { filename: string; data: Blob }): Promise<unknown> } | null | undefined;
      if (downloads) {
        await downloads.save({ filename, data: blob });
        setExportMsg(`Saved ${filename}`);
        return;
      }
    } catch (e) {
      const code = e && typeof e === 'object' && 'code' in e ? String((e as { code: unknown }).code) : '';
      if (code) {
        setExportMsg(code === 'declined' || code === 'dismissed' ? 'Download cancelled.' : `Download failed (${code}).`);
        return;
      }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    setExportMsg(`Downloaded ${filename}`);
  };

  const presetsForDiscipline = mod.presets;

  return (
    <div className="flex h-full min-h-0 flex-col bg-slate-950 text-slate-100 md:flex-row">
      {/* Sidebar */}
      <aside className="order-2 flex min-h-0 w-full flex-col border-slate-800 md:order-1 md:h-full md:w-[380px] md:shrink-0 md:border-r">
        <header className="flex items-center gap-2 border-b border-slate-800 px-4 py-3">
          <div className="grid h-8 w-8 place-items-center rounded bg-orange-500 font-black text-slate-950">CV</div>
          <div>
            <h1 className="text-base font-bold leading-tight">CivilView 3D</h1>
            <p className="text-[11px] text-slate-400">2D civil details → 3D presentation visuals</p>
          </div>
        </header>
        <nav className="grid grid-cols-4 gap-1 border-b border-slate-800 p-2" aria-label="Discipline">
          {MODULES.map((m) => (
            <button
              key={m.id}
              onClick={() => loadPreset(m.id, m.presets[0]!.id)}
              className={`rounded px-1 py-1.5 text-xs font-semibold ${m.id === discipline && !faithful ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}
            >
              {m.label}
            </button>
          ))}
        </nav>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          <section className="space-y-2">
            <label className="block text-xs text-slate-400">
              Load sample preset
              <select
                className="mt-1 w-full rounded border border-slate-600 bg-slate-900 px-2 py-1.5 text-sm text-slate-100"
                value={presetId}
                onChange={(e) => e.target.value && loadPreset(discipline, e.target.value)}
              >
                <option value="">— custom / extracted —</option>
                {presetsForDiscipline.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs text-slate-400">
              Type
              <select className="mt-1 w-full rounded border border-slate-600 bg-slate-900 px-2 py-1.5 text-sm text-slate-100" value={typeId} onChange={(e) => switchType(e.target.value)}>
                {mod.types.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs text-slate-400">
              Drawing-faithful sample
              <select
                className="mt-1 w-full rounded border border-slate-600 bg-slate-900 px-2 py-1.5 text-sm text-slate-100"
                value={faithful?.sampleId ?? ''}
                onChange={(e) => e.target.value && loadFaithfulSample(e.target.value)}
              >
                <option value="">— none —</option>
                {FAITHFUL_SAMPLES.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.label}
                  </option>
                ))}
              </select>
            </label>
            {faithfulError && <p className="text-[11px] text-red-300">{faithfulError}</p>}
          </section>

          <ExtractionPanel
            onResult={onExtract}
            request={cropRequest}
            confirmRerun={() => {
              const ask = replaceWarning('rerun', faithful?.corrections ?? 0);
              return !ask || window.confirm(ask);
            }}
          />

          {faithful && (faithful.suggestion || faithful.notes.length > 0) && (
            <section className="space-y-1 rounded border border-slate-700 bg-slate-900/60 p-2 text-[11px] text-slate-300">
              {faithful.suggestion && (
                <>
                  <p>
                    Claude says this detail also matches the preset{' '}
                    <strong>
                      {getModule(faithful.suggestion.discipline).label} — {getSubtype(getModule(faithful.suggestion.discipline), faithful.suggestion.type).label}
                    </strong>
                    . The model above is drawn as the sheet shows it; the preset adds engineering checks but only its own fields.
                  </p>
                  <button className="w-full rounded border border-sky-600 px-2 py-1 font-semibold text-sky-200 hover:bg-sky-900/40" onClick={() => applyPreset(faithful.suggestion!)}>
                    Use preset instead
                  </button>
                </>
              )}
              {faithful.notes.map((s, i) => (
                <p key={i} className="text-slate-400">
                  • {s}
                </p>
              ))}
            </section>
          )}
          {!faithful && presetIssues.length > 0 && (
            <section className="space-y-1 rounded border border-slate-700 bg-slate-900/60 p-2 text-[11px] text-amber-300">
              {presetIssues.map((s, i) => (
                <p key={i}>⚠ {s}</p>
              ))}
            </section>
          )}

          {faithful ? (
            <FaithfulPanel
              model={faithful.model}
              warnings={faithful.warnings}
              crops={faithfulCrops}
              highlight={highlight}
              onHighlight={(ids) => setHighlight(new Set(ids))}
              onAddCrop={(target) => setCropRequest((r) => ({ target, nonce: (r?.nonce ?? 0) + 1 }))}
              onCorrect={(m) => correct(m)}
              corrections={faithful.corrections}
              onUndoAll={() => correct(faithful.original, true)}
            />
          ) : (
          <>
          <div className="flex gap-1 rounded bg-slate-800 p-1 text-xs">
            {(['inputs', 'results'] as const).map((p) => (
              <button key={p} onClick={() => setPanel(p)} className={`flex-1 rounded py-1 font-semibold ${panel === p ? 'bg-slate-950 text-white' : 'text-slate-400'}`}>
                {p === 'inputs' ? 'Parameters' : `Computed${shown && shown.derived.warnings.length ? ` (${shown.derived.warnings.length}⚠)` : ''}`}
              </button>
            ))}
          </div>

          {!result.ok && (
            <div className="rounded border border-red-700 bg-red-950/60 p-2 text-[11px] text-red-200">
              {result.issues.map((i, k) => (
                <p key={k}>
                  {i.path || 'Input'}: {i.message}
                </p>
              ))}
              <p className="mt-1 text-red-300/80">Showing the last valid model.</p>
            </div>
          )}

          {panel === 'inputs' ? (
            <ParamForm schema={sub.schema} params={params} onChange={setField} sources={sources} invalidPaths={invalidPaths} />
          ) : (
            shown && (
              <section className="space-y-2">
                {shown.derived.warnings.map((w, i) => (
                  <p key={i} className="rounded border border-amber-700 bg-amber-950/50 p-2 text-[11px] text-amber-200">
                    ⚠ {w}
                  </p>
                ))}
                <table className="w-full text-xs">
                  <tbody>
                    {shown.derived.rows.map((r) => (
                      <tr key={r.key} className="border-b border-slate-800">
                        <td className="py-1 pr-2 text-slate-400">{r.label}</td>
                        <td className="py-1 text-right font-mono text-slate-100">
                          {r.value}
                          {r.unit ? ` ${r.unit}` : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )
          )}
          </>
          )}
        </div>
      </aside>

      {/* Viewport */}
      <main className="relative order-1 h-[62vh] min-h-[320px] w-full md:order-2 md:h-full md:flex-1">
        {displayScene ? (
          <Viewport
            ref={viewport}
            scene={displayScene}
            layers={faithful ? layers : { ...layers, phases: true }}
            highlight={faithful ? highlight : undefined}
            onPick={faithful ? (ref) => setHighlight(new Set(ref ? [ref] : [])) : undefined}
            showGrid={showGrid}
            camera={camera}
          />
        ) : (
          <div className="grid h-full place-items-center text-slate-400">Fix the highlighted inputs to build the model.</div>
        )}

        <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-start gap-2 p-2">
          <div className="pointer-events-auto flex overflow-hidden rounded-md border border-slate-300 bg-white/95 text-xs shadow">
            {CAMERAS.map((c) => (
              <button key={c.id} onClick={() => reframe(c.id)} className={`px-2.5 py-1.5 font-semibold ${camera.preset === c.id ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'}`}>
                {c.label}
              </button>
            ))}
          </div>
          {faithful && (
            <div className="pointer-events-auto flex overflow-hidden rounded-md border border-slate-300 bg-white/95 text-xs shadow" role="group" aria-label="Before and after">
              {STAGES.map((st) => (
                <button key={st.id} onClick={() => setStage(st.id)} aria-pressed={stage === st.id} className={`px-2.5 py-1.5 font-semibold ${stage === st.id ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'}`}>
                  {st.label}
                </button>
              ))}
            </div>
          )}
          <div className="pointer-events-auto flex overflow-hidden rounded-md border border-slate-300 bg-white/95 text-xs shadow">
            {(
              [
                ['Dims', 'dims'],
                ['Labels', 'labels'],
                ['Elev. tags', 'elev'],
                ...(faithful ? ([['Phases', 'phases'], ['Rebar', 'rebar']] as const) : []),
              ] as const
            ).map(([label, key]) => (
              <button
                key={label}
                onClick={() => setLayers((l) => ({ ...l, [key]: !l[key] }))}
                aria-pressed={layers[key]}
                className={`px-2.5 py-1.5 font-semibold ${layers[key] ? 'bg-sky-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
              >
                {label}
              </button>
            ))}
            <button onClick={() => setShowGrid(!showGrid)} aria-pressed={showGrid} className={`px-2.5 py-1.5 font-semibold ${showGrid ? 'bg-sky-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
              Grid
            </button>
            <select
              className="border-l border-slate-300 bg-transparent px-1 font-semibold text-slate-700"
              value={ve}
              onChange={(e) => {
                setVe(Number(e.target.value));
                setCamera((c) => ({ ...c, nonce: c.nonce + 1 }));
              }}
              aria-label="Vertical exaggeration"
              title="Vertical exaggeration"
            >
              {[1, 2, 5, 10].map((v) => (
                <option key={v} value={v}>
                  V.E. {v}×
                </option>
              ))}
            </select>
          </div>
          <div className="pointer-events-auto ml-auto flex overflow-hidden rounded-md border border-slate-300 bg-white/95 text-xs shadow">
            <button onClick={() => setShowTb((v) => !v)} className="px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-100">
              Title block
            </button>
            <select className="border-l border-slate-300 bg-transparent px-1 text-slate-700" value={res} onChange={(e) => setRes(e.target.value)} aria-label="Export resolution">
              {RESOLUTIONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
            <button onClick={doExport} className="bg-orange-500 px-3 py-1.5 font-bold text-white hover:bg-orange-400">
              Export Presentation PNG
            </button>
          </div>
        </div>

        {showTb && (
          <div className="absolute right-2 top-12 z-10 w-[300px] max-w-[calc(100%-1rem)] space-y-1.5 rounded-md border border-slate-300 bg-white p-3 text-xs text-slate-800 shadow-lg">
            <div className="flex items-center justify-between">
              <h3 className="font-bold">Title block</h3>
              <button className="text-slate-500" onClick={() => setShowTb(false)} aria-label="Close">
                ✕
              </button>
            </div>
            {(
              [
                ['project', 'Project name'],
                ['contractNo', 'Contract / project no.'],
                ['sheet', 'Sheet / detail'],
                ['preparedBy', 'Prepared by'],
                ['company', 'Company'],
                ['date', 'Date'],
                ['note', 'Note'],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="block text-[11px] text-slate-500">
                {label}
                <input className="mt-0.5 w-full rounded border border-slate-300 px-2 py-1 text-xs text-slate-900" value={tb[k]} onChange={(e) => setTb({ ...tb, [k]: e.target.value })} />
              </label>
            ))}
            <label className="block text-[11px] text-slate-500">
              Corner
              <select className="mt-0.5 w-full rounded border border-slate-300 px-2 py-1 text-xs text-slate-900" value={tb.corner} onChange={(e) => setTb({ ...tb, corner: e.target.value as Corner })}>
                <option value="bottom-right">Bottom right</option>
                <option value="bottom-left">Bottom left</option>
                <option value="top-right">Top right</option>
                <option value="top-left">Top left</option>
              </select>
            </label>
          </div>
        )}

        {/* Live title block preview, mirrors the export */}
        <TitlePreview tb={tb} discipline={detailLabel} scaleNote={scaleNote} />

        <div className="pointer-events-none absolute bottom-2 left-2 hidden flex-wrap gap-2 rounded bg-white/85 px-2 py-1 text-[10px] text-slate-700 shadow sm:flex">
          {faithful
            ? phasesShown.map((p) => (
                <span key={p} className="flex items-center gap-1">
                  <span className="inline-block h-2.5 w-2.5 rounded-sm border border-slate-400" style={{ background: PHASE_SWATCH[p] }} />
                  {PHASE_LABEL[p]}
                </span>
              ))
            : LEGEND.map((l) => (
                <span key={l.key} className="flex items-center gap-1">
                  <span className="inline-block h-2.5 w-2.5 rounded-sm border border-slate-400" style={{ background: materialColor(l.key) }} />
                  {l.label}
                </span>
              ))}
        </div>
        {exportMsg && (
          <button className="absolute bottom-10 left-1/2 -translate-x-1/2 rounded bg-slate-900/90 px-3 py-1.5 text-xs text-white shadow" onClick={() => setExportMsg(null)}>
            {exportMsg}
          </button>
        )}
      </main>
    </div>
  );
}

function TitlePreview({ tb, discipline, scaleNote }: { tb: TitleBlock; discipline: string; scaleNote: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const parent = c.parentElement!;
    const draw = () => {
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      const dpr = window.devicePixelRatio || 1;
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
      c.style.width = `${w}px`;
      c.style.height = `${h}px`;
      const ctx = c.getContext('2d')!;
      ctx.clearRect(0, 0, c.width, c.height);
      drawTitleBlock(ctx, c.width, c.height, tb, { discipline, scaleNote });
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(parent);
    return () => ro.disconnect();
  }, [tb, discipline, scaleNote]);
  return <canvas ref={ref} className="pointer-events-none absolute inset-0" aria-hidden />;
}
