import type { SceneSpec } from '../core/types';
import { parseFaithful, type FaithfulModel } from './ir';
import { checkModel, type FaithfulWarning } from './checks';
import { toSceneSpec } from './convert';

export type { FaithfulModel } from './ir';
export type { FaithfulWarning } from './checks';

export type FaithfulEvaluated = { ok: true; model: FaithfulModel; scene: SceneSpec; warnings: FaithfulWarning[] } | { ok: false; issues: string[] };

/** Parse a faithful model, turn it into a scene, and run every check. */
export function evaluateFaithful(raw: unknown): FaithfulEvaluated {
  const p = parseFaithful(raw);
  if (!p.ok) return p;
  const { scene, warnings } = toSceneSpec(p.model);
  return { ok: true, model: p.model, scene, warnings: [...warnings, ...checkModel(p.model)] };
}
