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

function fit(ctx: CanvasRenderingContext2D, s: string, maxW: number): string {
  if (ctx.measureText(s).width <= maxW) return s;
  let t = s;
  while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
  return t + '…';
}
