// Writes docs/READING-RULES.md from the rulebook. Run with `npm run rules:doc`.
import { writeFileSync } from 'node:fs';
import { rulesDoc } from '../src/extraction/rules';

writeFileSync('docs/READING-RULES.md', rulesDoc());
console.log('docs/READING-RULES.md written');
