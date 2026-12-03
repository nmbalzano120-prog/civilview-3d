# CivilView 3D

Turns screenshots or notes from heavy-civil 2D drawings into accurate, interactive 3D presentation visuals.

- **Four disciplines**: Roadway (typical sections and grading), MPT (MUTCD lane and shoulder closures), Utilities (gravity runs, trench details, crossings), Structures (cantilever walls, box culverts, bridge abutments).
- **Drawing → 3D**: drop or paste a PNG/JPG detail or a PDF (one sheet or a full plan set, vector or scanned), or paste spec callouts. For a PDF you pick the page and drag a crop around each view of the detail (up to 4 crops: for example a plan, a section, an elevation and the notes); vector PDFs also send their exact text. Claude describes what the drawing shows, element by element, and the app models it as drawn (drawing-faithful): nothing is invented, and missing or referenced information is flagged in place. When the detail genuinely matches a built-in type, a "Use preset instead" button offers that type's editable fields and checks.
- **Sample presets** for every discipline and subtype, so the 3D engine works without a drawing.
- **Viewport**: orbit, shadows, an architectural scale grid, engineering materials, 3D dimension callouts and elevation tags you can toggle, vertical exaggeration for profiles, and Isometric / Plan / Section / Eye-Level cameras.
- **Export Presentation PNG** at HD, 1440p, 4K or 11×8.5 @ 300 dpi, with a customizable title block in any corner. Drawing-faithful exports add a legend of the phases shown (existing, remove, new, temporary), following the Before/After toggle.

US customary units only; 1 Three.js unit = 1 ft. Exports carry "for presentation only — not for construction" by default.

## Running it

### In a Claude cloud session (no local install)

```bash
npm install
```

```bash
npm run artifact
```

Then ask Claude to publish `dist/artifact.html` as an Artifact, with every `dist/assets/*.js` file as a supporting file (the main bundle, the lazily loaded `pdf-*.js` chunk and the `pdf.worker.min-*.js` worker; the CSS is inlined) and the capabilities `sample` (with images) and `downloads`. Open the Artifact link in your browser. Extraction there runs through claude.ai, so no API key is needed.

### Locally (optional)

```bash
npm install
```

```bash
npm run dev
```

Presets, editing and export all work locally. The "Extract with Claude" button only works inside the claude.ai Artifact, because extraction goes through claude.ai rather than a direct API call (see `docs/SPEC.md`).

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm test` | Vitest: engineering math in `derive()`, every preset builds without warnings, extraction parsing, PDF crop/DPI/text-region math |
| `npm run typecheck` | `tsc --noEmit` (strict) |
| `npm run check` | typecheck + tests + production build (the quality gate) |
| `npm run artifact` | build, then write `dist/artifact.html` for publishing |

## Code layout

```
src/
  core/         types (SceneSpec, Subtype), field metadata, geometry helpers, earthwork bodies
  modules/      one file per discipline: zod schema + presets + derive() math + build() geometry
    roadway.ts  mpt.ts  utilities.ts  structures.ts  index.ts (registry + evaluate)
  extraction/   prompt built from the schemas, response validation, claude.ai sample extractor,
                pdf.ts (pdf.js: load, render crops, text layer) + pdfGeometry.ts (its pure math)
  faithful/     drawing-faithful model: zod schema (ir.ts), arcs and geometry (path.ts), sweeps and
                raised plan shapes (sweep.ts), view placement (register.ts), pure checks, converter
                to SceneSpec, checklist, corrections, browser storage, golden samples
  render/       generic SceneSpec → three.js renderer, materials, canvas labels, viewport/cameras/export
  ui/           parameter form generated from the schema, extraction panel, PDF page/crop picker,
                checklist and corrections panel, title block and phase legend
tests/          module math and preset tests, extraction parsing tests, PDF geometry tests,
                faithful model tests, the two acceptance tests (test1, test2) and the generalization
                set; fixtures/ holds golden faithful models and the scripts that generate them
                (no drawing images)
docs/SPEC.md    the product spec
docs/adr/       architecture decision records
GLOSSARY.md     domain terms (drawing-faithful modeling)
```

Each discipline module is pure data and math. `build()` returns a plain `SceneSpec` (solids, dimensions, tags, bounds), and one renderer draws every discipline. To add a subtype, write a zod schema, presets, `derive()` and `build()`, then add it to the module's `types`.

## PDF limits

- Files up to 100 MB (`MAX_PDF_BYTES` in `src/extraction/pdf.ts`); there is no page-count limit, since thumbnails render only as they scroll into view.
- Crops render at 200 dpi, reduced to stay within the 2400 px image limit. A whole 36×24 sheet comes out at about 67 dpi, so crop to the detail; the picker shows the resulting dpi as you drag.
- Password-protected PDFs must be saved unprotected first. Scanned PDFs send the image only; there is no separate OCR.

## Engineering references (verify for your agency)

- MPT: MUTCD 2009 Table 6C-3 taper lengths (L = WS²/60 at 40 mph or less, L = WS at 45 mph and up), Table 6C-2 buffer lengths, Table 6C-1 sign spacing, channelizing-device spacing of S in tapers and 2S in tangents. Barrier flare rates are approximate AASHTO Roadside Design Guide values.
- Utilities: OSHA 29 CFR 1926.652 protective systems at 5 ft and deeper. Pipe outside diameters are approximations (RCP uses ASTM C76 Wall B).
- Check state supplements (for example NYSDOT) before relying on presets.
