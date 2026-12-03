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

/**
 * A hint once nothing has arrived for a long time in the current ask; null while things look normal.
 * Timed from the latest ask, so a slow first reply doesn't make a fresh retry look stalled.
 */
export function stallHint(t: ReadTiming): string | null {
  const ask = t.attempts[t.attempts.length - 1];
  if (!ask || ask.firstWordsMs !== null || ask.totalMs < STALL_MS) return null;
  return 'Nothing has come back yet. It may have stalled: Cancel and try again with tighter crops.';
}

/** One ask to Claude: how long until its first words, how long in all, and how much came back. */
export interface AttemptTiming {
  /** Time from the ask to the first characters of the reply; null when nothing arrived. */
  firstWordsMs: number | null;
  totalMs: number;
  replyChars: number;
  /** Why this reply wasn't usable and Claude was asked again (absent on the last attempt). */
  retryReason?: string;
}

/** The timing of a whole read, kept with the reply so a pasted run carries it. */
export interface ReadTiming {
  mode: 'accurate' | 'fast';
  crops: number;
  /** 'reading' while the read is still going (a copy of the reply so far). */
  outcome: 'reading' | 'ok' | 'failed' | 'cancelled';
  totalMs: number;
  attempts: AttemptTiming[];
}

export interface ReadTimer {
  /** The reply so far has this many characters (the current attempt's, as `onText` reports it). */
  text(chars: number): void;
  /** The reply wasn't usable; Claude is being asked again. */
  retry(why: string): void;
  /** The timing so far, without ending the read. */
  sofar(): ReadTiming;
  finish(outcome: Exclude<ReadTiming['outcome'], 'reading'>): ReadTiming;
}

export function startReadTimer({ mode, crops, now = Date.now }: { mode: ReadTiming['mode']; crops: number; now?: () => number }): ReadTimer {
  const start = now();
  const attempts: AttemptTiming[] = [];
  let attemptStart = start;
  let firstWordsMs: number | null = null;
  let replyChars = 0;
  const current = (retryReason?: string): AttemptTiming => ({ firstWordsMs, totalMs: now() - attemptStart, replyChars, ...(retryReason !== undefined && { retryReason }) });
  const close = (retryReason?: string) => {
    attempts.push(current(retryReason));
    attemptStart = now();
    firstWordsMs = null;
    replyChars = 0;
  };
  return {
    text(chars) {
      if (chars > 0 && firstWordsMs === null) firstWordsMs = now() - attemptStart;
      replyChars = chars;
    },
    retry: (why) => close(why),
    sofar: () => ({ mode, crops, outcome: 'reading', totalMs: now() - start, attempts: [...attempts, current()] }),
    finish(outcome) {
      close();
      return { mode, crops, outcome, totalMs: now() - start, attempts: [...attempts] };
    },
  };
}

/** A read's timing in one line, e.g. "Accurate · 3 crops · first words 1:12 · total 5:40 · 41,230 characters · no retry · ok". */
export function timingLine(t: ReadTiming): string {
  const each = (f: (a: AttemptTiming) => string) => t.attempts.map(f).join(', then ');
  const retries = t.attempts.length - 1;
  return [
    t.mode === 'accurate' ? 'Accurate' : 'Fast',
    `${t.crops} crop${t.crops === 1 ? '' : 's'}`,
    `first words ${each((a) => (a.firstWordsMs === null ? 'none' : clock(a.firstWordsMs)))}`,
    `total ${clock(t.totalMs)}`,
    `${each((a) => a.replyChars.toLocaleString('en-US'))} characters`,
    retries ? `${retries} retr${retries === 1 ? 'y' : 'ies'}` : 'no retry',
    t.outcome,
  ].join(' · ');
}

/**
 * The reply as copied: a plain-text timing line on top, so a pasted run carries its timings.
 * The line has no braces, so the reply is still read back as before.
 */
export function withTiming(reply: string, t: ReadTiming): string {
  return `CivilView 3D read: ${timingLine(t)}\n\n${reply}`;
}
