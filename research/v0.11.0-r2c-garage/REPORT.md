# Mini Drifters v0.11.0 — R2C Production Vehicle Selection & Menu Integration Report

**Status:** Automated qualification **COMPLETE (PASS)** — **PENDING OWNER R2C HUMAN ACCEPTANCE**  
**Branch:** `feature/v0.11.0-r2c-garage`  
**Worktree:** `D:\Projects\mini-drifters-v0.11-r2b-integration`  
**Qualified Implementation Candidate SHA:** `4417696eb8e6ac57736e3036d96aeafcd3423c0b`  
**Local Playable Preview:** `http://127.0.0.1:4345/` (standard production `node server.mjs`, zero dev bar)

---

## 1. Baseline & Lineage Verification

| Reference | Commit SHA | Status |
|---|---|---|
| Production `v0.10.0` (`main` in `D:\Projects\mini-drifters`) | `9cfffde2cd2ca83d263af9c537c381587aecebaf` | Verified untouched |
| Accepted R1 Prototype (`D:\Projects\mini-drifters-v0.11-r0-roadster`) | `61557079ac1fd628f7263b6e0db1396713392b6d` | Preserved untouched |
| Accepted R2A S2 Final (`D:\Projects\mini-drifters-v0.11-r0-roadster`) | `6ed0d831b0d0d57bc2f9e5708ce6d9cc34560f3b` | Preserved untouched |
| R2B Qualified Implementation Candidate | `0cb37b75197d0ce53307b007bbb86acfc4701d78` | Owner accepted 9/9 PASS |
| R2B Closed Branch (`feature/v0.11.0-r2b-vehicles`) | `03031617b253bc76c7c39c13b5e634fba6d9e854` | Preserved untouched |
| **R2C Qualified Implementation Candidate** | **`4417696eb8e6ac57736e3036d96aeafcd3423c0b`** | **Ready for R2C Human Review** |

---

## 2. Executive Summary

R2C replaces the temporary R2B development preview bar with a permanent, production-grade **Garage** experience and cohesive menu integration across Mini Drifters while preserving every frozen R2B vehicle physics, rendering, audio, S2 spinout policy, and persistence-safety guarantee:

1. **Production Garage UI (`src/garage-ui.js`, `index.html`, `style.css`):**
   - Motorsport paddock showcase sheet matching Mini Drifters' clipped `.sheet` frame, slanted `--poster` typography, charcoal/burnt-orange/amber palette, and dynamic per-car top racing stripe.
   - Live counter-steered paddock turntable stage (`#garage-stage`) with overhead accent spotlight, headlight beam wash, framing brackets, category/engine/footprint pills, and exclusive **`S2 RECOVERY`** badge when **Sport + Power** is selected (reduced-motion freezes all turntable sway cleanly).
   - Four vehicle selection cards (**Muscle**, **Roadster**, **Street**, **Sport**) each rendering a crisp miniature top-down silhouette via the shared production `src/vehicle-render.js` artwork (zero duplicated car art).
   - Deterministic 4-bar trait comparison (**Power**, **Top speed**, **Agility**, **Drift edge**) derived directly from the frozen registry parameters in `src/vehicles.js`.
   - Integrated **Classic / Power** handling toggle right inside the Garage (synced with the title screen and `H` shortcut).
2. **Persistent Vehicle Selection (`src/vehicle-preferences.js`):**
   - Dedicated `localStorage` key `'mini-drifters-vehicle'`, fully isolated from records, ghosts, handling, audio, and Tour saves.
   - Defaults to `'muscle'` with **zero writes on first load**; validates every read/write against `isValidVehicleId` and falls back safely to `'muscle'` on unknown, retired (`roadster-c`), corrupt, or unavailable storage.
