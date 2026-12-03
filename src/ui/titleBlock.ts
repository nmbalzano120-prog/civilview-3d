import type { Phase } from '../core/types';
import { PHASE_LABEL } from '../core/phase';
import { PHASE_SWATCH } from '../render/materials';
export type Corner = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';

export interface TitleBlock {
  project: string;
  contractNo: string;
  sheet: string;
  preparedBy: string;
  company: string;
  date: string;
  note: string;
  corner: Corner;
}

const KEY = 'civilview3d.titleblock.v1';

export function defaultTitleBlock(): TitleBlock {
  return {
    project: 'Route 9 Reconstruction',
    contractNo: 'Contract D-000000',
    sheet: 'Typical Section',
    preparedBy: '',
    company: '',
    date: new Date().toISOString().slice(0, 10),
    note: 'FOR PRESENTATION ONLY — NOT FOR CONSTRUCTION',
    corner: 'bottom-right',
  };
}

export function loadTitleBlock(): TitleBlock {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...defaultTitleBlock(), ...(JSON.parse(raw) as Partial<TitleBlock>) };
  } catch {
    /* storage unavailable */
  }
  return defaultTitleBlock();
}

export function saveTitleBlock(tb: TitleBlock): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(tb));
  } catch {
    /* storage unavailable */
  }
}

/** Draw the title block onto a 2D canvas in the chosen corner. Sized relative to the image. */
export function drawTitleBlock(ctx: CanvasRenderingContext2D, W: number, H: number, tb: TitleBlock, extra: { discipline: string; scaleNote: string }): void {
  const u = (Math.min(W, H * 1.6) / 1600) * 0.85; // scale unit, proportional to image size
  const bw = Math.round(560 * u);
  const pad = Math.round(14 * u);
  const margin = Math.round(24 * u);
  const rows: [string, string][] = [
    ['CONTRACT', tb.contractNo],
    ['SHEET / DETAIL', tb.sheet],
    ['DISCIPLINE', extra.discipline],
    ['PREPARED BY', [tb.preparedBy, tb.company].filter(Boolean).join(' — ')],
    ['DATE', tb.date],
    ['SCALE', extra.scaleNote],
  ].filter(([, v]) => v) as [string, string][];
  const titleH = Math.round(58 * u);
  const rowH = Math.round(30 * u);
  const noteH = tb.note ? Math.round(30 * u) : 0;
  const bh = titleH + rows.length * rowH + noteH + pad;
  const x = tb.corner.endsWith('right') ? W - bw - margin : margin;
  const y = tb.corner.startsWith('bottom') ? H - bh - margin : margin;

  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = Math.max(2, 3 * u);
  ctx.fillRect(x, y, bw, bh);
  ctx.strokeRect(x, y, bw, bh);
  // header band
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(x, y, bw, titleH);
  ctx.fillStyle = '#f97316';
  ctx.fillRect(x, y + titleH - Math.round(5 * u), bw, Math.round(5 * u));
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(26 * u)}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
  ctx.fillText(fit(ctx, tb.project || 'Untitled Project', bw - pad * 2), x + pad, y + titleH / 2 - 2 * u);
  let yy = y + titleH;
  ctx.lineWidth = Math.max(1, 1.5 * u);
  for (const [k, v] of rows) {
    ctx.strokeStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(x, yy + rowH);
    ctx.lineTo(x + bw, yy + rowH);
    ctx.stroke();
    ctx.fillStyle = '#64748b';
    ctx.font = `600 ${Math.round(13 * u)}px system-ui, sans-serif`;
    ctx.fillText(k, x + pad, yy + rowH / 2);
    ctx.fillStyle = '#0f172a';
    ctx.font = `500 ${Math.round(17 * u)}px system-ui, sans-serif`;
    ctx.fillText(fit(ctx, v, bw - pad * 2 - 150 * u), x + pad + 150 * u, yy + rowH / 2);
    yy += rowH;
  }
  if (tb.note) {
    ctx.fillStyle = '#b91c1c';
    ctx.font = `700 ${Math.round(13 * u)}px system-ui, sans-serif`;
    ctx.fillText(fit(ctx, tb.note, bw - pad * 2), x + pad, yy + noteH / 2 + 2 * u);
  }
  ctx.restore();
  // CivilView mark opposite corner bottom
  ctx.save();
  ctx.font = `600 ${Math.round(14 * u)}px system-ui, sans-serif`;
  ctx.fillStyle = 'rgba(15,23,42,0.55)';
  ctx.textBaseline = 'bottom';
  const mark = 'CivilView 3D';
  const mx = tb.corner.endsWith('right') ? margin : W - margin - ctx.measureText(mark).width;
  ctx.fillText(mark, mx, H - margin * 0.6);
  ctx.restore();
}

/**
 * The phase legend on an exported PNG (build Q21), in the corner opposite the title block, above the
 * CivilView mark. Swatches follow the 3D styles: remove hatched, temporary with a dashed edge.
 */
export function drawPhaseLegend(ctx: CanvasRenderingContext2D, W: number, H: number, corner: Corner, phases: readonly Phase[]): void {
  if (!phases.length) return;
  const u = (Math.min(W, H * 1.6) / 1600) * 0.85;
  const pad = Math.round(12 * u);
  const margin = Math.round(24 * u);
  const rowH = Math.round(28 * u);
  const sw = Math.round(18 * u);
  const headH = Math.round(26 * u);
  ctx.save();
  ctx.font = `500 ${Math.round(16 * u)}px system-ui, sans-serif`;
  const textW = Math.max(...phases.map((p) => ctx.measureText(PHASE_LABEL[p]).width));
  const bw = Math.round(pad * 3 + sw + textW);
  const bh = headH + phases.length * rowH + pad;
  const x = corner.endsWith('right') ? margin : W - bw - margin;
  const y = corner.startsWith('bottom') ? H - bh - margin * 2.2 : margin;
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.fillRect(x, y, bw, bh);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = Math.max(1.5, 2 * u);
  ctx.strokeRect(x, y, bw, bh);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#64748b';
  ctx.font = `700 ${Math.round(13 * u)}px system-ui, sans-serif`;
  ctx.fillText('PHASES', x + pad, y + headH / 2 + 2 * u);
  phases.forEach((p, i) => {
    const sy = y + headH + i * rowH + (rowH - sw) / 2;
    ctx.fillStyle = PHASE_SWATCH[p];
    ctx.fillRect(x + pad, sy, sw, sw);
    if (p === 'remove') {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + pad, sy, sw, sw);
      ctx.clip();
      ctx.strokeStyle = '#7f1d1d';
      ctx.lineWidth = Math.max(1, 1.5 * u);
      ctx.beginPath();
      for (let k = -sw; k < sw; k += Math.max(4, 5 * u)) {
        ctx.moveTo(x + pad + k, sy + sw);
        ctx.lineTo(x + pad + k + sw, sy);
      }
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = Math.max(1, 1.5 * u);
    if (p === 'temporary') ctx.setLineDash([3 * u, 2 * u]);
    ctx.strokeRect(x + pad, sy, sw, sw);
    ctx.setLineDash([]);
    ctx.fillStyle = '#0f172a';
    ctx.font = `500 ${Math.round(16 * u)}px system-ui, sans-serif`;
    ctx.fillText(PHASE_LABEL[p], x + pad * 2 + sw, sy + sw / 2);
  });
  ctx.restore();
}

function fit(ctx: CanvasRenderingContext2D, s: string, maxW: number): string {
  if (ctx.measureText(s).width <= maxW) return s;
  let t = s;
  while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
  return t + '…';
}
