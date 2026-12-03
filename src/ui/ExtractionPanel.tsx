import { useCallback, useEffect, useRef, useState } from 'react';
import { MODULES } from '../modules';
import { extractFaithful, sampleExtractor, describeSampleError, cropLimit, MAX_CROPS, type FaithfulExtraction } from '../extraction/extract';
import { buildFaithfulPrompt } from '../extraction/prompt';
import { isPdfFile, loadPdf, type PdfDocument } from '../extraction/pdf';
import { PdfCropper, type PdfCrop } from './PdfCropper';
import { CopyButton } from './CopyButton';
import { progressText, stallHint, startReadTimer, timingLine, withTiming, type ReadTimer, type ReadTiming } from '../extraction/progress';
import type { CropThumb } from './FaithfulPanel';

/** A request from the checklist to crop a referenced note or sheet, then extract again with every crop. */
export interface CropRequest {
  target: string;
  nonce: number;
}

export function ExtractionPanel({
  onResult,
  request,
  confirmRerun,
}: {
  onResult: (r: FaithfulExtraction, crops: CropThumb[]) => void;
  request?: CropRequest | null;
  /** Asked before a re-run replaces the model; false cancels it. */
  confirmRerun?: () => boolean;
}) {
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
  // Several views of one detail, its notes and referenced sheets: up to 4 crops, fewer if the image limit is lower.
  const [maxCrops, setMaxCrops] = useState(MAX_CROPS);
  const [drag, setDrag] = useState(false);
  const abort = useRef<AbortController | null>(null);
  // Claude's reply as it arrives (and the last one kept), so a read can be followed and copied.
  const [reply, setReply] = useState('');
  const [attempt, setAttempt] = useState(1);
  const [startedAt, setStartedAt] = useState(0);
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [busy]);
  // How long each read took, kept with the reply so a copied run carries it.
  const timer = useRef<ReadTimer | null>(null);
  const [timing, setTiming] = useState<ReadTiming | null>(null);
  const [hint, setHint] = useState<string | undefined>();
  const rerunOnAdd = useRef(false);
  const [rerun, setRerun] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let live = true;
    sampleExtractor.available().then((a) => live && setAvailable(a));
    sampleExtractor.maxImages().then((n) => live && setMaxCrops(cropLimit(n)));
    return () => {
      live = false;
    };
  }, []);

  // "Add crop for …" from the checklist: open the picker for that target; adding the crop re-runs extraction.
  useEffect(() => {
    if (!request) return;
    if (!pdf) {
      setStatus({ kind: 'error', text: `To add ${request.target}, open the PDF that has it here, crop it, and extract again.` });
      return;
    }
    if (crops.length >= maxCrops) {
      setStatus({ kind: 'error', text: `To add ${request.target}, remove a crop first: ${maxCrops} is the most per extraction.` });
      return;
    }
    rerunOnAdd.current = true;
    setHint(`Crop ${request.target}, then Add crop: extraction runs again with every crop.`);
    setPicker(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request?.nonce]);

  useEffect(() => {
    if (!rerun) return;
    setRerun(false);
    if (confirmRerun && !confirmRerun()) return;
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rerun]);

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
    setReply('');
    setAttempt(1);
    setStartedAt(Date.now());
    setNow(Date.now());
    setTiming(null);
    abort.current = new AbortController();
    const images: Blob[] = image ? [image] : crops.map((c) => c.blob);
    const t = startReadTimer({ mode, crops: images.length });
    timer.current = t;
    let outcome: 'ok' | 'failed' | 'cancelled' = 'failed';
    try {
      const labels = image ? [image.name] : crops.map((c) => c.label);
      const pdfText = crops.map((c) => ({ label: c.label, text: c.text }));
      const prompt = buildFaithfulPrompt(MODULES, notes, labels, pdfText);
      const r = await extractFaithful(
        sampleExtractor,
        prompt,
        { images, notes, mode },
        MODULES,
        (text) => {
          t.text(text.length);
          setReply(text);
        },
        abort.current.signal,
        (why) => {
          t.retry(why);
          setAttempt(2);
          setReply('');
        },
      );
      outcome = 'ok';
      onResult(r, image ? (preview ? [{ label: image.name, url: preview }] : []) : crops.map((c) => ({ label: c.label, url: c.url })));
      const els = r.model.views.reduce((n, v) => n + v.elements.length, 0);
      const flags = r.model.views.reduce((n, v) => n + v.flags.length, 0);
      setStatus({
        kind: 'ok',
        text: `Read ${els} element${els === 1 ? '' : 's'} in ${r.model.views.length} view${r.model.views.length === 1 ? '' : 's'}${flags ? `, ${flags} flagged` : ''}. Check them against the crops.`,
      });
    } catch (e) {
      // a failed call can carry the partial reply: keep it so it can be copied
      const partial = e && typeof e === 'object' && 'text' in e && typeof (e as { text: unknown }).text === 'string' ? (e as { text: string }).text : '';
      if (partial) {
        t.text(partial.length);
        setReply(partial);
      }
      if (abort.current?.signal.aborted) outcome = 'cancelled';
      setStatus({ kind: 'error', text: describeSampleError(e) });
    } finally {
      setTiming(t.finish(outcome));
      timer.current = null;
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
              {crops.length ? (crops.length < maxCrops ? 'Add another crop / change page' : 'View pages') : 'Pick page and crop'}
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
          {busy ? progressText({ elapsedMs: now - startedAt, chars: reply.length, attempt }) : status.text}
        </p>
      )}
      {busy && stallHint({ elapsedMs: now - startedAt, chars: reply.length, attempt }) && (
        <p className="text-[11px] text-amber-300">{stallHint({ elapsedMs: now - startedAt, chars: reply.length, attempt })}</p>
      )}
      {!busy && timing && (
        <p className="text-[11px] text-slate-400" data-testid="read-timing" title={timing.attempts.map((a) => a.retryReason).filter(Boolean).join('\n') || undefined}>
          ⏱ {timingLine(timing)}
        </p>
      )}
      {(busy || reply || timing) && (
        <CopyButton
          label={busy ? 'Copy reply so far' : "Copy Claude's reply"}
          getText={() => {
            const sofar = timer.current?.sofar() ?? timing;
            const text = reply || '(nothing received yet)';
            return sofar ? withTiming(text, sofar) : text;
          }}
        />
      )}
      {pdf && picker && (
        <PdfCropper
          doc={pdf}
          cropCount={crops.length}
          maxCrops={maxCrops}
          hint={hint}
          onAdd={(c) => {
            setCrops((cs) => [...cs, c]);
            if (rerunOnAdd.current) {
              rerunOnAdd.current = false;
              setHint(undefined);
              setPicker(false);
              setRerun(true);
            } else if (crops.length + 1 >= maxCrops) setPicker(false);
          }}
          onClose={() => {
            // Declining leaves the reference as a flagged label (build Q14).
            rerunOnAdd.current = false;
            setHint(undefined);
            setPicker(false);
          }}
        />
      )}
    </section>
  );
}
