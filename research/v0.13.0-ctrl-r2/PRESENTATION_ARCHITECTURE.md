# Presentation Architecture

## Modules

```
                           ┌──────────────────────────────┐
  desktop/main.cjs ──hint──▶ presentation-profile.js      │  pure: profiles, defaults, hint validation,
  (DMI, app:// only)       │  resolvePresentation()        │  precedence; no DOM, no storage
                           └──────────────▲───────────────┘
                                          │
  localStorage ◀── presentation-preferences.js ◀── presentation.js  (coordinator: choices, restore,
  mini-drifters-presentation-v1              (read/write)     │        hint event, onChange)
                                                              │ onChange(resolved)
                                                              ▼
                     main.js  applyPresentation(resolved) ── one function
                       │                 │                       │
          setCameraMode(renderer, id)  controllerUi.applyStyle  presentationOptions.show()
                       │                 │                       │
                 render.js → camera.js   controller-ui.js        presentation-options-ui.js
                 (stepCamera, pure)      (footer, HUD guidance,  (Options radio rows, notes,
                                          reference, confirm)     Restore, Controller layout)
                                                 ▲
       input-modality.js ── device ──────────────┘   controller-prompts.js (glyphs, prompt tables,
       (InputDeviceTracker: research thresholds)      action inventory: names buttons, never maps them)
                                                     controller-guidance.js (risk label, mastery;
                                                      observes game read-only; mini-drifters-guidance-v1)
```

| Module | Kind | Depends on | Never touches |
| --- | --- | --- | --- |
| `camera.js` | pure | nothing | DOM, storage, simulation state |
| `presentation-profile.js` | pure | nothing | DOM, storage |
| `presentation-preferences.js` | storage | `camera.js`, `presentation-profile.js`, `controller-prompts.js` (id lists) | every other key |
| `presentation.js` | coordinator | the three above | the simulation |
| `input-modality.js` | stateful, no DOM | nothing | input mappings (it only labels the active device) |
| `controller-prompts.js` | data and pure functions | nothing | input mappings |
| `controller-guidance.js` | observer | `tuning.js`, `scoring.js` (read-only helpers) | game state (reads only), timing, scoring |
| `controller-ui.js` | DOM | prompts, guidance | the simulation, storage (except through the guidance store) |
| `presentation-options-ui.js` | DOM | profile, camera, prompts (labels) | storage (only through `presentation.js`) |

## Rules this design keeps

- **One way in.** Every presentation change, whether a choice in Options, Restore, or the standalone hint arriving after load, goes through `presentation.js` and reaches the page as a single `applyPresentation(resolved)` call. Nothing else sets the camera or the style.
- **No forks.** Browser and standalone run the same files. The only standalone difference is whether the hint ever arrives.
- **No research switches.** No URL fragment, key, flag or hidden control selects a research variant.
- **Presentation never feeds the simulation.** The camera, prompts, modality and guidance modules are never imported by `game.js`, `physics.js` or any simulation module. Simulation modules are byte-identical to `5680bba`, and the browser parity check (§12) proves the result is the same.
- **Names are not mappings.** Controller styles change glyphs, copy, focus treatment and guidance. `controller.js`, the arbiter and `CODE_TO_KEY` are untouched, and the browser suite (§14) drives the same mapping under every style.

## `main.js` footprint

`main.js` changed by **+343 / −36 lines** against `5680bba`; the research diff was +500 / −31.

- **New "Presentation" section (~60 lines):** creates the modality tracker, the guidance store and observer, and the presentation coordinator.
- **Controller section rewritten in place (~350 lines):** device-aware copy, capture listeners, `applyPresentation`, focus hints, modal delegation, and `pollController` with the menu stick merged into the existing menu navigation.
- **Small hooks:** `updatePrompt` (start-card aware), `updateHud` (guidance), `syncScreens` (initial focus), Tour retire (confirm), `openOptions` (`show()`), and the test hook.

There are no new per-mode branches, and no `if (style === …)` chains outside `controller-ui.js`. `main.js` has three single-line style checks:
- the Tour retire confirm, which Minimalist skips;
- clearing the Adaptive Arcade live stick diagram when another style is chosen;
- feeding that diagram while the reference is open.

The guidance observer receives the style as a parameter.

## What stayed out (ARCH-R0)

No coordinator was extracted from `main.js`, as the task required. Observations for a future split are in [ARCH_R0_OBSERVATIONS.md](ARCH_R0_OBSERVATIONS.md).
