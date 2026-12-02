# Mini Drifters v0.11.0 R3A — End-to-End Vehicle Identity Trace

> Verified against qualified R3A candidate **`8a5c89875247eade414a762e1c102e42e2366b8a`**.

---

## 1. Full Pipeline Trace (Garage -> Simulation -> Render / Audio / HUD -> Persistence)

```
Garage UI (src/garage-ui.js)
  │  User selects vehicle radio / Digit1-4 / ArrowLeft-Right (on vehicle row only)
  ▼
selectVehicle(id, { remember: true }) (src/main.js:336)
  │  1. Normalizes via normalizeVehicleId(id) -> exact canonical ID in VEHICLE_IDS
  │  2. Persists via writeVehiclePreference(storage, id) -> localStorage['mini-drifters-vehicle']
  │  3. Updates selectedVehicleId (module state)
  │  4. Calls garageUi.sync(selectedVehicleId, selectedHandlingId)
  │  5. Calls syncVehicleBadges() (src/main.js:297):
  │     - Title button chip (#garage-active-chip): "<ShortName> · V"
  │     - Tracks / Gymkhana pills (#tracks-vehicle, #gymkhana-vehicle): "<ShortName> · V"
  │     - Tour menu pill (#tour-vehicle): hidden on Muscle; on non-Muscle:
  │       "Muscle · Circuit Tour runs Muscle (<ShortName> kept for Tracks)"
  │     - Help lesson notice (#lesson-handling):
  │       Muscle: "The driving lesson uses Classic handling."
  │       Non-Muscle: "The driving lesson uses Muscle with Classic handling (<ShortName> stays selected)."
  │  6. Calls renderTitleNow() -> renderer draws selectedVehicle() on the Title poster
  │  7. If on menu (game.state === 'menu'), calls audio.setVehicle(selectedVehicleId, game)
  │  8. Refreshes Tracks/Gymkhana/Getaway record displays for selectedVehicleId
  ▼
Gameplay Mode Entry (src/main.js)
  │
  ├── Tracks -> Start (beginRun, src/main.js:519)
  │     resolveSessionConfig({ vehicleId: selectedVehicleId, handlingId: selectedHandlingId, mode: 'normal' })
  │     -> active vehicle = selectedVehicleId (ALL 4 vehicles supported)
  │
  ├── Tracks -> Practice Pad (beginPractice, src/main.js:533)
  │     resolveSessionConfig({ vehicleId: selectedVehicleId, handlingId: selectedHandlingId, mode: 'practice' })
  │     -> active vehicle = selectedVehicleId (ALL 4 vehicles supported)
  │
  ├── Gymkhana / Getaway -> Start (beginGymkhana, src/main.js:670)
  │     resolveSessionConfig({ vehicleId: selectedVehicleId, handlingId: selectedHandlingId, mode: 'gymkhana' })
  │     -> active vehicle = selectedVehicleId (ALL 4 vehicles supported)
  │
  ├── Circuit Tour -> Drive (beginTourRound, src/main.js:1072)
  │     Pre-session: showTourIntro() (src/main.js:1095) -> tourUi.renderIntro (src/tour-ui.js:182)
  │       displays "Muscle" in #tour-round-eyebrow and explicit Garage-preservation note in #tour-round-note.
  │     Launch: resolveSessionConfig({ vehicleId: tourVehicleId(t), handlingId: t.handling, mode: 'tour' })
  │     -> forced to MUSCLE_VEHICLE until R4; selectedVehicleId & localStorage['mini-drifters-vehicle'] UNTOUCHED!
  │
  └── How to Play -> Try it (startTutorial, src/main.js:707)
        Pre-session: #lesson-handling states Muscle + Classic (and that Garage vehicle stays selected).
        Launch: resolveSessionConfig({ vehicleId: selectedVehicleId, handlingId: 'classic', mode: 'tutorial' })
        -> forced to MUSCLE_VEHICLE + Classic; selectedVehicleId & localStorage['mini-drifters-vehicle'] UNTOUCHED!
  ▼
Session & Simulation Initialization (src/game.js:102 startRun -> src/game.js:35 resetRun)
  │  1. game.vehicle = session.vehicle (immutable VehicleDefinition from src/vehicles.js)
  │  2. game.vehicleId = game.vehicle.identity.id
  │  3. game.vehicleTuning = resolveVehicleTuning(game.vehicle, game.handling.id)
  │  4. game.spinoutPolicy = resolveSpinoutPolicy(game.vehicle, game.handling.id)
  │     ('s2-context' ONLY when vehicleId === 'sport' && handlingId === 'revised'; null for all other 7 combos)
  │  5. game.car = game.vehicleId === 'muscle' ? createCar(...) : createVehicleCar(..., game.vehicle, game.vehicleTuning)
  │     - Muscle: circle collision, topSpeed=42, no boost, no weightTransfer
  │     - Roadster: 5-point capsule, topSpeed=36.2, weightTransfer
  │     - Street: 5-point capsule, topSpeed=38.4, weightTransfer
  │     - Sport: 5-point capsule, topSpeed=40.5, weightTransfer + turbo boost
  │  6. game.ghost = createGhost(track, game.tuning, { vehicleId: game.vehicleId })
  │  7. Quick restart (restartRun -> resetRun) reuses game.vehicle / game.handling / game.mode identically!
  │  8. Emits { type: 'start', ..., vehicleId: game.vehicle.identity.id }
  ▼
Runtime Subsystems (All Read Immutable game.vehicle / game.vehicleId)
  │
  ├── Rendering (src/render.js + src/vehicle-render.js)
  │     - Player car: game.vehicleId === 'muscle' ? drawCar(...) : vehicleRenderer.drawVehicle(ctx, game.vehicle, ...)
  │     - Ghost car (src/render.js:2137): drawGhost(r, ghost, vehicleById(ghost.vehicleId) ?? game.vehicle)
  │
  ├── Engine Audio (src/audio.js:269 setVehicle / :291 newRun + src/vehicle-audio.js)
  │     - audio.newRun(game) syncs audio.vehicleId = game.vehicleId -> Coyote V8 (muscle) or FM I4 (roadster/street/sport)
  │     - On exit (leaveSession, src/main.js:737-738): audio.newRun(game) runs FIRST, then
  │       audio.setVehicle(selectedVehicleId, game) restores menu audio identity back to selectedVehicleId!
  │
  ├── HUD & Debug (src/main.js)
  │     - #handling-status: Muscle -> "Classic"/"Power"; Non-Muscle -> "<ShortName> · Classic"/"<ShortName> · Power"
  │     - #debug (KeyD): displays `vehicle <id> (S2)` (when S2 active) and `boost <N>%` (for Sport)
  │
  └── Persistence Observers (onRunEvent)
        - Circuit Records (src/records.js:393): captures sessionVehicleId via resolveEventWriteVehicleId(event);
          verifies matchesEventVehicleId(event, sessionVehicleId) on lap/finish.
          Muscle -> 'mini-drifters-records-v3'; Non-Muscle -> 'mini-drifters-vehicle-records-v1'.
        - Reference Ghosts (src/reference-ghost.js:56,84 -> src/ghost-store.js:326):
          captures sessionVehicleId via resolveEventWriteVehicleId(event);
          Muscle -> 'mini-drifters-ghosts-v1' (format 1);
          Non-Muscle -> 'mini-drifters-ghosts-{roadster,street,sport}-v1' (format 2, checksums vehicleId + spinoutPolicy).
        - Gymkhana / Getaway / Getaway Driver: same strict event-tagged routing
          (Muscle -> v1 keys; Non-Muscle -> 'mini-drifters-vehicle-{gymkhana,getaway,getaway-driver}-v1').
```

