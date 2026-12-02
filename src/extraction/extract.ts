import { z } from 'zod';
import type { DisciplineId, DisciplineModule, Params, ParamValue } from '../core/types';
import { describeObject, type FieldInfo } from '../core/fields';

export type FieldSource = 'ai' | 'default' | 'user' | 'preset';

export interface ExtractionResult {
  discipline: DisciplineId;
  type: string;
  params: Params;
  sources: Record<string, FieldSource>;
  confidence: Record<string, string>;
  assumptions: string[];
  unmapped: string[];
  issues: string[];
}

export interface ExtractInput {
  images: Blob[];
  notes: string;
  mode: 'accurate' | 'fast';
}

/** Anything that can turn an image/notes into raw model text. Swappable (claude.ai sample now; direct API later). */
export interface Extractor {
  available(): Promise<boolean>;
  run(prompt: string, input: ExtractInput, onText?: (t: string) => void, signal?: AbortSignal): Promise<string>;
}

/* ---------------------------------------------------------------- prompt */

function fieldLine(f: FieldInfo, indent = '    '): string {
  const unit = f.meta.unit ? ` [${f.meta.unit}]` : '';
  const help = f.meta.help ? ` — ${f.meta.help}` : '';
  switch (f.type.kind) {
    case 'number':
      return `${indent}"${f.key}": ${f.type.int ? 'integer' : 'number'}${unit} ${f.meta.label}, range ${f.type.min}..${f.type.max}${help}`;
    case 'enum':
      return `${indent}"${f.key}": one of ${f.type.options.map((o) => `"${o}"`).join(' | ')} — ${f.meta.label}${help}`;
    case 'boolean':
      return `${indent}"${f.key}": boolean — ${f.meta.label}${help}`;
    case 'string':
      return `${indent}"${f.key}": string — ${f.meta.label}${help}`;
    case 'list': {
      const items = describeObject(f.type.item).map((x) => fieldLine(x, indent + '    ')).join('\n');
      return `${indent}"${f.key}": array (${f.type.min}..${f.type.max} items) — ${f.meta.label}${help}. Each item:\n${items}`;
    }
  }
}

/** Text pulled from a PDF's text layer for one crop. */
export interface PdfTextRegion {
  /** For example "Page 3, region 1". */
  label: string;
  text: string;
}

export const PDF_TEXT_HEADING = 'Text extracted from the PDF region (exact values)';

export function buildPrompt(modules: DisciplineModule[], notes: string, hasImage: boolean, pdfText: PdfTextRegion[] = []): string {
  const regions = pdfText.filter((r) => r.text.trim());
  const catalog = modules
    .map((m) => {
      const types = m.types
        .map((t) => `  type "${t.id}" (${t.label}):\n${describeObject(t.schema).map((f) => fieldLine(f)).join('\n')}`)
        .join('\n');
      return `DISCIPLINE "${m.id}" — ${m.description}\n  Conventions: ${m.extractionHints}\n${types}`;
    })
    .join('\n\n');
  return [
    'You are a heavy-civil engineering plan reader. Extract exact geometry from the drawing and notes so it can be modeled in 3D.',
    hasImage ? 'One or more images of a civil detail / plan sheet are attached (PDF pages are attached as rendered crops).' : 'No image is attached; use the notes only.',
    '',
    'Rules:',
    '- Pick the ONE discipline and type that best matches the detail.',
    '- Units: US customary. Feet for lengths and elevations unless a field says [in]. Convert feet-inches (6\'-6" = 6.5). Percent as a number (2% = 2).',
    '- Use values that are written on the drawing or in the notes. Do not invent dimensions. Omit a field (do not guess) when it is not shown; defaults will be applied.',
    '- Read elevations to two decimals exactly as labeled.',
    '- For every field you include, give a confidence of "high" (clearly labeled), "medium" (derived/scaled from other labels), or "low".',
    '- Record any assumption you made, and any callouts you could not map to a field.',
    ...(regions.length
      ? [`- The section "${PDF_TEXT_HEADING}" below is the PDF's own text layer for the attached crop(s). It is authoritative: when a number there conflicts with what you read from the image, use the number from that text. Use the image to tell which value belongs to which dimension.`]
      : []),
    '',
    'Reply with ONLY a JSON object, no prose and no code fences, in exactly this shape:',
    '{"discipline": "<id>", "type": "<type id>", "params": { <field>: <value>, ... }, "confidence": { <field>: "high"|"medium"|"low" }, "assumptions": ["..."], "unmapped": ["..."]}',
    '',
    'Available disciplines, types, and fields:',
    catalog,
    '',
    'Notes / spec callouts from the user:',
    notes.trim() ? notes.trim() : '(none)',
    ...(regions.length ? ['', `${PDF_TEXT_HEADING}:`, ...regions.flatMap((r) => [`--- ${r.label} ---`, r.text.trim()])] : []),
  ].join('\n');
}

/* ---------------------------------------------------------------- parse */

/** Pull the first JSON object out of model text (tolerates code fences or stray prose). */
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1]! : text;
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('No JSON object found in the response.');
  return JSON.parse(body.slice(start, end + 1));
}

function coerce(v: unknown): unknown {
  if (typeof v === 'string') {
    const t = v.trim().replace(/,/g, '');
    if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
    if (t === 'true' || t === 'false') return t === 'true';
  }
  if (Array.isArray(v)) return v.map((item) => (item && typeof item === 'object' ? Object.fromEntries(Object.entries(item).map(([k, x]) => [k, coerce(x)])) : item));
  return v;
}

const responseShape = z.object({
  discipline: z.string(),
  type: z.string().optional(),
  params: z.record(z.unknown()).default({}),
  confidence: z.record(z.string()).default({}),
  assumptions: z.array(z.string()).default([]),
  unmapped: z.array(z.string()).default([]),
});

