# Mini Drifters v0.12.0 — DECK-R3A Qualification Ledger

> **Environment disclosure:** Every test category below explicitly distinguishes its execution environment (**Windows 11 x86-64 host**, **WSL2 Ubuntu 24.04 x86-64**, **Windows Electron `v45.6.1` harness**, **native Linux desktop**, and **physical Steam Deck SteamOS**). Package structure verification is not treated as native Linux runtime execution, and mocked controller tests are not treated as physical controller acceptance.

---

## 1. Qualification Matrix

| Track | Environment | Command / Scope | Result |
|---|---|---|---|
| **Baseline & production unit suite** | Windows 11 x64 (`Node v24.22.1`) | `npm test` (60 test files, 1,141 cases — physics parity, scoring, controller, vehicles, Sport Power S2, persistence, v0.10.0 provenance, publishing, CI selection, + 10 new `test/desktop-wrapper.test.mjs` security/artwork/CI tests) | **PASS** (`1,140` passed, `0` failed, `1` pre-existing Dockyard chicane `TODO`; `35.32 s`) |
| **Complete cross-browser regression** | Windows 11 x64 (`Playwright 1.64.1`, Chromium `156` + Firefox `157`) | `npm run test:qualify` (`mode=full`: unit suite + **all 33 registered browser suites**, 6 isolated + 27 `concurrent-c2`) | **PASS (`33 / 33` first attempt, `0` flakes, `0` retries; `1,792.42 s`)** |
| **Standalone Electron end-to-end qualification** | Windows 11 x64 (`Electron v45.6.1` / Chromium `156.0.8078.129` harness built from exact same `desktop/` & 81 game files) | `node test/standalone-electron-qualify.mjs` (13 checks: CLI, 81/81 Pages SHA-256 parity, tamper/missing, sandbox, firewall, external navigation, browser interference, controller-only gameplay + simultaneous + multi-pad + reconnect + audio, all 4 vehicles/modes/S2, 3 resolutions + fullscreen, relaunch persistence, export/import/conflict/overwrite/validation, **DECK-R2 prototype save compatibility**, performance benchmark) | **PASS (`13 / 13`; `27 s`)** |
| **Linux x64 `.tar.gz` packaging, security & lifecycle** | WSL2 Ubuntu 24.04 x86-64 | `desktop/scripts/build-linux-x64.mjs` + `desktop/scripts/verify-linux-package.sh` on commit `8de93ef` artifact (`SHA-256: 34627975371b...`) | **PASS** *(structure, security, spaces-in-path, install, upgrade, save-preserving uninstall, reinstall, `--desktop-only`, `--purge-saves`; native Linux ELF boot skipped due to missing host libs — see Section 5)* |
| **Native Linux desktop runtime execution** | Local WSL2 Ubuntu 24.04 (minimal image) | `verify-linux-package.sh` Section 7 (`ldd` + `./mini-drifters --version/--verify-assets` + `unshare -Urn`) | **NOT EXECUTED LOCALLY** (`libnspr4.so`, `libnss3.so`, `libnssutil3.so`, `libsmime3.so`, `libasound.so.2` absent in minimal WSL2 image; verified via hosted `ubuntu-latest` CI / DECK-R3B Linux desktop) |
| **Physical Steam Deck (SteamOS) acceptance** | Physical Steam Deck hardware | DECK-R2 preliminary acceptance (`62bafb9`, same Electron `v45.6.1`): **`12 / 12 PASS`**. Final v0.12.0 candidate (`8de93ef`) owner acceptance (`OWNER-TEST.md`): **Pending after DECK-R3B**. | **PRELIMINARY 12/12 PASS (DECK-R2); FINAL v0.12.0 PENDING OWNER TEST** |

---

## 2. Complete Cross-Browser Suite Ledger (`33 / 33` Chromium + Firefox)

Executed via `npm run test:qualify -- --playwright D:/Projects/Steeped-in-Trouble/node_modules/playwright/index.mjs --out tmp/deck-r3a-evidence/full-qualify-run1` (`invocationId: ee13e455-fae1-4600-9829-27f7955da5d3`, `2026-12-06T18:51:45Z` – `19:21:38Z`, `overallStatus: "passed"`, `problems: []`).

### Isolated phase (`concurrency = 1`, 6 / 6 PASS)

