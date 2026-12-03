import * as THREE from 'three';

export type LabelStyle = 'dim' | 'dimScaled' | 'elev' | 'note' | 'flag';

interface StyleDef {
  bg: string;
  fg: string;
  border: string;
}

const STYLES: Record<LabelStyle, StyleDef> = {
  dim: { bg: 'rgba(255,255,255,0.92)', fg: '#0b3d91', border: '#0b3d91' },
  dimScaled: { bg: 'rgba(255,251,235,0.95)', fg: '#92400e', border: '#d97706' },
  elev: { bg: 'rgba(17,24,39,0.9)', fg: '#facc15', border: '#facc15' },
  note: { bg: 'rgba(17,24,39,0.82)', fg: '#f8fafc', border: 'rgba(248,250,252,0.6)' },
  flag: { bg: 'rgba(120,53,15,0.92)', fg: '#fde68a', border: '#f59e0b' },
};

export interface LabelTexture {
  texture: THREE.CanvasTexture;
  aspect: number;
}

const cache = new Map<string, LabelTexture>();
const PX = 48; // font size in texture pixels (crisp at 4K export)

/** Canvas-rendered label so text is part of the WebGL frame (and therefore of the PNG export). */
export function labelTexture(text: string, style: LabelStyle): LabelTexture {
  const key = `${style}|${text}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const s = STYLES[style];
  const font = `600 ${PX}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d')!;
  ctx.font = font;
  const padX = PX * 0.45;
  const padY = PX * 0.28;
  const marker = style === 'elev' ? PX * 0.9 : 0;
  const w = Math.ceil(ctx.measureText(text).width + padX * 2 + marker);
  const h = Math.ceil(PX + padY * 2);
  c.width = w;
  c.height = h;
  ctx.font = font;
  const r = h * 0.22;
  ctx.fillStyle = s.bg;
  ctx.strokeStyle = s.border;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(1.5, 1.5, w - 3, h - 3, r);
  ctx.fill();
  ctx.stroke();
  if (style === 'elev') {
    // elevation marker: downward triangle
    const cx = padX + marker * 0.35;
    ctx.fillStyle = s.fg;
    ctx.beginPath();
    ctx.moveTo(cx - PX * 0.32, h * 0.3);
    ctx.lineTo(cx + PX * 0.32, h * 0.3);
    ctx.lineTo(cx, h * 0.72);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = s.fg;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, padX + marker, h / 2 + PX * 0.04);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  const out = { texture, aspect: w / h };
  cache.set(key, out);
  return out;
}
