import test1 from '../../tests/fixtures/test1-st26.json';
import test2 from '../../tests/fixtures/test2-st55.json';
import test2Gutter from '../../tests/fixtures/test2-gutter-section.json';

/** Golden faithful models from the acceptance fixtures (dimensions and labels only, no drawing images). */
export const FAITHFUL_SAMPLES: { id: string; label: string; raw: unknown }[] = [
  { id: 'test1', label: 'Test 1: ST-26 proposed backwall sections', raw: test1 },
  { id: 'test2', label: 'Test 2: ST-55 stone curb and stone gutter', raw: test2 },
  { id: 'test2-gutter', label: 'Test 2: gutter section only', raw: test2Gutter },
];
