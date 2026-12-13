# Standalone Packaging, Security & Maintenance Guide

This document describes the architecture, build pipeline, CI safeguards, Electron security and maintenance policy, and component reusability for Mini Drifters' standalone Linux x64 edition (`desktop/`).

---

## 1. Architecture Overview

Mini Drifters maintains **one canonical gameplay codebase** (`index.html`, `style.css`, `src/*.js`, `radio/`, and the published subset of `audio-lab/assets/` — `90` files totaling `~4.16 MiB`). The browser edition (GitHub Pages) and the standalone Linux x64 edition serve the **exact same canonical files**, verified by file inventory (`publishedSiteFiles()` in `test/support/local-server.mjs`) and per-file SHA-256 hashes.

The standalone edition uses a zero-npm-dependency **portable Electron Linux x64 (`.tar.gz`)** wrapper under `desktop/`:

```text
desktop/
├── package.json                  # Standalone metadata (version matches root package.json; zero deps)
├── electron-runtime.json         # Pinned Electron/Chromium/Node versions, URLs, SHA-256s, branch EOL
├── main.cjs                      # Hardened Electron main process
├── preload.cjs                   # Sandboxed gameplay quit operation
├── policy.cjs                    # Pure zero-Electron security, protocol, input, manifest, save & tar policy
├── THIRD-PARTY-LICENSES.md       # Complete runtime + game + audio license inventory
├── assets/
│   ├── icons/                    # 512x512 and 256x256 desktop application icons
│   └── steam-artwork/            # 256x256 icon, 600x900 & 920x430 covers, 3840x1240 hero, 1280x720 logo
├── linux/
│   ├── mini-drifters             # Hardened POSIX launcher (env scrub, CLI allowlist, sandbox intact)
│   ├── install.sh                # Recoverable staged user-local installer/upgrader (default ~/Applications/MiniDrifters)
│   ├── install-desktop-entry.sh  # Symlink-safe staged .desktop + hicolor icon installer
│   └── uninstall.sh              # Ownership-verified, symlink-safe uninstaller (preserves saves & unowned files)
└── scripts/
    ├── generate-artwork.mjs      # Deterministic artwork generator from src/render.js & style.css tokens
    ├── build-linux-x64.mjs       # Repeatable Linux x64 .tar.gz builder (native Linux + Windows/WSL2)
    └── verify-linux-package.sh   # End-to-end Linux archive, spaces, install, upgrade & uninstall verifier
```

### Packaging-specific differences from the Browser Edition

Both editions share gameplay files. The standalone wrapper supplies the quit capability and platform hint.

| Area | Browser Edition (GitHub Pages) | Standalone Edition (`desktop/`) | Tested By |
|---|---|---|---|
| **Origin & transport** | `https://libertaine.github.io/mini-drifters/` over HTTPS | `app://mini-drifters/` privileged custom protocol serving the exact 90 allowlisted local files | `test/desktop-wrapper.test.mjs`, `test/standalone-electron-qualify.mjs` |
| **Network policy** | Browser default; Umami loads on `libertaine.github.io` unless `?analytics=off` or DNT | Default-deny `webRequest.onBeforeRequest` firewall + CSP `default-src 'none'` + disabled Electron/Chromium background services (spellcheck/dictionary downloads, component updates, domain reliability, sync, crash uploads, autofill/media-router); Umami never activates | `test/desktop-wrapper.test.mjs`, `test/standalone-electron-qualify.mjs` |
| **Audio autoplay** | Browser gesture policy (may require touch/click on controller-only start) | `autoplay-policy=no-user-gesture-required` unlocks Web Audio on pure gamepad start | `test/standalone-electron-qualify.mjs` |
| **Window & shortcuts** | Host browser window, tabs, zoom and browser shortcuts | Frameless fullscreen by default, no menu bar, visual zoom locked `1:1`, browser shortcuts (`F5`, `Ctrl+R/W/T/+/-`, `Alt+Left`, `F12`) blocked; `F11`/`Alt+Enter` fullscreen, `Alt+F4`/`Ctrl+Q` quit | `test/desktop-wrapper.test.mjs`, `test/standalone-electron-qualify.mjs` |
| **Persistence & shutdown** | Browser `localStorage` | Isolated `$XDG_CONFIG_HOME/mini-drifters` (`~/.config/mini-drifters`), `before-quit`/`SIGTERM` `flushStorageData()`, profile-locked transactional `--import-saves` (strict JSON + semantic validation + write-ahead rollback journal) and atomic `--export-saves` | `test/save-transaction.test.mjs`, `test/standalone-electron-qualify.mjs`, `desktop/scripts/verify-linux-package.sh` |
| **Suspend / resume** | Browser visibility/blur events | Adds Electron `powerMonitor` `suspend`/`lock-screen` (flush storage + blur pause/silence) and `resume`/`unlock-screen` (restore focus + idempotent renderer wake re-arming neutral controller polling while staying paused) | `desktop/main.cjs`, `test/desktop-wrapper.test.mjs` |

