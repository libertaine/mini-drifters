# Mini Drifters v0.11.0 — R2C Recommendation & Downstream Dependencies

## 1. Recommendation

Once the owner completes the R2B regression-detection check at `http://127.0.0.1:4345/` and signs off on R2B, **proceed to R2C (Production Vehicle Selection UI & Menu Presentation)** on top of `feature/v0.11.0-r2b-vehicles` (or its follow-on branch).

The production vehicle architecture is now clean, deterministic, validated, and completely decoupled from `roadster-lab/` and `dev/`:

- **`src/vehicles.js`** provides all identity, copy (`name`, `shortName`, `category`, `tagline`, `description`), dimensions, visual palette, and audio metadata needed to render vehicle selector cards without duplicating specs in UI code.
- **`src/vehicle-render.js`** exports pure top-down silhouette renderers (`drawVehicleBody` + `drawMusclePreviewBody`) that R2C can render directly into live canvas thumbnails or a vehicle-select showcase card — ensuring zero visual drift between menu previews and in-game cars.
- **`src/session-config.js`** already centralizes vehicle/mode resolution and temporary pre-R3/pre-R4 restriction flags (`lockedToMuscle`, `persistenceEnabled`), giving R2C a single source of truth for displaying honest mode-availability and persistence badges until R3/R4 land.

---

## 2. Recommended R2C Scope

1. **Production Vehicle Selector & Garage/Menu Flow:**
   - Replace the temporary `DEV_VEHICLES=1` preview bar (`dev/r2b-vehicle-bar.js`) with a production-grade vehicle selector integrated into the title / Tracks / Gymkhana / Getaway menu flow (keyboard, mouse, and standard Gamepad D-pad/A/B accessible, meeting all existing layout checks at `1024×600`, `1280×720`, `1366×768`, and `1920×1080`).
   - Show each vehicle's top-down canvas preview, name, tagline, drivetrain character, and concise comparative indicators (weight/grip/speed/turbo character — never exposing internal physics constants).
   - Keep **Muscle** as the default initial vehicle for returning v0.10.0 players on first visit.
2. **Selected Vehicle Preference (`src/vehicle-preferences.js`):**
   - Persist the player's chosen vehicle cleanly under its own preference key (parallel to `src/handling-preferences.js`), with full read-only/corrupt/unavailable storage tolerance.
3. **In-HUD & Results Identity:**
   - Surface the active vehicle name cleanly in the HUD status pill, Pause sheet, and Results sheets (extending the minimal R2B `r-mode` label cleanly across Circuit, Gymkhana, and Getaway results).
4. **Honest Pre-R3 / Pre-R4 Mode Messaging (if R2C ships before R3/R4):**
   - Clearly indicate where non-Muscle records are deferred to R3 and where Circuit Tour / Tutorial remain Muscle-locked until R3/R4, OR sequence R2C + R3 together before public release.
5. **Cleanup of Temporary R2B Dev Preview Hook:**
   - Remove `dev/r2b-vehicle-bar.js` and the `DEV_VEHICLES=1` injection in `server.mjs` once production vehicle selection is live and qualified in R2C.

---

## 3. Downstream Phase Dependencies (R3 & R4)

### R3 — Per-Vehicle Persistence, Records & Reference Ghosts
- **Prerequisite:** R2B (complete) and R2C (recommended prior or alongside R3).
- **Required work (full inventory in [`PERSISTENCE_SAFETY.md`](./PERSISTENCE_SAFETY.md)):**
  - Non-destructively migrate v0.10.0 Muscle records (`mini-drifters-records-v3`), reference ghosts (`mini-drifters-ghosts-v1`), Gymkhana records (`mini-drifters-gymkhana-v1`), Getaway records (`mini-drifters-getaway-v1`), Getaway Driver counts (`mini-drifters-getaway-driver-v1`), and Circuit Tour saves (`mini-drifters-tour-v1`) into `vehicleId: 'muscle'` partitions.
  - Enable full record and reference-ghost persistence for `roadster`, `street`, and `sport`, removing the temporary R2B `muscleOnly` guards.
  - Note: `createGhost(track, tuning)` already generates distinct `rules` fingerprints per vehicle × handling in R2B, so cross-vehicle ghost contamination is already structurally prevented.

### R4 — Mode Balancing Across the Four-Vehicle Lineup
- **Prerequisite:** R2B (complete) + R3 (for vehicle-partitioned Gymkhana/Getaway/Tour storage).
- **Required work (mode boundaries in [`GAMEPLAY_COMPATIBILITY.md`](./GAMEPLAY_COMPATIBILITY.md)):**
  - Calibrate vehicle-specific **Gymkhana medal thresholds** (`src/medals.js`) for Precision 180, Linked Drift, One Drift, and Slalom Sprint across Classic and Power.
  - Calibrate vehicle-specific **Circuit Tour PAR baselines and AI rival marks** (`src/tour.js`) and unlock Circuit Tour for all 4 vehicles.
  - Calibrate **Getaway Drift Showmanship targets** and **Getaway Driver police pursuit / attention pacing** where vehicle top speeds differ (`36.2 m/s` Roadster vs `42.0 m/s` Muscle).
  - Decide whether **Tutorial** remains intentionally Muscle + Classic or adapts prompts for other vehicles.
- **Deferred MD-002 Coordinator Extraction:** If R2C/R3/R4 add substantial UI state to `src/main.js`, extract a clean screen/menu coordinator module at the start of R2C rather than overloading `src/main.js` further.
