import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls, Grid } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { SceneSpec } from '../core/types';
import { SceneView, type Layers } from './SceneView';

export type CameraPreset = 'iso' | 'plan' | 'section' | 'eye';

export interface ViewportHandle {
  /** Renders the current view at the requested size and returns a canvas with the raw frame. */
  capture(width: number, height: number): HTMLCanvasElement | null;
}

interface Props {
  scene: SceneSpec;
  layers: Layers;
  highlight?: ReadonlySet<string>;
  onPick?: (ref: string | null) => void;
  showGrid: boolean;
  camera: { preset: CameraPreset; nonce: number };
}

export function niceStep(raw: number): number {
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
}

export function gridSpacing(scene: SceneSpec): { cell: number; section: number } {
  const { min, max } = scene.bounds;
  const extent = Math.max(max[0] - min[0], max[2] - min[2]);
  const section = Math.max(1, niceStep(extent / 8));
  const cell = section >= 50 ? section / 5 : section / 10;
  return { cell, section };
}

function sceneFrame(scene: SceneSpec, useFocus = false) {
  const { min, max } = useFocus && scene.focus ? scene.focus : scene.bounds;
  const d = scene.datum;
  const c = new THREE.Vector3((min[0] + max[0]) / 2, (min[1] + max[1]) / 2 - d, (min[2] + max[2]) / 2);
  const size = new THREE.Vector3(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
  return { c, size, R: Math.max(size.x, size.y, size.z, 10) };
}

function CameraRig({ scene, camera: req, controls }: { scene: SceneSpec; camera: Props['camera']; controls: React.RefObject<OrbitControlsImpl> }) {
  const { camera } = useThree();
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const framed = sceneFrame(scene, req.preset === 'iso' || req.preset === 'plan');
    const full = sceneFrame(scene);
    const { c, size, R } = req.preset === 'section' ? full : framed;
    const fovK = 1 / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    let pos: THREE.Vector3;
    let target = c.clone();
    switch (req.preset) {
      case 'iso': {
        const dir = new THREE.Vector3(-1, 0.75, -1.1).normalize();
        pos = c.clone().add(dir.multiplyScalar(R * 0.62 * fovK));
        break;
      }
      case 'plan': {
        const span = Math.max(size.x, size.z * cam.aspect) / cam.aspect;
        pos = c.clone().add(new THREE.Vector3(0, Math.max(span, size.z) * 0.6 * fovK + size.y, 0.001));
        break;
      }
      case 'section': {
        if (scene.sectionAxis === 'x') {
          const span = Math.max(size.z / cam.aspect, size.y) * 0.5 * fovK;
          pos = new THREE.Vector3(scene.bounds.min[0] - span, c.y, c.z);
          target = new THREE.Vector3(scene.bounds.min[0], c.y, c.z);
        } else {
          const span = Math.max(size.x / cam.aspect, size.y) * 0.5 * fovK;
          pos = new THREE.Vector3(c.x, c.y, scene.bounds.max[2] + span);
          target = new THREE.Vector3(c.x, c.y, scene.bounds.max[2]);
        }
        break;
      }
      case 'eye': {
        pos = new THREE.Vector3(scene.eye.position[0], scene.eye.position[1] - scene.datum, scene.eye.position[2]);
        target = new THREE.Vector3(scene.eye.target[0], scene.eye.target[1] - scene.datum, scene.eye.target[2]);
        break;
      }
    }
    cam.near = Math.max(0.05, full.R / 20000);
    cam.far = full.R * 50;
    cam.position.copy(pos);
    cam.up.set(0, 1, 0);
    cam.lookAt(target);
    cam.updateProjectionMatrix();
    if (controls.current) {
      controls.current.target.copy(target);
      controls.current.update();
    }
    // Only re-frame on explicit request (preset buttons, discipline/preset change), not on every edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [req.nonce]);
  return null;
}

function Lights({ scene }: { scene: SceneSpec }) {
  const { c, R } = useMemo(() => sceneFrame(scene), [scene]);
  const light = useRef<THREE.DirectionalLight>(null);
  const target = useMemo(() => new THREE.Object3D(), []);
  useEffect(() => {
    target.position.copy(c);
    target.updateMatrixWorld();
    const l = light.current;
    if (!l) return;
    l.target = target;
    const cam = l.shadow.camera;
    const h = R * 0.75;
    cam.left = -h;
    cam.right = h;
    cam.top = h;
    cam.bottom = -h;
    cam.near = 0.5;
    cam.far = R * 4;
    cam.updateProjectionMatrix();
    l.shadow.bias = -0.0005;
    l.shadow.normalBias = R / 2000;
  }, [c, R, target]);
  return (
    <>
      <hemisphereLight args={['#dbe7ff', '#5b4a3a', 0.85]} />
      <ambientLight intensity={0.25} />
      <directionalLight
        ref={light}
        position={[c.x - R * 0.6, c.y + R * 1.2, c.z - R * 0.8]}
        intensity={2.2}
        castShadow
        shadow-mapSize-width={4096}
        shadow-mapSize-height={4096}
      />
      <primitive object={target} />
    </>
  );
}

const Capture = forwardRef<ViewportHandle>(function Capture(_, ref) {
  const { gl, scene, camera } = useThree();
  useImperativeHandle(ref, () => ({
    capture(width, height) {
      const cam = camera as THREE.PerspectiveCamera;
      const prevSize = gl.getSize(new THREE.Vector2());
      const prevRatio = gl.getPixelRatio();
      const prevAspect = cam.aspect;
      const lineMats: { m: THREE.Material & { resolution: THREE.Vector2; linewidth: number }; res: THREE.Vector2; lw: number }[] = [];
      const scale = height / prevSize.y;
      scene.traverse((o) => {
        const m = (o as THREE.Mesh).material as (THREE.Material & { resolution?: THREE.Vector2; linewidth?: number }) | undefined;
        if (m && m.resolution instanceof THREE.Vector2 && typeof m.linewidth === 'number') {
          const mm = m as THREE.Material & { resolution: THREE.Vector2; linewidth: number };
          lineMats.push({ m: mm, res: mm.resolution.clone(), lw: mm.linewidth });
          mm.resolution.set(width, height);
          mm.linewidth = mm.linewidth * scale;
        }
      });
      try {
        gl.setPixelRatio(1);
        gl.setSize(width, height, false);
        cam.aspect = width / height;
        cam.updateProjectionMatrix();
        gl.render(scene, cam);
        const out = document.createElement('canvas');
        out.width = width;
        out.height = height;
        out.getContext('2d')!.drawImage(gl.domElement, 0, 0);
        return out;
      } catch {
        return null;
      } finally {
        for (const l of lineMats) {
          l.m.resolution.copy(l.res);
          l.m.linewidth = l.lw;
        }
        gl.setPixelRatio(prevRatio);
        gl.setSize(prevSize.x, prevSize.y, false);
        cam.aspect = prevAspect;
        cam.updateProjectionMatrix();
        gl.render(scene, cam);
      }
    },
  }));
  return null;
});

export const Viewport = forwardRef<ViewportHandle, Props>(function Viewport({ scene, layers, highlight, onPick, showGrid, camera }, ref) {
  const controls = useRef<OrbitControlsImpl>(null);
  const grid = useMemo(() => gridSpacing(scene), [scene]);
  const { c, R } = useMemo(() => sceneFrame(scene), [scene]);
  const gridY = scene.bounds.min[1] - scene.datum - 0.02;
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ fov: 45, position: [60, 40, 60], near: 0.1, far: 20000 }}
      gl={{ preserveDrawingBuffer: true, antialias: true }}
      onPointerMissed={(e) => e.button === 0 && onPick?.(null)}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;
      }}
    >
      <color attach="background" args={['#e9edf2']} />
      <fog attach="fog" args={['#e9edf2', R * 3, R * 12]} />
      <Lights scene={scene} />
      <SceneView scene={scene} layers={layers} highlight={highlight} onPick={onPick} />
      {showGrid && (
        <Grid
          position={[c.x, gridY, c.z]}
          cellSize={grid.cell}
          sectionSize={grid.section}
          cellThickness={0.6}
          sectionThickness={1.2}
          cellColor="#9aa7b8"
          sectionColor="#4b5a6e"
          infiniteGrid
          fadeDistance={R * 4}
          fadeStrength={1.5}
        />
      )}
      <OrbitControls ref={controls} makeDefault enableDamping dampingFactor={0.12} maxPolarAngle={Math.PI * 0.98} />
      <CameraRig scene={scene} camera={camera} controls={controls} />
      <Capture ref={ref} />
    </Canvas>
  );
});