---

## 2. Build Process

### Prerequisites

- **Node.js 22+** (CI uses Node 24; tested locally on Node `v24.22.1`)
- **Python 3** (`zipfile`, `tarfile`), **`tar`**, **`gzip`**, **`sha256sum`**
  - On **Linux** (including GitHub Actions `ubuntu-24.04`): runs natively.
  - On **Windows**: uses **WSL2** (`wsl -e python3`) to stage and pack inside Linux `/tmp` so POSIX executable modes (`0755`) and symlinks from Electron's Linux archive are preserved intact.
  - On **Windows without WSL authorization**: pass `--windows-native-archive` to the Node packager with Windows Python 3 available through `py -3`. The same staging script assigns POSIX modes to tar members and verifies the archive. Run Linux installation and runtime checks on an approved Linux host.
  - **Target Linux runtime prerequisites:** SteamOS 3.x and standard desktop Ubuntu ship the required NSS/ALSA shared libraries (`libnspr4`, `libnss3`, `libasound2t64`) and `python3` (recommended for strict manifest verification and `O_NOFOLLOW`/`dir_fd` removal; `install.sh`/`uninstall.sh` retain a POSIX fallback when `python3` is absent).
- **Playwright Chromium** (only if regenerating icons and Steam artwork via `npm run package:artwork` or running `npm run qualify:standalone`)

### Commands

```bash
# 1. Run unit tests (including standalone policy, artwork & CI workflow checks)
npm test

# 2. Build the portable Linux x64 release candidate (.tar.gz + .sha256 + .manifest.json)
npm run package:linux-x64

# 3. Verify the built Linux archive (checksum, tar security, spaces-in-path, install/upgrade/uninstall)
bash desktop/scripts/verify-linux-package.sh dist/standalone/mini-drifters-v0.13.0-linux-x64.tar.gz

# 4. Optional (Windows dev host): build both Linux x64 candidate and local Windows Electron harness
node desktop/scripts/build-linux-x64.mjs --target=all
PLAYWRIGHT_PATH=/path/to/playwright/index.mjs npm run qualify:standalone

# 5. Optional: regenerate desktop icons and Steam library artwork from src/render.js
PLAYWRIGHT_PATH=/path/to/playwright/index.mjs npm run package:artwork
```

### Build outputs (`dist/standalone/`, git-ignored)

- `mini-drifters-v0.13.0-linux-x64.tar.gz` — portable Linux x64 archive
- `mini-drifters-v0.13.0-linux-x64.tar.gz.sha256` — SHA-256 checksum file (`sha256sum -c` compatible)
- `mini-drifters-v0.13.0-linux-x64.manifest.json` — machine-readable build and runtime asset manifest (source commit, Electron/Chromium/Node versions, upstream zip SHA-256, compressed/unpacked sizes, artwork hashes, and all 90 canonical game file hashes)

### Repeatable vs. Byte-for-Byte Reproducible Builds

