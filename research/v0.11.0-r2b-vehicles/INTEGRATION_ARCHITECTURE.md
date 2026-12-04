# Mini Drifters v0.11.0 R2B — Production Vehicle Integration Architecture

## 1. Architectural Objectives & Constraints

This document defines the production vehicle integration architecture for **R2B** (`feature/v0.11.0-r2b-vehicles`, based on verified `v0.10.0` `main` at `9cfffde2cd2ca83d263af9c537c381587aecebaf`).

Design invariants:
1. **Zero handling/audio/visual rebalancing:** Frozen configurations for Muscle (`v0.10.0`), Roadster (R1), Street (R1), Sport Classic (R1), and Sport Power (R1 physics + R2A S2 spinout policy) execute identically in production.
2. **Exact v0.10.0 Muscle & Ghost-Compatibility Preservation:** All 16 `SIMULATION_SOURCES` (`src/physics.js`, `src/tuning.js`, `src/handling.js`, `src/obstacles.js`, `src/laps.js`, `src/track.js`, `src/controls.js`, and all scenery modules) remain **100% unmodified**, keeping `GHOST_COMPATIBILITY = 1`, `sourcesHash`, `driveHash`, and `geometryHash` bit-for-bit identical to `v0.10.0`.
3. **Zero production dependencies on research code:** Nothing under `src/` imports from `roadster-lab/` or `research/`.
4. **Minimal MD-002 scope:** Extract only one focused session-configuration seam (`src/session-config.js`) and keep `src/main.js` edits surgical without refactoring unrelated coordinator logic.
5. **Production hygiene & server naming contract:** `server.mjs` enforces `/^\/src\/[a-z]+(-[a-z]+)*\.js$/` (no digits in `src/*.js` filenames), `test/publish.test.mjs` enforces strict relative imports and authorized audio fetches, and `test/analytics.test.mjs` prohibits URL query parsing outside `src/analytics-tracker.js`. Temporary dev controls are never placed in `index.html`, `style.css`, or `src/`.

---

## 2. Research Component Triage (Promote / Adapt / Consolidate / Discard)

