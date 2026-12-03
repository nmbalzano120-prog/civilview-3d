import type { z } from 'zod';

/** World convention: 1 unit = 1 ft. +X = along alignment (station), +Y = elevation, +Z = right of centerline. */
export type Vec2 = [number, number];
export type Vec3 = [number, number, number];

export const MATERIAL_KEYS = [
  'asphalt',
  'binder',
  'base',
  'subbase',
  'concrete',
  'concreteNew',
  'stone',
  'earthCut',
  'earthFill',
  'earthExisting',
  'earthGhost',
  'orange',
  'stripeWhite',
  'stripeYellow',
  'steel',
  'castIron',
  'rcp',
  'pvc',
  'dip',
  'hdpe',
  'water',
  'signFace',
  'apwaRed',
  'apwaYellow',
  'apwaOrange',
  'apwaBlue',
  'apwaGreen',
  'apwaPurple',
  'workZone',
  'stoneFill',
  'bedding',
  'repairMortar',
  'waterstop',
  'timber',
  'generic',
] as const;

export type MaterialKey = (typeof MATERIAL_KEYS)[number];

/** What state a drawn element is in. Solids and lines without a phase are `new`. */
export type Phase = 'existing' | 'remove' | 'new' | 'temporary';

/**
 * A 2D profile in a local (u, v) plane, extruded along local +X from x0 to x1,
 * then rotated (Euler XYZ, radians) and translated by `position`.
 * With no rotation, u = world Z and v = world Y (a cross-section extruded along the alignment).
 * With rotation [0, PI/2, 0], u maps to world X (a profile extruded across the alignment).
 */
export interface ExtrudeSolid {
  kind: 'extrude';
  profile: Vec2[];
  holes?: Vec2[][];
  x0: number;
  x1: number;
  position?: Vec3;
  rotation?: Vec3;
  material: MaterialKey;
  name?: string;
  phase?: Phase;
  /** Id of the drawing-faithful item it came from (for highlighting). */
  ref?: string;
  /** Layer it can be hidden with (reinforcing is its own layer, build Q18). */
  layer?: 'rebar';
}

export interface BoxSolid {
  kind: 'box';
  center: Vec3;
  size: Vec3;
  rotationY?: number;
  material: MaterialKey;
  name?: string;
  phase?: Phase;
  /** Id of the drawing-faithful item it came from (for highlighting). */
  ref?: string;
  /** Layer it can be hidden with (reinforcing is its own layer, build Q18). */
  layer?: 'rebar';
}

/** Cylinder between two points (pipes, drums, posts, manhole barrels). */
export interface CylinderSolid {
  kind: 'cylinder';
  start: Vec3;
  end: Vec3;
  radius: number;
  material: MaterialKey;
  segments?: number;
  name?: string;
  phase?: Phase;
  /** Id of the drawing-faithful item it came from (for highlighting). */
  ref?: string;
  /** Layer it can be hidden with (reinforcing is its own layer, build Q18). */
  layer?: 'rebar';
}

/** Rectangular beam between two points, `width` measured horizontally perpendicular, `height` vertically. */
export interface BeamSolid {
  kind: 'beam';
  start: Vec3;
  end: Vec3;
  width: number;
  height: number;
  material: MaterialKey;
  name?: string;
  phase?: Phase;
  /** Id of the drawing-faithful item it came from (for highlighting). */
  ref?: string;
  /** Layer it can be hidden with (reinforcing is its own layer, build Q18). */
  layer?: 'rebar';
}

/** A ready-made closed triangle mesh in world coordinates (swept drawing-faithful elements). */
export interface MeshSolid {
  kind: 'mesh';
  /** World (x, y, z) triples. */
  positions: number[];
  indices: number[];
  material: MaterialKey;
  name?: string;
  phase?: Phase;
  /** Id of the drawing-faithful item it came from (for highlighting). */
  ref?: string;
  /** Layer it can be hidden with (reinforcing is its own layer, build Q18). */
  layer?: 'rebar';
}

export type Solid = ExtrudeSolid | BoxSolid | CylinderSolid | BeamSolid | MeshSolid;

export interface Dimension {
  a: Vec3;
  b: Vec3;
  /** Offset vector from the measured points to the dimension line. */
  offset: Vec3;
  label: string;
  /** Phases of what it measures: shown while any of them is visible. Unset: always shown. */
  phases?: Phase[];
  /** How the value was obtained (drawing-faithful): scaled values are shown as approximate. */
  conf?: 'labeled' | 'derived' | 'scaled';
  ref?: string;
}

export interface Tag {
  at: Vec3;
  text: string;
  /** flag: something the drawing refers to that isn't readable or isn't on the crops. */
  kind: 'elev' | 'note' | 'flag';
  /** The phase of what it labels. Unset: always shown. */
  phase?: Phase;
  ref?: string;
  layer?: 'rebar';
}

/** `outline`: a plan element drawn flat because the drawing gives it no height. */
export type LineKind = 'groundLine' | 'centerline' | 'edge' | 'sawCut' | 'constructionJoint' | 'waterstop' | 'limit' | 'other' | 'outline';

/** A construction line from the drawing (saw cut, joint, centerline...), as a 3D polyline. */
export interface SceneLine {
  points: Vec3[];
  kind: LineKind;
  /** Unset: a reference line (ground, centerline) shown at every stage. */
  phase?: Phase;
  ref?: string;
}

export interface CameraHint {
  position: Vec3;
  target: Vec3;
}

export interface SceneSpec {
  solids: Solid[];
  dims: Dimension[];
  tags: Tag[];
  lines?: SceneLine[];
  bounds: { min: Vec3; max: Vec3 };
  /** Elevation subtracted from Y when rendering, to keep real elevations precise. */
  datum: number;
  /** Axis the Cross-Section camera looks along. 'x' looks down the alignment; 'z' looks at a profile. */
  sectionAxis: 'x' | 'z';
  eye: CameraHint;
  /** Optional region the Isometric and Plan cameras frame instead of the full bounds (long, thin scenes). */
  focus?: { min: Vec3; max: Vec3 };
  /** Vertical exaggeration to apply by default (profiles). */
  suggestedVE?: number;
}

export interface DerivedRow {
  key: string;
  label: string;
  value: number | string;
  unit?: string;
}

export interface Derived {
  values: Record<string, number>;
  rows: DerivedRow[];
  warnings: string[];
}

export interface Subtype<S extends z.AnyZodObject> {
  id: string;
  label: string;
  schema: S;
  derive(p: z.infer<S>): Derived;
  build(p: z.infer<S>, d: Derived): SceneSpec;
}

/** Type-erased subtype used by the registry, UI and extraction. Always parse params with `schema` first. */
export interface AnySubtype {
  id: string;
  label: string;
  schema: z.AnyZodObject;
  derive(p: Params): Derived;
  build(p: Params, d: Derived): SceneSpec;
}

export type ParamValue = number | string | boolean | Record<string, unknown>[];
export type Params = Record<string, ParamValue>;

export interface Preset {
  id: string;
  label: string;
  type: string;
  params: Params;
}

export type DisciplineId = 'roadway' | 'mpt' | 'utilities' | 'structures';

export interface DisciplineModule {
  id: DisciplineId;
  label: string;
  description: string;
  types: AnySubtype[];
  presets: Preset[];
  /** Domain conventions given to the extraction prompt. */
  extractionHints: string;
}

export function defineSubtype<S extends z.AnyZodObject>(s: Subtype<S>): AnySubtype {
  return s as unknown as AnySubtype;
}
