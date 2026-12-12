# ARCH-R0 Observations (no extraction done)

CTRL-R2 did **not** extract a coordinator from `main.js`, as the task required. These notes record what the integration showed about where a future split would pay off. They are observations, not changes. Nothing here is a commercial design.

## What integrating presentation into `main.js` showed

1. **Screen state is spread across many flags.** "Which sheet is showing" is derived from `optionsOpen`, `helpOpen`, `picker`, `tourScreen`, `game.paused`, `game.state` and now two controller-UI modals. CTRL-R2 added `currentScreenId()` and `controllerUi.activeModalScreenId()` to answer the question in one place, but the flags remain the source of truth. A future screen-stack coordinator, where push and pop own focus and Back, would remove most of `syncScreens`, `controllerSheet` and the per-sheet Escape handling.
2. **Focus policy has three homes.** `settleFocus` and opener restoration handle Options and Help, `preferredInitialFocus` handles newly shown sheets (CTRL-R2), and each picker has its own `pickerStops`. One focus service could own all three.
3. **Controller and keyboard menu navigation duplicate structure, not logic.** `menuControls()` (controller stops) and the keydown branches walk the same sheets with different lists. A per-sheet "stops" declaration shared by both paths would remove the duplication. CTRL-R2 kept the existing split rather than redesigning it.
4. **Presentation is already a clean seam.** `presentation.js` plus `applyPresentation()` is a single entry point. A later split can move `applyPresentation` and the controller section, about 350 lines, into a module with no change to the simulation.
5. **The HUD update is the hottest shared path.** `updateHud` now also runs the guidance observer and the driving UI update. Both are cheap, measured in [PERFORMANCE_COMPARISON.md](PERFORMANCE_COMPARISON.md). A HUD coordinator would make their order explicit.
6. **The standalone hint path is minimal and general.** One constant script per page load could carry other platform facts later, such as an Exit capability for CTRL-R3, without a preload. Any such extension must keep the two rules: constant scripts and origin gating.

## Candidate seams, smallest risk first

| Seam | Lines in `main.js` today (approx.) | Depends on |
| --- | --- | --- |
| Presentation and controller UI wiring | 350 (Controller section) | presentation, controller-ui, input-modality |
| Options sheet | 30 plus radio and ghost helpers | audio, ghost preferences, presentation-options-ui |
| Screen and focus stack | spread across `syncScreens`, keydown, `controllerSheet` | everything that opens a sheet |
| Circuit Tour flow | 660 (Tour section) | tour, tour-store, tour-ui |

Recommendation for whoever runs ARCH-R0: start with the screen and focus stack. Every later UI feature, including CTRL-R3 Exit and lifecycle, touches it.
