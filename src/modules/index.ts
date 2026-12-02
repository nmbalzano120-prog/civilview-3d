import type { AnySubtype, DisciplineId, DisciplineModule, Params, Derived, SceneSpec, Preset } from '../core/types';
import { roadwayModule } from './roadway';
import { mptModule } from './mpt';
import { utilitiesModule } from './utilities';
import { structuresModule } from './structures';

export const MODULES: DisciplineModule[] = [roadwayModule, mptModule, utilitiesModule, structuresModule];

export function getModule(id: DisciplineId): DisciplineModule {
  const m = MODULES.find((x) => x.id === id);
  if (!m) throw new Error(`Unknown discipline ${id}`);
  return m;
}

export function getSubtype(mod: DisciplineModule, typeId: string): AnySubtype {
  return mod.types.find((t) => t.id === typeId) ?? mod.types[0]!;
}

export function presetsFor(mod: DisciplineModule, typeId?: string): Preset[] {
  return typeId ? mod.presets.filter((p) => p.type === typeId) : mod.presets;
}

export interface Evaluated {
  ok: true;
  params: Params;
  derived: Derived;
  scene: SceneSpec;
}

export interface EvalError {
  ok: false;
  issues: { path: string; message: string }[];
}

/** Validate params against the subtype schema, then derive and build. Never throws for bad input. */
export function evaluate(sub: AnySubtype, raw: unknown): Evaluated | EvalError {
  const parsed = sub.schema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) };
  }
  const params = parsed.data as Params;
  try {
    const derived = sub.derive(params);
    const scene = sub.build(params, derived);
    return { ok: true, params, derived, scene };
  } catch (e) {
    return { ok: false, issues: [{ path: '', message: e instanceof Error ? e.message : String(e) }] };
  }
}
