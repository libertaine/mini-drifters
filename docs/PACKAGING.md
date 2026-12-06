# Standalone Packaging, Security & Maintenance Guide

This document describes the architecture, build pipeline, CI safeguards, Electron security and maintenance policy, and component reusability for Mini Drifters' standalone Linux x64 edition (`desktop/`).

---

## 1. Architecture Overview

Mini Drifters maintains **one canonical gameplay codebase** (`index.html`, `style.css`, `src/*.js`, `radio/`, and the published subset of `audio-lab/assets/` — `81` files totaling `~4.00 MiB`). The browser edition (GitHub Pages) and the standalone Linux x64 edition serve the **exact same canonical files**, verified by file inventory (`publishedSiteFiles()` in `test/support/local-server.mjs`) and per-file SHA-256 hashes.

The standalone edition uses a zero-npm-dependency **portable Electron Linux x64 (`.tar.gz`)** wrapper under `desktop/`:

```text
desktop/
├── package.json                  # Standalone metadata (version matches root package.json; zero deps)
├── electron-runtime.json         # Pinned Electron/Chromium/Node versions, URLs, SHA-256s, branch EOL
├── main.cjs                      # Hardened Electron main process
├── policy.cjs                    # Pure zero-Electron security, protocol, input, manifest, save & tar policy
├── THIRD-PARTY-LICENSES.md       # Complete runtime + game + audio license inventory
├── assets/
│   ├── icons/                    # 512x512 and 256x256 desktop application icons
│   └── steam-artwork/            # 256x256 icon, 600x900 & 920x430 covers, 3840x1240 hero, 1280x720 logo
├── linux/
│   ├── mini-drifters             # POSIX launcher (handles spaces, unset ELECTRON_RUN_AS_NODE, sandbox intact)
│   ├── install.sh                # Atomic user-local installer/upgrader (default ~/Applications/MiniDrifters)
│   ├── install-desktop-entry.sh  # User-local .desktop + hicolor icon installer
│   └── uninstall.sh              # Removes app + desktop entry while preserving ~/.config/mini-drifters by default
└── scripts/
    ├── generate-artwork.mjs      # Deterministic artwork generator from src/render.js & style.css tokens
    ├── build-linux-x64.mjs       # Repeatable Linux x64 .tar.gz builder (native Linux + Windows/WSL2)
    └── verify-linux-package.sh   # End-to-end Linux archive, spaces, install, upgrade & uninstall verifier
```

### Packaging-specific differences from the Browser Edition

All differences between the browser edition and standalone edition live strictly inside `desktop/` (zero gameplay forks):

| Area | Browser Edition (GitHub Pages) | Standalone Edition (`desktop/`) | Tested By |
|---|---|---|---|
| **Origin & transport** | `https://libertaine.github.io/mini-drifters/` over HTTPS | `app://mini-drifters/` privileged custom protocol serving the exact 81 allowlisted local files | `test/desktop-wrapper.test.mjs`, `test/standalone-electron-qualify.mjs` |
| **Network policy** | Browser default; Umami loads on `libertaine.github.io` unless `?analytics=off` or DNT | Default-deny `webRequest.onBeforeRequest` firewall + CSP `default-src 'none'`; Umami never activates | `test/desktop-wrapper.test.mjs`, `test/standalone-electron-qualify.mjs` |
| **Audio autoplay** | Browser gesture policy (may require touch/click on controller-only start) | `autoplay-policy=no-user-gesture-required` unlocks Web Audio on pure gamepad start | `test/standalone-electron-qualify.mjs` |
| **Window & shortcuts** | Host browser window, tabs, zoom and browser shortcuts | Frameless fullscreen by default, no menu bar, visual zoom locked `1:1`, browser shortcuts (`F5`, `Ctrl+R/W/T/+/-`, `Alt+Left`, `F12`) blocked; `F11`/`Alt+Enter` fullscreen, `Alt+F4`/`Ctrl+Q` quit | `test/desktop-wrapper.test.mjs`, `test/standalone-electron-qualify.mjs` |
| **Persistence & shutdown** | Browser `localStorage` | Isolated `$XDG_CONFIG_HOME/mini-drifters` (`~/.config/mini-drifters`), `before-quit`/`SIGTERM` `flushStorageData()`, plus `--export-saves`/`--import-saves` CLI | `test/standalone-electron-qualify.mjs`, `desktop/scripts/verify-linux-package.sh` |
| **Suspend / resume** | Browser visibility/blur events | Adds Electron `powerMonitor` `suspend` (flush storage + blur pause/silence) and `resume` (restore focus paused) | `desktop/main.cjs`, `test/desktop-wrapper.test.mjs` |

