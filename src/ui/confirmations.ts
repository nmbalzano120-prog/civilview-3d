/**
 * What to ask before the drawing model is replaced, or null when nothing would be lost.
 * A re-run gives a new drawing model, so it asks only about corrections; using the preset sets the
 * drawing model aside altogether, so it always asks (build Q14, Q28).
 */
export function replaceWarning(action: 'rerun' | 'preset', corrections: number): string | null {
  const lost = corrections ? `, and your ${corrections} correction${corrections === 1 ? '' : 's'} will be lost` : '';
  if (action === 'rerun') return corrections ? `Extracting again replaces the model${lost}. Continue?` : null;
  return `Using the preset replaces the drawing model with the preset${lost}. Continue?`;
}
