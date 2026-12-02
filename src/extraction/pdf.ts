/**
 * PDF → image Blobs (+ text) for extraction. The `sample` capability only accepts images,
 * so PDFs are rendered here in the browser with pdf.js and handed to the Extractor as ordinary image Blobs.
 *
 * pdf.js is bundled (never loaded from a CDN) and loaded lazily on the first PDF. Its worker is a
 * same-origin bundled asset; if a Web Worker cannot start (blocked, or never reports ready),
 * the same worker module is imported onto the main thread instead.
 */
import type { PDFDocumentProxy, PDFPageProxy, PDFWorker } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { chooseRenderScale, cropSizePt, cropToPixels, isBlankPixels, selectTextInRegion, WHOLE_PAGE, type NormRect, type PageSize, type TextItemLike } from './pdfGeometry';

/** Largest PDF accepted. The whole file is read into memory. */
export const MAX_PDF_BYTES = 100 * 1024 * 1024;
/** Default render resolution for a crop; enough for 3/32" dimension text to stay legible. */
export const TARGET_DPI = 200;

export type PdfErrorCode = 'encrypted' | 'parse' | 'blank' | 'too-large' | 'unavailable';

export class PdfError extends Error {
  constructor(
    readonly code: PdfErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'PdfError';
  }
}

export interface PdfPage {
  number: number;
  /** Displayed (rotation applied) size in PDF points. */
  size: PageSize;
  proxy: PDFPageProxy;
}

export interface PdfDocument {
  name: string;
  pageCount: number;
  page(n: number): Promise<PdfPage>;
  /** A small JPEG of page n whose long side is maxPx. */
  thumbnail(n: number, maxPx: number): Promise<Blob>;
  destroy(): void;
}

export interface RenderedRegion {
  blob: Blob;
  width: number;
  height: number;
  /** Resolution actually used; below the target when the image-size limit forced it down. */
  dpi: number;
}

/* ---------------------------------------------------------------- pdf.js loading */

type PdfJs = typeof import('pdfjs-dist');
let lib: Promise<{ pdfjs: PdfJs; worker: PDFWorker }> | null = null;

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e: unknown) => {
        clearTimeout(t);
        reject(e instanceof Error ? e : new Error(String(e)));
      },
    );
  });
}

function loadLib() {
  lib ??= (async () => {
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
    let worker: PDFWorker | null = null;
    try {
      worker = new pdfjs.PDFWorker();
      await withTimeout(worker.promise, 8000);
      return { pdfjs, worker };
    } catch {
      worker?.destroy();
    }
    // Main-thread fallback: the worker module registers globalThis.pdfjsWorker, which pdf.js then uses in-process.
    await import(/* @vite-ignore */ workerUrl);
    worker = new pdfjs.PDFWorker();
    await worker.promise;
    return { pdfjs, worker };
  })().catch((e: unknown) => {
    lib = null;
    throw new PdfError('unavailable', `The PDF reader could not start (${e instanceof Error ? e.message : String(e)}).`);
  });
  return lib;
}

export function isPdfFile(f: File): boolean {
  return f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
}

/* ---------------------------------------------------------------- public API */