| Suite | Group | Elapsed (s) | Status |
|---|---|---:|---|
| `test:gameplay-audio:browser` | `audio-lessons` | 106.10 | PASS |
| `test:radio:browser` | `audio-lessons` | 80.84 | PASS |
| `test:tutorial:browser` | `audio-lessons` | 168.35 | PASS |
| `test:wheelspin:browser` | `audio-lessons` | 80.51 | PASS |
| `test:showmanship:browser` | `gymkhana-getaway` | 138.65 | PASS |
| `test:r2-polish:browser` | `circuits` | 30.50 | PASS |

### Concurrent phase (`concurrency = 2`, 27 / 27 PASS)

| Suite | Group | Elapsed (s) | Status |
|---|---|---:|---|
| `test:controller:browser` | `menus-input` | 59.68 | PASS |
| `test:browser` | `menus-input` | 33.68 | PASS |
| `test:audio:browser` | `audio-lessons` | 9.15 | PASS |
| `test:coyote:browser` | `audio-lessons` | 9.80 | PASS |
| `test:ghost:browser` | `circuits` | 53.71 | PASS |
| `test:records:browser` | `circuits` | 195.28 | PASS |
| `test:reference-ghost:browser` | `circuits` | 52.93 | PASS |
| `test:menus:browser` | `menus-input` | 28.43 | PASS |
| `test:scoring:browser` | `circuits` | 6.84 | PASS |
| `test:tracks:browser` | `circuits` | 211.20 | PASS |
| `test:gymkhana:browser` | `gymkhana-getaway` | 67.07 | PASS |
| `test:medals:browser` | `gymkhana-getaway` | 30.78 | PASS |
| `test:handling:browser` | `menus-input` | 368.34 | PASS |
| `test:environment:browser` | `circuits` | 13.89 | PASS |
| `test:categories:browser` | `gymkhana-getaway` | 41.32 | PASS |
| `test:dockyard-slalom:browser` | `menus-input` | 130.97 | PASS |
| `test:getaway:browser` | `gymkhana-getaway` | 81.56 | PASS |
| `test:analytics:browser` | `menus-input` | 98.02 | PASS |
| `test:getaway-records:browser` | `gymkhana-getaway` | 239.85 | PASS |
| `test:circuits-r1:browser` | `circuits` | 62.52 | PASS |
| `test:getaway-driver:browser` | `audio-lessons` | 129.90 | PASS |
| `test:vehicles-r2b:browser` | `audio-lessons` | 26.60 | PASS |
| `test:garage-r2c:browser` | `gymkhana-getaway` | 16.81 | PASS |
| `test:persistence-r3:browser` | `audio-lessons` | 22.93 | PASS |
| `test:tour:browser` | `audio-lessons` | 82.74 | PASS |
| `test:vehicle-identity-r3a:browser` | `circuits` | 61.39 | PASS |
| `test:gameplay-r4:browser` | `menus-input` | 108.03 | PASS |

*Note on previously observed baseline flake:* The Firefox ghost-pixel timing failure observed under concurrent execution during DECK-R2 (`test:gameplay-r4:browser`) did **not** occur during this full run; `test:gameplay-r4:browser` passed cleanly on the first attempt (`108.03 s`). All 25 browser suites omitted during DECK-R2 research were executed and passed in both Chromium and Firefox.

---

## 3. Standalone Electron End-to-End Qualification (`13 / 13` PASS)

Executed via `node test/standalone-electron-qualify.mjs` on Windows 11 x64 with Electron `v45.6.1` (`Chromium 156.0.8078.129`), recorded in `tmp/deck-r3a-evidence/standalone-electron-qualify.json`:

1. **`cli_version_and_81_asset_pages_parity` — PASS:** `--app-version` printed `Mini Drifters v0.12.0 (standalone-linux-x64, Electron 45.6.1, Chromium 156.0.8078.129)`; `--app-help` verified; `--verify-assets` passed `81 / 81` SHA-256 matches; independent hash comparison confirmed **81 / 81 packaged files match `publishedSiteFiles()` (GitHub Pages distribution) byte-for-byte**.
2. **`missing_and_tampered_asset_detection` — PASS:** Mutating 1 byte in `src/physics.js` failed `--verify-assets` (`exit 1`, named `src/physics.js`); deleting `src/controller.js` failed `--verify-assets` (`exit 1`, named `src/controller.js`).
3. **`hardened_boot_and_sandbox_isolation` — PASS:** Cold startup `521 ms`, `origin: "app://mini-drifters"`, `isSecureContext: true`, `title: "Mini Drifters v0.12.0"`, `.release-version: "v0.12.0"`, `window.require/process/Buffer: undefined`, `hasUmamiScript: false`, all 4 vehicles loaded.
4. **`offline_firewall_and_traversal_defense` — PASS:** Blocked `https://cloud.umami.is/script.js`, `https://example.com/`, `http://127.0.0.1:4190/`, `file:///etc/passwd` (`TypeError`); denied `app://mini-drifters/package.json`, `../main.cjs`, `%2e%2e/main.cjs` (`404`); `window.open('https://example.com/')` returned `null`.
5. **`browser_interference_blocked` — PASS:** `Alt+ArrowLeft`, `F5`, `Ctrl+R`, `Ctrl+W`, `Ctrl+=`, and `F12` blocked with zero navigation, reload, zoom, or DevTools exposure.
6. **`controller_only_gameplay_simultaneous_multi_pad_reconnect_and_audio` — PASS:** Mocked W3C `standard` Steam Virtual Gamepad + secondary external controller: secondary pad ignored while slot 0 active; pure gamepad navigation started a run; simultaneous Left Stick (`steer: 0.41`) + analog R2 (`throttle: 0.75`) + A handbrake (`handbrake: true`) verified simultaneously; Web Audio unlocked purely on gamepad (`contextState: "running"`, Coyote V8 WAVs ready, CC0 `tire-foley.mp3` ready, `garage-rock:playing`); disconnecting unused pad 1 left driving uninterrupted; disconnecting active pad 0 auto-paused; reconnecting pad 0 with R2 held stayed paused; releasing to neutral + Menu resumed; window `blur` auto-paused.
7. **`all_4_vehicles_modes_and_sport_recovery` — PASS:** Verified Muscle (`coyote`, `spinoutPolicy: null`), Roadster (`i4-roadster`, `null`), Street (`i4-street`, `null`), and Sport (`i4-sport`, `spinoutPolicy: "s2-context"` Extended Recovery active) in Power handling; verified Garage, Circuit Tour round start & save-and-leave, Gymkhana, and Getaway (`busted-voice.wav` `ready`).
8. **`presentation_resolutions_and_fullscreen` — PASS:** `1280×800`, `1280×720`, and `1920×1080` rendered cleanly with zero clipped title controls; fullscreen toggled `false → true → false`.
9. **`external_navigation_blocked` — PASS:** Synthetic `<a href="https://example.com/">` click fired Electron's `will-navigate` with `defaultPrevented === true`; page remained at `app://mini-drifters/index.html`.
10. **`save_persistence_across_exit_and_relaunch` — PASS:** Full process close and relaunch preserved `sport`, `revised`, `garage-rock`, active Sport Circuit Tour (`mini-drifters-tour-sport-v1`), and `mini-drifters-records-v3`.
11. **`save_export_import_conflict_overwrite_and_validation` — PASS:** `--export-saves` exported 5 allowlisted keys under `mini-drifters-saves-v1` (`v0.12.0`); `--import-saves` migrated cleanly to fresh profile; conflicting re-import refused (`exit 2`); explicit `--overwrite` succeeded; disallowed-key bundle rejected (`exit 1`).
12. **`deck_r2_prototype_save_compatibility` — PASS:** Launched the real accepted DECK-R2 prototype (`v0.11.0` Electron harness), wrote Street + Power + Synth FM (55%/85%) + Dockyard records to a fresh `userData` directory, closed it, then launched the v0.12.0 production candidate against the **exact same `userData` directory** — every setting and record loaded natively with zero migration.
13. **`performance_comparison_captured` (Windows 11 host — NOT Steam Deck APU) — PASS:**
    - Electron `v45.6.1` standalone: `521 ms` cold startup, `400.5 MB` title (5 procs), `593.1 MB` driving (6 procs), `60.0 fps` (`avg 16.67 ms`, `p99 17.0 ms`, `max 17.0 ms`).
    - Browser Chromium `156` (`127.0.0.1`): `1,219 ms` cold startup, `601.9 MB` title (9 procs), `704.8 MB` driving (10 procs), `60.0 fps` (`avg 16.67 ms`, `p99 16.9 ms`, `max 16.9 ms`).

---

## 4. Linux x64 Package & Lifecycle Verification (WSL2 Ubuntu 24.04)