The build pipeline produces **repeatable builds**:
- The upstream Electron binary is pinned by exact version and verified against its trusted `SHASUMS256.txt` hash in `desktop/electron-runtime.json`.
- All 90 gameplay assets are normalized to canonical LF and verified by SHA-256 against the GitHub Pages inventory.
- `tar` sorts members lexicographically (`--sort=name`) with normalized ownership (`--owner=0 --group=0 --numeric-owner`).

However, because `tar` file modification times, `gzip` header timestamps, and `builtAt` in `manifest.json` reflect the build time, two builds performed at different timestamps are **not claimed to be byte-for-byte identical `.tar.gz` archives**.

---

## 3. CI & Release Automation Safeguards

- **GitHub Pages CI untouched:** `.github/workflows/ci.yml` keeps all existing protections (`permissions: contents: read`, required `test` check, push-to-`main` full regression before Pages deploy). `desktop/**` is classified as Tier 1 in `scripts/ci/test-plan.config.mjs` (runs `npm test` including `test/desktop-wrapper.test.mjs` and `test/save-transaction.test.mjs`) because it never modifies browser gameplay or the Pages `DEPLOYED` allowlist.
- **Read-only standalone qualification workflow (`.github/workflows/standalone-linux.yml`):**
  - Strictly `permissions: contents: read` throughout — zero release or Pages write capability.
  - Pinned to `ubuntu-24.04` and full commit SHAs for all GitHub Actions with `persist-credentials: false`.
  - Triggers on `pull_request` and `push` to `main` **only** when packaging or canonical runtime files change (plus manual `workflow_dispatch`) — documentation (`docs/**`, `README.md`) and research (`research/**`) changes never trigger packaging.
  - Builds from a verified clean Git commit (`--require-clean-git`), runs unit tests, archive/lifecycle verification with pinned SHA-256, and the Linux filesystem safety and fault-injection suite, then assembles an explicit flat `dist/standalone-artifact/` directory containing exactly 5 verified files (`tar.gz`, `.sha256`, `.manifest.json`, `runner-provenance.json`, `THIRD-PARTY-LICENSES.md`) and uploads it (`retention-days: 14`).
- **Separated draft-release promotion workflow (`.github/workflows/stage-standalone-release.yml`):**
  - Manual `workflow_dispatch` only, gated to `refs/heads/main` or the exact matching tag `refs/tags/<release_tag>` and the owner-approved `standalone-release-staging` GitHub Environment, serialized by `release_tag`.
  - Requires explicit `release_tag`, `expected_source_sha`, passing `qualification_run_id`, and `expected_archive_sha256`. Verifies the peeled tag commit (if tagged), verifies the exact 5-file flat downloaded artifact inventory (`tar.gz`, `.sha256`, `.manifest.json`, `runner-provenance.json`, `THIRD-PARTY-LICENSES.md`), and promotes the **exact previously qualified archive** from `qualification_run_id` without rebuilding.
  - Distinguishes genuine HTTP 404 (`release not found`) from transient API errors on `gh release view`, refuses to modify published releases, and uploads **without `--clobber`** so existing draft assets remain immutable. Never publishes releases automatically.
  - **Requalification rule:** Because `.tar.gz` archives are repeatable rather than byte-for-byte reproducible across timestamps, any freshly rebuilt archive produces a new SHA-256 and **must** undergo full artifact verification and qualification before it may be promoted.

---

## 4. Electron Security & Maintenance Policy

### Selected Production Runtime (`v0.13.0`)

- **Electron:** `v45.6.1` (MIT License; published `2026-12-03`; stabilization branch `45-x-y`)
- **Bundled Chromium:** `156.0.8078.129` (matches the Chromium 156 family qualified in Playwright CI)
- **Bundled Node.js:** `24.23.0`
- **Advisory status (reviewed December 6, 2026):** `v45.6.1` is the latest stable release on Electron's newest stable major branch (supported alongside `44-x-y` and `43-x-y`; `46.x` is alpha). All recent Electron security advisories (`GHSA-jr5w-w6x2-84p9`, `GHSA-296p-m29w-w257`, `GHSA-5q23-9fhh-mfv4`, `GHSA-9qg3-w338-qgj3`, `GHSA-9vrx-2w5f-5mw4`) are already patched in `v45.6.1` (fixed in `45.0.0-beta.6` / `45.1.0`).

