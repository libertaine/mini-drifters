# Mini Drifters v0.12.0 — DECK-R3A Production Integration Report

**Disposition:** **`PASS WITH DOCUMENTED LIMITATIONS — READY FOR DECK-R3B`**

---

## 1. Executive Summary

DECK-R3A promotes the accepted DECK-R2 standalone Electron prototype (`62bafb9cb27ba917176e2b150bafa856775aaa68`, `12/12 PASS` physical Steam Deck preliminary owner acceptance) into a maintainable, hardened, zero-npm-dependency production distribution under `desktop/` while keeping **one single canonical gameplay codebase** shared byte-for-byte with the GitHub Pages browser edition.

All automated qualification tracks passed cleanly on the first attempt:
- **Unit & policy suite (`npm test`):** `1,140` passed, `0` failed, `1` pre-existing Dockyard concrete-chicane `TODO` (across 60 test files, including 10 new standalone wrapper/security/artwork/CI tests in `test/desktop-wrapper.test.mjs`).
- **Complete cross-browser regression (`npm run test:qualify`):** **`33 / 33` browser suites passed in both Chromium and Firefox** (`mode=full`, `1,792.42 s`, zero flakes, zero retries).
- **Standalone Electron end-to-end qualification (`test/standalone-electron-qualify.mjs`):** **`13 / 13` checks passed**, including `81 / 81` SHA-256 parity with GitHub Pages, offline network firewall, external navigation & popup blocking, browser-interference suppression, controller-only audio unlock & simultaneous inputs, multi-controller & disconnect/reconnect safety, all 4 vehicles / Classic & Power / Sport Power Extended Recovery, 3 resolutions + fullscreen, relaunch persistence, save export/import/conflict/validation, and **live zero-migration DECK-R2 prototype → v0.12.0 save compatibility**.
- **Linux x64 package lifecycle & security verification (WSL2 Ubuntu 24.04):** **PASS** (SHA-256 verification, 188-entry tar traversal/symlink audit, spaces in extraction and install paths, `+x` modes, LF-only scripts, 81/81 SHA-256 manifest verification, atomic `./install.sh` install & upgrade preserving shortcut target and `~/.config/mini-drifters`, save-preserving default `./uninstall.sh`, custom space-path reinstall, unrelated-folder safety refusal, `--desktop-only`, and explicit `--purge-saves`).

No push, merge, tag, GitHub Release publication, or GitHub Pages deployment was performed.

---

## 2. Provenance, Owner Acceptance & Repository State

| Field | Value |
|---|---|
| **Published baseline** | `v0.11.0` (`b543e7ad07a76c908c9e25daa9d958cec24b4805`) |
| **Production checkout (`D:\Projects\mini-drifters`)** | Preserved untouched & clean on `main` @ `b543e7ad07a76c908c9e25daa9d958cec24b4805` |
| **DECK-R0 research (`research/v0.12.0-deck-r0`)** | Preserved untouched & clean @ `6a82cb4f21ed5167995debab162b297295571255` |
| **Accepted DECK-R2 research (`research/v0.12.0-deck-r2`)** | Preserved untouched & clean @ `62bafb9cb27ba917176e2b150bafa856775aaa68` |
| **DECK-R2 preliminary physical Steam Deck acceptance** | **12 / 12 PASS** (archive extraction/install, Desktop Mode launch, Steam registration, Gaming Mode launch, built-in controller without extra config, throttle/brake/steer/handbrake, fullscreen, controller-only audio, performance, Airplane Mode, save persistence across exit/relaunch, installed experience preferred over browser edition). Earlier DECK-R2 recommendation to defer is superseded by physical evaluation and owner authorization to integrate. |
| **DECK-R3A isolated worktree** | `D:\Projects\Steeped-in-Trouble\tmp\mini-drifters-v0.12.0-deck-r3a` |
| **DECK-R3A feature branch** | `feature/v0.12.0-deck-r3a` (local only; branched from `b543e7a`) |
| **Production integration commit (code, packaging, artwork, CI, docs)** | `8de93ef97e27166f8d679a1c2efa46a195b406a6` |
| **Candidate artifact path** | `D:\Projects\Steeped-in-Trouble\tmp\mini-drifters-v0.12.0-deck-r3a\dist\standalone\mini-drifters-v0.12.0-linux-x64.tar.gz` |
| **Candidate artifact SHA-256** | `34627975371bfea0b0418f5670193081e3a99da5cfeb4353bd866bd228b49aea` |
| **Compressed / installed sizes** | `122.25 MiB` (`128,185,189 B`) compressed / `279.82 MiB` (`293,412,203 B`) unpacked (`81` game assets = `4.00 MiB` / `4,192,320 B`) |
| **Pinned runtime** | Electron `v45.6.1` (MIT; Chromium `156.0.8078.129`, Node `24.23.0`) |
| **Production gameplay differences** | **None.** Zero edits to `src/*.js`, `style.css`, `radio/**`, or `audio-lab/**`. Only the two version labels in `index.html` changed (`v0.11.0` → `v0.12.0`). |

