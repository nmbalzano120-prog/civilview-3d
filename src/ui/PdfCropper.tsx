import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { drawPage, renderRegion, textInRegion, TARGET_DPI, type PdfDocument, type PdfPage } from '../extraction/pdf';
import { chooseRenderScale, cropSizePt, rectFromDrag, WHOLE_PAGE, POINTS_PER_INCH, type NormRect } from '../extraction/pdfGeometry';
import { MAX_IMAGE_DIM, describeSampleError } from '../extraction/extract';

/** One rendered crop, ready to send: an image Blob plus the text layer inside it. */
export interface PdfCrop {
  id: number;
  label: string;
  blob: Blob;
  url: string;
  text: string;
  dpi: number;
  width: number;
  height: number;
}

let nextId = 1;

/** Lazy page thumbnail: renders only once it scrolls into view. */
function Thumb({ doc, n, active, onPick }: { doc: PdfDocument; n: number; active: boolean; onPick: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let live = true;
    let made: string | null = null;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        doc
          .thumbnail(n, 160)
          .then((b) => {
            if (!live) return;
            made = URL.createObjectURL(b);
            setUrl(made);
          })
          .catch(() => live && setFailed(true));
      },
      { rootMargin: '200px' },
    );
    io.observe(el);
    return () => {
      live = false;
      io.disconnect();
      if (made) URL.revokeObjectURL(made);
    };
  }, [doc, n]);

  return (
    <button
      ref={ref}
      onClick={onPick}
      data-page={n}
      className={`flex w-24 shrink-0 flex-col items-center gap-1 rounded p-1 text-[11px] md:w-full ${active ? 'bg-sky-500/20 text-sky-200 ring-2 ring-sky-400' : 'text-slate-400 hover:bg-slate-800'}`}
    >
      <div className="grid aspect-[3/2] w-full place-items-center overflow-hidden rounded bg-white/90">
        {url ? <img src={url} alt={`Page ${n}`} className="max-h-full max-w-full object-contain" /> : <span className="text-[10px] text-slate-500">{failed ? '—' : '…'}</span>}
      </div>
      Page {n}
    </button>
  );
}

const ZOOMS = [1, 1.5, 2, 3];

