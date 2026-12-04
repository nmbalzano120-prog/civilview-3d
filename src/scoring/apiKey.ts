// Where a scored run finds its Claude API key. The cloud runtime withholds ANTHROPIC_API_KEY from
// sessions, so the civilview-3d environment stores the key as CIVILVIEW_API_KEY; ANTHROPIC_API_KEY
// still works for a run on a computer. Blank values count as unset.
export const SCORING_KEY_VARS = ['CIVILVIEW_API_KEY', 'ANTHROPIC_API_KEY'] as const;

export function scoringApiKey(env: Record<string, string | undefined>): string | null {
  for (const name of SCORING_KEY_VARS) {
    const value = env[name]?.trim();
    if (value) return value;
  }
  return null;
}
