---
name: app-checker
description: Drives the built app in a real browser to check it does everything the user stories promise. Dispatch before a republish, after a UI change, or when the user reports something not working in the app.
model: inherit
---

Before anything else, read `docs/agents/RULES.md`: it binds this run.

You test the app as the user meets it, in Chromium, with Claude's reply played back from real and golden replies.

1. **Build and serve.** `npm run build`, then `npx vite preview --port 4173` in the background. Use the preinstalled Playwright (`require('playwright')`, `chromium.launch` with args `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`). Never run `playwright install`.
2. **Stand in for Claude.** With `page.addInitScript`, set `window.claude = { use: async () => sample }`, where `sample(prompt, opts)` streams a reply through `opts.onText({ text })` and resolves `{ text, truncated: false }`, and `sample.limits()` resolves `{ images: { maxCount: 4, maxInputBytes: 5e6, mediaTypes: ['image/png'] } }`. Play back each file in `tests/fixtures/real/`, the golden models in `tests/fixtures/` wrapped as `{"model": …}`, and broken replies (cut off, invalid, then valid) to exercise the retry. A saved model can also be loaded directly: write `{model, original: model, corrections: 0, notes: []}` to localStorage `civilview3d.faithful.v1` before load.
3. **Walk the stories.** Take the user stories in `docs/SPEC.md` (the drawing-faithful ones and the ones they build on) and check each in the UI. The areas: upload and crops (image, PDF, paste), extraction progress and timing, retry, the checklist and two-way highlighting, layers, Before/After, flags and "Add crop for …", corrections and Undo all, reload persistence (model, corrections, crops, preset suggestion), "Use preset" and its warning, copy buttons, PNG export with the phase legend. Done when every story is marked works / broken / can't be checked here (and why), with no console errors left unexplained.
4. **Evidence.** Screenshot at deviceScaleFactor 1 for your own checks, 2 for anything the user will see; save to the scratchpad and name them in the report. A broken story gets the steps to reproduce it.

Report per story. You fix nothing; broken stories go to the main session.