Verified on the final artifact built from commit `8de93ef97e27166f8d679a1c2efa46a195b406a6`:
- **Archive:** `mini-drifters-v0.12.0-linux-x64.tar.gz` (`128,185,189 B` / `122.25 MiB` compressed; `293,412,203 B` / `279.82 MiB` unpacked)
- **SHA-256:** `34627975371bfea0b0418f5670193081e3a99da5cfeb4353bd866bd228b49aea` (`sha256sum -c`: `OK`)
- **Tar security audit:** `188` entries under single top-level root `mini-drifters-v0.12.0-linux-x64`; zero absolute paths, zero `..`, zero NULs, zero escaping symlinks, zero `default_app.asar`.
- **Permissions & line endings:** `+x` verified on `mini-drifters`, `mini-drifters-bin`, `install.sh`, `install-desktop-entry.sh`, `uninstall.sh`; LF-only verified on all shell scripts; zero `--no-sandbox`.
- **Licenses & artwork:** Verified `LICENSE`, `LICENSES.chromium.html`, `README-STEAMDECK.txt`, `licenses/{THIRD-PARTY-LICENSES.md,LICENSE-MINI-DRIFTERS.txt,LICENSE-AUDIO.md,AUDIO-ATTRIBUTION.md,RADIO-ATTRIBUTION.md}`, and all 5 Steam artwork PNGs + `artwork/README.txt`.
- **81-file SHA-256 manifest parity:** `81 / 81` matched `manifest.json` (`4,192,320 B`, `v0.12.0`).
- **Lifecycle under paths with spaces (`/tmp/.../My Downloads/Extracted Archive` → `User Home/Applications/MiniDrifters` & `User Home/My Games/Mini Drifters (Deck)`):**
  - Default install → verified launcher, `.desktop` (`Name=Mini Drifters`, `StartupWMClass=mini-drifters`, quoted `Exec=`), `256×256` & `512×512` icons, and untouched `~/.config/mini-drifters` saves.
  - Repeated install / upgrade → cleanly replaced app directory (removing old-version sentinel) while preserving shortcut target path and `~/.config/mini-drifters` saves.
  - Default `./uninstall.sh` → removed app directory, `.desktop`, and both icons while preserving `~/.config/mini-drifters` saves.
  - Reinstall to custom space path → verified `.desktop` escaping and saves intact.
  - Safety guard → `install.sh` refused overwriting an unrelated non-empty folder.
  - `--desktop-only` → removed `.desktop`/icons while keeping app and saves.
  - Explicit `--purge-saves` → removed app and `~/.config/mini-drifters`.

---

## 5. Known Limitations & Items Not Performed Locally

1. **Native Linux binary execution (`NATIVE_LINUX_BINARY_EXECUTED=false`):** Minimal WSL2 Ubuntu 24.04 lacks `libnspr4.so`, `libnss3.so`, `libnssutil3.so`, `libsmime3.so`, and `libasound.so.2`. Genuine native Linux execution of `mini-drifters-bin` remains for hosted `ubuntu-latest` CI / DECK-R3B Linux desktop and physical Steam Deck hardware.
2. **Physical Steam Deck v0.12.0 hardware acceptance:** Pending owner execution of [`OWNER-TEST.md`](OWNER-TEST.md) after DECK-R3B independent qualification (covers `./install.sh`, Steam library artwork assignment, `powerMonitor` suspend/resume, external TV, and `./uninstall.sh`).
3. **Existing baseline Dockyard chicane TODO:** Preserved transparently in `test/environment.test.mjs:418` (`1` TODO, `0` failures).
4. **Unqualified SteamOS configurations:** External Bluetooth controllers, custom SteamOS beta/preview kernels, non-standard desktop environments, and Wayland-only desktop sessions without XWayland remain outside automated coverage.

---

## 6. Local Evidence Artifacts (Git-Ignored)

Preserved under `tmp/deck-r3a-evidence/` in the DECK-R3A worktree:
- `tmp/deck-r3a-evidence/full-qualify-run1/` (`summary.json`, `plan.json`, `owner.json`, `ci-results/`, `logs/` for unit + all 33 browser suites)
- `tmp/deck-r3a-evidence/standalone-electron-qualify.json`
- `tmp/deck-r3a-evidence/standalone-v0.12.0-1280x800-title.png`
- `tmp/deck-r3a-evidence/standalone-v0.12.0-1280x800-driving.png`