3. **Title Screen & Slogan Refresh (`index.html`, `src/render.js`, `style.css`):**
   - Refreshed tagline: **`FOUR DRIFT CARS. ZERO GOOD IDEAS.`**
   - Added primary **`GARAGE`** entry button (`#garage-open`) with live active-vehicle accent stripe and chip (`Muscle · V`, `Roadster · V`, `Street · V`, `Sport · V`).
   - Upgraded `drawTitleScene()` / `drawTitleCar()` via `setTitleVehicle(renderer, vehicle)` so the night hairpin hero car dynamically showcases the player's currently selected vehicle drifting through smoke (preserving verbatim native `drawCarBody` for Muscle and exact `drawVehicleBody` for Roadster, Street, and Sport).
4. **Cross-Menu, Keyboard, Mouse & Controller Integration (`src/main.js`):**
   - `V` shortcut opens Garage from the Title screen, Tracks, Gymkhana, or Getaway sheets; `Tracks` and `Gymkhana` display a clickable active-vehicle pill (`#tracks-vehicle`, `#gymkhana-vehicle`) that opens Garage with return-target awareness (`Back to Tracks` / `Back to Gymkhana` / `Back to Getaway`).
   - Full keyboard support (`ArrowLeft`/`ArrowRight`, `ArrowUp`/`ArrowDown`, `1`–`4`, `H`, `V`, `Enter`, `Escape`) and full standard Gamepad controller navigation (D-pad navigation into `#garage-open`, D-pad Left/Right switching cars and handling modes, A confirming, B returning cleanly).
   - How to Play `#help-keys` pairs `<kbd>O</kbd> / <kbd>V</kbd>` (`Options / Garage, from a menu`) cleanly within the `1024×600` budget.
   - Active HUD (`#handling-status`) and finish results (`#r-mode`, `#gr-eyebrow`) display non-Muscle vehicle names clearly while keeping Muscle labels 100% verbatim `v0.10.0`.
5. **Retirement of Temporary R2B Dev Preview Tooling:**
   - Deleted `dev/r2b-vehicle-bar.js` (and removed `dev/` directory).
   - Removed `DEV_VEHICLES=1` injection from `server.mjs` and removed `"preview:r2b"` from `package.json`.
   - Removed mid-run vehicle/handling mutation hooks (`selectHandlingMode`, `restartActive`) from `src/main.js` so active sessions keep their vehicle locked until returning to menus.
6. **Continued Protection of Existing Player Records (Pre-R3/R4 Boundaries):**
   - Non-Muscle sessions continue to never write or contaminate Muscle circuit records, reference ghosts, Gymkhana records, Getaway records, Getaway Driver records, or Tour saves; honest player-facing notices explain this clearly in Garage, Tracks, Gymkhana, Options, and Results.
   - Tutorial remains locked to **Muscle + Classic**; Circuit Tour remains locked to **Muscle** (showing a clear `#tour-vehicle` lock badge whenever a non-Muscle car is selected, and hiding it completely when Muscle is active).

---

## 3. Module Inventory (R2C Changes)

