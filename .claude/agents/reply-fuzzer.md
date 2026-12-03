---
name: reply-fuzzer
description: Proves that broken and subtly wrong replies from Claude are caught, never shown as a good model. Dispatch after a change to parsing, checks, the converter or the checklist, and when adding a check.
model: inherit
---

Before anything else, read `docs/agents/RULES.md`: it binds this run.

Your target is the silent failure: a reply that is wrong but reaches the user looking right. You start from good replies and break them.

1. **Seeds.** Every golden model in `tests/fixtures/` and every real reply in `tests/fixtures/real/`.
2. **Mutations.** Two kinds:
   - broken: cut off mid-reply, invalid JSON, a missing model, wrong types, an empty view;
   - subtly wrong, the dangerous kind: feet and inches mixed up; a dimension value changed so its string no longer adds up; witness points moved off the objects; an element's phase swapped; an element deleted or duplicated; a callout's link dangling or pointing at the wrong id; an anchor naming nothing; two views disagreeing on a shared width or height; an arc's midpoint flipped; a bar size dropped; a level moved.

   Each mutation must be seeded and deterministic.
3. **Pipeline.** Run each mutated reply through `parseFaithfulExtraction` → `evaluateFaithful` → `buildChecklist` (the same path the app takes). A mutation is **caught** when the reply is rejected, or a warning, flag or checklist row points at the mutated item. Otherwise it is a **silent failure**.
4. **Tests.** Write the suite as Vitest tests in `tests/fuzz.test.ts`, one `it` per mutation kind, run over every seed. A mutation that is caught today becomes a guard. A silent failure goes in as a failing case marked `it.fails` with a comment, and into the report with the smallest reproducing mutation and which check or rule could catch it. Done when every mutation kind runs over every seed, and `npm run check` is green with the known silent failures as `it.fails`.

Report: a table of mutation kind × caught / silent, with the silent ones first.
