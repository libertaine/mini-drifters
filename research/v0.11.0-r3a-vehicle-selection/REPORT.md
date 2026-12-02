# Mini Drifters v0.11.0 — R3A Vehicle Selection Regression Investigation Report

> **R3A Qualified & Accepted Implementation Candidate:** `8a5c89875247eade414a762e1c102e42e2366b8a` (`feature/v0.11.0-r3-persistence`, evidence HEAD `b934a9ff3260befd234777d564ad82555e95077c`)  
> **Preserved Original R3 Candidate:** `acbb0cd7fc68f728041548eed95426a653d1f335` (docs HEAD `dfcc52c5e638ee2174d5cde2d7f03550630f90c4`)  
> **Previously Accepted R2C Closure:** `c12821fd65171661c5e980e1ff6654efea36b2ba` (`feature/v0.11.0-r2c-garage`)  
> **Published Production v0.10.0:** `9cfffde2cd2ca83d263af9c537c381587aecebaf` (`main`, untouched)  
> **Owner Acceptance Status:** **APPROVED** — *"All the Gymkhana / Tracks / Getaway work with the different cars. Best times are retained. R3 is approved."*  
> **Independent R3-V Verdict:** **PASS WITH DOCUMENTED LIMITATIONS** (`D:\Projects\mini-drifters-review-v0.11-r3-v-evidence\REPORT.md`)  
> **Gate Status:** **CLOSED** on `feature/v0.11.0-r3-persistence`. Authorized to proceed with `feature/v0.11.0-r4-gameplay`. `main` remains untouched.

---

## 1. Executive Verdict

1. **Ordinary Circuit Races (`Tracks -> Start`) Have No Regression in `acbb0cd`:**
   - Exhaustive live browser reproduction on untouched R3 candidate `acbb0cd` (served on port `4345` across both **Chromium and Firefox**) confirmed that selecting **Sport** (Classic or Power) in Garage, returning to the title screen, opening **Tracks**, choosing any of the 7 circuits (`Original`, `Switchback`, `Dockyard`, `Runway 27`, `Redline Mesa`, `Headland Run`, `Nightshift Viaduct`), and starting a race reliably launches **Sport** across every subsystem: physics (`topSpeed = 40.5`, 5-point capsule collision, live turbo boost), S2 spinout policy (`s2-context` on Power, `null` on Classic), overhead rendering (blue Sport coupe pixels, zero Muscle orange body pixels), engine audio (`i4-sport`), HUD (`Sport · Power` / `Sport · Classic`), quick restart (`R`), return to menu, browser reload, fresh storage, golden `v0.10.0` storage, and denied storage (`SecurityError`).

2. **Three Concrete Defects / Gaps Were Reproduced and Established on `acbb0cd`:**
   - **Defect A (Reproducible Sport -> Muscle Revert via Garage Keyboard Navigation — `src/main.js:1473-1476` pre-fix):** Inside Garage, when keyboard focus is on the side-by-side action buttons (`Drive Tracks` / `Back`), pressing `ArrowRight` (expecting to move focus to `Back`) instead triggered `garageUi.stepVehicle(+1)`. Because **Sport** is the 4th and final vehicle (index `3`), `(3 + 1) % 4 = 0` **silently wrapped Sport straight back to Muscle**, overwrote `localStorage['mini-drifters-vehicle']` with `'muscle'`, and left focus on `Drive Tracks` — causing pressing `Enter` to start an ordinary circuit race in **Muscle**!
   - **Defect B (Post-Restricted-Mode Audio Vehicle Clobber — `src/main.js:731-732` pre-fix):** Leaving a Muscle-locked **Circuit Tour** or **Tutorial** called `audio.setVehicle(selectedVehicleId, game)` followed immediately by `audio.newRun(game)`. Because `returnToMenu(game)` retains the ended session's `game.vehicleId === 'muscle'`, `audio.newRun(game)` immediately reverted `audio.vehicleId` back to `'muscle'` (Coyote V8) even though Sport remained selected in Garage and on the title screen.
   - **Defect C (Restricted-Mode Pre-Session Communication Gap — `src/main.js`, `src/tour-ui.js`):** On the title screen, **Circuit Tour** is the only menu entry containing the word *"Circuit"* (ordinary races are labeled **Tracks**). In `acbb0cd`, the final pre-race **Circuit Tour** round sheet (`#tour-round`, immediately before `Drive`) contained **zero mention of `Muscle`** anywhere; `#tour-menu`'s badge did not reassure the player that their Garage vehicle stays saved for Tracks; and `#help`'s `#lesson-handling` omitted `Muscle` when a non-Muscle vehicle was selected. A player intending a "circuit race" who clicked **Circuit Tour** (especially when resuming an active Tour or clicking through `#tour-round`) received Muscle with no reminder on the launch sheet.

3. **Zero Cross-Vehicle Persistence Corruption:**
   - Full source and runtime tracing proved that **no record or ghost could have been written under a mismatched vehicle identity**. Every run event tags immutable `game.vehicle.identity.id` from the active simulation, and every persistence writer enforces strict identity validation (`resolveEventWriteVehicleId`, `matchesEventVehicleId`, and per-vehicle ghost compatibility checks).

