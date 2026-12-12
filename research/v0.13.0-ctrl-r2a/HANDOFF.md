# CTRL-R2A handoff to independent verification (CTRL-R2A-V)

CTRL-R2A stops here. It does not verify its own remediation, does not authorize owner installation, and does not start CTRL-R3 or publication.

## Where everything is

| What | Location |
|---|---|
| Worktree, branch | `D:\Projects\_worktrees\mini-drifters\ctrl-r2`, `feature/v0.13.0-ctrl-r2` (local, not pushed) |
| Production baseline | `5680bba0d20e49726c7e74e5462c205156e2dea2` (`main`, published v0.12.0), unchanged |
| Previously verified candidate (CTRL-R2-V, HOLD) | `be6f98f25c3ae4d6110fca253ec493ad4e890e50` packaged; branch head was `f9bb62bf72df1bc69df4cbaf461aca744fc8c13e` |
| Remediation commits | `7156a7c12c797445347d63bd874d3b21933210b6` (remediation), `fcd4ce25ba66dfbf7583a44857db6823ccf066c9` (**packaged**), `7b07a65eb3ca1bef0d4e8a2b80b6839d7eea4f23` (test-only), then the CTRL-R2A documentation commit (branch head; see [CTRL_R2A_REPORT.md](CTRL_R2A_REPORT.md)) |
| Replacement archive | `D:\Projects\_scratch\mini-drifters\ctrl-r2a\owner-candidate\mini-drifters-v0.13.0-ctrl-r2a-fcd4ce25ba66-linux-x64.tar.gz`, SHA-256 `e57a16db3b5c0e0da34538f6f54d9255e4a4b12f644a4ce209794083131487e5`, **not authorized for installation** |
| Rejected CTRL-R2 archive | `D:\Projects\_scratch\mini-drifters\ctrl-r2\owner-candidate\…be6f98f…tar.gz`, SHA-256 `5344abdf…688c`, marked `REJECTED-DO-NOT-INSTALL.txt` |
| Documents | `research/v0.13.0-ctrl-r2a/` (this folder) |
| Evidence and ledger | `D:\Projects\_scratch\mini-drifters\ctrl-r2a\` with `LEDGER.md` (authoritative, incremental) and `SHA256SUMS.txt` |
| Independent CTRL-R2-V evidence (unchanged) | `D:\Projects\_scratch\mini-drifters\ctrl-r2-v\` |

## What changed since the verified candidate

`git diff-tree -r --numstat f9bb62b 7b07a65` touches 20 paths:

* **Runtime:** `src/main.js`, `src/presentation.js`, `src/presentation-options-ui.js`, `src/presentation-profile.js`, `style.css`, `desktop/main.cjs`, `desktop/policy.cjs`.
* **Packaging:** `desktop/scripts/build-linux-x64.mjs`, `desktop/scripts/evaluation-profile.mjs` (new), `.gitattributes`.
* **Tests:** `test/ctrl-r2.test.mjs`, `test/ctrl-r2-browser.mjs`, `test/controller-browser.mjs`, `test/getaway-driver-browser.mjs`, `test/handling-browser.mjs`, `test/menus-browser.mjs`, `test/tour-browser.mjs`, `test/tracks-browser.mjs`, `test/tutorial-browser.mjs`, `test/standalone-electron-qualify.mjs`.

No change was made to:

* camera arithmetic, physics, scoring, tracks, vehicles or controller input (`src/controller.js` is byte-identical to v0.12.0);
* the four Linux script sources (byte-identical to v0.12.0);
* release metadata;
* accepted research.

`fcd4ce2..7b07a65` changes only `test/tracks-browser.mjs` and `test/tutorial-browser.mjs`. Neither is a packager input. The 90 packaged game files equal the Git blobs at both commits (`payload-vs-git-blobs.txt`).

## Corrected findings, and what to reproduce independently

| Finding | Reproduce |
|---|---|
| V-01 package isolation | Rerun `package-isolation-fixtures.py` and `package-isolation-supplemental.py` against the archive with fresh disposable roots. Extract the archive and inspect `policy.cjs`, `package.json`, the manifest `evaluation` block, the four scripts and the desktop entry. Build `--profile=production` from the same commit and compare identities (`identity-check.py`). Check the Linux-only `main.cjs` branches by review. |
| V-02 Pause dispatch | Mixed-device sequences in both browsers and Windows Electron, all three styles: P, Tab to Options, pad A; pad focus then Space; held A through the transition; reconnect with A held; Resume, Restart and Return to Title by pad. Expect zero tick change where Options opens. |
| V-03 Restore feedback | Deny `removeItem` for the presentation key, Restore, reload; then retry with access restored. Also check unavailable storage. |
| V-04 | Leave a saved Tour, remove the key externally, Continue. The notice must change to "The saved Tour changed…". |
| V-05 | DMI combinations listed in the matrix, run against `policy.cjs` directly. |
| V-06 | Title summary against Tracks and muted Options at 1024×600 in every style (`title-layout\title-layout-measure.mjs`). |
| V-07 | Rebuild the three single-mutation trees (hidden card, guidance write burst, mutated scored note) from a fresh export. Confirm that `controller`, `menus`, `getaway-driver` and `tutorial` fail on the assertions named in [REGRESSION_COVERAGE_REMEDIATION.md](REGRESSION_COVERAGE_REMEDIATION.md), and pass unmutated. |
| V-09 | Activate inherited Dynamic and Native Console, then switch to Handheld and reload. |
| R2-10 | Fresh Windows checkout or `git archive` export: `test/desktop-wrapper.test.mjs` LF test. |
| R2-19 | `controller-timing\controller-timing-r2a.mjs` on the exact harness and both browsers; repeated standalone harness runs keeping every `controller-samples-*.json`. |

## New and restored regression tests

* **`ctrl-r2-browser`:**
  * mixed-device Pause (V-02);
  * Restore storage matrix (V-03);
  * inherited choice pinning (V-09);
  * outer-overlay and muted Options fit (V-06).
* **`tour-browser`:** stale saved notice (V-04).
* **`ctrl-r2.test.mjs`:** DMI and hint validation matrix (V-05), evaluation origin.
* **Visible and contextual assertions (V-07):**
  * visible grid card in `controller`, `handling`, `menus` and `tracks` (normal runs), lesson prompt in `tracks`;
  * scored-run note and absence of unscored notes in `tutorial`;
  * guidance-write bound in `getaway-driver`.
* **Standalone harness:**
  * evaluation identity, origin, app name and profile paths;
  * mixed Pause and Restore failure;
  * nine consecutive pad activation trials with retained traces;
  * Restore after relaunch.

## Previously verified invariants to keep protected

* **Simulation parity.** Five cameras and mid-run changes give one fingerprint; camera changes while paused leave ticks, time, car, laps and scoring unchanged.
* **Save compatibility.** v0.12.0 keys, no startup writes, invalid or unavailable storage read as no choice, presentation and guidance keys local-only, export and import validation.
* **Accepted CTRL-R0A treatments** and production naming.
* **Platform hint.** Origin-gated; browser fallback Desktop.
* **Controller neutral gating** on reset and reconnect; one rising edge per press.
* **Offline isolation** and sandboxing of the standalone app.

## Outstanding, and owner decisions awaiting approval

* **R2-21** native Linux runtime: no approved host. Needed before release; the Deck evaluation would be the first native run.
* **R2-19** unresolved intermittent timeout; R2-11 physical acceptance open.
* **Owner decisions:**
  * D-1 local-only presentation and guidance storage (R2-06);
  * D-2 Handheld when docked (R2-07);
  * D-3 browser Desktop fallback (R2-08);
  * D-4 Native Console desktop default and Minimalist retention (R2-12);
  * D-5 pin-on-activate versus an explicit follow-profile option (V-09);
  * D-6 Restore under unavailable storage (O-R2A-5);
  * D-7 style-dependent Tour retirement (R2-13);
  * D-8 guidance write bound (R2-14);
  * D-9 practice hint after the card recedes (R2-15);
  * D-10 the Pause Controls stop (R2-16);
  * D-11 whether to authorize installing the replacement archive after CTRL-R2A-V;
  * D-12 an approved Linux host for R2-21.
