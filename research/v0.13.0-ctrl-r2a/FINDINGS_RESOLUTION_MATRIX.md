# CTRL-R2A findings resolution matrix

Sources are the independent CTRL-R2-V findings (`D:\Projects\_scratch\mini-drifters\ctrl-r2-v\FINDINGS.md`) and the CTRL-R2 implementation findings R2-01 to R2-21. Commits referenced:

* `7156a7c` is the remediation.
* `fcd4ce2` restores the canonical payload title check in the evaluation installer, adds the manifest `evaluation` guard, and makes the harness wait for a sampled neutral. **It is the packaged commit.**
* `7b07a65` is the test-only correction of two CTRL-R2A assertions.

"Gate" means the clean full browser qualification on `7b07a65` (see [QUALIFICATION.md](QUALIFICATION.md)). Evidence paths are relative to `D:\Projects\_scratch\mini-drifters\ctrl-r2a\`.

Disposition key:

* **Corrected** means changed and verified here, pending independent CTRL-R2A-V.
* **Open** means unresolved.
* **Owner** means it needs an owner decision; nothing was decided here.

## Independent verification findings

| ID | Disposition | Root cause | Correction (commit, files) | Regression coverage | Verification results | Remaining limitations |
|---|---|---|---|---|---|---|
| **V-01** Blocker | **Corrected** | The owner archive was a production build: the same installer targets, origin, profile, desktop entry and purge path as v0.12.0. | `7156a7c`: evaluation profile in the shared packager (`desktop/scripts/evaluation-profile.mjs`, `build-linux-x64.mjs`), `EVALUATION_BUILD` in `desktop/policy.cjs`, fixed Linux profile and link checks in `desktop/main.cjs`. `fcd4ce2`: canonical title check and manifest `evaluation` guard in the transformed installer (O-R2A-7). | Shell fixtures 01–17 and S01–S12 against two protected sentinel editions; Windows harness identity checks; process-lock check; production-profile comparison. | All pass; protected digests unchanged after every step. See [PACKAGE_ISOLATION_TEST_RESULTS.md](PACKAGE_ISOLATION_TEST_RESULTS.md). | Linux-only runtime branches unexecuted (R2-21). Window class unconfirmed (O-R2A-1). Inherited marker handling (O-R2A-2/3). |
| **V-02** Major | **Corrected** | A device-change refresh called `syncScreens`, which blurred the selected Pause button; the controller then fell back to Resume, and Space had nothing to activate. | `7156a7c`: `src/main.js:1828, 2245, 2319` (`preserveFocus` on device refresh only). | `ctrl-r2-browser` mixed-device Pause check (3 styles × 2 browsers); standalone `mixed_pause_and_restore_failure`. | Focused 22/22 per browser; Electron PASS with zero tick change; gate. See [PAUSE_NAVIGATION_REMEDIATION.md](PAUSE_NAVIGATION_REMEDIATION.md). | Physical controller confirmation is part of R2-11. |
| **V-03** Moderate | **Corrected** | `restoreDefaults()` applied defaults before writing and ignored the write result; the UI always claimed success. | `7156a7c`: `src/presentation.js:65–71`, `src/presentation-options-ui.js:57–86`. | `ctrl-r2-browser` Restore check covering denied, retry, missing, malformed, unavailable and reload cases; standalone denied-removal and relaunch restore. | Pass in both browsers and Electron; gate. See [PREFERENCE_RESET_REMEDIATION.md](PREFERENCE_RESET_REMEDIATION.md). | Under wholly unavailable storage the note invites a retry that cannot succeed in that session (O-R2A-5, owner D-6). |
| **V-04** Minor | **Corrected** | `continueTour()` kept an existing notice, including the stale "Tour saved." success, when the snapshot had changed. | `7156a7c`: `src/main.js:837, 1085, 1262` (`TOUR_SAVED_NOTICE` is replaced by the conflict notice; specific conflict notices are kept). | `tour-browser` "Continue reconciles a removed Tour and replaces the stale saved notice". | Gate (`test:tour:browser`). | None known. |
| **V-05** Minor | **Corrected** | DMI normalisation stripped NULs and truncated suffixes. Either vendor field could pair with either model field. The hint validator accepted `handheld` without the Steam Deck device. | `7156a7c`: `desktop/policy.cjs` `normaliseDmiField`, `classifyDmiIdentity`, `readDmiIdentity`; `src/presentation-profile.js` `validatePlatformHint` (exact pairs `handheld`+`steam-deck` or `unknown`+`null`). | `ctrl-r2.test.mjs`: mixed vendors, mismatched pairs, NUL, over-long, wrong types, Buffer reads, unavailable reads, case and whitespace, accepted Jupiter/Galileo combinations, hint shape matrix, evaluation origin. | Unit 1168/1168 non-TODO pass. Windows harness reports hint `unknown` and the Desktop fallback. | Real Deck DMI is read only on native Linux (R2-21, R2-11). |
| **V-06** Minor | **Corrected** | The second handling-summary line and the Tracks button were too close at 1024×600. In muted Options the overlay scrolled by 9 px in compact layouts. | `7156a7c`: `style.css` (title summary `flex-shrink: 0`, margin; Options and Minimalist compact spacing). | `ctrl-r2-browser` fit check now includes the outer overlay and muted Options for every style at 1024×600, 1280×720, 1280×800 and 1920×1080. Existing title fit checks in `handling`, `menus` and `records`. | Gate (`ctrl-r2`, `handling`, `menus`, `records` pass in both browsers). Title measurement (`title-layout/title-layout-results.json`) covers Chromium and Firefox, every style, and Classic and Revised. At 1024×600 the gap from the summary to Tracks is 6 px at baseline and in CTRL-R2. That equals the 6 px focus ring, so the ring reaches the summary. CTRL-R2A has 10 px (4 px beyond the ring; Minimalist 6 px beyond its 4 px ring). 1280×720 (8.6 px) and 1280×800 (9.6 px) are unchanged. No overlap or title scroll anywhere. | Below-minimum sizes are out of scope (R2-20). |
| **V-07** Minor | **Corrected** (with two follow-up test corrections) | The revised CTRL-R2 tests allowed a hidden card, a legacy prompt or unbounded guidance writes to pass. | `7156a7c`: visible-card and hidden-prompt assertions (`controller`, `handling`, `menus`, `tracks`, `tutorial`), bounded guidance writes (`getaway-driver`), outer-overlay fit, Pause handoff and Restore tests. `7b07a65`: corrected two of those assertions (see right). | Negative controls M1 (hidden card), M2 (guidance write burst) and M3 (mutated scored note). | Gate passes unmutated. Every control fails on its intended assertion: M1 in `controller` (`:134`) and `menus` (both engines), M2 in `getaway-driver` (`:118`), M3 in `tutorial` (`:154`). See [REGRESSION_COVERAGE_REMEDIATION.md](REGRESSION_COVERAGE_REMEDIATION.md). | `7156a7c` asserted the unscored note on a scored run and required the card during lessons. Both failed deterministically in the fcd4ce2 browser run and were corrected in `7b07a65`. Trigger-level guidance checks remain unit-only. |
| **V-08** Minor | **Corrected for CTRL-R2A evidence** | CTRL-R2 performance reports referenced screenshots that were overwritten or never retained. | No product change. CTRL-R2A writes every run into a unique directory. The standalone reports carry no image references, and their screenshots sit beside them. The gate's `artifacts/` output is snapshotted into its run directory. Everything is hashed in `SHA256SUMS.txt`. | n/a | Every retained standalone run folder resolves. CTRL-R2 evidence preserved unchanged. | Fresh release-time performance evidence is still a later phase. |
| **V-09** Info | **Corrected** (owner choice remains) | Re-selecting an inherited checked radio emitted no `change`, so nothing was pinned. | `7156a7c`: `src/presentation-options-ui.js:24–32` (click, plus non-repeating Space with `preventDefault`). | `ctrl-r2-browser` "activating inherited choices by mouse and keyboard pins them across profile changes and reload". | Pass in both browsers; gate. | An explicit "follow profile" option is an owner decision (D-5). |

## Implementation findings

| ID | Disposition | Result and evidence |
|---|---|---|
| R2-01 | Preserved | Reference-sheet fit with footer clearance is covered by the extended fit check in every style and size (gate, `test:ctrl-r2:browser`). |
| R2-02 | Preserved | How to Play compact fit: `test:menus:browser` in the gate. |
| R2-03 | Preserved | One monotonic input clock. The 110 ms rule still governs prompt wording only (unit "input modality…"). Brief keyboard wording after a switch is a known limitation. |
| R2-04 | Preserved | Audio-wording guard passes (unit). |
| R2-05 | **Corrected for the evaluation build** | Visible `v0.13.0-ctrl-r2a`, full packaged commit in the badge tooltip and `--version`, distinct name and package metadata. Release metadata (`package.json` 0.12.0) is untouched; that is a later release phase. |
| R2-06 | Owner (D-1) | Local-only presentation and guidance storage kept for v0.12.0 save compatibility. |
| R2-07 | Owner (D-2) | Automatic stays Handheld on docked Deck DMI. Unchanged. |
| R2-08 | Owner (D-3) | Browser fallback Desktop with manual override. Unchanged; Windows harness confirms the fallback. |
| R2-09 | **Corrected with V-06** | See the V-06 row. |
| R2-10 | **Corrected** | `.gitattributes` pins `.github/scripts/verify-hosted-linux-renderer.py` to LF (`7156a7c`). The test passes in the worktree and in a fresh CRLF export (`r2-10-exact-export.log`). Unit totals 1169 executed, 1168 pass, 0 fail, 1 TODO. |
| R2-11 | **Open** (owner) | Physical production acceptance. The exact-build procedure is prepared in [OWNER_EVALUATION.md](OWNER_EVALUATION.md); not authorized. |
| R2-12 | Owner (D-4) | Native Console default for keyboard and mouse; desktop default and Minimalist retention unrecorded. |
| R2-13 | Owner (D-7) | Style-dependent Tour retirement preserved; the cancellation and acceptance tests stay in `tour` and `gameplay-r4` (gate). |
| R2-14 | Owner (D-8) | Guidance writes bounded per intact single-writer history. The bound is now asserted in `getaway-driver` (≤15) as well as `r2-polish`. |
| R2-15 | Owner (D-9) | Practice hint after the card recedes, preserved (`handling` asserts the visible practice card). |
| R2-16 | **Corrected via V-02** (one owner item) | Keyboard entry from the top preserved; mixed-device dispatch corrected. The extra Controls stop needs owner review (D-10). |
| R2-17 | Preserved | Last rendered Tour view kept across device changes with no storage read (`ctrl-r2-browser`); deliberate refresh and the stale notice corrected (V-04). |
| R2-18 | Preserved | Hidden circuit prompt clears stale `data-kind` after Gymkhana (`test:gymkhana:browser`, gate). |
| R2-19 | **Open** | Not explained by the new trace. See [CONTROLLER_TIMEOUT_INVESTIGATION.md](CONTROLLER_TIMEOUT_INVESTIGATION.md): 114 trials with 0 invariant violations, the CTRL-R2A trace classified as contract enforcement under synthetic timing, R2-19's candidate mechanism plausible but unobserved, full telemetry retained. |
| R2-20 | Preserved | The supported-minimum muted Options scroll is fixed with V-06; below-minimum overflow stays a documented limitation. |
| R2-21 | **Open** | No approved native Linux host was available. WSL is not one (CTRL-R2-V). An interrupted-session WSL probe of the binary failed at library loading (exit 127, `linux-fcd4ce2-1`); it is discontinued and not counted. Shell installer fixtures and Windows Electron are not Linux runtime execution. |

## New observations from CTRL-R2A

| ID | Observation | Disposition |
|---|---|---|
| O-R2A-1 | Linux runtime app name `Mini Drifters CTRL-R2 Evaluation` versus `StartupWMClass=mini-drifters-ctrl-r2`. | Unconfirmed; check on native Linux. Distinct from production either way. |
| O-R2A-2 | The inherited installer exit trap deletes a refused pre-swap transaction marker. | Inherited v0.12.0 behaviour, this edition's own path only; recorded. |
| O-R2A-3 | The inherited trap keeps the marker after a rolled-back swap; the next install recovers it. | Inherited; recorded. |
| O-R2A-4 | The shared renderer accepts the evaluation host for the platform hint. | Inert in production and browsers; remove when evaluation builds are retired. |
| O-R2A-5 | Restore under wholly unavailable storage says "Try again". | Owner D-6. |
| O-R2A-6 | The `7156a7c` V-07 hardening introduced two wrong assertions (tutorial note, tracks lesson card). | Corrected in `7b07a65`, test-only. The fcd4ce2 browser run (32/34) is retained as failure evidence. |
| O-R2A-7 | The `7156a7c` evaluation installer rejected its own package. Its canonical title check expected the evaluation title, but the packaged page keeps the base title (`isolation-7156a7c-1`, fixture 01 exit 1, nothing installed). | Corrected in `fcd4ce2` (`evaluation-profile.mjs`), which also adds a manifest `evaluation` id and version guard. The `7156a7c` archive is superseded. |