| Source (`roadster-lab/*` @ `6ed0d83`) | Disposition | Production Target | Notes |
|---|---|---|---|
| `roadster-lab/vehicles.js` | **Promote & Consolidate** | `src/vehicles.js` | Keep only the 4 accepted production vehicles (`muscle`, `roadster`, `street`, `sport`) with deeply frozen 11-domain definitions (adding explicit `spinoutPolicy` metadata), thorough schema + range validation, and safe failure for unknown/invalid IDs. **Discard** R0-A/B/C reference presets (`roadster-a/b/c`) and reserve those slugs so they are rejected. |
| `roadster-lab/vehicle-physics.js` | **Promote & Adapt** | `src/vehicle-physics.js` | Shared `createVehicleCar`, `stepVehicleCar`, `resolveVehicleBarrier`, `resolveVehicleObstacles`, and `torqueCurveMultiplier`. Delegates directly to untouched `src/physics.js` (`stepCar`) whenever `!T.torqueCurve && !T.weightTransfer`, and to untouched `src/obstacles.js` (`resolveObstacles`) and v0.10.0 circle perimeter math whenever `collisionModel === 'circle'`. **Discard** duplicate `knockVehicleCones` (handled directly in `src/gymkhana.js`). |
| `roadster-lab/spinout-policy.js` | **Promote & Consolidate** | `src/spinout-policy.js` | Promote **only** the accepted R2A **S2 Context-Sensitive Recovery** policy (`S2_SPINOUT_POLICY`), resolved exclusively when `vehicleId === 'sport' && handlingId === 'revised'`. **Discard** S1 Conservative, R1/S1/S2 lab selector, and lab event-ticker telemetry. Keep internal policy timers outside `game.scoring` so Muscle `game.scoring` keys remain untouched. |
| `roadster-lab/vehicle-render.js` | **Promote & Consolidate** | `src/vehicle-render.js` | Promote `drawRoadsterBody`, `drawStreetBody`, `drawSportBody`, `drawVehicleBody`, `buildVehicleGhostSprite`, `drawCustomVehicleCar`, and `createVehicleRenderDelegate`. Muscle returns `false` / `null` so `src/render.js` executes its unmodified native Muscle `drawCar` and `buildGhostSprite`. **Discard** R0 compatibility aliases. |
| `src/render.js` (R0 hooks) | **Promote** | `src/render.js` | Integrate optional `vehicleRenderer` delegate, per-vehicle rear wheel/skid geometry, per-vehicle ghost sprite cache, capsule debug wireframe, `minimapColor`, `topSpeed`-scaled camera zoom & speed lines, and reduced-motion-gated cosmetic `chassisMotion`. |
| `src/gymkhana.js` (R0 hooks) | **Promote & Adapt** | `src/gymkhana.js` | Use `game.vehicle?.dimensions` (`halfLength`, `halfWidth`) for cone clearance, and apply `game.spinoutPolicy` via `stepSpinoutPolicyScoring` when present (Sport Power only; verbatim `updateScoring` for all others). |
| `src/getaway-urban.js`, `src/getaway-driver.js` | **Adapt** | `src/getaway-urban.js`, `src/getaway-driver.js` | Use player `game.vehicle?.dimensions?.carRadius ?? TUNING.carRadius` for breakable hits (keeping police cruisers at `TUNING.carRadius`), and apply `game.spinoutPolicy` when present (Sport Power only; verbatim `updateScoring` for all others). |
| `roadster-lab/roadster-audio.js` | **Promote & Consolidate** | `src/vehicle-audio.js` + `src/audio.js` | Promote only the shared A3 FM synthesizer (`createFmI4Voice`, `mapFmI4`), the 3 accepted production FM voice specs (`i4-roadster`, `i4-street`, `i4-sport`), and the 3 accepted 5-speed audio telemetry profiles. **Discard** A1 harmonic, A2 CC0 hybrid (and its `fetcher`), and R0 `i4-fm-pulse` comparison override. Integrate `setVehicle()`, generation-sequenced `engineBuildSeq` async switching, Coyote buffer caching, and one-way `decel`/`boost`/`bov` (with `0.70 s` cooldown) into `GameAudio` (`src/audio.js`). |
| `roadster-lab/vehicle-session.js` | **Consolidate** | `src/game.js` + `src/session-config.js` | Integrate vehicle binding, shared physics/collision, S2 policy hook, and `vehicleId` event stamping directly into `src/game.js`, defaulting to `MUSCLE_VEHICLE` everywhere. Add minimal `src/session-config.js` seam for session resolution, Tutorial/Tour locks, and temporary R2B persistence safety. |
| `roadster-lab/{index.html,lab.css,main.js,server.mjs,storage.js}` | **Discard from Production** | None | Retained on the preserved research branches only; excluded from production `src/` and publishing. |
| Isolated R2B Preview Controls | **Create (Dev-Only)** | `dev/r2b-vehicle-bar.js` | Opt-in local preview script injected **only** by `server.mjs` when `DEV_VEHICLES=1` (e.g., `PORT=4345`). Excluded from `index.html`, `src/`, and GitHub Pages `DEPLOYED`. |

---

## 3. Shared Simulation & Module Dependency Graph

```
src/tuning.js ──▶ src/handling.js ──▶ src/vehicles.js (4 frozen vehicles + validation)
                       │                     │
                       ▼                     ▼
src/physics.js ──▶ src/vehicle-physics.js ◀──┤ (delegates Muscle verbatim to physics.js & obstacles.js)
src/obstacles.js ──┘                         │
src/scoring.js ──▶ src/spinout-policy.js ◀───┘ (S2 exclusively for sport + revised; null otherwise)
                       │
                       ▼
                  src/game.js ◀── src/session-config.js (immutable config & persistence-safety predicates)
                       │
        ┌──────────────┼───────────────┬─────────────────────┐
        ▼              ▼               ▼                     ▼
  src/render.js   src/audio.js   src/records.js         src/main.js
        │              │         src/reference-ghost.js  (minimal surgical wiring;
        ▼              ▼         src/gymkhana-records.js  MD-002 deferred)
src/vehicle-render.js  src/vehicle-audio.js  src/getaway*-records.js
```

