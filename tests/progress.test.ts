import { describe, it, expect } from 'vitest';
import { clock, progressText, stallHint, startReadTimer, timingLine, withTiming, STALL_MS, type ReadTiming } from '../src/extraction/progress';
import { parseFaithfulExtraction } from '../src/extraction/extract';
import { MODULES } from '../src/modules';
import st32 from './fixtures/real/st32-reply-1.json';

describe('reading progress', () => {
  it('shows elapsed time as minutes and seconds', () => {
    expect(clock(0)).toBe('0:00');
    expect(clock(65_400)).toBe('1:05');
    expect(clock(30 * 60_000)).toBe('30:00');
  });

  it('says how much of the reply has arrived', () => {
    expect(progressText({ elapsedMs: 134_000, chars: 8412, attempt: 1 })).toBe('Reading the drawing… 2:14 · 8,412 characters received');
    expect(progressText({ elapsedMs: 5_000, chars: 0, attempt: 1 })).toBe("Reading the drawing… 0:05 · waiting for Claude's first words");
  });

  it('says when Claude is being asked again', () => {
    expect(progressText({ elapsedMs: 200_000, chars: 10, attempt: 2 })).toMatch(/^Asking again/);
  });

  it('hints at a stall only when nothing has arrived for a long time', () => {
    const c = { t: 0 };
    const timer = startReadTimer({ mode: 'accurate', crops: 3, now: () => c.t });
    c.t = STALL_MS - 1;
    expect(stallHint(timer.sofar())).toBeNull();
    c.t = STALL_MS;
    expect(stallHint(timer.sofar())).toMatch(/stalled/);
    timer.text(5);
    c.t = 10 * 60_000;
    expect(stallHint(timer.sofar())).toBeNull();
  });

  it('times a stall from when Claude was asked again, not from the start of the read', () => {
    const c = { t: 0 };
    const timer = startReadTimer({ mode: 'accurate', crops: 3, now: () => c.t });
    c.t = 4 * 60_000;
    timer.text(20_000);
    timer.retry('cut off');
    c.t = 4 * 60_000 + 30_000;
    expect(stallHint(timer.sofar())).toBeNull();
    c.t = 4 * 60_000 + STALL_MS;
    expect(stallHint(timer.sofar())).toMatch(/stalled/);
  });
});

describe('timing a read', () => {
  /** A clock the test moves by hand. */
  function fakeClock(start = 1_000) {
    let t = start;
    return { now: () => t, at: (ms: number) => (t = start + ms) };
  }

  it('records time to first words, total time and reply size', () => {
    const c = fakeClock();
    const timer = startReadTimer({ mode: 'accurate', crops: 3, now: c.now });
    c.at(5_000);
    timer.text(0);
    c.at(72_000);
    timer.text(120);
    c.at(90_000);
    timer.text(4_000);
    c.at(340_000);
    timer.text(41_230);
    const t = timer.finish('ok');
    expect(t).toEqual({
      mode: 'accurate',
      crops: 3,
      outcome: 'ok',
      totalMs: 340_000,
      attempts: [{ firstWordsMs: 72_000, totalMs: 340_000, replyChars: 41_230 }],
    });
  });

  it('times each attempt on its own when Claude is asked again', () => {
    const c = fakeClock();
    const timer = startReadTimer({ mode: 'accurate', crops: 2, now: c.now });
    c.at(60_000);
    timer.text(9_000);
    c.at(200_000);
    timer.retry('Your previous reply was cut off before the end.');
    c.at(230_000);
    timer.text(10);
    c.at(400_000);
    timer.text(30_000);
    const t = timer.finish('ok');
    expect(t.totalMs).toBe(400_000);
    expect(t.attempts).toEqual([
      { firstWordsMs: 60_000, totalMs: 200_000, replyChars: 9_000, retryReason: 'Your previous reply was cut off before the end.' },
      { firstWordsMs: 30_000, totalMs: 200_000, replyChars: 30_000 },
    ]);
  });

  it('keeps a stall visible: no first words when nothing arrived', () => {
    const c = fakeClock();
    const timer = startReadTimer({ mode: 'accurate', crops: 3, now: c.now });
    c.at(185_000);
    const t = timer.finish('cancelled');
    expect(t.outcome).toBe('cancelled');
    expect(t.attempts).toEqual([{ firstWordsMs: null, totalMs: 185_000, replyChars: 0 }]);
  });
  it('can be read mid-way, for copying a reply so far, without ending the read', () => {
    const c = fakeClock();
    const timer = startReadTimer({ mode: 'accurate', crops: 3, now: c.now });
    c.at(190_000);
    expect(timer.sofar()).toEqual({ mode: 'accurate', crops: 3, outcome: 'reading', totalMs: 190_000, attempts: [{ firstWordsMs: null, totalMs: 190_000, replyChars: 0 }] });
    c.at(200_000);
    timer.text(50);
    c.at(210_000);
    expect(timer.finish('ok').attempts).toEqual([{ firstWordsMs: 200_000, totalMs: 210_000, replyChars: 50 }]);
  });
});

describe('showing and copying a read\'s timing', () => {
  const oneAsk: ReadTiming = {
    mode: 'accurate',
    crops: 3,
    outcome: 'ok',
    totalMs: 340_000,
    attempts: [{ firstWordsMs: 72_000, totalMs: 340_000, replyChars: 41_230 }],
  };

  it('sums a read up in one line', () => {
    expect(timingLine(oneAsk)).toBe('Accurate · 3 crops · first words 1:12 · total 5:40 · 41,230 characters · no retry · ok');
  });

  it('gives each attempt its own first words and size when Claude was asked again', () => {
    const twice: ReadTiming = {
      mode: 'fast',
      crops: 1,
      outcome: 'failed',
      totalMs: 400_000,
      attempts: [
        { firstWordsMs: 60_000, totalMs: 200_000, replyChars: 9_000, retryReason: 'cut off' },
        { firstWordsMs: null, totalMs: 200_000, replyChars: 0 },
      ],
    };
    expect(timingLine(twice)).toBe('Fast · 1 crop · first words 1:00, then none · total 6:40 · 9,000, then 0 characters · 1 retry · failed');
  });

  it('puts the timing on top of a copied reply without stopping it being read back', () => {
    const copied = withTiming(JSON.stringify(st32), oneAsk);
    expect(copied.split('\n')[0]).toBe(`CivilView 3D read: ${timingLine(oneAsk)}`);
    const back = parseFaithfulExtraction(copied, MODULES);
    expect(back.model.views.length).toBe(parseFaithfulExtraction(JSON.stringify(st32), MODULES).model.views.length);
  });
});
