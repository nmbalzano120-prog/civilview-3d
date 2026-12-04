import { z } from 'zod';
import type { DisciplineId, DisciplineModule, Params, ParamValue } from '../core/types';
import { describeObject } from '../core/fields';
import { parseFaithful, type FaithfulModel } from '../faithful/ir';

export type FieldSource = 'ai' | 'default' | 'user' | 'preset';

/** A subtype Claude says the drawing also matches, with its params checked field by field. Never applied on its own. */
export interface PresetSuggestion {
  discipline: DisciplineId;
  type: string;
  params: Params;
  sources: Record<string, FieldSource>;
  /** Fields that were invalid and fell back to the preset default. */
  issues: string[];
}

/** What extraction returns (build Q11): always a faithful model, sometimes a preset suggestion too. */
export interface FaithfulExtraction {
  mode: 'faithful';
  model: FaithfulModel;
  presetSuggestion?: PresetSuggestion;
  /** Things dropped from the reply, such as a suggestion naming an unknown type. */
  notes: string[];
}

export interface ExtractInput {
  images: Blob[];
  notes: string;
  mode: 'accurate' | 'fast';
}

/** Anything that can turn images and notes into raw model text. Swappable (claude.ai sample now; direct API later). */
export interface Extractor {
  available(): Promise<boolean>;
  /** Images allowed per call, or null when unknown. */
  maxImages(): Promise<number | null>;
  run(prompt: string, input: ExtractInput, onText?: (t: string) => void, signal?: AbortSignal): Promise<string>;
}

/** The model Accurate reads use, in the app and in the test-only scoring reads (Q20), named once. */
export const ACCURATE_MODEL = 'claude-opus-5-5';

/** Crops per extraction (build Q15): up to 4, fewer if the image limit is lower. */
export const MAX_CROPS = 4;

export function cropLimit(maxImages: number | null): number {
  return maxImages === null ? MAX_CROPS : Math.max(1, Math.min(MAX_CROPS, maxImages));
}

/** The reply was cut off before the end. */
export class TruncatedError extends Error {
  constructor() {
    super('The response was cut off.');
    this.name = 'TruncatedError';
  }
}

