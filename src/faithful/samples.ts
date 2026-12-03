import test2Gutter from '../../tests/fixtures/test2-gutter-section.json';

/** Golden faithful models from the acceptance fixtures (dimensions and labels only, no drawing images). */
export const FAITHFUL_SAMPLES: { id: string; label: string; raw: unknown }[] = [
  { id: 'test2-gutter', label: 'Test 2: ST-55 section thru stone gutter', raw: test2Gutter },
];