---

## 2. Mode Compatibility & Agreement Matrix

| Gameplay Mode | Garage Selection Used? | Active `game.vehicleId` (with Sport Power selected) | Active `spinoutPolicy` | Active `audio.vehicleId` | Record / Ghost Namespace | Overwrites Garage Pref? | Post-Exit Menu `selectedVehicle` / `audio.vehicleId` |
|---|---|---|---|---|---|---|---|
| **Tracks** (all 7 circuits) | **Yes** | `sport` | `s2-context` | `sport` (`i4-sport`) | `mini-drifters-vehicle-records-v1` / `mini-drifters-ghosts-sport-v1` | No | `sport` / `sport` |
| **Practice Pad** | **Yes** | `sport` | `s2-context` | `sport` (`i4-sport`) | None (no records/ghosts) | No | `sport` / `sport` |
| **Gymkhana** | **Yes** | `sport` | `s2-context` | `sport` (`i4-sport`) | `mini-drifters-vehicle-gymkhana-v1` | No | `sport` / `sport` |
| **Getaway** (Drift & Driver) | **Yes** | `sport` | `s2-context` | `sport` (`i4-sport`) | `mini-drifters-vehicle-getaway-v1` / `mini-drifters-vehicle-getaway-driver-v1` | No | `sport` / `sport` |
| **Circuit Tour** (locked until R4) | **No (Muscle locked)** | `muscle` | `null` | `muscle` (`coyote`) | `mini-drifters-tour-v1` + Muscle `records-v3` / `ghosts-v1` | **No** (Sport stays saved) | **`sport` / `sport`** (fixed in `8a5c898`) |
| **Tutorial** (locked Muscle Classic) | **No (Muscle Classic locked)** | `muscle` | `null` | `muscle` (`coyote`) | None (no records/ghosts) | **No** (Sport stays saved) | **`sport` / `sport`** (fixed in `8a5c898`) |

---

## 3. Startup & Reload Hydration Trace

On page load or reload (`src/main.js`):
1. `readVehiclePreference(localStorage)` (`src/vehicle-preferences.js:10`) reads `localStorage['mini-drifters-vehicle']` without writing anything (zero startup writes).
2. If present and valid (`muscle`, `roadster`, `street`, `sport`), `selectedVehicleId` initializes to that exact ID; if absent, invalid, retired (`roadster-a`/`b`/`c`), or storage throws `SecurityError`, it safely defaults in-memory to `'muscle'` without mutating storage.
3. `selectVehicle(selectedVehicleId, { remember: false })` synchronizes Garage UI, Title active chip (`#garage-active-chip`), Tracks/Gymkhana pills, Tour/Help restricted-mode notices, Title poster render, and `audio.vehicleId`.
4. All 8 combinations (`4 vehicles × 2 handling modes`) were verified across full `page.reload()` in both Chromium and Firefox (`test/vehicle-identity-r3a-browser.mjs`).