### Hardening Checklist

| Control | Implementation |
|---|---|
| Renderer sandbox & launcher hardening | `app.enableSandbox()` + `webPreferences.sandbox: true`; `main.cjs` refuses sandbox/security-disabling switches; `mini-drifters` scrubs inherited Electron/Node/proxy/Google-API variables and enforces an explicit CLI allowlist |
| Node.js isolation | `contextIsolation: true`, `nodeIntegration: false`, `nodeIntegrationInWorker: false`, `nodeIntegrationInSubFrames: false` |
| Preload / IPC surface | The sandboxed gameplay preload exposes only `requestExit()`. The single handler requires the current gameplay window and its exact main-frame entry URL. Save-transfer windows have no preload. |
| External navigation & popups | `app.on('web-contents-created')` enforces `setWindowOpenHandler` → `deny`, `will-attach-webview` → cancel, `will-navigate` & `will-redirect` restricted to `app://mini-drifters/` and `/index.html` |
| Local protocol containment & integrity | Exact 90-file allowlist, `GET`/`HEAD` only, raw dot-segment & encoded traversal rejection before URL normalization, component-wise `lstat` + `realpath` containment rejecting intermediate and leaf symlinks, startup + per-request SHA-256 verification against validated `manifest.json` |
| Offline network isolation | Default-deny `webRequest.onBeforeRequest` cancels every non-`app://mini-drifters/` URL, `spellcheck: false`, `setSpellCheckerEnabled(false)`, `setSpellCheckerLanguages([])`, `--disable-background-networking`, `--disable-component-update`, `--disable-domain-reliability`, `--disable-sync`, `--disable-breakpad`, `--no-pings`, and disabled Autofill/MediaRouter/OptimizationHints/Translate/SpellCheck features; no `shell.openExternal` |
| Analytics | `src/analytics-tracker.js` returns `null` outside `https://libertaine.github.io/mini-drifters/`; blocked additionally by CSP and firewall |
| Transactional save import & export | Profile lock + lockfile serialization (refusing active, malformed, symlinked, and inaccessible locks without deleting them), strict RFC 8259 parser rejecting duplicate keys and prototype keys at all depths, full semantic schema validation for all 23 allowlisted keys, 16 MiB bundle / 6 MiB key limits, non-destructive conflict refusal (`exit 2`) unless `--overwrite`, write-ahead rollback journal (validated strictly as a plain object with allowlisted entries; preserved on invalid recovery) + synchronous rollback on quota/write failure, atomic temp+fsync+rename export |
| Archive extraction & lifecycle safety | `validateTarEntries()` and `verify-linux-package.sh` reject leading `/`, `..`, NULs, duplicates, hardlinks, special files, escaping/unexpected symlinks, missing `+x` modes, and `default_app.asar`; `install.sh` verifies full package SHA-256 inventory (`install-inventory.sha256`), rejects symlinked paths and save overlaps, and performs locked recoverable replacement (note: upgrades replace the entire `TARGET` directory — do not store personal files inside it); `uninstall.sh` acquires the sibling lock and validates ownership/interrupted-swap state before touching desktop entries or files, removes only owned files using `O_NOFOLLOW`/`dir_fd` (preserving unowned files and saves), and cleans verified interrupted-swap artifacts |
| Shutdown & persistence | `SIGTERM`/`SIGINT`/`before-quit`, `will-quit`, `powerMonitor` `suspend`/`lock-screen`, and headless save transfers call void `session.defaultSession.flushStorageData()` and exit through Electron's graceful `Browser::Quit()`/`Browser::Shutdown()` StoragePartition flush path (releasing the single-instance lock and preserving exact nonzero exit codes via `will-quit`) |

### Ongoing Maintenance Policy

