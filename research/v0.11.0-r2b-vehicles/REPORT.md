# Mini Drifters v0.11.0 — R2B Production Vehicle Architecture Report

> **Review Gate Status:** **QUALIFIED R2B PRODUCTION INTEGRATION CANDIDATE READY — HUMAN ACCEPTANCE PENDING OWNER EVALUATION**
> Production `main` (`v0.10.0`, `9cfffde`) and the research worktree (`6ed0d83`) remain completely unmodified. Nothing has been merged into `main`, tagged, released, or deployed, R2C/R3/R4 have not been started, and **R2B human acceptance has not been declared**.

---

## 1. Executive Summary

Mini Drifters v0.11.0 **R2B** integrates the owner-accepted four-vehicle lineup (**Muscle**, **Roadster**, **Street**, **Sport**) and the owner-accepted R2A **S2** spinout policy (exclusively for **`sport` + Power**) into the production simulation, rendering, audio, and session architecture while maintaining **100% deterministic parity** and **100% persistence safety** for published v0.10.0 Muscle players.

- **Owner R2A Acceptance Recorded:** [`R2A_HUMAN_ACCEPTANCE.md`](./R2A_HUMAN_ACCEPTANCE.md) records the owner's full PASS sign-off on **Candidate S2** alongside the accepted R1 four-vehicle lineup (`Muscle 4/5`, `Roadster 4/5`, `Street 3/5`, `Sport 5/5`).
- **Bit-for-Bit Deterministic Parity (Mandatory Gate):** **`99 / 99` simulation runs** (`24` Muscle vs v0.10.0 `9cfffde`, `60` Roadster/Street/Sport Classic vs R1 `6155707`, `12` Sport Power S2 vs R2A `588d26d`, `3` targeted R2A scenarios) and **`3 / 3` FM I4 audio mappers & gearbox tunings** achieved **`0.000000` max delta** and exact SHA-256 parity.
- **Full Automated Qualification Passed:** **`1,097 PASS / 0 FAIL / 1 pre-existing Dockyard TODO`** in `npm test`, plus **`29 / 29` browser suites passing** across Chromium `156.0.8078.4` and Firefox `157.0` with zero frame-time regression.
- **Zero Production UI or Storage Contamination:** Published GitHub Pages builds exclude all dev preview code, default to Muscle, keep v0.10.0 UI/controls untouched, and protect all Muscle storage keys (`records`, `reference ghosts`, `gymkhana`, `getaway`, `getaway-driver`, `tour`) from non-Muscle writes until R3.
- **Local Integration Preview Live:** **`http://127.0.0.1:4345/`** (isolated `DEV_VEHICLES=1` preview bar; never shipped to production).

---

## 2. Verified Git References & Worktree Isolation

| Reference | Branch / Path | Git SHA | Status |
|---|---|---|---|
| **Published Production (`v0.10.0`)** | `main` (`D:\Projects\mini-drifters`) | `9cfffde2cd2ca83d263af9c537c381587aecebaf` | Clean & untouched |
| **Accepted R1 Prototype** | `research/v0.11.0-r1-lineup` | `61557079ac1fd628f7263b6e0db1396713392b6d` | Preserved untouched |
| **Accepted R1 Report** | `research/v0.11.0-r1-lineup` | `97e529e7fbbd14eb31ee9525d01e988a7be0c611` | Preserved untouched |
| **Accepted R2A Prototype** | `research/v0.11.0-r2a-sport-recovery` | `588d26d7f72b24d776b307b3b68066cdaf2b0047` | Preserved untouched |
| **Accepted R2A Final Report** | `research/v0.11.0-r2a-sport-recovery` (`D:\Projects\mini-drifters-v0.11-r0-roadster`) | `6ed0d831b0d0d57bc2f9e5708ce6d9cc34560f3b` | Clean & untouched |
| **R2B Integration Candidate** | `feature/v0.11.0-r2b-vehicles` (`D:\Projects\mini-drifters-v0.11-r2b-integration`) | `0cb37b75197d0ce53307b007bbb86acfc4701d78` | Qualified candidate *(this report commits directly on top)* |

---

## 3. Architectural Summary

