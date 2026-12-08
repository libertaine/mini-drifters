# Mini Drifters v0.12.0 — DECK-R3C Security Remediation Report

**Remediation source commit:** `f4bf15f482f0ed9eeeaec202a257472992305e96` (`sourceDirty: false`)  
**Qualified release candidate archive:** `mini-drifters-v0.12.0-linux-x64.tar.gz`  
**Candidate archive SHA-256:** `129ad3803f0d9df28f3c8794357531c495f9f9b795f537a44b1513d29b0c6034`  
**Scope:** Remediation of `R3B-04`, `R3B-09`, `R3B-12`, `R3B-13`, `R3B-15`, and `R3B-16` across `desktop/main.cjs`, `desktop/policy.cjs`, `desktop/linux/mini-drifters`, `desktop/scripts/build-linux-x64.mjs`, `desktop/scripts/verify-linux-package.sh`, `.github/workflows/standalone-linux.yml`, and `.github/workflows/stage-standalone-release.yml`.

---

## 1. Offline Network Isolation (`R3B-15`)

### Root Cause
During DECK-R3B independent Linux qualification (`evidence/wsl-desktop-06/attributed-network-events.json`), Chromium's built-in Linux Hunspell spellcheck dictionary downloader initiated an external HTTPS request (`https://redirector.gvt1.com/edgedl/chrome/dict/en-us-10-2.bdic`) on both first launch and relaunch with initiator `not an origin`. Because that request originates inside Chromium's browser-process network service rather than the renderer's `app://mini-drifters` context, `webRequest.onBeforeRequest` alone could not prevent Chromium from initiating the transaction and DNS lookup.

### Implemented Controls (`desktop/main.cjs`)
1. **Explicit spellcheck disablement at both session and renderer levels:**
   - `session.defaultSession.setSpellCheckerEnabled(false)` and `session.defaultSession.setSpellCheckerLanguages([])` during `registerSecurityAndProtocol()`.
   - `webPreferences.spellcheck: false` in `createHardenedWindow()`.
   - `SpellCheck` included in `--disable-features`.
2. **Chromium background network service disablement (before `app.whenReady()`):**
   - `--disable-background-networking`
   - `--disable-component-update`
   - `--disable-domain-reliability`
   - `--disable-sync`
   - `--disable-breakpad`
   - `--disable-default-apps`
   - `--no-first-run`
   - `--no-pings`
   - `--metrics-recording-only`
   - `--disable-features=AutofillServerCommunication,MediaRouter,OptimizationHints,Translate,SpellCheck,InterestFeedContentSuggestions,NetworkTimeServiceQuerying,SafeBrowsingEnhancedProtection`
3. **Preserved renderer & session network deny wall:**
   - Default-deny `webRequest.onBeforeRequest` permitting only `app://mini-drifters/*` URLs.
   - Strict `DOCUMENT_CSP` (`default-src 'none'; script-src 'self'; ...`), `setPermissionRequestHandler` and `setPermissionCheckHandler` denying all permissions, `setWindowOpenHandler` denying popups, `will-navigate` allowing only `/` and `/index.html`, and Umami analytics script omitted from standalone `index.html`.
   - Chromium sandboxing remains unconditionally enabled (`app.enableSandbox()`, `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`, zero preload/IPC bridge).

### Network Isolation Qualification Evidence
Audited at the Chromium network-service level via `--log-net-log` (inspecting all `URL_REQUEST_START_JOB`, `REQUEST_ALIVE`, `HOST_RESOLVER*`, `TCP_CONNECT*`, and HTTP/HTTPS URL patterns):

| Platform & Environment | Scenarios Audited | NetLog Files | External URLs | Spellcheck / `gvt1.com` | `HOST_RESOLVER` DNS Jobs | External URL / TCP Events |
| --- | --- | --- | --- | --- | --- | --- |
| **Linux ELF (WSL2 offline namespace, `lo` only)** | First launch + 6 gameplay modes + protocol fixtures + relaunch | `linux-netlog-01.json`, `linux-netlog-02.json` | `0` | `0` | `0` | `0` |
| **Linux ELF (WSL2 connected network, full egress available)** | Fresh profile launch, relaunch, `--export-saves`, `--import-saves` | `connected-netlog-{first,relaunch,export,import}.json` | `0` | `0` | `0` | `0` |
| **Windows Electron harness (connected host)** | Fresh profile + gameplay + relaunch (`test-electron-remediation.mjs`) | `netlog-first.json`, `netlog-relaunch.json` | `0` | `0` | `0` | `0` |

