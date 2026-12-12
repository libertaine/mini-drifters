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

{{RESULTS_TABLE}}

### Reconciliation

{{RECONCILIATION}}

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

{{STANDALONE}}

## Reproducing

All runs were made from `D:\Projects\_worktrees\mini-drifters\ctrl-r2` at the commit named in [CTRL_R2_REPORT.md](CTRL_R2_REPORT.md). Outputs are under `D:\Projects\_scratch\mini-drifters\ctrl-r2\`:

| Run | Folder |
| --- | --- |
| Baseline unit and browser at `5680bba` | `qual-baseline-*-5680bba` |
| Candidate unit | `qual-candidate-unit-final` |
| Candidate browser | `qual-candidate-browser-final` |

Each folder holds `summary.json`, `plan.json` and per-suite logs. Earlier triage runs (`qual-candidate-browser-1`, `qual-candidate-browser-2-targeted`) are kept as history. They ran before the fixes above.
