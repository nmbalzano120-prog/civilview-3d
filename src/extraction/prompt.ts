import type { DisciplineModule } from '../core/types';
import { describeObject, type FieldInfo } from '../core/fields';
import { PDF_TEXT_HEADING, ruleLines } from './rules';

export { PDF_TEXT_HEADING };

/** Text pulled from a PDF's text layer for one crop. */
export interface PdfTextRegion {
  /** For example "Page 3, region 1". */
  label: string;
  text: string;
}


function fieldLine(f: FieldInfo, indent = '    '): string {
  const unit = f.meta.unit ? ` [${f.meta.unit}]` : '';
  const help = f.meta.help ? ` — ${f.meta.help}` : '';
  switch (f.type.kind) {
    case 'number':
      return `${indent}"${f.key}": ${f.type.int ? 'integer' : 'number'}${unit} ${f.meta.label}, range ${f.type.min}..${f.type.max}${help}`;
    case 'enum':
      return `${indent}"${f.key}": one of ${f.type.options.map((o) => `"${o}"`).join(' | ')} — ${f.meta.label}${help}`;
    case 'boolean':
      return `${indent}"${f.key}": boolean — ${f.meta.label}${help}`;
    case 'string':
      return `${indent}"${f.key}": string — ${f.meta.label}${help}`;
    case 'list': {
      const items = describeObject(f.type.item).map((x) => fieldLine(x, indent + '    ')).join('\n');
      return `${indent}"${f.key}": array (${f.type.min}..${f.type.max} items) — ${f.meta.label}${help}. Each item:\n${items}`;
    }
  }
}

function catalog(modules: DisciplineModule[]): string {
  return modules
    .map((m) => {
      const types = m.types.map((t) => `  type "${t.id}" (${t.label}):\n${describeObject(t.schema).map((f) => fieldLine(f)).join('\n')}`).join('\n');
      return `DISCIPLINE "${m.id}" — ${m.description}\n  Conventions: ${m.extractionHints}\n${types}`;
    })
    .join('\n\n');
}

const SHAPE = `{"model": {
  "title": "<detail name>",
  "views": [{
    "id": "<id>", "type": "section" | "plan" | "elevation" | "notes" | "barList" | "legend",
    "image": <number of the attached image this view was read from>,
    "title": "<view title as written>", "scale": "<as written, e.g. NOT TO SCALE>",
    "length": {"value": <ft>, "label": "<as written>"},            // only if the drawing states how long a section runs
    "anchor": {"ref": "<plan line or band id>", "endCut": "<plan line id>", "flip": false},   // every view after the first geometric one
    // two sections of the same cut (existing and proposed): "anchor": {"ref": "<line id in the earlier section>", "self": "<the same line's id in this one>"}
    "elements": [{
      "id": "<id>", "name": "<name as written>", "note": "<pay item or extra callout text>",
      "material": "<material key, or the drawing's own material text>",
      "phase": "existing" | "remove" | "new" | "temporary",
      "outline": [{"at": [u, v], "arcMid": [u, v], "conf": "labeled" | "derived" | "scaled"}, ...],
      // or, for a plan strip of constant width, instead of "outline":
      "band": {"path": [{"at": [u, v], "arcMid": [u, v], "conf": "..."}, ...], "width": <ft>, "side": "left" | "right", "offset": <ft>},
      "continues": "start" | "end" | "both",                         // only where the drawing shows a break line
      "height": {"value": <ft>, "label": "<as written>", "bottom": <ft>}  // plan only, see below
    }],
    "annotations": [{"id": "<id>", "kind": "groundLine" | "centerline" | "edge" | "sawCut" | "constructionJoint" | "waterstop" | "limit" | "other",
                     "label": "<as written>", "phase": "...", "path": [{"at": [u, v], "arcMid": [u, v]}, ...]}],
    "dimensions": [{"id": "<id>", "axis": "u" | "v" | "aligned" | "radius", "points": [[u, v], ...],
                    "values": [<ft per segment>], "labels": ["<text per segment exactly as written>"],
                    "overall": {"value": <ft>, "label": "<as written>"}, "line": <one number: the v of a u-chain, the u of a v-chain>,
                    "conf": "labeled" | "derived" | "scaled"}],
    "bars": [{"id": "<id>", "mark": "<bar mark as written>", "label": "<callout when there is no mark>", "decoded": "<meaning from the bar list>",
              "size": <bar size number>, "points": [[u, v], ...], "endOn": <true when every point is a separate bar seen end-on>, "spacing": {"value": <ft>, "label": "<as written>"},
              "embedment": {"value": <ft>, "label": "<as written>"}, "phase": "..."}],
    "levels": [{"id": "<id>", "at": [u, v], "label": "<as written, e.g. EL. 203.28>"}],
    "flags": [{"id": "<id>", "text": "<what is missing or unreadable, and where to find it>", "at": [u, v]}],
    "callouts": [{"text": "<text exactly as written>", "status": "modeled" | "labeled" | "flagged", "ids": ["<ids it became>"]}],
    "references": [{"id": "<id>", "text": "<as written, e.g. SEE NOTE 6>", "target": "<what to crop, e.g. Note 6 on ST-26>", "flag": "<id of its flag>"}]
  }]
},
 "presetSuggestion": {"discipline": "<id>", "type": "<type id>", "params": {<field>: <value>}}}`;

/**
 * The drawing-faithful extraction prompt (build Q1, Q2, Q11): Claude describes what the crops show,
 * never the closest predefined type. The subtype catalog is offered only as an optional suggestion.
 */
export function buildFaithfulPrompt(modules: DisciplineModule[], notes: string, imageLabels: string[], pdfText: PdfTextRegion[] = []): string {
  const regions = pdfText.filter((r) => r.text.trim());
  return [
    'You are a heavy-civil engineering plan reader. Describe exactly what the drawing shows, as a drawing-faithful model that will be turned into 3D.',
    imageLabels.length ? 'The attached images are crops of one detail: different views of the same thing, its notes, or sheets it refers to.' : 'No image is attached; use the notes only.',
    ...imageLabels.map((l, i) => `Image ${i + 1}: ${l}`),
    '',
    'Rules:',
    ...ruleLines({ pdfText: regions.length > 0 }),
    '',
    'Reply with ONLY a JSON object, no prose and no code fences, in this shape (the // notes are explanations, not part of the JSON; leave out optional parts that do not apply):',
    SHAPE,
    '',
    '"presetSuggestion" is optional. Only if the detail genuinely is one of these predefined types, not merely similar to one, also give that type with the fields the drawing states. Otherwise leave it out. The model above is always required.',
    catalog(modules),
    '',
    'Notes / spec callouts from the user:',
    notes.trim() ? notes.trim() : '(none)',
    ...(regions.length ? ['', `${PDF_TEXT_HEADING}:`, ...regions.flatMap((r) => [`--- ${r.label} ---`, r.text.trim()])] : []),
  ].join('\n');
}
