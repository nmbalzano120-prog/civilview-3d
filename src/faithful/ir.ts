import { z } from 'zod';

/**
 * The faithful model: what Claude read from the crops of one detail, before it becomes a SceneSpec.
 * Coordinates are feet in each view's own 2D frame (u across, v up). See GLOSSARY.md for the terms.
 */

const vec2 = z.tuple([z.number().finite(), z.number().finite()]);

export const confidenceSchema = z.enum(['labeled', 'derived', 'scaled']);
export const phaseSchema = z.enum(['existing', 'remove', 'new', 'temporary']);

/** A path vertex. The edge from this vertex to the next is straight, or a circular arc through `arcMid`. */
export const vertexSchema = z.object({
  at: vec2,
  arcMid: vec2.optional(),
  /** How the edge leaving this vertex was obtained. Unstated means it was scaled off the image. */
  conf: confidenceSchema.default('scaled'),
});

export const elementSchema = z.object({
  id: z.string().min(1),
  /** The drawing's name for the region, e.g. "Stone fill (light)". */
  name: z.string().min(1),
  /** A material key, or the drawing's own material text when no key fits. */
  material: z.string().min(1),
  phase: phaseSchema.default('new'),
  /** Extra callout text, e.g. a pay item number. */
  note: z.string().optional(),
  /** Closed outline: the last vertex's edge returns to the first. */
  outline: z.array(vertexSchema).min(3),
});

export const annotationSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['groundLine', 'centerline', 'sawCut', 'constructionJoint', 'waterstop', 'limit', 'other']),
  label: z.string().optional(),
  phase: phaseSchema.optional(),
  path: z.array(vertexSchema).min(2),
});

export const dimensionStringSchema = z
  .object({
    id: z.string().min(1),
    /** u: measured across the view; v: measured vertically. */
    axis: z.enum(['u', 'v']),
    /** Witness points on the drawn objects, in chain order. */
    points: z.array(vec2).min(2),
    /** Each segment's value in feet, as written. */
    values: z.array(z.number().finite().nonnegative()),
    /** Each segment's text exactly as written, e.g. `1'-0" (MIN.)`. */
    labels: z.array(z.string()),
    overall: z.object({ value: z.number().finite().positive(), label: z.string() }).optional(),
    /** Where the dimension line sits: the v of a u-chain, the u of a v-chain. */
    line: z.number().finite().optional(),
    conf: confidenceSchema.default('labeled'),
  })
  .refine((d) => d.values.length === d.points.length - 1 && d.labels.length === d.values.length, {
    message: 'a dimension string needs one value and one label per segment (points - 1)',
  });

export const viewSchema = z.object({
  id: z.string().min(1),
  type: z.enum(['section', 'plan', 'elevation', 'notes', 'barList', 'legend']),
  title: z.string().optional(),
  scale: z.string().optional(),
  /** Length the section runs for, when the drawing states one. */
  length: z.object({ value: z.number().finite().positive(), label: z.string().optional() }).optional(),
  elements: z.array(elementSchema).default([]),
  annotations: z.array(annotationSchema).default([]),
  dimensions: z.array(dimensionStringSchema).default([]),
});

export const faithfulModelSchema = z.object({
  title: z.string().optional(),
  views: z.array(viewSchema).min(1),
});

export type Confidence = z.infer<typeof confidenceSchema>;
export type Vertex = z.infer<typeof vertexSchema>;
export type Element = z.infer<typeof elementSchema>;
export type Annotation = z.infer<typeof annotationSchema>;
export type DimensionString = z.infer<typeof dimensionStringSchema>;
export type View = z.infer<typeof viewSchema>;
export type FaithfulModel = z.infer<typeof faithfulModelSchema>;

export type ParseResult = { ok: true; model: FaithfulModel } | { ok: false; issues: string[] };

export function parseFaithful(raw: unknown): ParseResult {
  const r = faithfulModelSchema.safeParse(raw);
  if (r.success) return { ok: true, model: r.data };
  return { ok: false, issues: r.error.issues.map((i) => `${i.path.join('.') || 'model'}: ${i.message}`) };
}