/**
 * Validates a model response against the module registry. Each field is checked on its own:
 * valid values are kept and marked "ai"; missing or invalid ones fall back to the type's first preset ("default").
 */
export function parseExtraction(text: string, modules: DisciplineModule[]): ExtractionResult {
  const raw = responseShape.parse(extractJson(text));
  const mod = modules.find((m) => m.id === raw.discipline);
  if (!mod) throw new Error(`Unknown discipline "${raw.discipline}" in response.`);
  const issues: string[] = [];
  let sub = mod.types.find((t) => t.id === raw.type);
  if (!sub) {
    sub = mod.types[0]!;
    issues.push(`Type "${raw.type ?? ''}" not recognized; using "${sub.id}".`);
  }
  const base = mod.presets.find((p) => p.type === sub!.id)?.params ?? {};
  const params: Params = {};
  const sources: Record<string, FieldSource> = {};
  for (const f of describeObject(sub.schema)) {
    const given = raw.params[f.key];
    if (given !== undefined && given !== null) {
      const ok = f.schema.safeParse(coerce(given));
      if (ok.success) {
        params[f.key] = ok.data as ParamValue;
        sources[f.key] = 'ai';
        continue;
      }
      issues.push(`${f.meta.label}: value ${JSON.stringify(given)} is invalid (${ok.error.issues[0]?.message ?? 'invalid'}); using default.`);
    }
    params[f.key] = structuredClone(base[f.key]) as ParamValue;
    sources[f.key] = 'default';
  }
  const known = new Set(describeObject(sub.schema).map((f) => f.key));
  const extra = Object.keys(raw.params).filter((k) => !known.has(k));
  if (extra.length) issues.push(`Ignored unknown fields: ${extra.join(', ')}.`);
  return {
    discipline: mod.id,
    type: sub.id,
    params,
    sources,
    confidence: raw.confidence,
    assumptions: raw.assumptions,
    unmapped: raw.unmapped,
    issues,
  };
}

/* ---------------------------------------------------------------- claude.ai sample extractor */

interface SampleFn {
  (input: string, opts?: Record<string, unknown>): Promise<{ text: string; truncated: boolean; modelApplied?: string }>;
  limits(): Promise<{ images?: { maxCount: number; maxInputBytes: number; mediaTypes: string[] } }>;
}

declare global {
  interface Window {
    claude?: { use(name: string): Promise<unknown> };
  }
}

let samplePromise: Promise<SampleFn | null> | null = null;
function getSample(): Promise<SampleFn | null> {
  if (!samplePromise) {
    samplePromise = window.claude?.use ? (window.claude.use('sample') as Promise<SampleFn | null>).catch(() => null) : Promise.resolve(null);
  }
  return samplePromise;
}

/** Long-side pixel limit for images sent to `sample`. PDF crops are rendered to fit within it. */
export const MAX_IMAGE_DIM = 2400;

/** Downscale large images to keep within upload limits while preserving legibility of small callouts. */
async function prepareImage(blob: Blob, maxBytes: number): Promise<Blob> {
  const maxDim = MAX_IMAGE_DIM;
  const bmp = await createImageBitmap(blob);
  const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
  if (scale === 1 && blob.size <= maxBytes && (blob.type === 'image/png' || blob.type === 'image/jpeg')) return blob;
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  for (const q of [0.92, 0.85, 0.75, 0.6]) {
    const out = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', q));
    if (out && out.size <= maxBytes) return out;
  }
  throw new Error('Image is too large even after downscaling.');
}

export const sampleExtractor: Extractor = {
  async available() {
    return (await getSample()) !== null;
  },
  async run(prompt, input, onText, signal) {
    const sample = await getSample();
    if (!sample) throw new Error('Claude extraction is not available in this view.');
    const opts: Record<string, unknown> = {
      modelTier: input.mode === 'accurate' ? 'complex' : 'quick',
      signal,
      cache: false,
      onText: onText ? (u: { text: string }) => onText(u.text) : undefined,
    };
    if (input.mode === 'accurate') opts.model = 'claude-opus-5-5';
    if (input.images.length) {
      const lim = (await sample.limits()).images;
      if (!lim) throw new Error('Image input is not available here; paste the callouts as text instead.');
      if (input.images.length > lim.maxCount) throw new Error(`This view accepts ${lim.maxCount} image${lim.maxCount === 1 ? '' : 's'} per extraction; remove ${input.images.length - lim.maxCount}.`);
      const imgs = await Promise.all(input.images.map((b) => prepareImage(b, lim.maxInputBytes)));
      opts.images = imgs;
    }
    const res = await sample(prompt, opts);
    if (res.truncated) throw new Error('The response was cut off. Try a tighter crop of the detail.');
    return res.text;
  },
};

export function describeSampleError(e: unknown): string {
  if (e instanceof Error && e.name === 'PdfError') return e.message;
  if (e && typeof e === 'object' && 'code' in e) {
    const code = String((e as { code: unknown }).code);
    const msg = 'message' in e ? String((e as { message: unknown }).message) : '';
    switch (code) {
      case 'not_granted':
        return 'Permission to ask Claude was declined. Presets and manual entry still work.';
      case 'rate_limited':
        return 'Rate limited. Wait a minute and try again.';
      case 'image_rejected':
        return 'The image was rejected. Try a PNG/JPG crop of the detail.';
      case 'images_unavailable':
        return 'Image input is not available here; paste the callouts as text instead.';
      case 'cancelled':
        return 'Extraction cancelled.';
      default:
        return `${code}: ${msg}`;
    }
  }
  return e instanceof Error ? e.message : String(e);
}
