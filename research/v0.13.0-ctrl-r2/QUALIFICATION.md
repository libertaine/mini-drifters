# CTRL-R2 Qualification

Automated qualification only. None of it is physical Steam Deck acceptance (finding R2-11).

## Commands (from `package.json` and `scripts/ci/test-plan.config.mjs`)

Run in the worktree, with Node 24 and Playwright browsers available:

```bash
node scripts/ci/qualify.mjs --unit-only --out <dir>                              # full unit regression
node scripts/ci/qualify.mjs --skip-unit --playwright <playwright/index.mjs> --out <dir>   # every browser suite
node test/ctrl-r2-browser.mjs <playwright/index.mjs>                             # the CTRL-R2 browser suite alone
node desktop/scripts/build-linux-x64.mjs --target=all                            # standalone package
node test/standalone-electron-qualify.mjs <playwright/index.mjs>                 # standalone Electron qualification
```

This environment: Windows 11, Node 24.22.1, Playwright 1.x from the documented shared install (P-02), Chromium 156.0.8078.4 and Firefox 157.0. `TEMP`/`TMP` point at the scratch folder.

## Results

| Run | Baseline `5680bba` (published v0.12.0 line) | Candidate (code at `be6f98f`) |
| --- | --- | --- |
| Unit regression (`--unit-only`) | 1,150 tests: 1,148 pass, **1 fail**, 1 todo, 0 skipped, 0 cancelled (34.9 s) | 1,169 tests: 1,167 pass, **1 fail**, 1 todo, 0 skipped, 0 cancelled (34.7 s) |
| Browser regression (`--skip-unit`; each suite runs Chromium and Firefox) | **33/33** suites passed (1,938.7 s) | **34/34** suites passed (1,689.0 s) |
| `ctrl-r2-browser` (included above) | — | 19 checks in Chromium + 19 in Firefox, all pass |
| Standalone Electron qualification (local harness) | not run at the baseline in this phase | Run 1: timeout in the controller-only step (R2-19). Runs 2 and 3: **12/12** checks passed |
| Standalone presentation check (`tools/standalone-presentation-check.mjs`) | — | 4/4 exact content sizes plus relaunch persistence: passed |
| Package build (`build-linux-x64.mjs --target=all`) | — | Passed: 198 entries verified, 90 game files, `sourceDirty: false` |

The single unit failure is the same test in both: "verify-hosted-linux-renderer.py must use LF-only line endings". It fails on this Windows CRLF checkout at the baseline too (R2-10). The todo is the accepted R1 limitation in `environment.test.mjs` (the chicane on concrete), unchanged.

### Reconciliation

| Item | Unit | Browser suites |
| --- | --- | --- |
| Expected (baseline) | 1,150 | 33 |
| Newly introduced | +19 (`test/ctrl-r2.test.mjs`) | +1 (`test:ctrl-r2:browser`) |
| Discovered and planned | 1,169 | 34 (`summary.json`: planned 34, registered 34) |
| Executed | 1,169 | 34 |
| Passed | 1,167 | 34 |
| Failed | 1 (pre-existing, R2-10) | 0 |
| Skipped / cancelled | 0 / 0 | 0 missing, 0 unexpected, 0 duplicate, 0 malformed |
| Accepted TODOs | 1 (unchanged) | — |

The browser suite list is the baseline's 33 plus `test:ctrl-r2:browser`, with none removed (compared from both `summary.json` files). The unit total rises by exactly the 19 new tests. Nothing was run as a partial substitute for the full regression; the targeted runs listed below were triage only.

## Test ledger: existing assertions changed for intended behaviour

Every change carries a `v0.13.0 CTRL-R2` comment in the test. None removes an assertion or loosens a comparison. Each one checks the new intended state, which comes from the owner-accepted CTRL-R0 treatments; in research, the "enhanced" path applied to A/B/C. Before any test changed, each new behaviour was checked against the research `src/main.js` at `79307c4`.