Strict architectural boundaries maintained:
- **Audio isolation:** `src/vehicle-audio.js` imports **only** `./audio-voices.js` and `./audio-telemetry.js` — never simulation, physics, tuning, or rendering. `src/audio-telemetry.js`'s `readTelemetry(car)` keeps its exact 11-key contract; `src/audio.js` reads bounded `car.boost` / `car.boostLift` one-way without mutating simulation state.
- **Scoring & Ghost invariants:** `src/game.js` preserves the literal `updateScoring(game.scoring, { ... }, dt, T);` path whenever `game.spinoutPolicy === null`, keeps `game.scoring` keys unchanged, and never mutates `ghostReference` / `ghostSource` contracts.
- **No `if (vehicleId === ...)` in physics or collision:** Physics branches solely on data-driven vehicle properties (`torqueCurve`, `torqueCurve.turbo`, `weightTransfer`, `dimensions.collisionModel`).

---

## 4. Persistence Safety & Mode Compatibility Strategy (Pre-R3 / Pre-R4)

1. **Zero Storage Migration:** Existing keys (`mini-drifters-records-v3`, `mini-drifters-ghosts-v1`, `mini-drifters-gymkhana-v1`, `mini-drifters-getaway-v1`, `mini-drifters-getaway-driver-v1`, `mini-drifters-tour-v1`) keep their exact v0.10.0 schemas and semantics.
2. **Defense-in-Depth Non-Muscle Write Protection:**
   - Every event-driven persistence store (`records.js`, `reference-ghost.js`, `gymkhana-records.js`, `getaway-records.js`, `getaway-driver-records.js`) ignores runs whose `event.vehicleId` is defined and not `'muscle'`.
   - Previous-lap in-memory ghosts (`game.ghost`) continue working per run for all 4 vehicles because `createGhost(track, game.tuning)` already fingerprints `game.tuning` and resets on every `startRun()`.
   - Saved reference ghosts (`game.ghostReference`) are suppressed for non-Muscle runs so Muscle reference ghosts are never replayed against or overwritten by other vehicles.
   - Circuit Tour (`beginTourRound`) and Driving Tutorial (`startTutorial`) temporarily remain locked to `MUSCLE_VEHICLE` (without changing the player's selected vehicle for other modes), protecting `mini-drifters-tour-v1` and deterministic tutorial timings until R3/R4.
3. **Clear Visibility in Preview:** When a non-Muscle vehicle is selected, Tracks/Results notes and the isolated dev preview bar explicitly report that persistence is temporarily paused for non-Muscle vehicles until R3 and that Muscle saves remain protected.

---

## 5. CI & Publishing Contract Integration

- New Tier 3 simulation modules (`src/vehicles.js`, `src/vehicle-physics.js`, `src/spinout-policy.js`, `src/session-config.js`) added to `RULES` (`simulation`) in `scripts/ci/test-plan.config.mjs`.
- `src/vehicle-render.js` added to `glue` (Tier 3) alongside `src/render.js`.
- `src/vehicle-audio.js` added to `audio-voices` (Tier 2), matching `src/audio-voices.js` and `src/coyote.js`, and added to `files` in `test/audio-lifecycle.test.mjs`.
- `dev/**` added as an unpublished dev-only Tier 2 rule (excluded from `DEPLOYED` and GitHub Pages), and `research/**` added to `docs` (Tier 1).
- Focused integration browser suite `test/vehicles-r2b-browser.mjs` registered in `package.json` (`test:vehicles-r2b:browser`) and `scripts/ci/test-plan.config.mjs` (balanced group & `CONTROLLER_SUITES`).
