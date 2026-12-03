import { describe, it, expect } from 'vitest';
import { clock, progressText, stallHint, STALL_MS } from '../src/extraction/progress';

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
    expect(stallHint({ elapsedMs: STALL_MS - 1, chars: 0, attempt: 1 })).toBeNull();
    expect(stallHint({ elapsedMs: STALL_MS, chars: 0, attempt: 1 })).toMatch(/stalled/);
    expect(stallHint({ elapsedMs: 10 * 60_000, chars: 5, attempt: 1 })).toBeNull();
  });
});