---

## 2. Build Process

### Prerequisites

- **Node.js 22+** (CI uses Node 24; tested locally on Node `v24.22.1`)
- **Python 3** (`zipfile`, `tarfile`), **`tar`**, **`gzip`**, **`sha256sum`**
  - On **Linux** (including GitHub Actions `ubuntu-latest`): runs natively.
  - On **Windows**: uses **WSL2** (`wsl -e python3`) to stage and pack inside Linux `/tmp` so POSIX executable modes (`0755`) and symlinks from Electron's Linux archive are preserved intact.
- **Playwright Chromium** (only if regenerating icons and Steam artwork via `npm run package:artwork` or running `npm run qualify:standalone`)

### Commands

```bash
# 1. Run unit tests (including standalone policy, artwork & CI workflow checks)
npm test

# 2. Build the portable Linux x64 release candidate (.tar.gz + .sha256 + .manifest.json)
npm run package:linux-x64

# 3. Verify the built Linux archive (checksum, tar security, spaces-in-path, install/upgrade/uninstall)
bash desktop/scripts/verify-linux-package.sh dist/standalone/mini-drifters-v0.12.0-linux-x64.tar.gz

# 4. Optional (Windows dev host): build both Linux x64 candidate and local Windows Electron harness
node desktop/scripts/build-linux-x64.mjs --target=all
PLAYWRIGHT_PATH=/path/to/playwright/index.mjs npm run qualify:standalone

# 5. Optional: regenerate desktop icons and Steam library artwork from src/render.js
PLAYWRIGHT_PATH=/path/to/playwright/index.mjs npm run package:artwork
```

### Build outputs (`dist/standalone/`, git-ignored)

- `mini-drifters-v0.12.0-linux-x64.tar.gz` — portable Linux x64 archive
- `mini-drifters-v0.12.0-linux-x64.tar.gz.sha256` — SHA-256 checksum file (`sha256sum -c` compatible)
- `mini-drifters-v0.12.0-linux-x64.manifest.json` — machine-readable build and runtime asset manifest (source commit, Electron/Chromium/Node versions, upstream zip SHA-256, compressed/unpacked sizes, artwork hashes, and all 81 canonical game file hashes)

### Repeatable vs. Byte-for-Byte Reproducible Builds

The build pipeline produces **repeatable builds**:
- The upstream Electron binary is pinned by exact version and verified against its trusted `SHASUMS256.txt` hash in `desktop/electron-runtime.json`.
- All 81 gameplay assets are normalized to canonical LF and verified by SHA-256 against the GitHub Pages inventory.
- `tar` sorts members lexicographically (`--sort=name`) with normalized ownership (`--owner=0 --group=0 --numeric-owner`).

However, because `tar` file modification times, `gzip` header timestamps, and `builtAt` in `manifest.json` reflect the build time, two builds performed at different timestamps are **not claimed to be byte-for-byte identical `.tar.gz` archives**.

---

## 3. CI & Release Automation Safeguards

- **GitHub Pages CI untouched:** `.github/workflows/ci.yml` keeps all existing protections (`permissions: contents: read`, required `test` check, push-to-`main` full regression before Pages deploy). `desktop/**` is classified as Tier 1 in `scripts/ci/test-plan.config.mjs` (runs `npm test` including `test/desktop-wrapper.test.mjs`) because it never modifies browser gameplay or the Pages `DEPLOYED` allowlist.
- **Dedicated standalone packaging workflow (`.github/workflows/standalone-linux.yml`):**
  - Triggers on `pull_request` and `push` to `main` **only** when packaging or canonical runtime files change — documentation (`docs/**`, `README.md`) and research (`research/**`) changes never trigger packaging or publication.
  - Builds, runs `test/desktop-wrapper.test.mjs`, runs `verify-linux-package.sh`, and uploads qualification artifacts (`retention-days: 14`). Failures fail the workflow loudly.
  - **Never publishes releases automatically.** Staging a **draft** GitHub Release requires explicit manual `workflow_dispatch` with `stage_draft_release=true` and `release_tag` matching `v<package.json version>`, and refuses to overwrite any already-published (non-draft) release.

