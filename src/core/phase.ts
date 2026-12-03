import type { Phase, SceneSpec } from './types';

/** The before/after toggle. Both shows every phase in its own style. */
export type Stage = 'both' | 'before' | 'after';

export const PHASES: readonly Phase[] = ['existing', 'remove', 'new', 'temporary'];

export const PHASE_LABEL: Record<Phase, string> = {
  existing: 'Existing to remain',
  remove: 'Existing to remove',
  new: 'New',
  temporary: 'Temporary',
};

const STAGE_PHASES: Record<Exclude<Stage, 'both'>, readonly Phase[]> = {
  before: ['existing', 'remove'],
  after: ['existing', 'new', 'temporary'],
};

export function visibleIn(phase: Phase, stage: Stage): boolean {
  return stage === 'both' || STAGE_PHASES[stage].includes(phase);
}

const shown = (phase: Phase | undefined, stage: Stage) => phase === undefined || visibleIn(phase, stage);

/**
 * The scene as it looks at one stage. Solids without a phase count as `new` (subtype models).
 * Lines, labels and dimensions without a phase are references and always show.
 */
export function filterStage(scene: SceneSpec, stage: Stage): SceneSpec {
  if (stage === 'both') return scene;
  return {
    ...scene,
    solids: scene.solids.filter((s) => visibleIn(s.phase ?? 'new', stage)),
    lines: scene.lines?.filter((l) => shown(l.phase, stage)),
    tags: scene.tags.filter((t) => shown(t.phase, stage)),
    dims: scene.dims.filter((d) => !d.phases || d.phases.some((p) => visibleIn(p, stage))),
  };
}

/** The phases to put in a legend: those present in the scene and visible at this stage, in a fixed order. */
export function legendPhases(scene: SceneSpec, stage: Stage): Phase[] {
  const present = new Set(scene.solids.map((s) => s.phase).filter((p): p is Phase => p !== undefined));
  return PHASES.filter((p) => present.has(p) && visibleIn(p, stage));
}
