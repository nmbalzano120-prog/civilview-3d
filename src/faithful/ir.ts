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

/** A strip of constant width beside a plan path: curbs, walls, backing. */
export const bandSchema = z.object({
  /** The face line the band is measured from; elevations unfold along it. */
  path: z.array(z.lazy(() => vertexSchema)).min(2),
  width: z.number().finite().positive(),
  /** Which side of the path (looking along it) the band lies on. */
  side: z.enum(['left', 'right']),
  /** Gap between the path and the band's near face. */
  offset: z.number().finite().nonnegative().default(0),
});

export const elementSchema = z
  .object({
  id: z.string().min(1),
  /** The drawing's name for the region, e.g. "Stone fill (light)". */
  name: z.string().min(1),
  /** A material key, or the drawing's own material text when no key fits. */
  material: z.string().min(1),
  phase: phaseSchema.default('new'),
  /** Extra callout text, e.g. a pay item number. */
  note: z.string().optional(),
  /** Closed outline: the last vertex's edge returns to the first. */
  outline: z.array(vertexSchema).min(3).optional(),
  /** Plan elements only: a band instead of an outline. */
  band: bandSchema.optional(),
  /**
   * Plan elements only: a height stated on the drawing (a callout like 2'-6" HIGH), used when no
   * section or elevation draws the element (Q8). `bottom` is its stated bottom level; unstated, it stands on the datum.
   */
  height: z.object({ value: z.number().finite().positive(), label: z.string(), bottom: z.number().finite().optional() }).optional(),
  /** The drawing shows a break line: the element carries on past what is drawn, as drawn. */
  continues: z.enum(['start', 'end', 'both']).optional(),
})
  .refine((e) => (e.outline ? 1 : 0) + (e.band ? 1 : 0) === 1, { message: 'an element needs exactly one of outline or band' });

export const annotationSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['groundLine', 'centerline', 'edge', 'sawCut', 'constructionJoint', 'waterstop', 'limit', 'other']),
  label: z.string().optional(),
  phase: phaseSchema.optional(),
  path: z.array(vertexSchema).min(2),
});

export const dimensionStringSchema = z
  .object({
    id: z.string().min(1),
    /** u: across the view; v: vertically; aligned: point to point; radius: from the centre (first point) to the arc. */
    axis: z.enum(['u', 'v', 'aligned', 'radius']),
    /** Witness points on the drawn objects, in chain order. */
    points: z.array(vec2).min(2),
    /** Each segment's value in feet, as written. */
    values: z.array(z.number().finite().nonnegative()),
    /** Each segment's text exactly as written, e.g. `1'-0" (MIN.)`. */
    labels: z.array(z.string()),
    overall: z.object({ value: z.number().finite().positive(), label: z.string() }).optional(),
    /** Where the dimension line sits: the v of a u-chain, the u of a v-chain, the offset to the left of an aligned one. */
    line: z.number().finite().optional(),
    conf: confidenceSchema.default('labeled'),
  })
  .refine((d) => d.values.length === d.points.length - 1 && d.labels.length === d.values.length, {
    message: 'a dimension string needs one value and one label per segment (points - 1)',
  });

/** Something the drawing refers to that can't be read or isn't on the crops: shown in place, never guessed. */
export const flagSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  at: vec2.optional(),
});

const measured = z.object({ value: z.number().finite().positive(), label: z.string() });

/**
 * A reinforcing or drill-and-grout bar, drawn for presentation only (build Q10, ADR 0002).
 * One point: the bar runs through the section (a dot). Two or more: the bar as drawn in the view, straight legs.
 */
export const barSchema = z.object({
  id: z.string().min(1),
  /** Bar mark as written, e.g. 5BAG01. */
  mark: z.string().optional(),
  /** Callout text when there is no mark, e.g. DRILL AND GROUT VERTICAL BARS (ITEM 586.0201). */
  label: z.string().optional(),
  /** The mark's meaning, read from the bar list or its legend, e.g. "#5, Begin (South) Abutment, galvanized, seq. 01". */
  decoded: z.string().optional(),
  /** Bar size number (#5 = 5/8" diameter). */
  size: z.number().int().min(2).max(18).optional(),
  points: z.array(vec2).min(1),
  /** Every point is a separate bar seen end-on (rows of dots), rather than one bar drawn through the points. */
  endOn: z.boolean().default(false),
  /** Spacing along the run (for a dot, its spacing is drawn in the view itself). */
  spacing: measured.optional(),
  embedment: measured.optional(),
  phase: phaseSchema.default('new'),
});

/** An elevation written on the drawing, e.g. EL. 203.28, at the point it labels. */
export const levelSchema = z.object({
  id: z.string().min(1),
  at: vec2,
  label: z.string().min(1),
});

/** A piece of text on a crop, quoted exactly, with what became of it. */
export const calloutSchema = z.object({
  text: z.string().min(1),
  status: z.enum(['modeled', 'labeled', 'flagged']),
  /** Ids of the elements, lines, dimensions or flags it became. */
  ids: z.array(z.string()).default([]),
});

/** A callout pointing elsewhere ("SEE NOTE 6", "SEE DWG ST-45") that the user can add as another crop. */
export const referenceSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  /** What to crop, e.g. "Note 6 on ST-26" or "DWG ST-45". */
  target: z.string().min(1),
  /** The flag shown in place until the crop is added. */
  flag: z.string().optional(),
});

/** Ties a view to one already placed: a section sweeps along the named line, an elevation unfolds along it. */
export const anchorSchema = z.object({
  /** Id of an annotation or band element in an earlier view. */
  ref: z.string().min(1),
  /** Id of a line in that view the far end is cut along. */
  endCut: z.string().optional(),
  /** Two sections of the same cut: the id of this view's own line that is the same line as "ref". */
  self: z.string().optional(),
  /** The section's +u points left of the line's direction instead of right. */
  flip: z.boolean().default(false),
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
  flags: z.array(flagSchema).default([]),
  anchor: anchorSchema.optional(),
  /** Which attached image (1-based) the view was read from. */
  image: z.number().int().positive().optional(),
  bars: z.array(barSchema).default([]),
  levels: z.array(levelSchema).default([]),
  callouts: z.array(calloutSchema).default([]),
  references: z.array(referenceSchema).default([]),
});

export const faithfulModelSchema = z.object({
  title: z.string().optional(),
  views: z.array(viewSchema).min(1),
});

export type Confidence = z.infer<typeof confidenceSchema>;
export type Vertex = z.infer<typeof vertexSchema>;
export type Band = z.infer<typeof bandSchema>;
export type Flag = z.infer<typeof flagSchema>;
export type Anchor = z.infer<typeof anchorSchema>;
export type Callout = z.infer<typeof calloutSchema>;
export type Bar = z.infer<typeof barSchema>;
export type Level = z.infer<typeof levelSchema>;
export type Reference = z.infer<typeof referenceSchema>;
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
