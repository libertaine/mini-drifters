# Research Provenance: CTRL-R0/CTRL-R0A to CTRL-R2

The research branch was **not merged**. Each production module was rebuilt from named research files at the accepted runtime, through small, single-purpose generator scripts. Every rename, removal and replacement is listed below. The research worktree `D:\Projects\mini-drifters-research-v0.13.0-ctrl-r0` was only read; no file in it was changed.

## Commits

| Role | Commit | Notes |
| --- | --- | --- |
| Production start | `5680bba0d20e49726c7e74e5462c205156e2dea2` | `main`, which includes the v0.12.0 tag (`d127e2d`, an ancestor) and the docs correction PR #51 |
| CTRL-R0 prototypes | `cadee69` | Research treatments A, B and C |
| **Accepted research runtime** | `79307c4991ec70d72149157ace97eac10f5f34d4` | CTRL-R0A camera research Z0–Z4; the code the owner evaluated |
| Finalized research documentation | `2db466c6c4de474650a7d3be597b9434d11a326b` | Docs only; no `src/` change after `79307c4` |
| Merge base, research to main | `5680bba` | The research branch started at the production start |

## Research source blobs (read through `git cat-file`, never checked out)

| Research file @ `79307c4` | Git blob | SHA-256 (as stored, LF) |
| --- | --- | --- |
| `src/ctrl-camera.js` | `b8edf4c9…` | `f99399abd78671f9acc2b2ddf2bad7f464251ee30cbb163a3d567c22bc432470` |
| `src/ctrl-input.js` | `097fb5f8…` | `558b4c5437929e93908462e7be80f0f263af066ac257740874be59d2fe53fa73` |
| `src/ctrl-onboarding.js` | `da4ea931…` | `80d64eaac3a23b9331895ee42be758869a943356bf25dad1164b1e403fe9ac61` |
| `src/ctrl-prompts.js` | `da391ca6…` | `31631da823dd725f19195bf3de3fb67ec486fd304e2332d1286f46ed856bdbbd` |
| `src/ctrl-ui.js` | `29bb4ac5…` | `300bc9191baa139dae55807ad51ad29e3eba7bfdd58bcd314b94913a91723dd1` |
| `style.css` | `c2b6dcc5…` | `3c5fab721d6d2e89b62f7e40784cf519e3cf4a2ddc9549fbaa3b5a7655e1b8c7` |
| `src/main.js` | `bfbea7f0…` | `e250f1396c31bf3fc4a745238c07bb42179f16945f9504a913f1636f3e25406c` |
| `src/render.js` | `d608dfb3…` | `d762dcab3cdcb54f04655dea23e76610eb158a1988edcbe9110baf9dbeb045fc` |
| `test/ctrl-r0.test.mjs` | `450e443f…` | `552a06239b6851b8557dfcaa0d2af6c8e71dff0a2e10fd4d85a17e04a945d890` |
| `test/ctrl-r0-browser.mjs` | `636c6ac3…` | `43a0640d762cd4c97174b24186fd6e24da36e258ce9ce3153caac56e7dd2b834` |

## Research to production mapping

