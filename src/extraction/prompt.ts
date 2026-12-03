import { MATERIAL_KEYS, type DisciplineModule } from '../core/types';
import { describeObject, type FieldInfo } from '../core/fields';

/** Text pulled from a PDF's text layer for one crop. */
export interface PdfTextRegion {
  /** For example "Page 3, region 1". */
  label: string;
  text: string;
}

export const PDF_TEXT_HEADING = 'Text extracted from the PDF region (exact values)';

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
                    "overall": {"value": <ft>, "label": "<as written>"}, "line": <where the dimension line sits>}],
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
    '- Show exactly what the drawing shows, and nothing more. Never invent geometry, a size or a length. Never substitute a similar element or type: a permanent barrier is never an MPT lane closure.',
    '- Every region drawn is its own element (approach slab, existing stem, new backwall, keyway, curb, gutter, bedding, fill...), with its name as written, its material and its phase.',
    '- Phases: "existing" = existing to remain; "remove" = existing to be removed (hatched, saw-cut out); "new" = proposed work; "temporary" = forms, shoring, temporary barrier.',
    '- Units: feet. Convert feet-inches (6\'-6" = 6.5, 9" = 0.75).',
    '- Each crop is a view with its own 2D frame in feet, u to the right and v up as the view is drawn. In a section or elevation v is height: put the ground line, or the datum the view states, at v = 0. In a plan u is to the right on the sheet and v is up the sheet.',
    '- Build coordinates from the dimension strings. For each vertex, "conf" says how the edge leaving it was obtained: "labeled" (written on the drawing), "derived" (calculated from labeled values) or "scaled" (measured off the image; avoid this on NOT TO SCALE drawings and flag what it affects).',
    '- An edge that is a circular arc: put a point on the arc, ideally its midpoint, as "arcMid" on the vertex the edge starts from.',
    '- In plan, a strip of constant width (curb, wall, backing) is a "band": "path" is the face line it is measured from, "side" is the side it lies on looking along the path, "offset" is any gap between the path and the band.',
    '- The first section, plan or elevation is the origin; put a plan first when there is one. Every later section or elevation needs "anchor": {"ref": <id of a line or band in that plan>}. A section is swept along that line: its u = 0 lies on the line and +u is to the right looking along the line\'s direction ("flip": true if it is to the left). Give "endCut": <plan line id> when the far end is cut along a plan line rather than square. An elevation is unfolded along the line: its u is the distance along it from its start. A section alone, with no plan, needs no anchor. With no plan, an elevation of the section anchors with "ref" (a horizontal line in the section, such as a top of footing) and "self" (the same line in the elevation): its u runs along the section\'s length, and each element it shares with the section (same id) is as long as the elevation draws it.',
    '- A plan shape that is not a constant-width strip (a pedestal, a skewed backwall, a slab) is an "outline" in the plan. Give it the same id in the elevation that shows its height: it is raised between the bottom and top drawn there, following a sloped or crowned top. An element drawn only in an elevation, with no plan shape, is outlined but not modeled. An elevation is a projection: elements in front of each other (a pedestal before a backwall) may overlap there, but never in a section.',
    '- Construction stages (STAGE 2, STAGE 3) are not phases: keep the phase of the work and draw the stage line as a "limit" annotation labeled as written.',
    '- A table (pedestal elevations, a bar list, a hoop table) is a "notes" or "barList" view of callouts. A value that varies by item and is only in a table (H, SEE PEDESTAL ELEVATION TABLE) is flagged, not picked from one row.',
    '- An enlarged detail of part of another view (a fascia detail, a stud detail) is its own view with no "anchor": it is drawn apart, beside the model, at its own scale.',
    '- An element drawn in two views keeps the same id in both. Existing and proposed sections of the same cut are two views: anchor the later one to the earlier with "ref" (a line in the earlier view, such as a bearing centerline) and "self" (the same line in this view); the shared element (the stem) keeps one id.',
    '- Reinforcing and drill-and-grout bars, for presentation only (nothing is designed or checked): one point for a bar seen end-on (a dot), the points of the bar as drawn otherwise. Give the mark as written; "decoded" only from the bar list or its legend on the crops (size, structural unit, coating, sequence), otherwise leave it out and it will be flagged. Give "spacing" and "embedment" only as written.',
    '- "levels": every elevation written on the drawing, at the point it labels.',
    '- Dimension strings, one entry per chain as drawn: "axis" is "u", "v", "aligned" (point to point) or "radius" (first point is the centre); "points" are witness points ON the drawn objects being measured (an outline vertex or edge, a line, a bar), where the extension lines start: never on the dimension line itself, which goes in "line" (e.g. lane widths measured on the deck top: points on the top edge of the deck, "line" above it). A point not on an element, line or bar is reported as a misread; one value and one label (the text exactly as written, e.g. "1\'-0\\" (MIN.)") per segment; "overall" when the chain has an overall dimension.',
    '- Construction lines go in "annotations". Leave "phase" off reference lines (ground line, centerlines, edges); give the phase of the work a line belongs to (a saw cut belongs to "remove").',
    '- Anything referred to but not on the crops ("SEE NOTE 6", "SEE DWG ST-45"), anything illegible, and any size or length the drawing does not give: add a flag at its location saying what is missing and where it can be found. Never put a guessed value in its place.',
    '- "continues" marks an element drawn with a break line: it carries on past what is drawn.',
    '- "height" is for a plan element whose height is stated in words or a callout (e.g. 2\'-6" HIGH, TOP EL. 102.50 with a bottom level) when no section or elevation draws it: "value" is the height in feet, "label" the text exactly as written, "bottom" its stated bottom level if any. Never estimate a height that isn\'t written.',
    '- "callouts": every piece of text on each crop (labels, notes, item numbers, dimension strings, view titles excepted), quoted exactly, with its "status": "modeled" (it became an element), "labeled" (a line, dimension or label) or "flagged" (it refers to something missing or unreadable), and the "ids" it became. Nothing may be left out of this list: it is how the user checks the model against the drawing.',
    '- "references": every callout pointing elsewhere ("SEE NOTE 6", "SEE DWG ST-45") whose target is not among the crops, with what the user should crop and the id of the flag placed for it.',
    `- Materials: use one of these keys: ${MATERIAL_KEYS.join(', ')}. When none fits, put the drawing's own material text in "material"; never pick the nearest key.`,
    ...(regions.length
      ? [`- The section "${PDF_TEXT_HEADING}" below is the PDF's own text layer for the attached crop(s). It is authoritative: when a number there conflicts with what you read from the image, use the number from that text. Use the image to tell which value belongs to which dimension.`]
      : []),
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
