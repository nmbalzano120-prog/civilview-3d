import { describe, it, expect } from 'vitest';
import { replaceWarning } from '../src/ui/confirmations';

describe('asking before the drawing model is replaced (Q14, Q28)', () => {
  it('re-running asks only when corrections would be lost', () => {
    expect(replaceWarning('rerun', 0)).toBeNull();
    expect(replaceWarning('rerun', 1)).toBe('Extracting again replaces the model, and your 1 correction will be lost. Continue?');
    expect(replaceWarning('rerun', 3)).toBe('Extracting again replaces the model, and your 3 corrections will be lost. Continue?');
  });

  it('using the preset always asks, since the drawing model itself is set aside', () => {
    expect(replaceWarning('preset', 0)).toBe('Using the preset replaces the drawing model with the preset. Continue?');
    expect(replaceWarning('preset', 2)).toBe('Using the preset replaces the drawing model with the preset, and your 2 corrections will be lost. Continue?');
  });
});
