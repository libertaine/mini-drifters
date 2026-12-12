# ARCH-R0 Observations (no extraction done)

CTRL-R2 did **not** extract a coordinator from `main.js`, as the task required. These notes record what the integration showed about where a future split would pay off. They are observations, not changes. Nothing here is a commercial design.

## What integrating presentation into `main.js` showed

1. **Screen state is spread across many flags.** "Which sheet is showing" is derived from `optionsOpen`, `helpOpen`, `picker`, `tourScreen`, `game.paused`, `game.state` and now two controller-UI modals. CTRL-R2 added `currentScreenId()` and `controllerUi.activeModalScreenId()` to answer the question in one place, but the flags remain the source of truth. A future screen-stack coordinator, where push and pop own focus and Back, would remove most of `syncScreens`, `controllerSheet` and the per-sheet Escape handling.
2. **Focus policy has three homes.** `settleFocus` and opener restoration handle Options and Help, `preferredInitialFocus` handles newly shown sheets (CTRL-R2), and each picker has its own `pickerStops`. One focus service could own all three.
3. **Controller and keyboard menu navigation duplicate structure, not logic.** `menuControls()` (controller stops) and the keydown branches walk the same sheets with different lists. A per-sheet "stops" declaration shared by both paths would remove the duplication. CTRL-R2 kept the existing split rather than redesigning it.
4. **Presentation is already a clean seam.** `presentation.js` plus `applyPresentation()` is a single entry point. A later split can move `applyPresentation` and the controller section, about 350 lines, into a module with no change to the simulation.
5. **The HUD update is the hottest shared path.** `updateHud` now also runs the guidance observer and the driving UI update. Both are cheap, measured in [PERFORMANCE_COMPARISON.md](PERFORMANCE_COMPARISON.md). A HUD coordinator would make their order explicit.
6. **Menu renderers mix storage and wording.** `showTourMenu()` reads and reconciles Tour storage and then renders. Calling it only to reword for a new device silently settled a Tour removed in another tab (finding R2-17). CTRL-R2 now re-renders from the last view instead. A view-model per sheet, built by the storage path and rendered by a pure function, would make that separation structural.
7. **The standalone hint path is minimal and general.** One constant script per page load could carry other platform facts later, such as an Exit capability for CTRL-R3, without a preload. Any such extension must keep the two rules: constant scripts and origin gating.

## Candidate seams, smallest risk first

| Seam | Lines in `main.js` today (approx.) | Depends on |
| --- | --- | --- |
| Presentation and controller UI wiring | 350 (Controller section) | presentation, controller-ui, input-modality |
| Options sheet | 30 plus radio and ghost helpers | audio, ghost preferences, presentation-options-ui |
| Screen and focus stack | spread across `syncScreens`, keydown, `controllerSheet` | everything that opens a sheet |
| Circuit Tour flow | 660 (Tour section) | tour, tour-store, tour-ui |

Recommendation for whoever runs ARCH-R0: start with the screen and focus stack. Every later UI feature, including CTRL-R3 Exit and lifecycle, touches it.

## Commercial-transition observations (task §19; input to ARCH-R0, no commercial work done)

| Topic | Observation from CTRL-R2 |
| --- | --- |
| Camera abstraction and reuse | `camera.js` has no DOM access and owns no game state: `createCameraState`, `stepCamera(cam, state, { cameraId, car, pose, dt, width, height, game, reducedMotion })` and `effectiveZoomFor(cameraId, speedRatio, height, reducedMotion)` work over a mode table (`CAMERA_MODES`) and only read the car and game they are given. Five modes share one interface, so another game could reuse the module unchanged. The research parameters are frozen there (provenance hash in [RESEARCH_PROVENANCE.md](RESEARCH_PROVENANCE.md)). |
| Input modality abstraction | `input-modality.js` is a pure tracker with injected time. It reads the same pad snapshot as driving but feeds no input, so it can move to another game with its thresholds and tests. |
| Configurable presentation profiles | `presentation-profile.js` resolves defaults from (profile, detection, saved choice) with no I/O. New profiles (for example a TV profile) are table rows plus one detection rule. |
| Renderer limitations | `render.js` takes the camera state by argument, but zoom, look-ahead and the HUD remain canvas-2D specific. A different renderer would need a camera-to-view adapter; the camera itself would not change. |
| Platform-specific presentation | The only platform fact is the standalone DMI hint, delivered as a constant script and origin-gated. Adding facts needs no preload, but each must keep those two rules. |
| Menu extensibility | Options rows are declared in `index.html` and wired by a small module (`presentation-options-ui.js`). Focus and Back still live in `main.js` (points 1 to 3 above); that is the main cost of adding screens. |
| Settings persistence architecture | Each concern owns one versioned key with a pure validator and no startup writes (`presentation-preferences.js`, `controller-guidance.js`). Save bundles are allow-listed, so new keys need a deliberate bundle-format decision (finding R2-06). |
| Existing coordinator coupling | `main.js` remains the coordinator for screens, focus, input and the Tour flow; CTRL-R2 added about 330 lines to it. See the seams table above. |
| Potential performance constraints | The per-frame additions (modality tracking, guidance observer, prompt context) measure in [PERFORMANCE_COMPARISON.md](PERFORMANCE_COMPARISON.md). The canvas renderer, not the presentation layer, sets the frame budget; Steam Deck frame pacing is still unmeasured (finding R2-11). |