/** The reply couldn't be read as a faithful model. `issues` says why, so the question can be put again. */
export class FaithfulReplyError extends Error {
  constructor(public issues: string[]) {
    super(`The reply couldn't be read as a model: ${issues.slice(0, 3).join('; ')}${issues.length > 3 ? ` (+${issues.length - 3} more)` : ''}`);
    this.name = 'FaithfulReplyError';
  }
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

const suggestionShape = z.object({
  discipline: z.string(),
  type: z.string(),
  params: z.record(z.unknown()).default({}),
});

/**
 * Checks a preset suggestion against the module registry. An unknown discipline or type rejects it
 * (no fallback to the first type). Each field is checked on its own: valid values are kept ("ai"),
 * missing or invalid ones take the type's first preset value ("default").
 */
export function parsePresetSuggestion(raw: unknown, modules: DisciplineModule[]): { ok: true; result: PresetSuggestion } | { ok: false; reason: string } {
  const shape = suggestionShape.safeParse(raw);
  if (!shape.success) return { ok: false, reason: 'the preset suggestion was malformed' };
  const r = shape.data;
  const mod = modules.find((m) => m.id === r.discipline);
  if (!mod) return { ok: false, reason: `the suggested discipline "${r.discipline}" doesn't exist` };
  const sub = mod.types.find((t) => t.id === r.type);
  if (!sub) return { ok: false, reason: `the suggested type "${r.type}" isn't a ${mod.label} type` };
  const base = mod.presets.find((p) => p.type === sub.id)?.params ?? {};
  const params: Params = {};
  const sources: Record<string, FieldSource> = {};
  const issues: string[] = [];
  for (const f of describeObject(sub.schema)) {
    const given = r.params[f.key];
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
  const extra = Object.keys(r.params).filter((k) => !known.has(k));
  if (extra.length) issues.push(`Ignored unknown fields: ${extra.join(', ')}.`);
  return { ok: true, result: { discipline: mod.id, type: sub.id, params, sources, issues } };
}

const replyShape = z.object({ model: z.unknown(), presetSuggestion: z.unknown().optional() });

/** Read a faithful reply. Throws FaithfulReplyError (with the issues) when the model itself is unusable. */
export function parseFaithfulExtraction(text: string, modules: DisciplineModule[]): FaithfulExtraction {
  let json: unknown;
  try {
    json = extractJson(text);
  } catch (e) {
    throw new FaithfulReplyError([e instanceof Error ? e.message : String(e)]);
  }
  const reply = replyShape.safeParse(json);
  if (!reply.success || reply.data.model === undefined) throw new FaithfulReplyError(['the reply has no "model"']);
  const m = parseFaithful(reply.data.model);
  if (!m.ok) throw new FaithfulReplyError(m.issues.map((i) => `model.${i}`));
  const notes: string[] = [];
  let presetSuggestion: PresetSuggestion | undefined;
  if (reply.data.presetSuggestion !== undefined && reply.data.presetSuggestion !== null) {
    const s = parsePresetSuggestion(reply.data.presetSuggestion, modules);
    if (s.ok) presetSuggestion = s.result;
    else notes.push(`Preset suggestion dropped: ${s.reason}.`);
  }
  return { mode: 'faithful', model: m.model, presetSuggestion, notes };
}

/**
 * Ask once; if the reply is invalid or cut off, ask once more for compact JSON, naming what was wrong (build Q15).
 * Any other failure (declined, rate limited, cancelled) is passed straight through.
 */
export async function extractFaithful(
  extractor: Extractor,
  prompt: string,
  input: ExtractInput,
  modules: DisciplineModule[],
  onText?: (t: string) => void,
  signal?: AbortSignal,
  /** Called before asking again, with why the first reply wasn't usable. */
  onRetry?: (why: string) => void,
): Promise<FaithfulExtraction> {
  let why: string;
  try {
    return parseFaithfulExtraction(await extractor.run(prompt, input, onText, signal), modules);
  } catch (e) {
    if (e instanceof TruncatedError) why = 'Your previous reply was cut off before the end.';
    else if (e instanceof FaithfulReplyError) why = `Your previous reply was not valid: ${e.issues.slice(0, 12).map((i) => i.replace(/\.+$/, '')).join('; ')}.`;
    else throw e;
  }
  onRetry?.(why);
  const again = `${prompt}\n\n${why} Reply again with the whole JSON object, compact: no indentation or line breaks, short ids, coordinates to 3 decimals, and leave out optional fields that don't apply.`;
  try {
    return parseFaithfulExtraction(await extractor.run(again, input, onText, signal), modules);
  } catch (e) {
    if (e instanceof TruncatedError) throw new Error('The reply was cut off twice. Try tighter crops.');
    throw e;
  }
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
  async maxImages() {
    const sample = await getSample();
    if (!sample) return null;
    try {
      return (await sample.limits()).images?.maxCount ?? 0;
    } catch {
      return null;
    }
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
    if (input.mode === 'accurate') opts.model = ACCURATE_MODEL;
    if (input.images.length) {
      const lim = (await sample.limits()).images;
      if (!lim) throw new Error('Image input is not available here; paste the callouts as text instead.');
      if (input.images.length > lim.maxCount) throw new Error(`This view accepts ${lim.maxCount} image${lim.maxCount === 1 ? '' : 's'} per extraction; remove ${input.images.length - lim.maxCount}.`);
      const imgs = await Promise.all(input.images.map((b) => prepareImage(b, lim.maxInputBytes)));
      opts.images = imgs;
    }
    const res = await sample(prompt, opts);
    if (res.truncated) throw new TruncatedError();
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