| Production file | Research source | How it was carried over | What was left behind |
| --- | --- | --- | --- |
| `src/camera.js` | `src/ctrl-camera.js` | New header with production ids and labels. The projection body, from `const DEG = Math.PI / 180;` to the end, is copied verbatim with only the string ids renamed (`'z0'`→`'classic'`, `'z1'`→`'moderate'`, `'z2'`→`'close'`, `'z3'`→`'dynamic'`, `'z4'`→`'look-ahead'`) | Research labels such as "Z0 · …" and the research mode list |
| `src/input-modality.js` | `src/ctrl-input.js` | `InputDeviceTracker` and the threshold table copied; `legacyDevice()` renamed `coarseDevice()` | View-button research toggle (`viewPressed`, `prevViewDown`, `viewGated`) and F2 in the ignored-key list |
| `src/controller-prompts.js` | `src/ctrl-prompts.js` | Glyph tables, per-style prompt tables and the action inventory; parameter `treatment` renamed `style` | Research selector screen, View/F2 glyphs, the title "Exit" action (`canExitFromTitle`; Exit belongs to CTRL-R3) and the View reference row |
| `src/controller-guidance.js` | `src/ctrl-onboarding.js` | Combo-risk classifier, the eight mastery skills and the observer logic copied verbatim | The research state store (treatment, camera, exit preview, onboarding reset, key `mini-drifters-ctrl-r0-state-v1`), replaced by a bounded production store under `mini-drifters-guidance-v1` |
| `src/controller-ui.js` | `src/ctrl-ui.js` | Line-range extraction of footer, HUD guidance, controls reference, confirm dialog, toast, badges and pills, plus new glue | Selector overlay, research chip, exit simulation, lab buttons, Baseline branches, VIEW callout |
| `style.css` (controller block) | `style.css` lines 1385–2551 | Copied with research selectors renamed (`treatment-a/b/c` to `minimalist`, `native-console`, `adaptive-arcade`) | Chip, selector and exit-preview rules |
| `src/presentation-profile.js`, `src/presentation-preferences.js`, `src/presentation.js`, `src/presentation-options-ui.js` | none | New production code: profile, precedence, persistence and Options rows | Research had no production profile or persistence |
| `src/render.js` | `src/render.js` (research diff) | The same changes as the research diff: `updateCamera` delegates to `stepCamera`; `setCameraMode` and `cameraSnapshot` added; import path changed to `./camera.js` | Nothing beyond research wording in comments |
| `src/main.js` | `src/main.js` (research diff) | Rewired by hand through shared helpers (see [CONTROLLER_INTEGRATION.md](CONTROLLER_INTEGRATION.md)) | Research selector, View/F2 switching, URL fragments, onboarding reset, research analytics suppression, research labels |
| `desktop/policy.cjs`, `desktop/main.cjs` | `research/v0.13.0-ctrl-r0/standalone/*` (idea only) | New DMI classifier and a constant, page-gated hint script | Research packaging identity (`mini-drifters-ctrl-r0`, separate config dir, research launcher) |

The generator scripts are kept with the evidence, not in the repository (see [EVIDENCE_MANIFEST.md](EVIDENCE_MANIFEST.md)): `gen-camera.mjs`, `gen-input.mjs`, `gen-prompts.mjs`, `gen-guidance.mjs`, `gen-ui.mjs` and `gen-css.mjs`. Each one fails if a marker is missing or if a research name survives.

## Recomputed checks (`tools/verify-provenance.mjs`, output `evidence/provenance.json`)

| Check | Result |
| --- | --- |
| Research camera body, ids renamed, against the production camera body (394 lines) | **identical**: both SHA-256 `c8b5a1c5a6e653272718e676c1a9725f46c9b28032f1e5947916880339d15421`. The raw research body is `d1a181d904a97601139def6725ffc22070c48d9ce0c325a49d8924d7081ba6aa` |
| `effectiveZoomFor` research `z*` against production ids: 5 modes × 4 heights × 21 speeds × reduced motion on/off | **840 samples, max difference 0** |
| `INPUT_THRESHOLDS` research against production | **deep-equal** (stick 0.38/0.58 for 50 ms, trigger 0.25 for 45 ms, mouse 28 px in 300 ms, hysteresis 350 ms, explicit guard 110 ms, menu stick 0.62/0.35, repeat 420/175 ms) |
| `src/` blobs, baseline `5680bba` against candidate | 66 of 68 baseline files byte-identical; only `src/main.js` and `src/render.js` changed; 9 files added |
| Simulation and persistence modules (34 listed in the JSON, including physics, tuning, game, controls, controller, scoring, laps, vehicles, tracks, challenges, records, ghosts, Tour and analytics) | **all unchanged** |

Reproduce:

```
node D:\Projects\_scratch\mini-drifters\ctrl-r2\tools\verify-provenance.mjs D:\Projects\_worktrees\mini-drifters\ctrl-r2 <out.json>
```