---

## 3. Summary of Work Completed (R3A-1 through R3A-10)

### R3A-1 — Production packaging integration (`desktop/`)
- Promoted and hardened the accepted Electron prototype into a clean permanent `desktop/` layout with zero third-party npm dependencies (`desktop/package.json`, `desktop/electron-runtime.json`, `desktop/main.cjs`, `desktop/policy.cjs`, `desktop/linux/*`, `desktop/scripts/*`).
- Preserved every accepted architectural safeguard (`app://mini-drifters/` allowlisted custom protocol, `app.enableSandbox()` + `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`, zero preload/IPC bridge, default-deny `webRequest` firewall, controller-only Web Audio unlock, browser-shortcut suppression, clean shutdown & storage flush).
- Added defense-in-depth improvements over DECK-R2: `app.on('web-contents-created')` navigation/redirect/webview/popup locks, `lstat` non-symlink + prefix check in protocol handler, `before-quit` `flushStorageData()`, `powerMonitor` `suspend`/`resume` handling, `--help` CLI, GUI error dialogs via `kdialog`/`zenity` on Desktop Mode startup errors, LF-only `.gitattributes` rules, and `validateTarEntries()` archive security enforcement.

### R3A-2 — Application identity and Steam library artwork
- Addressed the owner's observation (*"the game in library didn't show a game icon"*) by clearly distinguishing all four identity layers: (1) Linux desktop `.desktop` + hicolor icons (`256×256` & `512×512`), (2) executable & `StartupWMClass=mini-drifters` window identity, (3) Steam Non-Steam shortcut icon, and (4) Steam Library covers, hero banner, and floating logo.
- Verified Valve's official Steamworks Library Asset dimensions (`256×256` shortcut icon, `600×900` vertical capsule, `920×430` wide header, `3840×1240` art-only hero, `1280×720` transparent PNG logo).
- Built deterministic artwork generator [`desktop/scripts/generate-artwork.mjs`](../../desktop/scripts/generate-artwork.mjs) rendering directly from Mini Drifters' own `src/render.js` canvas and `style.css` motorsport identity (native vector sharpness at 3840×1240, zero blurry upscaling). Visually inspected every generated PNG and refined cover margins before packaging into `artwork/` inside the `.tar.gz`.
- Avoided fragile binary manipulation of Steam's `shortcuts.vdf`; instead provided a ready-to-use `artwork/` directory (`~/Applications/MiniDrifters/artwork/`) plus concise Desktop Mode assignment steps in `artwork/README.txt`, `docs/STEAM_DECK.md`, and `OWNER-TEST.md`.

### R3A-3 — Installation, upgrade and removal
- Added atomic user-local installer/upgrader [`desktop/linux/install.sh`](../../desktop/linux/install.sh) installing into a stable, version-independent path (`~/Applications/MiniDrifters` by default, or any custom `--dir` including paths with spaces).
- Because the executable path (`~/Applications/MiniDrifters/mini-drifters`) stays constant across releases, upgrades via `./install.sh` preserve saved data (`~/.config/mini-drifters`), the existing Steam Non-Steam shortcut target, Steam Input controller layout, and custom Steam library artwork automatically.
- Refined [`desktop/linux/uninstall.sh`](../../desktop/linux/uninstall.sh) so default removal deletes application files, `.desktop` entry, and both hicolor icons while **preserving `~/.config/mini-drifters` saves** (with ironclad directory guards). Complete save removal is strictly a separate explicit `--purge-saves` operation.
- Verified zero-migration save compatibility directly from the real DECK-R2 prototype (`v0.11.0`) to the v0.12.0 production candidate.

### R3A-4 — Shared gameplay source & v0.12.0 versioning
- `desktop/scripts/build-linux-x64.mjs` consumes the exact `publishedSiteFiles()` inventory used by GitHub Pages tests, normalizes text files to canonical LF, and verifies `81 / 81` SHA-256 parity.
- Synchronized version `v0.12.0` consistently across `package.json`, `desktop/package.json`, `index.html` (both browser and standalone title screens), package filenames, machine-readable `.manifest.json`, `README.md`, `CHANGELOG.md`, and `docs/RELEASE-v0.12.0.md`.