All 16 hash-pinned v0.10.0 `SIMULATION_SOURCES` (`src/physics.js`, `src/tuning.js`, `src/handling.js`, `src/obstacles.js`, `src/track.js`, `src/laps.js`, `src/controls.js`, scenery modules) remain **100% untouched** (`GHOST_COMPATIBILITY = 1`), and production `src/` has **zero imports** from `roadster-lab/` or `dev/`:

- **`src/vehicles.js`** — Deeply frozen, startup-validated 4-vehicle registry (`muscle`, `roadster`, `street`, `sport`), fail-safe `resolveVehicle()` / `resolveVehicleTuning()`, retired R0 research ID exclusion (`roadster-a`/`b`/`c`), exact Muscle identity to `TUNING`/`REVISED`.
- **`src/vehicle-physics.js`** — Shared multi-vehicle stepping (torque curves, lift/flick weight transfer, Sport turbo boost/bleed/lift), 5-point capsule spine collision + barrier handling, with verbatim fast-path delegation for Muscle.
- **`src/spinout-policy.js`** — Production promotion of owner-accepted **S2 (`s2-context`)**, strictly scoped via `resolveSpinoutPolicy()` to `vehicleId === 'sport' && handlingId === 'revised'` only; S1 and research comparison selectors are excluded. Preserves zero physics assist, zero drift points at `|slip| >= 75°`, anti-hovering (`0.54 s`), and `55°–75°` leaky-bucket oscillation protection. Documents R2A's single residual extreme case (`dockyard / committed`, `91.3°`, `0.658 s`, `vf = -0.3 m/s`) without reopening handling research.
- **`src/vehicle-render.js` & `src/render.js`** — Promoted accepted Roadster convertible, Street JDM liftback, and Sport coupe silhouettes, cached per-vehicle ghost sprites, wheel-aligned skid/smoke coordinates, per-vehicle headlight cones, reduced-motion-safe cosmetic body roll/pitch, capsule debug contact outlines, and preserved native Muscle rendering.
- **`src/vehicle-audio.js` & `src/audio.js`** — Promoted shared A3 FM inline-4 voices (`i4-roadster`, `i4-street`, `i4-sport`) with 5-speed gearbox telemetry, overrun burble, restrained turbo spool, and `0.70 s` cooldown-gated BOV flutter alongside untouched Muscle Coyote V8 recordings (`s.coyoteCache`, race-free `engineBuildSeq` hot-swapping, zero leaks, zero new external audio files, strictly read-only simulation boundary).
- **`src/session-config.js`, `src/game.js`, `src/main.js`, `src/gymkhana.js`, `src/getaway-urban.js`, `src/getaway-driver.js`** — Minimal MD-002 session configuration seam + surgical wiring across session lifecycle, cone/breakable footprints, and S2 scoring; zero unrelated refactoring.
- **Persistence Safety (`src/records.js`, `src/reference-ghost.js`, `src/gymkhana-records.js`, `src/getaway-records.js`, `src/getaway-driver-records.js`)** — Store-level `muscleOnly` guards + Muscle lock on Tutorial and Circuit Tour protect all 6 storage domains without migrating or reinterpreting v0.10.0 data.
- **Isolated Dev Preview (`dev/r2b-vehicle-bar.js`, opt-in `DEV_VEHICLES=1` in `server.mjs`)** — Excluded from `index.html`, `style.css`, `src/`, `DEPLOYED`, `publishedSiteFiles()`, and ordinary `npm start`.

---

## 4. Production Modules Changed & Research Components Promoted

### 4.1 New Production Modules (`src/`)
- `src/vehicles.js` — Promoted & hardened from `roadster-lab/vehicles.js` (4 frozen, validated vehicles; retired R0 IDs excluded).
- `src/vehicle-physics.js` — Promoted & consolidated from `roadster-lab/vehicle-physics.js` (shared physics + 5-point capsule collision; verbatim Muscle fast path).
- `src/spinout-policy.js` — Promoted S2 (`s2-context`) from `roadster-lab/spinout-policy.js` (strictly scoped to `sport` + `revised`; S1 and research selectors discarded).
- `src/vehicle-render.js` — Promoted Roadster/Street/Sport artwork & ghost sprite builders from `roadster-lab/vehicle-render.js`.
- `src/vehicle-audio.js` — Promoted shared A3 FM inline-4 synthesis & 5-speed telemetry tunings from `roadster-lab/roadster-audio.js` (A1/A2/CC0/R0 discarded).
- `src/session-config.js` — New minimal MD-002 session configuration & R2B persistence/mode restriction seam.

