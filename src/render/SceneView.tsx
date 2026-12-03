import { useMemo } from 'react';
import * as THREE from 'three';
import { Line } from '@react-three/drei';
import type { SceneSpec, Solid, Dimension, Tag, Vec3, SceneLine, LineKind } from '../core/types';
import { getPhasedMaterial, highlighted, isTranslucent } from './materials';
import { dimLabel } from '../faithful/confidence';

/** What the toolbar can switch off. All on by default (build Q18). */
export interface Layers {
  dims: boolean;
  /** Elevation tags. */
  elev: boolean;
  /** Element and line labels, and flags. */
  labels: boolean;
  /** Phase styling (muted existing, hatched removal, orange temporary); off draws every solid in its material. */
  phases: boolean;
  /** Reinforcing and drill-and-grout bars, with their labels. */
  rebar: boolean;
}

export const ALL_LAYERS: Layers = { dims: true, elev: true, labels: true, phases: true, rebar: true };
import { labelTexture, type LabelStyle } from './labels';

const EXTRUDE_TO_LOCAL = (x1: number) => new THREE.Matrix4().set(0, 0, -1, x1, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1);
const UP = new THREE.Vector3(0, 1, 0);

interface Built {
  geometry: THREE.BufferGeometry;
  position: THREE.Vector3;
  rotation: THREE.Euler;
  quaternion?: THREE.Quaternion;
}

function buildGeometry(s: Solid): Built | null {
  switch (s.kind) {
    case 'extrude': {
      if (s.profile.length < 3 || s.x1 - s.x0 <= 1e-6) return null;
      const shape = new THREE.Shape(s.profile.map(([u, v]) => new THREE.Vector2(u, v)));
      for (const h of s.holes ?? []) shape.holes.push(new THREE.Path(h.map(([u, v]) => new THREE.Vector2(u, v))));
      const g = new THREE.ExtrudeGeometry(shape, { depth: s.x1 - s.x0, bevelEnabled: false, steps: 1 });
      g.applyMatrix4(EXTRUDE_TO_LOCAL(s.x1));
      g.computeVertexNormals();
      const r = s.rotation ?? [0, 0, 0];
      const p = s.position ?? [0, 0, 0];
      return { geometry: g, position: new THREE.Vector3(...p), rotation: new THREE.Euler(r[0], r[1], r[2], 'XYZ') };
    }
    case 'box': {
      const g = new THREE.BoxGeometry(...s.size);
      return { geometry: g, position: new THREE.Vector3(...s.center), rotation: new THREE.Euler(0, s.rotationY ?? 0, 0) };
    }
    case 'cylinder': {
      const a = new THREE.Vector3(...s.start);
      const b = new THREE.Vector3(...s.end);
      const dir = b.clone().sub(a);
      const len = dir.length();
      if (len < 1e-6) return null;
      const g = new THREE.CylinderGeometry(s.radius, s.radius, len, s.segments ?? 24);
      const q = new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize());
      return { geometry: g, position: a.add(b).multiplyScalar(0.5), rotation: new THREE.Euler(), quaternion: q };
    }
    case 'mesh': {
      if (s.indices.length < 3) return null;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(s.positions, 3));
      g.setIndex(s.indices);
      // flat shading: sharp corners of a drawn outline stay sharp
      const flat = g.toNonIndexed();
      flat.computeVertexNormals();
      return { geometry: flat, position: new THREE.Vector3(), rotation: new THREE.Euler() };
    }
    case 'beam': {
      const a = new THREE.Vector3(...s.start);
      const b = new THREE.Vector3(...s.end);
      const d = b.clone().sub(a);
      const h = Math.hypot(d.x, d.z);
      const len = d.length();
      if (len < 1e-6) return null;
      const g = new THREE.BoxGeometry(len, s.height, s.width);
      return { geometry: g, position: a.add(b).multiplyScalar(0.5), rotation: new THREE.Euler(0, Math.atan2(-d.z, d.x), Math.atan2(d.y, h), 'YZX') };
    }
  }
}

const EDGE_MAT = new THREE.LineBasicMaterial({ color: '#1f2937', transparent: true, opacity: 0.55 });

function SolidMesh({ s, phases, lit, onPick }: { s: Solid; phases: boolean; lit: boolean; onPick?: (ref: string | null) => void }) {
  const built = useMemo(() => buildGeometry(s), [s]);
  // Drawing-faithful solids carry a phase; outline them so adjoining regions read apart, as on the sheet.
  const edges = useMemo(() => (built && s.phase ? new THREE.EdgesGeometry(built.geometry, 25) : null), [built, s.phase]);
  if (!built) return null;
  const phase = phases ? s.phase : undefined;
  const translucent = isTranslucent(s.material, phase);
  const base = getPhasedMaterial(s.material, phase);
  return (
    <group position={built.position} rotation={built.quaternion ? undefined : built.rotation} quaternion={built.quaternion}>
      <mesh
        geometry={built.geometry}
        material={lit ? highlighted(base) : base}
        onClick={
          s.ref && onPick
            ? (e) => {
                e.stopPropagation();
                onPick(s.ref!);
              }
            : undefined
        }
        castShadow={!translucent}
        receiveShadow
        renderOrder={translucent ? 2 : 0}
        userData={{ name: s.name }}
      />
      {edges && <lineSegments geometry={edges} material={EDGE_MAT} />}
    </group>
  );
}

const LINE_STYLE: Record<LineKind, { color: string; dashed: boolean }> = {
  groundLine: { color: '#5b4326', dashed: false },
  centerline: { color: '#1d4ed8', dashed: true },
  edge: { color: '#334155', dashed: false },
  outline: { color: '#b45309', dashed: true },
  sawCut: { color: '#dc2626', dashed: true },
  constructionJoint: { color: '#111827', dashed: false },
  waterstop: { color: '#0f766e', dashed: false },
  limit: { color: '#7c3aed', dashed: true },
  other: { color: '#334155', dashed: false },
};

