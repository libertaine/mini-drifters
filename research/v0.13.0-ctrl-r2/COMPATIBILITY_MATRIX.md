# Compatibility Matrix

One canonical codebase. The browser and standalone editions run the same 90 game files: no fork, and no Electron API in the browser runtime. The standalone adds only a constant, origin-gated platform hint (see [PLATFORM_PROFILE_CONTRACT.md](PLATFORM_PROFILE_CONTRACT.md)).

## Runtimes × viewports

| Runtime | 1024×600 | 1280×720 | 1280×800 | 1920×1080 | Evidence |
| --- | --- | --- | --- | --- | --- |
| Chromium 156 (Playwright, Windows host) | ✅ | ✅ | ✅ | ✅ | 34/34 browser suites; `ctrl-r2-browser` §16 checks Options, the controls reference and Pause fit in all three styles at all four sizes; visual captures |
| Firefox 157 (Playwright, Windows host) | ✅ | ✅ | ✅ | ✅ | The same browser suites, run on both engines; `ctrl-r2-browser` §16 |
| Steam Deck browser configuration (Chromium with a SteamOS Chrome user agent, a pad connected) | — | — | ✅ | — | Visual capture §7: the Desktop fallback applies (finding R2-08), a run starts and drives by pad, no page errors |
| Electron 45.6.1 standalone (Windows qualification harness, same app files as Linux x64) | ✅ | ✅ | ✅ | ✅ | `standalone-presentation-check.mjs` at exact content sizes: Options do not scroll, the hint reads `standalone-unknown` → Desktop, Dynamic + Native Console, a run drives, no external requests, choices persist across a relaunch. `standalone-electron-qualify` 12/12 (runs 2 and 3; see R2-19) |
| Electron 45.6.1 Linux x64 package | built and verified | | | | 198 archive entries verified at build time; asset manifest of 90 files; SHA-256 recorded. **Not executed** (finding R2-21) |
| Steam Deck hardware (SteamOS Gaming Mode) | — | — | **not tested** | — | Prepared in [OWNER_EVALUATION.md](OWNER_EVALUATION.md), not requested (finding R2-11) |

✅ = automated checks passed in this phase.

## Security and platform properties (standalone)

Checked again by `standalone-electron-qualify` on the candidate harness, and unchanged by CTRL-R2:

| Property | Result |
| --- | --- |
| `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`, no preload | `webPreferences` unchanged. The page has no `require`, `process` or `Buffer` |
| Offline operation and default-deny network | External fetches blocked (umami, example.com, localhost, `file:`); path traversal returns 404; popups blocked; external navigation prevented |
| Asset integrity | `--verify-assets` checks 90 files; tampered and missing assets are detected |
| Install, upgrade and save-preserving uninstall | `install.sh`, `uninstall.sh`, the packaging scripts and the save paths are unchanged. In `desktop/`, only `main.cjs` (+13 lines, the hint injection) and `policy.cjs` (+64 lines, DMI classification) changed. Linux execution was not repeated here (R2-21) |
| Controller support | Controller-only start, simultaneous inputs, multiple pads and reconnect pass in the harness |
| AppArmor and sandbox | Not weakened: nothing under `desktop/scripts/` or `.github/`, and no AppArmor profile, changed |
| Platform hint | Runs only on `did-finish-load` for `app://mini-drifters/` pages, and is honoured only on that origin. Browser pages ignore it (`ctrl-r2-browser` §2) |

## Save compatibility

| Case | Behaviour | Evidence |
| --- | --- | --- |
| v0.12.0 saves opened by the candidate | Read unchanged. The 34 simulation and persistence modules are byte-identical to `5680bba` | `evidence/provenance.json`; persistence browser suites |
| New keys | `mini-drifters-presentation-v1` and `mini-drifters-guidance-v1` only. A stored research key `mini-drifters-ctrl-r0-state-v1` is ignored and left untouched | `ctrl-r2-browser` §15 |
| Startup | Nothing is written at load, whatever the profile or detection | `ctrl-r2-browser` §1 and §6; standalone check |
| Save bundles (`--export-saves` / `--import-saves`) | The new keys are excluded, so v0.12.0 can still import a v0.13.0 bundle | R2-06; `save_export_import_*` in the standalone qualification |
| Downgrade to v0.12.0 | v0.12.0 ignores the two new keys; every other save works | [PREFERENCE_PERSISTENCE.md](PREFERENCE_PERSISTENCE.md) |
