import { useCallback, useEffect, useRef, useState } from 'react';
import { MODULES } from '../modules';
import { buildPrompt, parseExtraction, sampleExtractor, describeSampleError, type ExtractionResult } from '../extraction/extract';
import { isPdfFile, loadPdf, type PdfDocument } from '../extraction/pdf';
import { PdfCropper, type PdfCrop } from './PdfCropper';

/** Crops per PDF extraction (for example a typical section plus its notes block). The sample image limit still applies. */
const MAX_PDF_CROPS = 2;

export function ExtractionPanel({ onResult }: { onResult: (r: ExtractionResult) => void }) {
  const [image, setImage] = useState<File | null>(null);
  const [pdf, setPdf] = useState<PdfDocument | null>(null);
  const [crops, setCrops] = useState<PdfCrop[]>([]);
  const [picker, setPicker] = useState(false);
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

  const clearPdf = useCallback(() => {
    setPdf((d) => {
      d?.destroy();
      return null;
    });
    setCrops((cs) => {
      cs.forEach((c) => URL.revokeObjectURL(c.url));
      return [];
    });
    setPicker(false);
  }, []);

  const accept = useCallback(
    (f: File | null | undefined) => {
      if (!f) return;
      if (isPdfFile(f)) {
        clearPdf();
        setImage(null);
        setStatus({ kind: 'info', text: `Opening ${f.name}…` });
        loadPdf(f)
          .then((d) => {
            setPdf(d);
            setPicker(true);
            setStatus(null);
          })
          .catch((e: unknown) => setStatus({ kind: 'error', text: describeSampleError(e) }));
        return;
      }
      if (!/^image\/(png|jpe?g|webp)$/.test(f.type)) {
        setStatus({ kind: 'error', text: 'Use a PNG, JPG or PDF file.' });
        return;
      }
      clearPdf();
      setImage(f);
      setStatus(null);
    },
    [clearPdf],
  );

  useEffect(() => clearPdf, [clearPdf]);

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
      const item = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith('image/') || i.type === 'application/pdf');
      if (item) accept(item.getAsFile());
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [accept]);

  const run = async () => {
    if (pdf && !crops.length) {
      setStatus({ kind: 'error', text: 'Pick a page and add a crop (or use the whole page) first.' });
      return;
    }
    if (!image && !pdf && !notes.trim()) {
      setStatus({ kind: 'error', text: 'Add a drawing image or PDF, or paste some callouts first.' });
      return;
    }
    setBusy(true);
    setStatus({ kind: 'info', text: 'Reading the drawing…' });
    abort.current = new AbortController();
    try {
      const images: Blob[] = image ? [image] : crops.map((c) => c.blob);
      const pdfText = crops.map((c) => ({ label: c.label, text: c.text }));
      const prompt = buildPrompt(MODULES, notes, images.length > 0, pdfText);
      const text = await sampleExtractor.run(prompt, { images, notes, mode }, undefined, abort.current.signal);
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
        {pdf ? (
          <div className="w-full space-y-1.5 text-left" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-1">
              <span className="min-w-0 flex-1 truncate text-slate-300" title={pdf.name}>
                📄 {pdf.name} · {pdf.pageCount} page{pdf.pageCount === 1 ? '' : 's'}
              </span>
              <button className="rounded bg-slate-800 px-1.5 text-[11px] text-slate-200" onClick={clearPdf} aria-label="Remove PDF">
                ✕
              </button>
            </div>
            {crops.length > 0 && (
              <div className="grid grid-cols-2 gap-1.5" data-testid="crop-previews">
                {crops.map((c) => (
                  <figure key={c.id} className="relative rounded bg-slate-900 p-1">
                    <img src={c.url} alt={c.label} className="mx-auto max-h-32 rounded bg-white object-contain" />
                    <figcaption className="mt-0.5 truncate text-[10px] text-slate-400" title={`${c.width}×${c.height}px at ${Math.round(c.dpi)} dpi`}>
                      {c.label} · {Math.round(c.dpi)} dpi{c.text ? ' · text layer' : ''}
                    </figcaption>
                    <button
                      className="absolute right-1 top-1 rounded bg-slate-900/80 px-1.5 text-[11px] text-slate-200"
                      aria-label={`Remove ${c.label}`}
                      onClick={() => {
                        URL.revokeObjectURL(c.url);
                        setCrops((cs) => cs.filter((x) => x.id !== c.id));
                      }}
                    >
                      ✕
                    </button>
                  </figure>
                ))}
              </div>
            )}
            <button className="w-full rounded border border-slate-600 px-2 py-1 text-[11px] text-slate-200 hover:border-slate-400" onClick={() => setPicker(true)}>
              {crops.length ? (crops.length < MAX_PDF_CROPS ? 'Add another crop / change page' : 'View pages') : 'Pick page and crop'}
            </button>
          </div>
        ) : preview ? (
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
            Drop a PNG/JPG detail or a PDF sheet/set, click to browse,
            <br />
            or paste a screenshot (Ctrl/⌘+V)
          </span>
        )}
        <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp,application/pdf,.pdf" className="hidden" onChange={(e) => {
            accept(e.target.files?.[0]);
            e.target.value = '';
          }} />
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
      {pdf && picker && (
        <PdfCropper
          doc={pdf}
          cropCount={crops.length}
          maxCrops={MAX_PDF_CROPS}
          onAdd={(c) => {
            setCrops((cs) => [...cs, c]);
            if (crops.length + 1 >= MAX_PDF_CROPS) setPicker(false);
          }}
          onClose={() => setPicker(false)}
        />
      )}
    </section>
  );
}