### R3A-5 — Release automation & CI safeguards
- Left `.github/workflows/ci.yml` **100% untouched**, preserving all existing GitHub Pages publishing safeguards and required `test` check invariants.
- Added [`.github/workflows/standalone-linux.yml`](../../.github/workflows/standalone-linux.yml) running natively on `ubuntu-latest`:
  - Scoped `pull_request` and `push` triggers strictly to `desktop/**` and canonical runtime files (documentation and `research/**` edits never trigger packaging or release jobs).
  - Runs `test/desktop-wrapper.test.mjs`, `test/publish.test.mjs`, `build-linux-x64.mjs`, and `verify-linux-package.sh`, uploading qualification artifacts only.
  - Draft release staging (`stage-draft-release`) runs **only** on manual `workflow_dispatch` with `stage_draft_release=true` and matching `release_tag`, creates a `--draft` release, and fails closed if a non-draft release already exists for that tag.
- Registered `desktop/**` as Tier 1 in `scripts/ci/test-plan.config.mjs` (tested by `npm test` without needlessly re-running 33 browser suites on packaging-only edits) and expanded `test/ci-select.test.mjs` and `test/desktop-wrapper.test.mjs`.
- Honestly distinguished repeatable builds (pinned SHA-256 Electron + verified canonical LF payload) from byte-for-byte reproducible archives (`byteForByteReproducible: false` in manifest due to tar/gzip/build timestamps).

### R3A-6 — Electron security and maintenance
- Audited live Electron release channels on December 6, 2026 via GitHub API: `v45.6.1` (published `2026-12-03`, Chromium `156.0.8078.129`, Node `24.23.0`) is the **latest stable release** on Electron's newest supported major branch (`45-x-y`, estimated EOL April 2027; `46.x` is alpha). All recent Electron security advisories (`GHSA-jr5w-w6x2-84p9`, `GHSA-296p-m29w-w257`, `GHSA-5q23-9fhh-mfv4`, `GHSA-9qg3-w338-qgj3`, `GHSA-9vrx-2w5f-5mw4`) are already fixed in `v45.6.1`. Preserving `v45.6.1` is justified with no runtime upgrade required.
- Documented lightweight Electron maintenance, EOL tracking, checksum pinning, licensing, and re-qualification policy in [`docs/PACKAGING.md`](../../docs/PACKAGING.md).
- Strengthened save import validation (16 MiB bundle / 6 MiB key bounds, prototype-pollution key rejection, scalar enum validation, JSON-object syntax checks) and archive extraction validation (`validateTarEntries()`).

### R3A-7 — Controller, handheld usability & suspend/resume
- Preserved all controller mappings and `src/controller.js` / `src/controls.js` behavior unmodified.
- Qualified controller-only startup, menus, simultaneous Left Stick + analog R2 + A handbrake, Y radio, Menu pause/resume, focus-loss blur pause, secondary-pad ignoring, unused-pad disconnect resilience, active-pad disconnect pause, reconnect neutral-gate safety, and `1280×800` / `1280×720` / `1920×1080` presentation + fullscreen toggle.
- Integrated `powerMonitor` `suspend` (flush storage + trigger blur pause/silence) and `resume` (restore focus paused with controller neutral-gated) in `desktop/main.cjs`; documented remaining physical Deck sleep/wake hardware checks in `OWNER-TEST.md`.

### R3A-8 — Documentation
- Authored [`docs/STEAM_DECK.md`](../../docs/STEAM_DECK.md) (Standalone & Browser editions, Steam artwork guide, Chrome Flatpak `/run/udev:ro` root cause without overgeneralizing to Firefox 158+, controls, offline play, upgrades, export/import, removal, troubleshooting).
- Authored [`docs/PACKAGING.md`](../../docs/PACKAGING.md), [`docs/RELEASE-v0.12.0.md`](../../docs/RELEASE-v0.12.0.md), and [`desktop/THIRD-PARTY-LICENSES.md`](../../desktop/THIRD-PARTY-LICENSES.md).
- Updated [`README.md`](../../README.md) (clear Browser vs Standalone Linux x64 choice, preserving approved media, no Valve Verified badges, no Windows/macOS standalone claims) and [`CHANGELOG.md`](../../CHANGELOG.md).

### R3A-10 — Reusability Assessment for Steeped in Trouble
Detailed matrix is recorded in [`docs/PACKAGING.md#5-reusability-assessment-future-adoption-for-steeped-in-trouble`](../../docs/PACKAGING.md). Summary:
- **Directly reusable with minimal configuration:** custom `app://` protocol + traversal/CSP policy (`policy.cjs`), pinned `electron-runtime.json` acquisition & SHA-256 verifier, offline asset manifest integrity check, hardened Electron window/firewall/popup/navigation/`powerMonitor`/`before-quit` wrapper (`main.cjs`), Linux `mini-drifters` / atomic `install.sh` / `install-desktop-entry.sh` / save-preserving `uninstall.sh` scripts, Steam artwork dimension specs (`256×256`, `600×900`, `920×430`, `3840×1240`, `1280×720`) & `artwork/` bundle guide, and `.github/workflows/standalone-linux.yml` draft-release pipeline.
- **Game-specific adapters required:** swapping `publishedSiteFiles()` for the target project's build output (e.g., Vite `dist/`), swapping `SAVE_KEY_ALLOWLIST` (or IndexedDB backup if used), and substituting the game's artwork generator inputs and license attributions.
- No shared framework was created, and **Steeped in Trouble was not modified**.

