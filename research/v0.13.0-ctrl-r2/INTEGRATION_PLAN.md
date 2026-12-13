# CTRL-R2 Integration Plan (as executed)

| Phase | Work | Gate |
| --- | --- | --- |
| A. Identity | Verify the primary checkout, the production start `5680bba`, the v0.12.0 tag (ancestor), research runtime `79307c4` and research docs `2db466c` (no `src/` change between them). Create worktree `D:\Projects\_worktrees\mini-drifters\ctrl-r2` on `feature/v0.13.0-ctrl-r2` at `5680bba`. | Toplevel and common directory match the project table |
| B. Baseline | Unit and full browser qualification of `5680bba` from a `git archive` snapshot: 1150 unit tests (1148 pass, 1 environment failure, 1 todo); 33/33 browser suites | Recorded in [QUALIFICATION.md](QUALIFICATION.md) |
| C. Research extraction | Read research sources with `git cat-file` only. Write one generator per module that copies the accepted code, renames research ids and fails if a research name survives. | [RESEARCH_PROVENANCE.md](RESEARCH_PROVENANCE.md) checks |
| D. Production modules | camera, presentation profile, preferences and coordinator, input modality, prompts, guidance, controller UI, Options rows | Unit suite `test/ctrl-r2.test.mjs` |
| E. Wiring | `render.js` camera delegation; `main.js` single `applyPresentation`; Options markup and CSS; Pause Controls button; standalone DMI hint | `node --check`, smoke test |
| F. Qualification | New browser suite `test/ctrl-r2-browser.mjs`; CI rules for new modules; full unit and browser qualification; triage every failure (fix the code, or update a test for an intended change, with the ledger) | Counts reconciled in [QUALIFICATION.md](QUALIFICATION.md) |
| G. Standalone | Linux x64 build from the canonical source; standalone qualification; package identity checked against v0.12.0 | [COMPATIBILITY_MATRIX.md](COMPATIBILITY_MATRIX.md) |
| H. Evidence and docs | Screenshots, frame-time measurements, deliverable docs, evidence manifest with hashes | [EVIDENCE_MANIFEST.md](EVIDENCE_MANIFEST.md) |
| Stop | **CTRL-R2-V independent verification.** No CTRL-R3, no merge, push, tag, release or Pages. | Owner decides |

## Decisions taken at planning time

| Decision | Reason |
| --- | --- |
| Rebuild from research files rather than merge or cherry-pick | The research branch carries a selector, research keys and packaging identity that must not ship. Generators make every carried line traceable. |
| Keep Minimalist (A) | It uses exactly the same modules as B and C (a row in each style table plus CSS). Removing it would save no logic, so the "disproportionately complex" stop condition did not apply. |
| Retire Baseline as a choice | Owner rated it 2/5. Keyboard and mouse behaviour is unchanged. |
| Desktop as the deterministic fallback | The only reliable detection signal is the standalone DMI identity. Everything else (browser, unknown Linux, unreadable DMI) must resolve the same way every time. |
| Presentation and guidance keys outside `SAVE_KEY_ALLOWLIST` | v0.12.0 rejects bundles with unknown keys. Keeping them out keeps save bundles portable in both directions. |
