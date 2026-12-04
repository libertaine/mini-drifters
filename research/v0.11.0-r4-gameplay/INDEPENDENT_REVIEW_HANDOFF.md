# Mini Drifters v0.11.0 — R4 Independent Verification Handoff

## 1. Candidate & Baselines

- **Candidate Branch:** `feature/v0.11.0-r4-gameplay`
- **Qualified R4 Implementation Commit:** `5b082f9cee4a26afafedf82d6c7f64fa8af27dcb`
- **Worktree:** `D:\Projects\mini-drifters-v0.11-r2b-integration`
- **Published v0.10.0 Baseline:** `9cfffde2cd2ca83d263af9c537c381587aecebaf` (`D:\Projects\mini-drifters`, untouched `main`)
- **Prior Accepted R3A Baseline:** `8a5c89875247eade414a762e1c102e42e2366b8a` (R3-V verdict: *PASS WITH DOCUMENTED LIMITATIONS*)

> **Important Scope Boundary:** R3-V verified `8a5c898` and does **not** certify any R4 changes. Focused independent review is requested specifically for the new R4 surface below.

## 2. Focused Review Scope (Diff `8a5c898..5b082f9`)

Only **13 production files** (`index.html`, `style.css`, and 11 files under `src/`, plus `package.json` and `scripts/ci/test-plan.config.mjs`) changed between accepted R3A (`8a5c898`) and R4 (`5b082f9`) *(R5A erratum for R4-V Nit N-1; an earlier draft listed "12 production files")*:

| Area | Files Changed | What to Audit Independently |
|---|---|---|
| **Downgrade-Safe Circuit Tour Storage** *(Highest Priority)* | `src/tour.js`, `src/tour-store.js`, `src/main.js` | Verify non-Muscle Tours can NEVER enter `mini-drifters-tour-v1`; verify `mini-drifters-tour-{roadster,street,sport}-v1` enforce explicit `vehicleId` & 4-part `bests` keys; verify hostile/retired vehicleIds write nothing; verify downgrade to untouched `9cfffde` + Muscle advancement + re-upgrade to R4 preserves all 4 vehicles cleanly; verify per-vehicle `tourSlots` & `tourSessionVehicleId` prevent cross-vehicle state bleed or stale snapshot overwrite across tabs & vehicle switches. |
| **Multi-Vehicle Competition Calibration** | `src/tour.js`, `src/medals.js`, `src/getaway-urban.js`, `src/getaway-driver.js`, `src/getaway-records.js` | Verify Muscle `PAR`, `MEDAL_TARGETS`, `URBAN_PURSUER`, `TARGETS`, and `ACCEPTED_RUNS` are byte-for-byte preserved; verify `VEHICLE_PURSUER_OVERRIDES` are constant mechanical caps (zero rubber-banding); verify all Showmanship Silver targets exceed max destruction-only bonus (`550` Downtown, `400` Industrial); verify unknown/retired IDs return `null`/`false` (never silent Muscle fallback). |
| **Session Boundaries & UI Presentation** | `src/session-config.js`, `src/tour-ui.js`, `src/gymkhana-ui.js`, `src/garage-ui.js`, `index.html`, `style.css` | Verify Tutorial stays fixed to Muscle Classic without overwriting Garage preference; verify pre-R4 raw non-Muscle Gymkhana/Getaway bests derive calibrated medals dynamically with zero writes; verify obsolete temporary restriction copy is removed cleanly; verify `1024×600` layout fit across Chromium & Firefox. |
| **Portable v0.10.0 Baseline** | `test/support/v010/*` | Verify all 8 extracted files match `git show 9cfffde:src/<file>` verbatim (apart from local relative import adjustment to `../../../src/...` for shared read-only modules) and `MANIFEST.json` SHA-256 hashes hold. |
| **Frozen Vehicle & Physics Integrity** | *(0 files changed)* | Confirm `git diff 8a5c898..5b082f9 -- src/physics.js src/vehicle-physics.js src/vehicles.js src/tuning.js src/handling.js src/scoring.js src/spinout-policy.js src/laps.js src/game.js src/controls.js src/obstacles.js src/track.js src/gymkhana.js src/render.js src/vehicle-render.js src/audio*.js src/vehicle-audio.js src/coyote*.js src/getaway-sfx.js` is empty and `verify-parity.mjs` reports 102/102 exact. |

## 3. Suggested Independent Verification Commands

```bash
# 1. Verify frozen modules are 100% untouched since R3A (8a5c898)
git diff 8a5c898..5b082f9 --stat -- src/

# 2. Run unit suite (incl. gameplay-r4.test.mjs & portable + live v0.10.0 downgrade checks)
npm test

# 3. Verify 102/102 bit-for-bit parity & unchanged ghost compatibility hashes
node research/v0.11.0-r2b-vehicles/harness/verify-parity.mjs
node test/support/ghost-compatibility.mjs

# 4. Run adversarial R4 Tour storage, multi-tab, poisoning & downgrade audit (19,959 checks)
node research/v0.11.0-r4-gameplay/harness/r4-tour-audit.mjs

# 5. Run R4 cross-browser suite (Chromium + Firefox) or full qualification
node test/gameplay-r4-browser.mjs /path/to/playwright/index.mjs
npm run test:qualify -- --concurrency 2 --playwright /path/to/playwright/index.mjs --out tmp/r4-independent-qualify
```

## 4. Documented Limitations Carried Forward (See `R3V_FINDINGS_DISPOSITION.md`)

1. Shared non-Muscle keys (`mini-drifters-vehicle-*-v1`) remain shared across Roadster/Street/Sport for records, Gymkhana, Getaway, and Driver counts (accepted; Circuit Tour uses per-vehicle keys).
2. Browser `localStorage` lacks cross-process atomic CAS for simultaneous same-millisecond writes to the same key.
3. Worst-case 56 × 5-minute ghost population exceeds 5 MiB browser quota (safe non-eviction failure preserved).
4. Pixel-level ghost playback now covers Original (4 vehicles × 2 modes), Switchback (Roadster Classic, Sport Power), and Dockyard (Muscle Classic, Street Power) across Chromium & Firefox; remaining circuit/vehicle permutations are covered headlessly.
5. Roadster National/Pro Tour CV tightness, Roadster One Drift Classic (`475`), and Downtown Showmanship Gold are explicitly flagged for owner human playtest judgment in `HUMAN_ACCEPTANCE.md`.