function LineView({ l, unit, lit }: { l: SceneLine; unit: number; lit: boolean }) {
  const st = LINE_STYLE[l.kind];
  if (l.points.length < 2) return null;
  return (
    <Line
      points={l.points}
      color={lit ? '#2563eb' : l.phase === 'remove' ? '#dc2626' : st.color}
      lineWidth={lit ? 4 : 2}
      dashed={st.dashed}
      dashSize={unit * 4}
      gapSize={unit * 2.5}
      renderOrder={5}
    />
  );
}

/** Screen-constant label sprite; `size` is fraction of viewport height. */
export function Label({ at, text, style, size = 0.022 }: { at: Vec3; text: string; style: LabelStyle; size?: number }) {
  const lt = useMemo(() => labelTexture(text, style), [text, style]);
  const mat = useMemo(
    () => new THREE.SpriteMaterial({ map: lt.texture, sizeAttenuation: false, depthTest: false, depthWrite: false, transparent: true }),
    [lt],
  );
  // sizeAttenuation=false: projected height ≈ scale * P[1][1] / 2 of the viewport (P[1][1] ≈ 2.414 at fov 45)
  const sy = (size * 2) / 2.414;
  return <sprite position={at} scale={[sy * lt.aspect, sy, 1]} material={mat} renderOrder={10} center={new THREE.Vector2(0.5, 0.5)} />;
}

const DIM_COLOR = '#1d4ed8';

function DimensionView({ d, unit, lit }: { d: Dimension; unit: number; lit: boolean }) {
  const a = new THREE.Vector3(...d.a);
  const b = new THREE.Vector3(...d.b);
  const off = new THREE.Vector3(...d.offset);
  const a2 = a.clone().add(off);
  const b2 = b.clone().add(off);
  const along = b2.clone().sub(a2);
  const len = along.length();
  if (len < 1e-6) return null;
  const dir = along.clone().normalize();
  const offDir = off.length() > 1e-6 ? off.clone().normalize() : new THREE.Vector3(0, 1, 0).cross(dir).normalize();
  const ext = offDir.clone().multiplyScalar(unit * 0.6);
  // 45° architectural ticks in the plane of the dimension
  let n = offDir.clone();
  if (n.lengthSq() < 1e-6 || Math.abs(n.dot(dir)) > 0.99) n = new THREE.Vector3(0, 1, 0);
  const tick = dir.clone().add(n).normalize().multiplyScalar(unit * 0.55);
  const segs: [THREE.Vector3, THREE.Vector3][] = [
    [a2, b2],
    [a.clone().add(offDir.clone().multiplyScalar(unit * 0.25)), a2.clone().add(ext)],
    [b.clone().add(offDir.clone().multiplyScalar(unit * 0.25)), b2.clone().add(ext)],
    [a2.clone().sub(tick), a2.clone().add(tick)],
    [b2.clone().sub(tick), b2.clone().add(tick)],
  ];
  const mid = a2.clone().add(b2).multiplyScalar(0.5);
  return (
    <group>
      {segs.map(([p, q], i) =>
        off.length() < 1e-6 && (i === 1 || i === 2) ? null : (
          <Line key={i} points={[p, q]} color={lit ? '#ea580c' : d.conf === 'scaled' ? '#d97706' : DIM_COLOR} lineWidth={lit ? 3 : 1.6} depthTest={false} renderOrder={9} transparent />
        ),
      )}
      <Label at={[mid.x, mid.y, mid.z]} text={dimLabel(d.label, d.conf)} style={d.conf === 'scaled' ? 'dimScaled' : 'dim'} size={0.021} />
    </group>
  );
}

const FLAG_CHARS = 42;

function TagView({ t }: { t: Tag }) {
  if (t.kind === 'flag') {
    // Flags are sentences; the 3D label shows the start, the panel lists them in full.
    const text = t.text.length > FLAG_CHARS ? `${t.text.slice(0, FLAG_CHARS - 1).trimEnd()}…` : t.text;
    return <Label at={t.at} text={text} style="flag" size={0.019} />;
  }
  return <Label at={t.at} text={t.text} style={t.kind === 'elev' ? 'elev' : 'note'} size={t.kind === 'elev' ? 0.02 : 0.019} />;
}

export function SceneView({
  scene,
  layers,
  highlight,
  onPick,
}: {
  scene: SceneSpec;
  layers: Layers;
  highlight?: ReadonlySet<string>;
  onPick?: (ref: string | null) => void;
}) {
  const lit = (ref?: string) => !!ref && !!highlight?.has(ref);
  const tagShown = (t: Tag) => (t.layer === 'rebar' && !layers.rebar ? false : t.kind === 'elev' ? layers.elev : layers.labels);
  const { min, max } = scene.bounds;
  const extent = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
  const unit = Math.max(0.15, Math.min(extent * 0.006, 6));
  return (
    <group position={[0, -scene.datum, 0]}>
      {scene.solids.filter((s) => layers.rebar || s.layer !== 'rebar').map((s, i) => (
        <SolidMesh key={i} s={s} phases={layers.phases} lit={lit(s.ref)} onPick={onPick} />
      ))}
      {(scene.lines ?? []).map((l, i) => (
        <LineView key={i} l={l} unit={unit} lit={lit(l.ref)} />
      ))}
      {layers.dims && scene.dims.map((d, i) => <DimensionView key={i} d={d} unit={unit} lit={lit(d.ref)} />)}
      {scene.tags.filter(tagShown).map((t, i) => (
        <TagView key={i} t={t} />
      ))}
    </group>
  );
}