4. **Minimal Corrective Implementation & Full Qualification (`8a5c898`):**
   - Fixed all three findings with minimal, surgical changes strictly limited to `src/main.js` and `src/tour-ui.js` (zero changes to physics, rendering, audio synthesis, S2 spinout policy, storage schemas, strict validation, or restricted-mode locks).
   - Added comprehensive end-to-end player-navigation regression suite [`test/vehicle-identity-r3a-browser.mjs`](../../test/vehicle-identity-r3a-browser.mjs) covering all 8 vehicle/handling combinations, exact owner Sport Power flows, keyboard & mocked controller flows, reload, quick restart, record/ghost namespace isolation, and Circuit Tour / Tutorial pre-session notices + post-Tour Sport recovery.
   - **Full Qualification on `8a5c898`:** `npm run test:qualify` passed cleanly on the first unbroken run (`exit=0`, `1,766.1 s`): **`1,112 / 1,112` unit tests** (`0` fail, `1` pre-existing TODO) and **`32 / 32` browser suites** in both Chromium & Firefox, plus **`99 / 99` simulation runs + `3 / 3` FM I4 audio profiles 100% bit-for-bit exact** in `verify-parity.mjs`.

---

## 2. Baseline & Candidate Inventory

| Baseline / Candidate | Branch / Worktree | Commit SHA | Status |
|---|---|---|---|
| Production `v0.10.0` | `main` (`D:\Projects\mini-drifters`) | `9cfffde2cd2ca83d263af9c537c381587aecebaf` | Untouched |
| Accepted R2C Closure | `feature/v0.11.0-r2c-garage` | `c12821fd65171661c5e980e1ff6654efea36b2ba` | Preserved |
| Original R3 Implementation Candidate | `feature/v0.11.0-r3-persistence` | `acbb0cd7fc68f728041548eed95426a653d1f335` | Preserved in history |
| Original R3 Documentation HEAD | `feature/v0.11.0-r3-persistence` | `dfcc52c5e638ee2174d5cde2d7f03550630f90c4` | Preserved in history |
| **R3A Qualified Implementation Candidate** | `feature/v0.11.0-r3-persistence` (`D:\Projects\mini-drifters-v0.11-r2b-integration`) | **`8a5c89875247eade414a762e1c102e42e2366b8a`** | **Qualified (`exit=0`)** |

---

## 3. Deliverable Inventory (`research/v0.11.0-r3a-vehicle-selection/`)

| # | Deliverable | Contents |
|---:|---|---|
| 1 | [`REPORT.md`](REPORT.md) | Executive summary, verdict, baseline/candidate table, and deliverable index |
| 2 | [`OWNER_FINDING.md`](OWNER_FINDING.md) | Owner feedback, exact reproduction matrix across all modes, circuits, inputs, and storage states on untouched `acbb0cd` |
| 3 | [`ROOT_CAUSE_ANALYSIS.md`](ROOT_CAUSE_ANALYSIS.md) | Exact root causes (Defects A, B, C), R2C -> R3 diff audit, why prior R2B/R2C/R3 suites missed them, and corrective changes |
| 4 | [`VEHICLE_IDENTITY_TRACE.md`](VEHICLE_IDENTITY_TRACE.md) | Complete end-to-end vehicle identity trace from Garage UI through physics, render, audio, HUD, records, ghosts, and Tour/Tutorial |
| 5 | [`PERSISTENCE_IMPACT.md`](PERSISTENCE_IMPACT.md) | Audit of potential persistence corruption, write-path invariants, and legacy `v0.10.0` preservation verification |
| 6 | [`TEST_RESULTS.md`](TEST_RESULTS.md) | Complete accounting of new R3A E2E regression suite, deterministic parity (`99/99` + `3/3`), and unbroken `32/32` full qualification on `8a5c898` |
| 7 | [`HUMAN_ACCEPTANCE.md`](HUMAN_ACCEPTANCE.md) | R3A human confirmation guide on `http://127.0.0.1:4345/` (R3 acceptance remains HOLD until owner confirms R3A and evaluates R3) |

**Supporting Artifact:** [`parity-results.json`](parity-results.json) (deterministic parity verification output on `8a5c898`).

---

## 4. Closure Record

- **Owner Acceptance:** *"All the Gymkhana / Tracks / Getaway work with the different cars. Best times are retained. R3 is approved."*
- **Independent R3-V Verification:** **PASS WITH DOCUMENTED LIMITATIONS** (`D:\Projects\mini-drifters-review-v0.11-r3-v-evidence\REPORT.md` — `549,536` checks, `0` failures, `56/56` real laps, clean first-attempt `32/32` Chromium/Firefox full qualification).
- **Disposition:** R3 and R3A are formally closed on `feature/v0.11.0-r3-persistence`. All documented limitations and R4 requirements proceed on `feature/v0.11.0-r4-gameplay`. `main` remains untouched.