export async function loadPdf(file: File): Promise<PdfDocument> {
  if (file.size > MAX_PDF_BYTES) throw new PdfError('too-large', `This PDF is ${(file.size / 1048576).toFixed(0)} MB; the limit is ${MAX_PDF_BYTES / 1048576} MB. Split the set or export just the sheet you need.`);
  const { pdfjs, worker } = await loadLib();
  const data = new Uint8Array(await file.arrayBuffer());
  let doc: PDFDocumentProxy;
  try {
    doc = await pdfjs.getDocument({ data, worker, stopAtErrors: false }).promise;
  } catch (e) {
    const name = e && typeof e === 'object' && 'name' in e ? String((e as { name: unknown }).name) : '';
    if (name === 'PasswordException') throw new PdfError('encrypted', 'This PDF is password-protected. Open it in a PDF viewer, save an unprotected copy (or print it to PDF), and drop that instead.');
    const detail = e instanceof Error ? e.message : String(e);
    throw new PdfError('parse', `This file could not be read as a PDF (${detail}). Re-export it from the source program or print it to a new PDF.`);
  }

  const pages = new Map<number, Promise<PdfPage>>();
  const page = (n: number) => {
    let p = pages.get(n);
    if (!p) {
      p = doc.getPage(n).then((proxy) => {
        const vp = proxy.getViewport({ scale: 1 });
        return { number: n, size: { width: vp.width, height: vp.height }, proxy };
      });
      pages.set(n, p);
    }
    return p;
  };

  return {
    name: file.name,
    pageCount: doc.numPages,
    page,
    async thumbnail(n, maxPx) {
      const pg = await page(n);
      const scale = maxPx / Math.max(pg.size.width, pg.size.height);
      const canvas = await renderToCanvas(pg, scale, WHOLE_PAGE);
      return toBlob(canvas, 'image/jpeg', 0.8);
    },
    destroy() {
      void doc.destroy();
    },
  };
}

/** Renders `rect` of the page into a new canvas at `scale` pixels per point. */
async function renderToCanvas(page: PdfPage, scale: number, rect: NormRect): Promise<HTMLCanvasElement> {
  const px = cropToPixels(page.size, rect, scale);
  const canvas = document.createElement('canvas');
  canvas.width = px.w;
  canvas.height = px.h;
  const viewport = page.proxy.getViewport({ scale, offsetX: -px.x, offsetY: -px.y });
  await page.proxy.render({ canvas, viewport, background: '#ffffff' }).promise;
  return canvas;
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode the rendered page.'))), type, quality));
}

/**
 * Renders a crop at targetDpi, reduced so its long side stays within maxPx (the sample image limit).
 * Throws PdfError('blank') when nothing visible was drawn.
 */
export async function renderRegion(page: PdfPage, rect: NormRect, targetDpi: number, maxPx: number): Promise<RenderedRegion> {
  const plan = chooseRenderScale(cropSizePt(page.size, rect), targetDpi, maxPx);
  const canvas = await renderToCanvas(page, plan.scale, rect);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (ctx && isBlankPixels(ctx.getImageData(0, 0, canvas.width, canvas.height).data)) {
    throw new PdfError('blank', `Page ${page.number} rendered blank${rect === WHOLE_PAGE ? '' : ' in that area'}. Pick another page or crop, or the PDF may use features this reader can't draw.`);
  }
  return { blob: await toBlob(canvas, 'image/png'), width: canvas.width, height: canvas.height, dpi: plan.dpi };
}

/** Text from the PDF's text layer that falls inside the crop, in reading order. Empty for scanned pages. */
export async function textInRegion(page: PdfPage, rect: NormRect): Promise<string> {
  const content = await page.proxy.getTextContent();
  const vp = page.proxy.getViewport({ scale: 1 });
  const items: TextItemLike[] = content.items.flatMap((i) => ('str' in i ? [i] : []));
  return selectTextInRegion(items, vp.transform, { width: vp.width, height: vp.height }, rect);
}

/** Draws the page into a visible canvas for the crop picker. Returns a cancel function. */
export function drawPage(page: PdfPage, canvas: HTMLCanvasElement, cssWidth: number): { done: Promise<void>; cancel: () => void } {
  const cssHeight = (cssWidth * page.size.height) / page.size.width;
  // Sharp on high-DPI screens, but never more than ~16 MP of canvas when zoomed in on a full sheet.
  const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(16_000_000 / (cssWidth * cssHeight)));
  const scale = (cssWidth / page.size.width) * dpr;
  const viewport = page.proxy.getViewport({ scale });
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  canvas.style.width = `${cssWidth}px`;
  canvas.style.height = `${cssHeight}px`;
  const task = page.proxy.render({ canvas, viewport, background: '#ffffff' });
  return {
    done: task.promise.catch((e: unknown) => {
      if (e && typeof e === 'object' && 'name' in e && (e as { name: unknown }).name === 'RenderingCancelledException') return;
      throw e;
    }),
    cancel: () => task.cancel(),
  };
}
