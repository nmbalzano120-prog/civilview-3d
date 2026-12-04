import { describe, it, expect } from 'vitest';
import { scoringApiKey, SCORING_KEY_VARS } from '../src/scoring/apiKey';

describe('scoringApiKey', () => {
  it('prefers CIVILVIEW_API_KEY, because the cloud runtime withholds ANTHROPIC_API_KEY from sessions', () => {
    expect(scoringApiKey({ CIVILVIEW_API_KEY: 'a', ANTHROPIC_API_KEY: 'b' })).toBe('a');
  });
  it('falls back to ANTHROPIC_API_KEY, for a run on a computer', () => {
    expect(scoringApiKey({ ANTHROPIC_API_KEY: 'b' })).toBe('b');
  });
  it('treats empty or blank values as unset', () => {
    expect(scoringApiKey({ CIVILVIEW_API_KEY: ' ', ANTHROPIC_API_KEY: 'b' })).toBe('b');
    expect(scoringApiKey({ CIVILVIEW_API_KEY: '', ANTHROPIC_API_KEY: '' })).toBeNull();
    expect(scoringApiKey({})).toBeNull();
  });
  it('trims stray whitespace pasted with the key', () => {
    expect(scoringApiKey({ CIVILVIEW_API_KEY: '  a\n' })).toBe('a');
  });
  it('names the variables in the order they are read', () => {
    expect(SCORING_KEY_VARS).toEqual(['CIVILVIEW_API_KEY', 'ANTHROPIC_API_KEY']);
  });
});
