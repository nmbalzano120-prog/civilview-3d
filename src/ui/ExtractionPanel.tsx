import { useCallback, useEffect, useRef, useState } from 'react';
import { MODULES } from '../modules';
import { buildPrompt, parseExtraction, sampleExtractor, describeSampleError, type ExtractionResult } from '../extraction/extract';

export function ExtractionPanel({ onResult }: { onResult: (r: ExtractionResult) => void }) {
  const [image, setImage] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [mode, setMode] = useState<'accurate' | 'fast'>('accurate');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ kind: 'info' | 'error' | 'ok'; text: string } | null>(null);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [drag, setDrag] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let live = true;
    sampleExtractor.available().then((a) => live && setAvailable(a));
    return () => {
      live = false;
    };
  }, []);

  const accept = useCallback((f: File | null | undefined) => {
    if (!f) return;
    if (!/^image\/(png|jpe?g|webp)$/.test(f.type)) {
      setStatus({ kind: 'error', text: 'Use a PNG or JPG image.' });
      return;
    }
    setImage(f);
    setStatus(null);
  }, []);

  useEffect(() => {
    if (!image) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(image);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const item = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith('image/'));
      if (item) accept(item.getAsFile());
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [accept]);

  const run = async () => {
    if (!image && !notes.trim()) {
      setStatus({ kind: 'error', text: 'Add a drawing image or paste some callouts first.' });
      return;
    }
    setBusy(true);
    setStatus({ kind: 'info', text: 'Reading the drawing…' });
    abort.current = new AbortController();
    try {
      const prompt = buildPrompt(MODULES, notes, !!image);
      const text = await sampleExtractor.run(prompt, { images: image ? [image] : [], notes, mode }, undefined, abort.current.signal);
      const r = parseExtraction(text, MODULES);
      onResult(r);
      const n = Object.values(r.sources).filter((s) => s === 'ai').length;
      setStatus({ kind: 'ok', text: `Read ${n} field${n === 1 ? '' : 's'} as ${r.discipline} / ${r.type}. Green dots = from drawing, amber = defaults to verify.` });
    } catch (e) {
      setStatus({ kind: 'error', text: describeSampleError(e) });
    } finally {
      setBusy(false);
      abort.current = null;
    }
  };

  return (
    <section className="space-y-2">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Drawing → 3D</h2>
      <div
        role="button"
        tabIndex={0}
        onClick={() => fileInput.current?.click()}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && fileInput.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          accept(e.dataTransfer.files[0]);
        }}
        className={`flex min-h-[88px] cursor-pointer items-center justify-center rounded border-2 border-dashed p-2 text-center text-xs transition ${
          drag ? 'border-sky-400 bg-sky-400/10' : 'border-slate-600 hover:border-slate-400'
        }`}
      >
        {preview ? (
          <div className="relative w-full">
            <img src={preview} alt="Uploaded drawing" className="mx-auto max-h-40 rounded object-contain" />
            <button
              className="absolute right-1 top-1 rounded bg-slate-900/80 px-1.5 text-[11px] text-slate-200"
              onClick={(e) => {
                e.stopPropagation();
                setImage(null);
              }}
            >
              ✕
            </button>
          </div>
        ) : (
          <span className="text-slate-400">
            Drop a PNG/JPG detail sheet, click to browse,
            <br />
            or paste a screenshot (Ctrl/⌘+V)
          </span>
        )}
        <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => accept(e.target.files?.[0])} />
      </div>
      <textarea
        className="h-20 w-full resize-y rounded border border-slate-600 bg-slate-900 px-2 py-1 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
        placeholder={'Spec callouts / notes, e.g.\n55 MPH, 3 lanes, close right lane, PCB 20\' sections, 20:1 flare'}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
      />
      <div className="flex items-center gap-2">
        <select className="rounded border border-slate-600 bg-slate-900 px-1.5 py-1 text-xs text-slate-200" value={mode} onChange={(e) => setMode(e.target.value as 'accurate' | 'fast')} title="Accurate uses Opus; Fast uses a quicker model">
          <option value="accurate">Accurate</option>
          <option value="fast">Fast</option>
        </select>
        {busy ? (
          <button className="flex-1 rounded bg-slate-600 px-3 py-1.5 text-sm font-semibold text-white" onClick={() => abort.current?.abort()}>
            Cancel
          </button>
        ) : (
          <button
            className="flex-1 rounded bg-orange-500 px-3 py-1.5 text-sm font-semibold text-white hover:bg-orange-400 disabled:cursor-not-allowed disabled:opacity-40"
            disabled={available === false}
            onClick={run}
          >
            Extract with Claude
          </button>
        )}
      </div>
      {available === false && <p className="text-[11px] text-amber-300">Claude extraction is available when this app is opened as a claude.ai artifact. Presets and manual entry work everywhere.</p>}
      {status && (
        <p className={`text-[11px] ${status.kind === 'error' ? 'text-red-300' : status.kind === 'ok' ? 'text-emerald-300' : 'text-sky-300'}`} aria-live="polite">
          {busy && <span className="mr-1 inline-block h-2 w-2 animate-pulse rounded-full bg-sky-300" />}
          {status.text}
        </p>
      )}
    </section>
  );
}