---

## 4. Electron Security & Maintenance Policy

### Selected Production Runtime (`v0.12.0`)

- **Electron:** `v45.6.1` (MIT License; published `2026-12-03`; stabilization branch `45-x-y`)
- **Bundled Chromium:** `156.0.8078.129` (matches the Chromium 156 family qualified in Playwright CI)
- **Bundled Node.js:** `24.23.0`
- **Advisory status (reviewed December 6, 2026):** `v45.6.1` is the latest stable release on Electron's newest stable major branch (supported alongside `44-x-y` and `43-x-y`; `46.x` is alpha). All recent Electron security advisories (`GHSA-jr5w-w6x2-84p9`, `GHSA-296p-m29w-w257`, `GHSA-5q23-9fhh-mfv4`, `GHSA-9qg3-w338-qgj3`, `GHSA-9vrx-2w5f-5mw4`) are already patched in `v45.6.1` (fixed in `45.0.0-beta.6` / `45.1.0`).

### Hardening Checklist

| Control | Implementation |
|---|---|
| Renderer sandbox | `app.enableSandbox()` + `webPreferences.sandbox: true`; zero `--no-sandbox` switches anywhere |
| Node.js isolation | `contextIsolation: true`, `nodeIntegration: false`, `nodeIntegrationInWorker: false`, `nodeIntegrationInSubFrames: false` |
| Preload / IPC surface | Zero `preload` script, zero exposed `ipcMain` handlers |
| External navigation & popups | `app.on('web-contents-created')` enforces `setWindowOpenHandler` → `deny`, `will-attach-webview` → cancel, `will-navigate` & `will-redirect` restricted to `app://mini-drifters/` and `/index.html` |
| Local protocol traversal | Exact 81-file allowlist, `GET`/`HEAD` only, raw+parsed `%2e`/`%2f`/`%5c`/`%00`/`..`/`\` rejection, `resolveSafeFilePath` prefix check, and `lstat` non-symlink enforcement |
| Network & external links | Default-deny `webRequest.onBeforeRequest` cancels every non-`app://mini-drifters/` URL; no `shell.openExternal` |
| Analytics | `src/analytics-tracker.js` returns `null` outside `https://libertaine.github.io/mini-drifters/`; blocked additionally by CSP and firewall |
| Save import validation | Strict `SAVE_KEY_ALLOWLIST` (23 keys), prototype-pollution guard, 16 MiB bundle / 6 MiB key limits, scalar enum & JSON-object syntax checks, non-destructive conflict refusal (`exit 2`) unless `--overwrite` |
| Archive extraction security | `validateTarEntries()` and `verify-linux-package.sh` reject leading `/`, `..`, NULs, multiple roots, escaping symlinks, missing `+x` modes, and `default_app.asar` |
| Shutdown & persistence | `SIGTERM`/`SIGINT`/`before-quit` and `powerMonitor` `suspend` flush `session.defaultSession.flushStorageData()` cleanly |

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
| **Linux launcher, atomic `install.sh`, `.desktop` installer, save-preserving `uninstall.sh`** | **Directly reusable** | Parameterize app name, `StartupWMClass`, default install path (`~/Applications/<AppName>`), and `~/.config/<app-name>` save directory. |
| **Steam artwork specification & `artwork/` bundle layout** | **Directly reusable** | Exact Steamworks dimensions (`256×256`, `600×900`, `920×430`, `3840×1240`, `1280×720`) and user guide carry over; artwork generator script adapts to the game's own art assets. |
| **Save-data isolation & export/import CLI** | **Pattern reusable** | Swap `SAVE_KEY_ALLOWLIST` / validation schema (or IndexedDB export if the target game uses IndexedDB rather than `localStorage`). |
| **GitHub Actions draft-release packaging workflow** | **Directly reusable** | Reuse `.github/workflows/standalone-linux.yml` pattern with target build command and path filters. |

*Note: If Steeped in Trouble uses a Vite build step (`dist/`), `build-linux-x64.mjs` simply consumes the built `dist/` inventory instead of raw source files, while retaining identical SHA-256 verification, sandboxing, and Steam Deck installation ergonomics.*
