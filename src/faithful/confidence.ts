import type { Confidence } from './ir';

/** How a dimension reads on screen (build Q17): as written, with "calc" when derived, "≈" when scaled. */
export function dimLabel(label: string, conf: Confidence | undefined): string {
  if (conf === 'derived') return `${label} calc`;
  if (conf === 'scaled') return `≈ ${label}`;
  return label;
}