export function PdfCropper({
  doc,
  cropCount,
  maxCrops,
  hint,
  onAdd,
  onClose,
}: {
  doc: PdfDocument;
  cropCount: number;
  maxCrops: number;
  /** Shown in the header, e.g. what to crop for a reference. */
  hint?: string;
  onAdd: (c: PdfCrop) => void;
  onClose: () => void;
}) {
  const [pageNo, setPageNo] = useState(1);
  const [page, setPage] = useState<PdfPage | null>(null);
  const [zoom, setZoom] = useState(1);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [rect, setRect] = useState<NormRect | null>(null);
  const [drag, setDrag] = useState<{ a: { x: number; y: number }; b: { x: number; y: number } } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const area = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth - 16, h: el.clientHeight - 16 }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    let live = true;
    setPage(null);
    setRect(null);
    setError(null);
    doc
      .page(pageNo)
      .then((p) => live && setPage(p))
      .catch((e: unknown) => live && setError(describeSampleError(e)));
    return () => {
      live = false;
    };
  }, [doc, pageNo]);

  const fitWidth = page && box.w > 0 ? Math.max(120, Math.min(box.w, (box.h * page.size.width) / page.size.height)) : 0;
  const cssWidth = Math.round(fitWidth * zoom);

  useEffect(() => {
    if (!page || !canvas.current || cssWidth <= 0) return;
    const job = drawPage(page, canvas.current, cssWidth);
    job.done.catch((e: unknown) => setError(describeSampleError(e)));
    return job.cancel;
  }, [page, cssWidth]);

  const toNorm = (e: React.PointerEvent) => {
    const r = overlay.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  };

  const shown = drag ? rectFromDrag(drag.a, drag.b, 0) : rect;
  const full = maxCrops - cropCount <= 0;

  const add = async (r: NormRect) => {
    if (!page || full) return;
    setBusy(true);
    setError(null);
    try {
      const [img, text] = await Promise.all([renderRegion(page, r, TARGET_DPI, MAX_IMAGE_DIM), textInRegion(page, r).catch(() => '')]);
      const whole = r === WHOLE_PAGE;
      onAdd({
        id: nextId++,
        label: `Page ${pageNo}${whole ? ' (whole page)' : `, region ${cropCount + 1}`}`,
        blob: img.blob,
        url: URL.createObjectURL(img.blob),
        text,
        dpi: img.dpi,
        width: img.width,
        height: img.height,
      });
      setRect(null);
    } catch (e) {
      setError(describeSampleError(e));
    } finally {
      setBusy(false);
    }
  };

  let info = 'Drag on the page to select the detail, or use the whole page.';
  if (page && shown) {
    const pt = cropSizePt(page.size, shown);
    const plan = chooseRenderScale(pt, TARGET_DPI, MAX_IMAGE_DIM);
    const inch = (v: number) => (v / POINTS_PER_INCH).toFixed(1);
    info = `Crop ${inch(pt.width)}″ × ${inch(pt.height)}″ → ${Math.round(plan.dpi)} dpi${plan.limited ? ' (image size limit; crop tighter if small text is hard to read)' : ''}`;
  } else if (page) {
    const plan = chooseRenderScale(page.size, TARGET_DPI, MAX_IMAGE_DIM);
    if (plan.limited) info = `Whole page would render at only ${Math.round(plan.dpi)} dpi. Drag a crop around the detail for legible dimensions.`;
  }

  return (
    <div className="fixed inset-0 z-50 flex bg-black/70 p-2 md:p-6" role="dialog" aria-modal="true" aria-label="Choose PDF page and crop">
      <div className="flex min-h-0 w-full flex-col overflow-hidden rounded-lg border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl">
        <header className="flex flex-wrap items-center gap-2 border-b border-slate-800 px-3 py-2 text-sm">
          <span className="min-w-0 flex-1 truncate font-semibold" title={doc.name}>
            {doc.name}
          </span>
          <span className="text-xs text-slate-400">
            Page {pageNo} of {doc.pageCount}
          </span>
          {hint && <span className="rounded bg-amber-500/20 px-2 py-0.5 text-xs text-amber-200">{hint}</span>}
          <select className="rounded border border-slate-600 bg-slate-950 px-1.5 py-1 text-xs" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} aria-label="Zoom">
            {ZOOMS.map((z) => (
              <option key={z} value={z}>
                {z === 1 ? 'Fit' : `${z * 100}%`}
              </option>
            ))}
          </select>
          <button className="rounded bg-slate-700 px-2 py-1 text-xs hover:bg-slate-600" onClick={onClose}>
            Done
          </button>
        </header>
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <nav className="flex shrink-0 gap-1 overflow-x-auto border-b border-slate-800 p-2 md:w-36 md:flex-col md:overflow-y-auto md:overflow-x-hidden md:border-b-0 md:border-r" aria-label="Pages">
            {Array.from({ length: doc.pageCount }, (_, i) => (
              <Thumb key={i + 1} doc={doc} n={i + 1} active={pageNo === i + 1} onPick={() => setPageNo(i + 1)} />
            ))}
          </nav>
          <div ref={area} className="min-h-[240px] flex-1 overflow-auto bg-slate-950 p-2">
            {!page && !error && <p className="p-4 text-xs text-slate-400">Loading page…</p>}
            <div className={`relative mx-auto w-fit ${page ? '' : 'hidden'}`}>
              <canvas ref={canvas} className="block bg-white" data-testid="pdf-page" />
              <div
                ref={overlay}
                className="absolute inset-0 cursor-crosshair touch-none select-none overflow-hidden"
                onPointerDown={(e) => {
                  if (busy) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  const p = toNorm(e);
                  setDrag({ a: p, b: p });
                }}
                onPointerMove={(e) => drag && setDrag({ a: drag.a, b: toNorm(e) })}
                onPointerUp={() => {
                  if (!drag) return;
                  setRect(rectFromDrag(drag.a, drag.b));
                  setDrag(null);
                }}
              >
                {shown && (
                  <div
                    data-testid="crop-rect"
                    className="pointer-events-none absolute border-2 border-orange-400 shadow-[0_0_0_9999px_rgba(2,6,23,0.55)]"
                    style={{ left: `${shown.x * 100}%`, top: `${shown.y * 100}%`, width: `${shown.w * 100}%`, height: `${shown.h * 100}%` }}
                  />
                )}
              </div>
            </div>
          </div>
        </div>
        <footer className="flex flex-wrap items-center gap-2 border-t border-slate-800 px-3 py-2 text-xs">
          <p className="min-w-0 flex-1 text-slate-300" aria-live="polite">
            {error ? <span className="text-red-300">{error}</span> : busy ? <span className="text-sky-300">Rendering crop at high resolution…</span> : full ? `${maxCrops} of ${maxCrops} crops added. Remove one to add another.` : info}
          </p>
          <span className="text-slate-400">
            Crops {cropCount}/{maxCrops}
          </span>
          <button className="rounded bg-slate-700 px-2.5 py-1.5 font-semibold hover:bg-slate-600 disabled:opacity-40" disabled={!page || busy || full} onClick={() => add(WHOLE_PAGE)}>
            Use whole page
          </button>
          <button className="rounded bg-orange-500 px-2.5 py-1.5 font-semibold text-white hover:bg-orange-400 disabled:opacity-40" disabled={!page || !rect || busy || full} onClick={() => rect && add(rect)}>
            Add crop
          </button>
        </footer>
      </div>
    </div>
  );
}
