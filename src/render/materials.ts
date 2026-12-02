import * as THREE from 'three';
import type { MaterialKey } from '../core/types';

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

export function isTranslucent(key: MaterialKey): boolean {
  return DEFS[key].opacity !== undefined;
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