---

## 4. Security Findings

- **Zero unresolved security issues.** All 12 security review areas in R3A-6 passed static, unit, and live Electron verification.
- **Hardening additions made during R3A:**
  1. `app.on('web-contents-created')` defense-in-depth locking `will-navigate`, `will-redirect`, `will-attach-webview`, and `setWindowOpenHandler` globally across all created WebContents.
  2. `lstat` non-symlink check + `resolveSafeFilePath()` canonical prefix check inside `protocol.handle`.
  3. Strengthened `validateSaveBundle()` against prototype-pollution keys, oversized payloads, invalid scalar enum strings, and malformed JSON.
  4. Explicit `validateTarEntries()` archive security gate rejecting absolute paths, `..`, NULs, escaping symlinks, missing `+x` bits, and `default_app.asar` both at build time and in `verify-linux-package.sh`.
  5. `before-quit` and `powerMonitor` `suspend` storage flushing.

---

## 5. Decisions Made Without Explicit Owner Guidance

1. **Permanent directory placement (`desktop/`):** Placed wrapper, artwork, Linux scripts, runtime pin, license inventory, and build scripts in a top-level `desktop/` directory rather than inside `scripts/` or `src/` so browser runtime (`src/`), repo CI (`scripts/ci/`), and standalone packaging (`desktop/`) stay cleanly decoupled and easy to port later.
2. **Stable default install path (`~/Applications/MiniDrifters`) via `install.sh`:** Chose a version-independent default install directory so `./install.sh` upgrades preserve the existing Steam Non-Steam shortcut target, Steam Input layout, and custom Steam library artwork automatically without editing Steam's `shortcuts.vdf`. Kept `./install-desktop-entry.sh` for users who prefer in-place custom folders.
3. **Default `uninstall.sh` removes app files + desktop entry while preserving saves:** Aligned directly with R3A-3 (*"Uninstallation must remove application files and installed desktop entries without deleting saved gameplay data by default"*), with `--desktop-only` and explicit `--purge-saves` flags and strict path-safety guards.
4. **Manual Steam artwork assignment (no `shortcuts.vdf` automation):** Per R3A-2 guidance against fragile Steam config manipulation, shipped a complete 5-asset `artwork/` folder with concise Desktop Mode instructions rather than editing binary Steam configuration files.
5. **Separate `.github/workflows/standalone-linux.yml` workflow:** Left `.github/workflows/ci.yml` completely untouched so existing GitHub Pages deployment protections and `test/ci-select.test.mjs` invariants remain unbroken.
6. **Electron `v45.6.1` retained:** Verified as the latest stable release on Electron's newest supported branch (`45-x-y`) with zero unpatched advisories as of December 6, 2026.

---

## 6. Remaining Limitations (Tracked for DECK-R3B & Final Owner Acceptance)

1. **Native Linux Electron binary execution not possible in local minimal WSL2 Ubuntu:** WSL2 Ubuntu 24.04 lacks `libnspr4.so`, `libnss3.so`, `libnssutil3.so`, `libsmime3.so`, and `libasound.so.2`, so native Linux ELF execution (`NATIVE_LINUX_BINARY_EXECUTED=false`) awaits hosted `ubuntu-latest` CI / DECK-R3B Linux desktop / physical Steam Deck verification. (All Linux packaging, archive security, spaces-in-path, install/upgrade/uninstall checks ran natively in WSL2, and live Electron `v45.6.1` execution ran on Windows.)
2. **Physical Steam Deck final candidate acceptance pending:** While DECK-R2 passed `12/12` on the same Electron `v45.6.1` runtime, final physical Steam Deck verification of the v0.12.0 candidate — specifically `./install.sh`, Steam library artwork assignment in Desktop/Gaming Mode, `powerMonitor` suspend/resume recovery, and `./uninstall.sh` — remains for [`OWNER-TEST.md`](OWNER-TEST.md) after DECK-R3B.
3. **Manual Steam artwork & manual updates:** Documented clearly in `docs/STEAM_DECK.md` and `README.md`.
4. **Repeatable (not byte-for-byte deterministic) `.tar.gz` archives:** Explicitly recorded (`byteForByteReproducible: false`) in `.manifest.json` and `docs/PACKAGING.md`.
5. **Baseline carry-forward limitations:** Pre-existing Dockyard concrete-chicane `TODO` in `test/environment.test.mjs`, Linux x64 standalone only (no Windows/macOS standalone), and all documented v0.11.0 browser storage/calibration notes remain tracked transparently.