### 4.2 Modified Production & Tooling Files
- Simulation & modes: `src/game.js`, `src/gymkhana.js`, `src/getaway-urban.js`, `src/getaway-driver.js`.
- Presentation & audio: `src/render.js`, `src/audio.js`, `src/main.js`.
- Persistence safety guards (zero migration): `src/records.js`, `src/reference-ghost.js`, `src/gymkhana-records.js`, `src/getaway-records.js`, `src/getaway-driver-records.js`.
- Isolated dev preview & CI/qualification: `dev/r2b-vehicle-bar.js` (new, unpublished), `server.mjs` (opt-in `DEV_VEHICLES=1`), `package.json`, `scripts/ci/test-plan.config.mjs`, `test/audio-lifecycle.test.mjs`, `test/vehicles-r2b.test.mjs` (new), `test/vehicles-r2b-browser.mjs` (new).
- Untouched v0.10.0 contracts: `index.html`, `style.css`, `src/tour.js`, `src/tour-store.js`, `src/audio-telemetry.js`, `src/coyote.js`, `src/coyote-model.js`, and all 16 hash-pinned `SIMULATION_SOURCES`.

---

## 5. Performance Comparisons (`1366×768`, Power Mode)

| Vehicle | Chromium Avg / p95 (ms) | Firefox Avg / p95 (ms) | Delta vs Muscle |
|---|---|---|---|
| **Muscle (v0.10.0 baseline)** | `16.11 / 16.70` | `8.99 / 15.72` | Baseline |
| **Roadster** | `16.02 / 16.70` | `8.77 / 12.14` | None (within noise / lower p95) |
| **Street** | `16.14 / 16.70` | `8.50 / 12.14` | None (within noise / lower p95) |
| **Sport (Power S2)** | `16.05 / 16.70` | `8.37 / 12.14` | None (within noise / lower p95) |

---

## 6. Remaining Limitations & Temporary Development Restrictions

1. **Pre-existing Dockyard TODO (`test/environment.test.mjs:418`):** Preserved unmodified (`1` accepted TODO from v0.6.0 R1 concrete chicane cut; scope not expanded).
2. **Documented R2A S2 Residual Case (`dockyard / committed`):** One extreme synthetic case (`91.3°`, `0.658 s >= 75°`, `vf = -0.3 m/s`) legitimately hits the `0.54 s` anti-hover cap (`prolonged-recovery`); zero clean saves below `90°` fail. Handling research was not reopened.
3. **Temporary R2B Persistence Protection (until R3):** Non-Muscle runs do not save to `mini-drifters-records-v3`, `mini-drifters-ghosts-v1`, `mini-drifters-gymkhana-v1`, `mini-drifters-getaway-v1`, `mini-drifters-getaway-driver-v1`, or `mini-drifters-tour-v1`, and display an explicit protection notice. Ordinary Muscle sessions retain 100% v0.10.0 behavior.
4. **Temporary R2B Mode Locks (until R3/R4):** **Tutorial** remains locked to `muscle` + `classic`, and **Circuit Tour** remains locked to `muscle` so Tour saves, PAR, and rivals remain uncontaminated. Gymkhana and Getaway run all 4 vehicles with v0.10.0 Muscle medal/pursuit calibration until R4.
5. **Temporary Dev Preview Bar (`DEV_VEHICLES=1`):** Vehicle switching is currently provided exclusively via the isolated dev preview bar at `http://127.0.0.1:4345/` (`dev/r2b-vehicle-bar.js`); ordinary production builds stay Muscle-default with zero dev UI until R2C.

---

## 7. R2C Recommendations & R3 / R4 Dependencies