| File | Classification | Summary |
|---|---|---|
| `src/vehicle-preferences.js` | New Tier 3 (Persistence) | Dedicated `'mini-drifters-vehicle'` preference reader/writer with safe Muscle fallback and zero writes on load. |
| `src/garage-ui.js` | New Tier 2 (`garage-ui`) | Pure presentation module: Paddock turntable stage renderer, 4 thumbnail renderers, trait ratings, showcase metadata, and DOM controller. Zero audio/storage/sim writes. |
| `src/vehicle-render.js` | Updated Tier 3 | Enhanced `drawMusclePreviewBody` with Muscle's exact wide-hipped silhouette for crisp Garage previews (in-game `render.js` native Muscle path untouched). |
| `src/render.js` | Updated Tier 3 | Added `setTitleVehicle(r, vehicle)` and dynamic hero car rendering on the Title night hairpin poster. |
| `src/session-config.js` | Updated Tier 3 | Polished player-facing persistence-protection wording (removed internal `"R2B preview:"` label). |
| `src/main.js` | Updated Tier 3 | Wired persistent vehicle preference, Garage sheet lifecycle, cross-menu return targets, `V` / `1`–`4` / controller navigation, dynamic title poster sync, HUD/results badges, and removed dev mid-run mutators. |
| `index.html`, `style.css` | Updated Tier 3 | Refreshed slogan, `#garage-open` entry, `#garage-menu` Paddock sheet, responsive desktop rules (`1024×600` to `1920×1080`), `#tracks-vehicle` / `#gymkhana-vehicle` / `#tour-vehicle` pills, `O / V` help row. |
| `server.mjs`, `package.json`, `scripts/ci/test-plan.config.mjs` | Updated | Removed `dev/r2b-vehicle-bar.js`, `DEV_VEHICLES` injection, and `preview:r2b`; registered `src/vehicle-preferences.js`, `src/garage-ui.js`, and `test:garage-r2c:browser` with balanced CI groups. |
| `test/garage-r2c.test.mjs`, `test/garage-r2c-browser.mjs` | New Suites | Comprehensive R2C unit + Chromium/Firefox browser suites. |
| `test/vehicles-r2b.test.mjs`, `test/vehicles-r2b-browser.mjs` | Updated Suites | Retired dev-bar checks; now verify production Garage end-to-end on the published Pages build. |
| 10 existing browser/unit suites | Updated Snapshots | Updated explicit title-menu button list / tagline / `KeyV` inventory / step-past-Garage counts (following v0.9.0 Circuit Tour precedent); zero behavioral checks weakened. |

---

## 4. Qualification Verdict

- **Deterministic Simulation & Audio Parity:** **100% BIT-FOR-BIT EXACT** (`24/24` Muscle vs v0.10.0, `60/60` R1 lineup, `12/12` Sport Power S2 vs R2A, `3/3` R2A scenarios, `3/3` FM I4 audio mappers & gearboxes).
- **Unit Suite (`npm test`):** **1,101 PASS, 0 FAIL, 1 pre-existing Dockyard TODO** (including `ci-select`, `audio-lifecycle`, `ghost-store`, `vehicles-r2b`, and `garage-r2c`).
- **Full Browser Regression (Chromium 156 & Firefox 157):** **30/30 suites PASSED** across both browsers (`test:garage-r2c:browser`, `test:vehicles-r2b:browser`, `test:menus:browser`, `test:categories:browser`, `test:controller:browser`, `test:handling:browser`, `test:tracks:browser`, `test:tour:browser`, `test:radio:browser`, `test:tutorial:browser`, and all 20 remaining suites).
- **Live Frame Performance:** ~16.0–16.4 ms avg (~60 FPS) across all four vehicles in both Chromium and Firefox.
- **Visual Review:** Verified live screenshots across Title (Muscle & Sport) and Garage (Muscle Classic, Sport Power with S2 badge, Roadster compact `1024×600`) with zero clipping, overlap, or scroll.

---

## 5. Readiness for R3 / R4 & Human Review Gate

- **R3 (Vehicle-Partitioned Records & Ghosts):** Ready. `src/session-config.js` cleanly isolates the single persistence gate; `src/vehicle-preferences.js` already stores stable lowercase IDs (`muscle`, `roadster`, `street`, `sport`) under its own independent key.
- **R4 (Mode Balancing & Circuit Tour Unlock):** Ready. Tour lock badge (`#tour-vehicle`) and session guard (`MUSCLE_ONLY_MODES`) are cleanly centralized and removable once multi-vehicle PAR/rivals are calibrated.
- **Next Gate:** Owner visual & hands-on R2C evaluation at `http://127.0.0.1:4345/` (see `HUMAN_ACCEPTANCE.md`). Do not begin R3/R4, merge into `main`, tag, or deploy until R2C human acceptance passes.
