import { describe, it, expect } from 'vitest';
import { groupWarnings } from '../src/faithful/warnings';
import type { FaithfulWarning } from '../src/faithful/checks';

const w = (code: FaithfulWarning['code'], id: string): FaithfulWarning => ({ code, ids: [id], message: `${code} ${id}` });

describe('grouping warnings for the panel', () => {
  it('lists a few warnings one by one, in order', () => {
    const g = groupWarnings([w('overlap', 'a'), w('chainSum', 'b')]);
    expect(g).toEqual([{ items: [{ text: 'overlap a', ids: ['a'] }] }, { items: [{ text: 'chainSum b', ids: ['b'] }] }]);
  });

  it('folds many of one kind under one heading (25 off-object witness points in a real ST-32 reply)', () => {
    const many = Array.from({ length: 25 }, (_, i) => w('dimOffOutline', `t${i}`));
    const g = groupWarnings([w('overlap', 'x'), ...many]);
    expect(g.length).toBe(2);
    expect(g[1]!.title).toMatch(/^25 dimensions have witness points off the drawn objects/);
    expect(g[1]!.items.length).toBe(25);
    expect(g[1]!.items[3]!.ids).toEqual(['t3']);
  });
});
