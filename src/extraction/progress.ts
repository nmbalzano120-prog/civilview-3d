/** What the panel says while Claude reads the drawing, so a slow read and a stalled one look different. */
export interface ReadProgress {
  elapsedMs: number;
  /** Characters of Claude's reply received so far (the reply in progress). */
  chars: number;
  /** 1 for the first ask, 2 when the first reply was invalid and Claude was asked again. */
  attempt: number;
}

/** Nothing received for this long suggests the read has stalled. */
export const STALL_MS = 3 * 60_000;

export function clock(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function progressText({ elapsedMs, chars, attempt }: ReadProgress): string {
  const again = attempt > 1 ? 'Asking again (the first reply was not usable)… ' : 'Reading the drawing… ';
  const got = chars > 0 ? `${chars.toLocaleString('en-US')} characters received` : "waiting for Claude's first words";
  return `${again}${clock(elapsedMs)} · ${got}`;
}

/** A hint once nothing has arrived for a long time; null while things look normal. */
export function stallHint({ elapsedMs, chars }: ReadProgress): string | null {
  if (chars > 0 || elapsedMs < STALL_MS) return null;
  return 'Nothing has come back yet. It may have stalled: Cancel and try again, with fewer or tighter crops, or Fast mode.';
}