Additionally verified in `test-electron-remediation.mjs`: `session.defaultSession.isSpellCheckerEnabled() === false` and `session.defaultSession.getSpellCheckerLanguages()` is `[]`. Evidence retained at `final/wsl-runtime/netlog-audit.json` and `final/electron-remediation-final.json`.

---

## 2. Protocol Containment and Cryptographic Integrity (`R3B-09`)

### Root Causes
1. `resolveGameRequest()` ran after WHATWG `new URL()` normalized plain dot-segments (`/src/../index.html` -> `/index.html`).
2. `resolveSafeFilePath()` only ran `lstatSync` on the leaf file rather than verifying every intermediate directory component and `realpathSync` containment beneath the real `GAME_ROOT`.
3. Startup verified file byte sizes and `index.html` version text rather than full SHA-256 digests and absence of unexpected files, and live protocol reads did not verify per-request SHA-256 against the manifest (so R3B's `same_size_changed` fixture returned HTTP `200`).

### Implemented Controls (`desktop/policy.cjs`, `desktop/main.cjs`)
1. **Raw URL dot-segment rejection before normalization:** `hasRawDotOrUnsafeSegments(rawUrl)` inspects the unnormalized path substring immediately after `app://mini-drifters` and rejects `.`, `..`, empty segments (`//`), backslashes, encoded traversal (`%2e`, `%2f`, `%5c`, `%00`) with HTTP `403`.
2. **Full intermediate-component symlink rejection & real containment:** `resolveContainedFilePath(gameRoot, relPath)` checks `realpathSync(gameRoot)` and walks **every** intermediate directory and the final leaf using `lstatSync()` (rejecting any symlink at any depth), then verifies `realpathSync(leaf)` stays strictly inside `realRoot`.
3. **Strict manifest schema & full startup SHA-256 verification:** `validateManifestSchema()` enforces schema version, duplicate path rejection, exact SHA-256 format, and required metadata. Startup runs `verifyAssetManifest(GAME_ROOT, manifest, { checkHashes: true, checkUnexpected: true, requireFullMetadata: true })`, refusing launch on any missing file, size mismatch, same-size SHA-256 mismatch, symlinked path, or unexpected extra file in `resources/app/game/`.
4. **Per-request SHA-256 integrity enforcement:** Every `app://mini-drifters/*` protocol read computes the SHA-256 of the bytes read from disk and compares it against the allowlisted manifest digest, returning HTTP `403` on post-startup tampering.

### Verification Evidence
- WSL2 Linux ELF live protocol fixtures (`final/wsl-runtime/offline/wsl-desktop.json`): `original: 200`, `leaf_symlink: 403`, `missing: 500`, **`same_size_changed: 403`** (was `200` on R3A).
- Windows Electron live & startup tests (`final/electron-remediation-final.json`): startup detects both same-size `style.css` tamper (`Hash mismatches`) and unexpected `extra.js` (`Unexpected files`); live protocol returns `403` on post-startup same-size tamper and `200` after restore.
- Unit tests (`test/desktop-wrapper.test.mjs`): verifies raw `/src/../index.html` -> `403`, intermediate directory symlink -> rejected, duplicate manifest paths -> rejected.

---

## 3. Production Launcher Hardening & Electron Fuses Trade-Off (`R3B-13`)

### Implemented Controls
1. **Environment scrubbing (`desktop/linux/mini-drifters`):** Unsets 20 inherited Electron, Node, proxy, and Google API variables before launching `mini-drifters-bin`:
   `ELECTRON_RUN_AS_NODE`, `ELECTRON_NO_ASAR`, `ELECTRON_ENABLE_LOGGING`, `ELECTRON_LOG_FILE`, `ELECTRON_FORCE_WINDOW_MENU_BAR`, `ELECTRON_EXTRA_LAUNCH_ARGS`, `NODE_OPTIONS`, `NODE_EXTRA_CA_CERTS`, `NODE_PATH`, `NODE_DEBUG`, `NODE_TLS_REJECT_UNAUTHORIZED`, `SSL_CERT_FILE`, `SSL_CERT_DIR`, `HTTP_PROXY`, `HTTPS_PROXY`, `ALL_PROXY`, `http_proxy`, `https_proxy`, `all_proxy`, `GOOGLE_API_KEY`, `GOOGLE_DEFAULT_CLIENT_ID`, `GOOGLE_DEFAULT_CLIENT_SECRET`.
2. **Strict POSIX CLI allowlist (`desktop/linux/mini-drifters`):** Parses every argument explicitly and forwards **only** documented user/runtime flags (`--version`/`-v`, `--help`/`-h`, `--verify-assets`, `--windowed`, `--dev`, `--overwrite`, `--size=WxH`, `--user-data-dir=DIR`, `--export-saves=PATH`, `--import-saves=PATH`, `--ozone-platform={x11,wayland}`, `--ozone-platform-hint=auto`, `--log-net-log=PATH`, `--remote-debugging-pipe`). Rejects `--no-sandbox`, `--disable-gpu-sandbox`, `--disable-web-security`, `--remote-debugging-port=*` (for all values including `0`), `--inspect*`, `--js-flags=*`, `--proxy-server=*`, and any unrecognized switch with exit code `2`.
3. **Defense-in-depth runtime switch refusal (`desktop/policy.cjs`, `desktop/main.cjs`):** On startup before `app.whenReady()`, `main.cjs` calls `findDisallowedChromiumSwitches()` and exits with code `1` if any sandbox-disabling or web-security-disabling switch (`no-sandbox`, `disable-gpu-sandbox`, `disable-setuid-sandbox`, `disable-seccomp-filter-sandbox`, `no-zygote`, `disable-web-security`, `allow-running-insecure-content`, `ignore-certificate-errors`, `remote-debugging-address`) or non-zero `remote-debugging-port` is present. (Ephemeral `remote-debugging-port=0` is permitted only on direct raw-binary invocation so Playwright's `_electron.launch()` qualification harnesses work without weakening production launcher enforcement, where `mini-drifters` rejects `--remote-debugging-port` unconditionally.)

### Electron Fuses vs. Upstream Runtime Parity Trade-Off
- **Decision retained:** `mini-drifters-bin` remains byte-identical (`SHA-256: 22c9a270398df8c10980cf5607c41f3f6fccb52d943cd29b3f415c7535681d09`) to upstream Electron `v45.6.1`'s `electron` binary from `electron-v45.6.1-linux-x64.zip` (`c0970f342bf3d1483195437015f1bb0d319478f6c3d210d538ed21e4222f6a3c`), and all `71/71` upstream Electron files are verified byte-identical.
- **Rationale & Residual Boundary:** Flipping Electron binary fuses (`RunAsNode=false`, `EnableNodeOptionsEnvironmentVariable=false`, `EnableNodeCliInspectArguments=false`) mutates bytes inside `mini-drifters-bin`, breaking direct SHA-256 verification against upstream Electron's `SHASUMS256.txt` without adding code-signing infrastructure. For the documented user entrypoint (`mini-drifters` launcher + Steam shortcut), env scrubbing + CLI allowlisting + `main.cjs` switch rejection enforce the production security boundary. A local user with shell access who deliberately invokes `mini-drifters-bin` directly with `ELECTRON_RUN_AS_NODE=1` already has full local shell execution under their own UID. If a future release elects to flip Electron fuses, it **must** produce a new binary digest, document the fuse configuration, and undergo full requalification.

---

## 4. Release-Staging Safeguards and Action Pinning (`R3B-04`, `R3B-12`)

### Workflow Separation & Hardening
1. **Qualification workflow (`.github/workflows/standalone-linux.yml`):**
   - Strictly read-only (`permissions: contents: read` at workflow and job level; zero release-write jobs).
   - Pinned runner image (`ubuntu-24.04`) instead of floating `ubuntu-latest`.
   - Every GitHub Action pinned to a reviewed full 40-character commit SHA:
     - `actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1` (`persist-credentials: false`)
     - `actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce`
     - `actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f4646cd9`
   - Enforces `--require-clean-git` during build, records `runner-provenance.json` (OS, kernel, Node, npm, git commit/ref, Electron ZIP SHA-256, archive SHA-256), and executes both `verify-linux-package.sh --expected-sha256` and `test-linux-filesystem-safety.py --expected-sha256`.
2. **Separate Draft-Release Staging Workflow (`.github/workflows/stage-standalone-release.yml`):**
   - Manual `workflow_dispatch` only; **never** runs automatically on push or PR; completely isolated from GitHub Pages (`.github/workflows/ci.yml` untouched).
   - Enforces reviewed protected environment approval (`environment: standalone-release-staging`).
   - Serializes concurrent runs per release tag (`concurrency: group: standalone-release-staging-${{ inputs.release_tag }}`).
   - Pins every Action to a full 40-char SHA (`actions/checkout@3d3c42e5...` with `persist-credentials: false`, `actions/download-artifact@9000827ccba6bdab643e8b6fd33ac0654aef8333`) on `ubuntu-24.04`.
   - Enforces exact provenance binding BEFORE any write:
     - Dispatched ref must be `refs/heads/main` or `refs/tags/<release_tag>`;
     - `release_tag` must match `vX.Y.Z` and `package.json` version;
     - `expected_source_sha` must match `github.sha` AND the peeled Git tag commit (`git rev-list -n 1 "refs/tags/${RELEASE_TAG}"`);
     - `qualification_run_id` must be a **completed + successful** run of `standalone-linux.yml` whose `head_sha` equals `expected_source_sha`;
     - Downloads the exact already-qualified workflow artifact (never rebuilds) and verifies archive SHA-256 === `expected_archive_sha256`, `.sha256` sidecar match, manifest `sourceCommit === expected_source_sha`, and `sourceDirty === false`;
     - Refuses any already-published release (`isDraft != true`), refuses existing asset names (immutable upload, zero overwrite/clobber flags), and re-verifies `isDraft == true` after upload.
   - **Mandatory requalification rule:** Any source change or artifact rebuild produces a new commit SHA and archive SHA-256 and **invalidates** prior qualification approval; `stage-standalone-release.yml` enforces this mechanically by rejecting any digest or commit mismatch.

---

## 5. Controller Suspend and Resume (`R3B-16`)

### Root Cause
In `desktop/main.cjs`, `powerMonitor`'s `suspend` handler dispatched a synthetic `blur` event to the renderer, causing `src/main.js` to pause gameplay, zero driving inputs, suspend audio, and set `gamepadNeutralRequired` / `gamepadFocusPaused`. On hosts where the OS window retained native focus across wake (`document.hasFocus() === true`), calling `mainWindow.focus()` and `mainWindow.webContents.focus()` on `resume` did **not** trigger a DOM `focus` event on `window`. Because `src/main.js` waits for `window`'s `focus` event to clear focus-pause gating, controller-only resume remained stuck paused even after releasing held throttle and pressing Start/Menu.

### Implemented Correction (`desktop/main.cjs`)
- `powerMonitor` handles both `suspend`/`lock-screen` (flushes storage, dispatches synthetic `blur` to safely pause gameplay and silence audio) and `resume`/`unlock-screen` (restores minimized window, focuses window & `webContents`, and executes an idempotent wake notification: `if (!document.hidden && document.hasFocus()) { window.dispatchEvent(new Event('focus')); }`).
- **Zero edits to `src/`:** Canonical browser controller behavior and gameplay parity remain 100% unchanged.
- Held inputs across wake remain neutralized (game stays paused with zero car movement and zero catch-up ticks until inputs return to neutral and the player deliberately presses Start/Menu or A).

### Verification Evidence
- **Verbatim R3B `power-lifecycle.mjs` (`final/power-lifecycle-final.json`):** PASS (`exit 0`). `suspend.paused: true`, `settled.audio: "suspended"`, `resumeHeld.paused: true` (zero movement across wake while RT held), `controllerResume.paused: false`, `controllerResume.audio: "running"`, `saved: "street"` — **no** external `syntheticFocusRecovery` needed.
- **R3C 2-cycle & disconnect/reconnect test (`final/electron-remediation-final.json`):** PASS across two consecutive suspend/resume cycles including controller disconnect during suspend and reconnect after wake, verifying zero excessive catch-up ticks (`runTime` deltas bounded cleanly) and intact saves.
- **Remaining physical gate (`R3B-14`):** Physical Steam Deck OLED/LCD hardware sleep/wake and Gaming Mode verification remains a mandatory DECK-R4 acceptance check.
