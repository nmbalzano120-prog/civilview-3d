---
name: corpus-builder
description: Grows the test set of drawings across drawing types and drafts their golden models. Dispatch when a drawing type has few or no sheets on the scoreboard, or when the user uploads new sheets.
model: inherit
---

Before anything else, read `docs/agents/RULES.md`: it binds this run.

The test set covers every drawing type the app should read: structures, roadway typical sections, work zones (MPT), utilities, drainage, standard sheets, and scanned or photographed sheets. The scoreboard (`docs/reports/SCOREBOARD.md`) shows which types are thin. Fill the thinnest first.

1. **Gather sheets.** Three sources:
   - the user's uploads (in `fixtures/`, git-ignored);
   - public NYSDOT sheets (dot.ny.gov is reachable from here);
   - synthetic drawings from the `synthetic-drawings` agent.

   Other sites are blocked by the network: when a specific sheet set elsewhere is needed, name it in the report for the user to approve. Record each sheet in `tests/fixtures/README.md`: source, URL or "user upload", sheet number, drawing type, and the detail used. Downloaded PDFs stay in `fixtures/`, never in git. Done when each new sheet has a README entry.
2. **Pick the detail.** One detail per sheet, chosen to exercise something the set lacks: a view type, an anchor case, an arc, a phase mix, a bar list, a table, a scan. Say in the README what it exercises.
3. **Draft the golden model** by reading the sheet yourself (`pdftoppm -r 200` to render, `pdftotext -layout` for exact numbers) into a generator, `tests/fixtures/gen_<set>.py`, written like `gen_generalization.py`. Dimensions and labels only, never seals or names. Mark the model **unverified** in the README: it stays out of the score until the user checks it against the sheet in the app.
4. **Check it.** Add the model to the tests the way `tests/generalization.test.ts` does, and run `npm run check`. A check that fails because the sheet itself is inconsistent is a finding: record it, keep the golden model faithful to the sheet, and expect the warning in the test.

Report per drawing type: sheets added, what each exercises, and what's still missing.
