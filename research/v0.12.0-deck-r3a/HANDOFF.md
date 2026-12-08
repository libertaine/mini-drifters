# Mini Drifters v0.12.0 — DECK-R3A Integration Handoff (for DECK-R3B)

**Status:** **`PASS WITH DOCUMENTED LIMITATIONS — READY FOR DECK-R3B`**

---

## 1. Exact Repository, Branch, Worktree & Commit Provenance

| Item | Value |
|---|---|
| **Repository** | `https://github.com/libertaine/mini-drifters` |
| **Production checkout (untouched & clean)** | `D:\Projects\mini-drifters` (`main` @ `b543e7ad07a76c908c9e25daa9d958cec24b4805`) |
| **Published baseline release** | `v0.11.0` (`b543e7ad07a76c908c9e25daa9d958cec24b4805`) |
| **Prior DECK-R0 worktree (untouched & clean)** | `D:\Projects\Steeped-in-Trouble\tmp\mini-drifters-v0.12.0-deck-r0` (`research/v0.12.0-deck-r0` @ `6a82cb4f21ed5167995debab162b297295571255`) |
| **Prior DECK-R2 worktree (untouched & clean)** | `D:\Projects\Steeped-in-Trouble\tmp\mini-drifters-v0.12.0-deck-r2` (`research/v0.12.0-deck-r2` @ `62bafb9cb27ba917176e2b150bafa856775aaa68`, `12/12 PASS` preliminary owner acceptance) |
| **DECK-R3A isolated worktree** | `D:\Projects\Steeped-in-Trouble\tmp\mini-drifters-v0.12.0-deck-r3a` |
| **DECK-R3A feature branch** | `feature/v0.12.0-deck-r3a` (local only; NOT pushed, merged, tagged, published, or deployed) |
| **Production integration commit (code, packaging, artwork, CI, docs)** | `8de93ef97e27166f8d679a1c2efa46a195b406a6` |
| **DECK-R3A tip commit (adds `research/v0.12.0-deck-r3a/*.md`)** | See `git rev-parse HEAD` on `feature/v0.12.0-deck-r3a` (parent: `8de93ef97e27166f8d679a1c2efa46a195b406a6`) |
| **Steeped in Trouble checkout** | Unmodified (`D:\Projects\Steeped-in-Trouble` untouched; `tmp/` is git-ignored) |

---

## 2. Release Candidate Artifacts (Built from Commit `8de93ef`)