| Suite | What changed in the assertion | Why (source) |
| --- | --- | --- |
| `tutorial-browser` | A normal run's grid now checks that `#prompt` is hidden and that the start-line card names ↑ Gas, Steer and Space Tap Drift, instead of "Press ↑ to go". How to Play opens on **Try a lesson**: Shift+Tab reaches Back, and Tab returns. | Start-line card replaces the prompt (B). Help focus (A/B/C). |
| `menus-browser` | `frameShowsGrid` waits for the prompt **or** the start-line card. Help focus starts on Try a lesson, so the steps that press Back reach it first with Shift+Tab. The held-Enter step also asserts the menu state. | B start card; A/B/C Help focus |
| `controller-browser` | With a controller, the grid checks for a hidden `#prompt` and a card reading R2 Gas / L2 Brake / Rev. | B start card with Steam Deck labels |
| `handling-browser` | The Practice Pad checks for a card reading "Practice Pad · nothing timed or saved" in place of the pad prompt. The first runs' written keys include the guidance key. A later run on the same origin writes it no more, which shows the bound. | B card; R2-14 guidance record (bounded) |
| `tracks-browser` | `frameShowsGrid` waits for the prompt or the start-line card. | B start card |
| `gymkhana-browser` | The title-size list measures `#ctrl-footer` instead of `#controller-note`, which B/C hide. Up from the chosen challenge reaches the vehicle pill before wrapping. Written keys include the guidance key. The controller brief reads "R2 to go. X retry · ≡ pause". The results sheet opens on Try again with a controller, so one Down reaches Challenges. After a challenge, a circuit grid shows the start card, and `data-kind === ''` is still asserted (fix R2-18). | A/B/C footer, picker stops, wording and initial focus; B start card; R2-14 |
| `dockyard-slalom-browser` | With a pad, the results sheet opens on Try again. The list of known keys includes the guidance key. | A/B/C initial focus; R2-14 |
| `tour-browser` | Known keys include the guidance key. Down from Back wraps to the vehicle pill, then reaches Length. Retiring a Tour confirms first, with focus on Keep Tour, then Retire Tour (the kit's `retire()` helper and three page flows). In D-03, Keep Tour is focused first; Right then A (pad) or Right then Enter (keyboard) retires. Every storage outcome is asserted as before. | B/C retire confirm; A/B/C picker stops; R2-14 |
| `gameplay-r4-browser` | Tour retire waits for the confirm dialog and accepts it. | B/C retire confirm |
| `garage-r2c-browser` | With a controller in use, the vehicle pill reads "Street" without the keyboard-only " · V" hint. | A/B/C `hideKeyHint` |
| `vehicle-identity-r3a-browser` | The same, for one controller-context check ("Sport"). The six keyboard checks are unchanged. | A/B/C `hideKeyHint` |
| `wheelspin-browser` | `KNOWN_KEYS` includes `mini-drifters-guidance-v1`. | R2-14 |
| `r2-polish-browser` | The stray-write filter accounts for the guidance key. A new assertion bounds guidance writes at 15 or fewer. | R2-14, with a tighter bound |
| `getaway-records-browser` | The expected key list includes the guidance key. | R2-14 |
| `getaway-driver-browser` | The `writes` helper leaves out the guidance key; every other write expectation is unchanged. | R2-14 |
| `standalone-electron-qualify` (local harness, not in `qualify.mjs`) | `--verify-assets` now checks 90 canonical files instead of 81. The published-site parity check is unchanged and matches 90 of 90. | Nine new `src/` modules (camera, presentation and controller UI); 81 confirmed at `5680bba` |

`unit` suites: no existing unit assertion changed. `test/ctrl-r2.test.mjs` is new (19 tests).

## Production fixes found by the regression suites

The existing suites found real defects in the integrated code. Each was fixed in production; no test was bent to pass.

| Finding | Found by | Fix |
| --- | --- | --- |
| R2-02 How to Play scrolled 8–10 px at 1024×600 under B/C | `menus-browser` | On short screens, the top padding gives way to the prompt bar |
| R2-16 Keyboard focus left the Pause sheet (the research focused the first action for every device) | `tutorial-browser`, `menus-browser` | Controllers land on the first action; keyboard and mouse keep v0.12.0's Tab-from-top |
| R2-17 A device change re-read Tour storage and silently dropped a Tour removed in another tab | `tour-browser` D-03 | A device change only rewords; zero storage reads (`ctrl-r2-browser` §18) |
| R2-18 Stale `data-kind` on the hidden prompt | `gymkhana-browser` | Cleared when the start card takes over |
| R2-04 "audio" wording in a non-audio module | `audio-lifecycle` unit guard | Comment reworded |

## New CTRL-R2 coverage

`test/ctrl-r2.test.mjs` (unit, 19 tests) covers:

- profile resolution and precedence;
- validators for the presentation and guidance records;
- the guidance caps;
- the DMI classification and the constant hint script;
- the camera body against research (hash and zoom curves);
- the modality thresholds;
- 2,400-tick simulation parity, with the camera switched every 200 ticks.

`test/ctrl-r2-browser.mjs` (Chromium and Firefox, 19 checks each) covers:

| § | Check |
| --- | --- |
| 1 | Fresh defaults with no startup write |
| 2 | Origin-gated platform hint |
| 3 | Production labels only (no research words) |
| 4 | Mouse and keyboard choices |
| 5 | A profile change keeps explicit choices |
| 6 | Reload is byte-identical |
| 7 | Restore removes only its own key |
| 8 | Profile defaults; Automatic leaves nothing saved |
| 9 | Controller: one stop per group, Left/Right, B |
| 10 | Controls reference |
| 11 | Camera changed while paused leaves the simulation fingerprint unchanged |
| 12 | Five cameras and a mid-run change give an identical 480-tick fingerprint |
| 13 | Modality: drift, sustain, hysteresis, mouse jitter |
| 14 | The same mapping under all three styles |
| 15 | Denied, invalid and research-key storage |
| 16 | Options, reference and Pause fit in 3 styles × 4 viewports |
| 17 | Reduced motion |
| 18 | No storage read on a device change; Pause focus by keyboard and by controller |
| — | No page errors and no external requests |

## Standalone

`test/standalone-electron-qualify.mjs` drives the Windows Electron 45.6.1 harness, which is built from the same `desktop/main.cjs`, `desktop/policy.cjs` and 90 game files as the Linux x64 package. It checked:

- asset parity and tamper detection;
- hardened boot (sandbox, context isolation, no Node globals);
- the offline firewall and traversal defence;
- browser-shortcut interference;
- controller-only play with two pads and a reconnect;
- all four vehicles;
- the window sizes 1280×800, 1280×720 and 1920×1080, plus full screen;
- external navigation;
- save persistence across a relaunch;
- save export and import;
- a performance record.

`DECK_R2_HARNESS_EXE` pointed at a nonexistent scratch path, so the optional DECK-R2 prototype comparison was skipped rather than run from another project's folder. Its evidence is in `evidence/standalone-qualify-run2/` and `-run3/`; logs are `standalone-qualify.log` (run 1, failed), `-2.log` and `-3.log`.

`tools/standalone-presentation-check.mjs` sets the exact content size through Electron's main process: `--size` is the outer window, and its content area on Windows is 1010×563 at 1024×600. At 1024×600, 1280×720, 1280×800 and 1920×1080 it checked:

- the hint is `{formFactor: 'unknown', basis: 'dmi'}`, so the source is `standalone-unknown`, leading to Desktop with Dynamic and Native Console;
- no startup write;
- Options do not scroll;
- a run drives;
- no requests outside `app://mini-drifters`;
- no page errors.

It also checked that Close, Adaptive Arcade and Handheld persist byte-identically across a relaunch with the same `--user-data-dir`.

The Linux x64 Electron binary itself was not executed (R2-21).

## Reproducing

All runs were made from `D:\Projects\_worktrees\mini-drifters\ctrl-r2` at the commit named in [CTRL_R2_REPORT.md](CTRL_R2_REPORT.md). Outputs are under `D:\Projects\_scratch\mini-drifters\ctrl-r2\`:

| Run | Folder |
| --- | --- |
| Baseline unit and browser at `5680bba` | `qual-baseline-*-5680bba` |
| Candidate unit | `qual-candidate-unit-final` |
| Candidate browser | `qual-candidate-browser-final` |

Each folder holds `summary.json`, `plan.json` and per-suite logs. Earlier triage runs (`qual-candidate-browser-1`, `qual-candidate-browser-2-targeted`) are kept as history. They ran before the fixes above.
