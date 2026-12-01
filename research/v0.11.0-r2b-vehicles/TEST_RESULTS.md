# Mini Drifters v0.11.0 R2B — Automated Qualification & Test Results

## 1. Tested Candidate & Environment

- **R2B Candidate Commit:** `0cb37b75197d0ce53307b007bbb86acfc4701d78` (`feature/v0.11.0-r2b-vehicles`)
- **Worktree:** `D:\Projects\mini-drifters-v0.11-r2b-integration`
- **Base Production Commit:** `9cfffde2cd2ca83d263af9c537c381587aecebaf` (`main`, `v0.10.0`)
- **Runtime:** Node.js `v24.22.1` (Windows x64)
- **Browsers Tested:** Chromium `156.0.8078.4` and Firefox `157.0` (Playwright headless)

---

## 2. Unit & Deterministic Parity Qualification

### 2.1 Full Unit Suite (`npm test`)

| Metric | Production Baseline (`9cfffde`) | R2B Candidate (`0cb37b7`) | Delta |
|---|---:|---:|---:|
| Total tests | `1,071` | **`1,098`** | `+27` (new `test/vehicles-r2b.test.mjs`) |
| Passed | `1,070` | **`1,097`** | **`+27`** |
| Failed | `0` | **`0`** | `0` |
| Pre-existing TODO | `1` | **`1`** | Preserved untouched (`test/environment.test.mjs:418`, Dockyard concrete chicane cut — documented v0.6.0 R1 limitation) |
| Duration | `34.56 s` | **`34.53 s`** | `-0.03 s` |

All existing v0.10.0 contracts passed unmodified, including:
- `test/ghost-store.test.mjs` — All 16 pinned `SIMULATION_SOURCES` SHA-256 hashes, `driveHash`, and `geometryHash` unchanged (`GHOST_COMPATIBILITY = 1`).
- `test/handling.test.mjs` & `test/controller.test.mjs` — `6/6` v0.2.0 (`0239cc1`) keyboard/controller Classic baselines, pinned Classic/Power tuning fingerprints (`a28e0bdc` / `fbaaabad`), and `game.js` tuning invariants exact.
- `test/scoring-r1.test.mjs` — Verbatim `updateScoring()` wiring preserved.
- `test/audio-lifecycle.test.mjs` & `test/audio-telemetry.test.mjs` — 11-key `readTelemetry()`, Coyote 5-source lifecycle, read-only `Proxy` trap, and zero simulation imports in audio modules verified.
- `test/publish.test.mjs` — Zero new external assets, strict Pages allowlist (`dev/` and `research/` excluded), zero external requests, Coyote/fallback labels preserved.
- `test/ci-select.test.mjs` & `test/qualify.test.mjs` — All tracked files matched by `RULES`, Tier 2/3 isolation intact, all 29 browser suites balanced across 4 parallel CI groups, and `isolated: true` suite inventory preserved.

### 2.2 Cross-Worktree Deterministic Parity (`harness/verify-parity.mjs`)

| Suite | Result | Max Numeric Delta |
|---|---|---:|
| Muscle Classic & Power vs Published v0.10.0 (`9cfffde`) | **24 / 24 EXACT** | `0.000000` |
| Roadster, Street, Sport Classic vs Accepted R1 (`6155707`) | **60 / 60 EXACT** | `0.000000` |
| Sport Power S2 vs Accepted R2A (`588d26d` / `6ed0d83`) | **12 / 12 EXACT** | `0.000000` |
| R2A Targeted Scenarios (tight-corner recovery, no-countersteer, HB-held) | **3 / 3 EXACT** | `0.000000` |
| FM I4 Audio Mappers & Gearbox Telemetry (`roadster`, `street`, `sport`) | **3 / 3 EXACT** | `0.000000` |

---

## 3. Full Browser Qualification (All 29 Suites — Chromium & Firefox)

Executed via `npm run test:qualify` against candidate `0cb37b7`:

| # | Suite | CI Group | Phase | Result | Elapsed (s) | Notes |
|---:|---|---|---|---|---:|---|
| 1 | `test:gameplay-audio:browser` | `audio-lessons` | isolated | **PASS** | `108.55` | Chromium + Firefox |
| 2 | `test:radio:browser` | `audio-lessons` | isolated | **PASS** | `84.92` | Chromium + Firefox |
| 3 | `test:tutorial:browser` | `audio-lessons` | isolated | **PASS** | `187.68` | Chromium + Firefox |
| 4 | `test:wheelspin:browser` | `audio-lessons` | isolated | **PASS** | `81.53` | Chromium + Firefox |
| 5 | `test:showmanship:browser` | `gymkhana-getaway` | isolated | **PASS** | `157.86` | Chromium + Firefox |
| 6 | `test:r2-polish:browser` | `circuits` | isolated | **PASS** | `33.64` | Chromium + Firefox |
| 7 | `test:vehicles-r2b:browser` | `audio-lessons` | concurrent-c2 | **PASS** | `24.27` | New R2B suite (Chromium + Firefox; also passed isolated in `24.39 s`) |
| 8 | `test:browser` | `menus-input` | concurrent-c2 | **PASS** | `33.95` | Re-verified at default concurrency=2 after a concurrency-3 CPU timeout on Chromium `1024×600` (Firefox passed in both runs) |
| 9 | `test:controller:browser` | `menus-input` | concurrent-c3 | **PASS** | `72.49` | Chromium + Firefox |
| 10 | `test:audio:browser` | `audio-lessons` | concurrent-c3 | **PASS** | `8.64` | Chromium + Firefox |
| 11 | `test:coyote:browser` | `audio-lessons` | concurrent-c3 | **PASS** | `8.99` | Chromium + Firefox |
| 12 | `test:reference-ghost:browser` | `circuits` | concurrent-c3 | **PASS** | `57.59` | Chromium + Firefox |
| 13 | `test:ghost:browser` | `circuits` | concurrent-c3 | **PASS** | `66.53` | Chromium + Firefox |
| 14 | `test:menus:browser` | `menus-input` | concurrent-c3 | **PASS** | `28.41` | Chromium + Firefox |
| 15 | `test:scoring:browser` | `circuits` | concurrent-c3 | **PASS** | `7.16` | Chromium + Firefox |
| 16 | `test:records:browser` | `circuits` | concurrent-c3 | **PASS** | `226.10` | Chromium + Firefox |
| 17 | `test:gymkhana:browser` | `gymkhana-getaway` | concurrent-c3 | **PASS** | `68.57` | Chromium + Firefox |
| 18 | `test:medals:browser` | `gymkhana-getaway` | concurrent-c3 | **PASS** | `31.60` | Chromium + Firefox |
| 19 | `test:tracks:browser` | `circuits` | concurrent-c3 | **PASS** | `215.85` | Chromium + Firefox |
| 20 | `test:environment:browser` | `circuits` | concurrent-c3 | **PASS** | `14.34` | Chromium + Firefox |
| 21 | `test:categories:browser` | `gymkhana-getaway` | concurrent-c3 | **PASS** | `43.15` | Chromium + Firefox |
| 22 | `test:dockyard-slalom:browser` | `menus-input` | concurrent-c3 | **PASS** | `135.18` | Chromium + Firefox |
| 23 | `test:getaway:browser` | `gymkhana-getaway` | concurrent-c3 | **PASS** | `84.75` | Chromium + Firefox |
| 24 | `test:handling:browser` | `menus-input` | concurrent-c3 | **PASS** | `385.93` | Chromium + Firefox |
| 25 | `test:analytics:browser` | `menus-input` | concurrent-c3 | **PASS** | `98.77` | Chromium + Firefox |
| 26 | `test:circuits-r1:browser` | `circuits` | concurrent-c3 | **PASS** | `64.42` | Chromium + Firefox |
| 27 | `test:getaway-driver:browser` | `audio-lessons` | concurrent-c3 | **PASS** | `138.13` | Chromium + Firefox |
| 28 | `test:getaway-records:browser` | `gymkhana-getaway` | concurrent-c3 | **PASS** | `255.81` | Chromium + Firefox |
| 29 | `test:tour:browser` | `audio-lessons` | concurrent-c3 | **PASS** | `86.34` | Chromium + Firefox |

**Total Browser Suites Verified:** **`29 / 29 PASSED`** across both Chromium and Firefox (`0` console errors, `0` page errors, `0` failed requests, `0` external requests).

---

## 4. Per-Vehicle Rendering & Frame-Time Performance (`test:vehicles-r2b:browser`)

Measured live during active Power-mode driving across all 4 vehicles at `1366×768`:

| Vehicle | Chromium Avg Frame (ms) | Chromium p95 (ms) | Firefox Avg Frame (ms) | Firefox p95 (ms) |
|---|---:|---:|---:|---:|
| **Muscle (v0.10.0 baseline)** | `16.11` | `16.70` | `8.99` | `15.72` |
| **Roadster** | `16.02` | `16.70` | `8.77` | `12.14` |
| **Street** | `16.14` | `16.70` | `8.50` | `12.14` |
| **Sport (Power S2)** | `16.05` | `16.70` | `8.37` | `12.14` |

**Performance Verdict:** Zero frame-time regression relative to Muscle across both browsers.
