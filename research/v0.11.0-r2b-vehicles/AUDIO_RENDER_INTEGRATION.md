# Mini Drifters v0.11.0 R2B — Rendering & Audio Integration

## 1. Rendering Integration (`src/render.js` & `src/vehicle-render.js`)

### Architecture

- **`src/vehicle-render.js`** promotes the owner-accepted R1 vehicle artwork cleanly into production with zero dependency on `roadster-lab/`:
  - `drawRoadsterBody` — Open-top British racing green convertible (`4.02 × 1.94 m`), tan interior seats, twin silver roll hoops, sloped windshield, round pop-up lamps, single right exhaust.
  - `drawStreetBody` — Two-tone Panda white/charcoal JDM liftback (`4.24 × 1.98 m`), boxy mirrors, rear louvers/glass hatch, rectangular pop-up lamps, angled left drift cannon.
  - `drawSportBody` — Metallic sapphire wide-body coupe (`4.52 × 2.10 m`), hood vents, side aero skirts, rear pedestal wing, dual right sport exhausts with blue-white turbo pops.
  - `buildVehicleGhostSprite` & `createVehicleRenderDelegate` — Builds cached translucent cyan ghost sprites per non-Muscle vehicle and dispatches custom vehicle rendering without duplicating `src/render.js`.
- **`src/render.js`** stays the single production canvas renderer:
  - **Muscle preservation:** When `game.vehicle.render.style === 'muscle'`, `r.vehicleRenderer.drawCar()` returns `false` and `src/render.js` executes its exact unmodified native `drawCar()` / `drawCarBody()`, native `ghostSprite`, `skidWidth = 0.58 m`, `CAR.axle = 1.48`, `CAR.track = 1.0`, and zero body roll/pitch.
  - **Wheel & effect alignment:** `wheelPositions(x, y, heading, renderCfg)` reads each vehicle's `rearAxle` and `rearTrack` so skid marks and tyre smoke originate directly under each car's tyres. `drawSkids()` uses `r.skidWidth` (`0.58 / 0.42 / 0.46 / 0.52 m`).
  - **Lighting & night tracks:** `drawHeadlightCones()` uses each vehicle's `headlightOrigin`, `headlightRange`, and `headlightWidth` on urban/night tracks (`Nightshift Viaduct`, Getaway cities).
  - **Camera & speed lines:** `updateCamera()` and `drawSpeedLines()` scale against `game.vehicle.powertrain.topSpeed` (Muscle `42.0 m/s` verbatim; Roadster `36.2`, Street `38.4`, Sport `40.5`).
  - **Cosmetic chassis motion & reduced motion:** `updateEffects()` computes subtle sprung-body roll & pitch purely for vehicles with `bodyRollGain > 0`, clamps both to `0` immediately when `prefers-reduced-motion: reduce` is active, and resets both in `clearTyreMarks()` / `resetEffects()`. Zero simulation feedback.
  - **Debug contact & minimap:** `drawDebugContact()` renders the oriented capsule perimeter for capsule vehicles (`roadster`, `street`, `sport`) and the contact circle for `muscle`. `drawMinimap()` tints the player dot using `vehicle.render.minimapColor`.

### Cross-Browser & Viewport Verification

Verified in Chromium and Firefox via `test/vehicles-r2b-browser.mjs`:
- All 4 vehicles produce 4 distinct center-canvas pixel hashes on identical grid poses.
- Verified clean rendering at `1280×720`, `1366×768`, and `1920×1080`, plus `prefers-reduced-motion: reduce`.
- Frame-time parity (no measurable regression vs Muscle):
  - **Chromium:** Muscle `16.45 ms` (`p95 16.70`) · Roadster `16.38 ms` (`p95 16.80`) · Street `16.29 ms` (`p95 16.70`) · Sport `16.14 ms` (`p95 16.70`).
  - **Firefox:** Muscle `8.86 ms` (`p95 18.56`) · Roadster `8.42 ms` (`p95 12.14`) · Street `9.01 ms` (`p95 12.14`) · Sport `8.89 ms` (`p95 12.14`).

---

## 2. Audio Integration (`src/audio.js` & `src/vehicle-audio.js`)

### Architecture

- **`src/vehicle-audio.js`** promotes the shared A3-derived FM inline-4 synthesis engine and per-vehicle 5-speed gearbox telemetry tunings into production with **zero external audio assets** and **zero simulation imports** (imports only `./audio-voices.js` and `./audio-telemetry.js`):
  - `i4-roadster` — Smooth 7,700 RPM naturally-aspirated 5-speed roadster voice (`outputTrim 0.96`).
  - `i4-street` — Raw 8,400 RPM twin-cam 16V ITB NA voice with overrun exhaust burble (`outputTrim 0.92`).
  - `i4-sport` — Muscular 7,400 RPM turbocharged 2.0L voice with restrained spool whine (`whineGainMax 0.022`), air intake rush, and cooldown-gated BOV lift flutter (`BOV_COOLDOWN_SECONDS = 0.70 s`, `outputTrim 0.95`).
  - Research-only experiments (A1 harmonic, A2 CC0 hybrid, R0 comparison preset) are excluded from production.
- **`src/audio.js`** (`GameAudio`) integrates multi-vehicle voice management into the existing production bus graph (`engine, tires -> compressor -> master -> gate -> effects -> destination`; radio independent):
  - **Coyote V8 preservation:** Muscle retains 100% unmodified `src/coyote.js`, `src/coyote-model.js`, `AUDIO_TUNING`, 4-speed gearbox, 5 persistent sources (4 Coyote loops + 1 tire), and exact fallback labeling (`s.engineKind = coyote ? 'coyote' : 'fallback'`).
  - **Lazy Coyote buffer caching:** `s.coyoteCache` caches decoded Coyote buffers per session so switching `Muscle → Roadster → Muscle` never re-fetches WAV files, and starting on an I4 vehicle performs zero unnecessary Coyote fetches.
  - **Race-free voice replacement:** `rebuildEngineVoice(s)` uses a monotonic generation counter (`s.engineBuildSeq`) and `s.engineTargetKind` so rapid sync↔async vehicle switches always stop and disconnect the prior voice before attaching the new one, never creating duplicate voices or leaking audio sources.
  - **Strictly read-only simulation boundary:** `src/audio.js` reads only primitive `game.vehicleId` plus read-only `readTelemetry(game.car)` and (for non-Muscle) `game.car.boost ?? 0` / `game.car.boostLift ?? 0`, keeping `src/audio-telemetry.js`'s 11-key `readTelemetry()` contract untouched and passing the strict `Proxy` write-trap test across all 4 vehicles.
  - **Steady-idle zero scheduling:** Muscle skips I4 `decel`/`boost`/`bov` computation completely, preserving v0.10.0's exact update cadence and zero-automation steady idle.

### Audio Lifecycle Checks Verified

- Autoplay & gesture gating: menu creates zero `AudioContext` instances; first user gesture creates one shared `AudioContext`.
- Pause/resume, focus/visibility loss, mute/unmute, effects/music volume sliders, restart gate dip, finish fade, and `dispose()` all silence and release every source cleanly.
- Rapid multi-vehicle swap stress test (`muscle → roadster → street → sport → muscle → sport`) verified `contextsCreated === 1`, `coyoteLoads === 1`, and `0` unstopped/leaked audio nodes after disposal.
- Zero new tracked audio files added (`test/publish.test.mjs` verified).