- **R2C (Production Vehicle Selection UI):** Replace the temporary dev bar with a keyboard/mouse/gamepad-accessible production vehicle selector backed directly by `src/vehicles.js` metadata and `src/vehicle-render.js` live silhouette previews, add a standalone `src/vehicle-preferences.js`, surface active vehicle names across HUD/results, and remove `dev/r2b-vehicle-bar.js` + the `DEV_VEHICLES=1` hook. Consider extracting a menu/screen coordinator (MD-002) at the start of R2C.
- **R3 (Persistence & Ghost Migration):** Add non-destructive `vehicleId` partitioning across all 6 storage domains (migrating v0.10.0 Muscle records under `vehicleId: 'muscle'`) and lift the temporary R2B `muscleOnly` guards (`PERSISTENCE_SAFETY.md` details all 9 storage integration points).
- **R4 (Mode Balancing):** Calibrate vehicle-specific Gymkhana medal targets, Circuit Tour PAR/rivals (unlocking all 4 vehicles in Tour), and Getaway Drift Showmanship / Getaway Driver pursuit pacing (`GAMEPLAY_COMPATIBILITY.md`).

---

## 8. Deliverables Index (`research/v0.11.0-r2b-vehicles/`)

1. [`REPORT.md`](./REPORT.md) — Executive summary, verified SHAs, architecture, parity, test & perf verdicts, limitations, and recommendations
2. [`R2A_HUMAN_ACCEPTANCE.md`](./R2A_HUMAN_ACCEPTANCE.md) — Recorded R2A human acceptance (S2 approved) and frozen lineup lock
3. [`INTEGRATION_ARCHITECTURE.md`](./INTEGRATION_ARCHITECTURE.md) — Promote/adapt/consolidate/discard review and production module boundaries
4. [`VEHICLE_REGISTRY.md`](./VEHICLE_REGISTRY.md) — 11-domain frozen schema, parameter matrix, and fail-safe validation rules
5. [`DETERMINISTIC_PARITY.md`](./DETERMINISTIC_PARITY.md) — `99/99` exact SHA-256 parity report, R1/R2A benchmark repetitions, and documented R2A residual case
6. [`AUDIO_RENDER_INTEGRATION.md`](./AUDIO_RENDER_INTEGRATION.md) — Rendering & multi-vehicle audio architecture, lifecycle checks, and FPS comparisons
7. [`PERSISTENCE_SAFETY.md`](./PERSISTENCE_SAFETY.md) — Two-layer non-contamination protection and complete R3 persistence inventory
8. [`GAMEPLAY_COMPATIBILITY.md`](./GAMEPLAY_COMPATIBILITY.md) — Circuit, Practice, Tutorial, Gymkhana, Getaway, and Tour readiness + temporary R2B restrictions
9. [`TEST_RESULTS.md`](./TEST_RESULTS.md) — Full `1,097`-pass unit suite, `29/29` Chromium+Firefox browser suites, and frame-time measurements
10. [`HUMAN_ACCEPTANCE.md`](./HUMAN_ACCEPTANCE.md) — Owner regression-detection checklist at `http://127.0.0.1:4345/` (**PENDING OWNER EVALUATION**)
11. [`R2C_RECOMMENDATION.md`](./R2C_RECOMMENDATION.md) — Recommended R2C production vehicle-selection UI scope and R3/R4 dependencies
12. Supporting harness & data: [`harness/verify-parity.mjs`](./harness/verify-parity.mjs), [`parity-results.json`](./parity-results.json).

---

## 9. Answer to Central R2B Question & Review Gate

**Can the four accepted vehicles operate through a maintainable production architecture without losing any of their accepted driving characteristics or compromising existing player data?**
**Yes** — all four vehicles now run on a single validated, shared production architecture (`src/vehicles.js`, `src/vehicle-physics.js`, `src/spinout-policy.js`, `src/vehicle-render.js`, `src/vehicle-audio.js`, `src/session-config.js`) with **100% bit-for-bit deterministic parity (`99/99` runs, `0.000000` delta)** against v0.10.0 Muscle, accepted R1 Roadster/Street/Sport Classic, and accepted R2A Sport Power S2, **zero storage writes** against existing Muscle player data during non-Muscle runs, and **`1,097/1,097` unit tests + `29/29` Chromium/Firefox browser suites passing**.

Stopped cleanly at the **R2B human review gate**.
Please evaluate the local R2B integration preview at **`http://127.0.0.1:4345/`** using the concise checklist in [`HUMAN_ACCEPTANCE.md`](./HUMAN_ACCEPTANCE.md). Upon explicit owner sign-off on R2B, the next authorized phase is **R2C (Production Vehicle Selection UI)**.