| Artifact | Location / Value |
|---|---|
| **Portable Linux x64 archive** | `D:\Projects\Steeped-in-Trouble\tmp\mini-drifters-v0.12.0-deck-r3a\dist\standalone\mini-drifters-v0.12.0-linux-x64.tar.gz` |
| **SHA-256 checksum file** | `D:\Projects\Steeped-in-Trouble\tmp\mini-drifters-v0.12.0-deck-r3a\dist\standalone\mini-drifters-v0.12.0-linux-x64.tar.gz.sha256` |
| **Archive SHA-256** | `34627975371bfea0b0418f5670193081e3a99da5cfeb4353bd866bd228b49aea` |
| **Machine-readable build & asset manifest** | `D:\Projects\Steeped-in-Trouble\tmp\mini-drifters-v0.12.0-deck-r3a\dist\standalone\mini-drifters-v0.12.0-linux-x64.manifest.json` |
| **Compressed size** | `122.25 MiB` (`128,185,189 bytes`) |
| **Unpacked installed size** | `279.82 MiB` (`293,412,203 bytes`) |
| **Bundled runtime** | Electron `v45.6.1` (`Chromium 156.0.8078.129`, `Node 24.23.0`) + `81` canonical `v0.12.0` game assets (`4,192,320 bytes`) + 5 Steam library artwork files + complete license notices |
| **Local qualification evidence** | `D:\Projects\Steeped-in-Trouble\tmp\mini-drifters-v0.12.0-deck-r3a\tmp\deck-r3a-evidence\` (git-ignored) |

---

## 3. Complete Changed-File Inventory (vs Baseline `b543e7a`)

### Modified files (`7`)
1. `.gitattributes` — enforce LF endings for `*.sh` and `desktop/linux/mini-drifters`, binary for `*.png`.
2. `CHANGELOG.md` — add `[v0.12.0]` section.
3. `README.md` — add Play in Browser vs Download Standalone Linux Edition choice, v0.12.0 version/release row, doc links, privacy/license updates (approved README media preserved untouched).
4. `index.html` — update `<title>` and `.release-version` from `v0.11.0` to `v0.12.0` (`+2 / -2` lines; **only** change across all 81 published gameplay files).
5. `package.json` — bump `"version"` to `"0.12.0"` and add `package:linux-x64`, `package:artwork`, and `qualify:standalone` scripts.
6. `scripts/ci/test-plan.config.mjs` — register `desktop/**` (`desktop-packaging`) and `test/standalone-electron-qualify.mjs` (`local-checks`) as Tier 1 rules.
7. `test/ci-select.test.mjs` — add Tier 1 coverage cases for `desktop/**`.

*(Note: `.github/workflows/ci.yml`, `style.css`, `src/**`, `radio/**`, and `audio-lab/**` are **100% untouched**.)*

### Added production & test files (`26`)
- `.github/workflows/standalone-linux.yml`
- `desktop/THIRD-PARTY-LICENSES.md`
- `desktop/electron-runtime.json`
- `desktop/main.cjs`
- `desktop/package.json`
- `desktop/policy.cjs`
- `desktop/assets/icons/mini-drifters-256.png`
- `desktop/assets/icons/mini-drifters-512.png`
- `desktop/assets/steam-artwork/README.txt`
- `desktop/assets/steam-artwork/cover-landscape-920x430.png`
- `desktop/assets/steam-artwork/cover-portrait-600x900.png`
- `desktop/assets/steam-artwork/hero-3840x1240.png`
- `desktop/assets/steam-artwork/icon-256x256.png`
- `desktop/assets/steam-artwork/logo-1280x720.png`
- `desktop/linux/install-desktop-entry.sh`
- `desktop/linux/install.sh`
- `desktop/linux/mini-drifters`
- `desktop/linux/uninstall.sh`
- `desktop/scripts/build-linux-x64.mjs`
- `desktop/scripts/generate-artwork.mjs`
- `desktop/scripts/verify-linux-package.sh`
- `docs/PACKAGING.md`
- `docs/RELEASE-v0.12.0.md`
- `docs/STEAM_DECK.md`
- `test/desktop-wrapper.test.mjs`
- `test/standalone-electron-qualify.mjs`

### Added DECK-R3A report deliverables (`4`)
- `research/v0.12.0-deck-r3a/DECK_R3A_REPORT.md`
- `research/v0.12.0-deck-r3a/QUALIFICATION.md`
- `research/v0.12.0-deck-r3a/HANDOFF.md`
- `research/v0.12.0-deck-r3a/OWNER-TEST.md`

---

## 4. Remaining Work for DECK-R3B & Release Authorization

1. **DECK-R3B Independent Qualification & Audit:**
   - Independently audit `feature/v0.12.0-deck-r3a` diff, security controls (`desktop/main.cjs`, `desktop/policy.cjs`, `desktop/linux/*`), `.github/workflows/standalone-linux.yml`, and untouched `.github/workflows/ci.yml` Pages safeguards.
   - Independently rebuild `npm run package:linux-x64` and run `desktop/scripts/verify-linux-package.sh` (ideally on a full Linux host with `libnss3` & `libasound2` so `NATIVE_LINUX_BINARY_EXECUTED=true` is confirmed before release).
   - Independently verify `npm test`, targeted/full browser qualification, and `test/standalone-electron-qualify.mjs`.
2. **Final Physical Steam Deck Owner Acceptance ([`OWNER-TEST.md`](OWNER-TEST.md)):**
   - Transfer `mini-drifters-v0.12.0-linux-x64.tar.gz` and `.sha256` to the Steam Deck.
   - Complete the concise acceptance pass verifying `./install.sh`, Steam library artwork assignment (`artwork/`), Gaming Mode launch, controller/audio/gameplay, Airplane Mode, `powerMonitor` suspend/resume, in-place `./install.sh` upgrade preserving saves & Steam artwork, and save-preserving `./uninstall.sh`.
3. **Explicit Owner Publication Authorization (Post-DECK-R3B):**
   - Push `feature/v0.12.0-deck-r3a` and open PR to `main` (verifying both `CI and Pages` Tier 3 and `Standalone Linux x64 Package` pass on `ubuntu-latest`).
   - Merge to `main` (deploys v0.12.0 GitHub Pages automatically after full hosted regression passes).
   - Run `Standalone Linux x64 Package` via `workflow_dispatch` with `stage_draft_release=true` and `release_tag=v0.12.0`, verify draft assets/checksums, and publish the `v0.12.0` GitHub Release.
