import * as THREE from 'three';
import type { MaterialKey, Phase } from '../core/types';

interface MatDef {
  color: string;
  roughness?: number;
  metalness?: number;
  opacity?: number;
  emissive?: string;
}

const DEFS: Record<MaterialKey, MatDef> = {
  asphalt: { color: '#2f3134', roughness: 0.95 },
  binder: { color: '#3d3f42', roughness: 0.95 },
  base: { color: '#5a554d', roughness: 1 },
  subbase: { color: '#8f877a', roughness: 1 },
  concrete: { color: '#b9b6ae', roughness: 0.85 },
  concreteNew: { color: '#d6d3cb', roughness: 0.8 },
  stone: { color: '#9c9890', roughness: 1 },
  earthCut: { color: '#b07a4a', roughness: 1, opacity: 0.35 },
  earthFill: { color: '#a27a4f', roughness: 1 },
  earthExisting: { color: '#7b5f43', roughness: 1 },
  earthGhost: { color: '#b98b5c', roughness: 1, opacity: 0.28 },
  orange: { color: '#ff6a13', roughness: 0.55, emissive: '#3a1400' },
  stripeWhite: { color: '#f4f4f0', roughness: 0.6 },
  stripeYellow: { color: '#f2c200', roughness: 0.6 },
  steel: { color: '#7d8590', roughness: 0.45, metalness: 0.7 },
  castIron: { color: '#2b2d30', roughness: 0.6, metalness: 0.5 },
  rcp: { color: '#a9a59c', roughness: 0.85 },
  pvc: { color: '#2e8b3e', roughness: 0.5 },
  dip: { color: '#3c4a5c', roughness: 0.5, metalness: 0.4 },
  hdpe: { color: '#1c1c1c', roughness: 0.6 },
  water: { color: '#3a8fd1', roughness: 0.15, opacity: 0.7 },
  signFace: { color: '#ff7a1a', roughness: 0.4, emissive: '#2a1000' },
  apwaRed: { color: '#d7261e', roughness: 0.5 },
  apwaYellow: { color: '#f5c400', roughness: 0.5 },
  apwaOrange: { color: '#f47b20', roughness: 0.5 },
  apwaBlue: { color: '#1f6fd1', roughness: 0.5 },
  apwaGreen: { color: '#2f9e44', roughness: 0.5 },
  apwaPurple: { color: '#8a4fbf', roughness: 0.5 },
  workZone: { color: '#ff8a3d', roughness: 1, opacity: 0.35 },
  stoneFill: { color: '#a29b8f', roughness: 1 },
  bedding: { color: '#c8b68a', roughness: 1 },
  repairMortar: { color: '#cbc5b8', roughness: 0.9 },
  waterstop: { color: '#1f5f5b', roughness: 0.5 },
  timber: { color: '#b8864b', roughness: 0.9 },
  generic: { color: '#a3a8b0', roughness: 0.85 },
};

const cache = new Map<MaterialKey, THREE.MeshStandardMaterial>();

export function getMaterial(key: MaterialKey): THREE.MeshStandardMaterial {
  let m = cache.get(key);
  if (!m) {
    const d = DEFS[key];
    m = new THREE.MeshStandardMaterial({
      color: d.color,
      roughness: d.roughness ?? 0.8,
      metalness: d.metalness ?? 0,
      emissive: d.emissive ?? '#000000',
      // Lets construction lines drawn on a face show through without z-fighting.
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    if (d.opacity !== undefined) {
      m.transparent = true;
      m.opacity = d.opacity;
      m.depthWrite = false;
      m.side = THREE.DoubleSide;
    }
    cache.set(key, m);
  }
  return m;
}

export function isTranslucent(key: MaterialKey, phase?: Phase): boolean {
  return phase === 'temporary' || DEFS[key].opacity !== undefined;
}

/** Phase styles (build Q5): existing muted, remove red and hatched, temporary orange and see-through, new as-is. */
const PHASE_TINT: Record<Exclude<Phase, 'new'>, { toward: string; amount: number }> = {
  existing: { toward: '#8b9098', amount: 0.6 },
  remove: { toward: '#e04646', amount: 0.7 },
  temporary: { toward: '#ff8a1f', amount: 0.65 },
};

export const PHASE_SWATCH: Record<Phase, string> = {
  existing: '#a4a7ab',
  remove: '#e04646',
  new: '#d6d3cb',
  temporary: '#ff8a1f',
};

const phased = new Map<string, THREE.MeshStandardMaterial>();
const lit = new Map<THREE.MeshStandardMaterial, THREE.MeshStandardMaterial>();

/** The same material glowing blue: an element picked in the checklist or the 3D view. */
export function highlighted(m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  let h = lit.get(m);
  if (!h) {
    h = m.clone();
    h.emissive = new THREE.Color('#1d4ed8');
    h.emissiveIntensity = 0.55;
    lit.set(m, h);
  }
  return h;
}

/** Diagonal see-through stripes in world space, so a removal reads as hatched from every side. */
function hatch(m: THREE.MeshStandardMaterial) {
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHatchPos;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvHatchPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHatchPos;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (fract((vHatchPos.x + vHatchPos.y + vHatchPos.z) * 3.0) < 0.42) discard;');
  };
  m.customProgramCacheKey = () => 'hatch';
}

export function getPhasedMaterial(key: MaterialKey, phase: Phase | undefined): THREE.MeshStandardMaterial {
  if (!phase || phase === 'new') return getMaterial(key);
  const id = `${key}:${phase}`;
  let m = phased.get(id);
  if (!m) {
    const base = getMaterial(key);
    m = base.clone();
    const t = PHASE_TINT[phase];
    m.color = base.color.clone().lerp(new THREE.Color(t.toward), t.amount);
    m.emissive = new THREE.Color('#000000');
    m.polygonOffset = true;
    m.polygonOffsetFactor = 1;
    m.polygonOffsetUnits = 1;
    if (phase === 'existing') m.roughness = 1;
    if (phase === 'remove') {
      m.side = THREE.DoubleSide;
      hatch(m);
    }
    if (phase === 'temporary') {
      m.transparent = true;
      m.opacity = 0.6;
      m.depthWrite = false;
      m.side = THREE.DoubleSide;
    }
    phased.set(id, m);
  }
  return m;
}

export const LEGEND: { key: MaterialKey; label: string }[] = [
  { key: 'asphalt', label: 'Asphalt' },
  { key: 'concrete', label: 'Concrete' },
  { key: 'stone', label: 'Crushed stone' },
  { key: 'earthFill', label: 'Fill' },
  { key: 'earthGhost', label: 'Earth (cut-away)' },
  { key: 'orange', label: 'Safety orange' },
];

export function materialColor(key: MaterialKey): string {
  return DEFS[key].color;
}