1. **Supported branch & EOL tracking:** Electron supports its latest three stable major branches (`~8-week` major cadence, `~6-month` branch lifetime). Branch `45-x-y` is estimated to reach EOL around **April 2027**. Plan a runtime bump before branch EOL.
2. **Security advisory triage:** Because Mini Drifters is strictly offline (no remote content, no user-supplied external URLs, default-deny firewall), remote web-browsing vulnerabilities have reduced exposure, **but** any Electron/Chromium advisory affecting sandboxing, custom protocols, Web Audio/FFmpeg decoding, or local storage should be triaged within 14 days and patched in a maintenance release if applicable.
3. **Updating the pinned Electron runtime:**
   - Update `desktop/electron-runtime.json` with the new version, Chromium/Node versions, URLs, and official `SHASUMS256.txt` SHA-256 checksums.
   - Update `desktop/THIRD-PARTY-LICENSES.md` with the new version and SHA-256.
   - Rebuild via `npm run package:linux-x64` (and `--target=all` on Windows) and verify `LICENSE` and `LICENSES.chromium.html` remain intact in the archive.
4. **Required re-qualification after any runtime update:**
   - `npm test` (including `test/desktop-wrapper.test.mjs`)
   - `bash desktop/scripts/verify-linux-package.sh`
   - `npm run qualify:standalone` (confirming audio MP3/WAV decoding, controller-only autoplay, sandbox isolation, and upgrade save compatibility)
   - Smoke check on physical Steam Deck hardware before publishing a runtime major-branch upgrade.

---

## 5. Reusability Assessment (Future Adoption for Steeped in Trouble)

The `desktop/` package was intentionally structured with clean separation between generic offline-web-game wrapper concerns and Mini Drifters-specific metadata, without creating a premature shared framework or modifying Steeped in Trouble.

| Component | Reuse Potential | What Stays Generic vs. Game-Specific |
|---|---|---|
| **Custom `app://` protocol & `policy.cjs` URL/traversal/CSP rules** | **Directly reusable** | Change `APP_HOST` (`steeped-in-trouble`), MIME allowlist (add `.webp`/`.svg`/`.woff2` if used), and CSP directives if inline styles/assets differ. |
| **Pinned Electron acquisition & SHA-256 verification (`electron-runtime.json` + builder)** | **Directly reusable** | Reuse verbatim; swap the asset-inventory collector from `publishedSiteFiles()` to the target project's build output (`dist/`). |
| **Offline manifest integrity check (`verifyAssetManifest`)** | **Directly reusable** | Replace only the HTML version-badge check with the target app's version marker. |
| **Sandbox, firewall, popup/nav lock, `powerMonitor`, `before-quit` storage flush (`main.cjs`)** | **Directly reusable** | Reusable almost verbatim; configure `app.setName()`, default window/fullscreen mode, and allowed keyboard shortcuts. |
| **Linux launcher, recoverable `install.sh`, `.desktop` installer, ownership-verified `uninstall.sh`** | **Directly reusable** | Parameterize app name, `StartupWMClass`, default install path (`~/Applications/<AppName>`), and `~/.config/<app-name>` save directory. |
| **Steam artwork specification & `artwork/` bundle layout** | **Directly reusable** | Exact Steamworks dimensions (`256×256`, `600×900`, `920×430`, `3840×1240`, `1280×720`) and user guide carry over; artwork generator script adapts to the game's own art assets. |
| **Save-data isolation & export/import CLI** | **Pattern reusable** | Swap `SAVE_KEY_ALLOWLIST` / validation schema (or IndexedDB export if the target game uses IndexedDB rather than `localStorage`). |
| **GitHub Actions draft-release packaging workflow** | **Directly reusable** | Reuse `.github/workflows/standalone-linux.yml` pattern with target build command and path filters. |

*Note: If Steeped in Trouble uses a Vite build step (`dist/`), `build-linux-x64.mjs` simply consumes the built `dist/` inventory instead of raw source files, while retaining identical SHA-256 verification, sandboxing, and Steam Deck installation ergonomics.*
