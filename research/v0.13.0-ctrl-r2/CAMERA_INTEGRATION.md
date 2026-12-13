# Gameplay Camera Integration

## Modes

The modes are the accepted CTRL-R0A research cameras. The projection code is byte-identical to the research code, with only the ids renamed (see [RESEARCH_PROVENANCE.md](RESEARCH_PROVENANCE.md)). **Dynamic and Look-Ahead are not retuned.**

| Player name | Id | Research | Behaviour (research parameters, at 1280×800) |
| --- | --- | --- | --- |
| Classic | `classic` | Z0 | Exact v0.12.0 arithmetic: zoom 12.11 → 8.63 px/m, 0.75 s lead, 28 m cap, follow 5/s. This is also the renderer's built-in default before presentation settings are applied. |
| Moderate | `moderate` | Z1 | 1.15× Classic zoom (~15% closer), 0.72 s lead, 24.5 m cap, elliptical HUD-safe clamp (0.42 half-width, 0.40 half-height) |
| Close | `close` | Z2 | 1.30× (~30% closer), 0.68 s lead, 21.5 m cap, clamp 0.40 / 0.36 |
| Dynamic | `dynamic` | Z3 | Smoothstep zoom 15.2 → 8.8 px/m (+32% slow, +7% fast, 10% deadband). Asymmetric anti-pump: out at 1.85/s (max 3.6 px/m/s), in at 0.95/s (max 1.9 px/m/s). |
| Look-Ahead | `look-ahead` | Z4 | 1.22× (~22% closer). Stabilized travel-direction gimbal: velocity-anchored, so drifts never look sideways. Circuit apex preview: up to 28% blend, 16–42 m ahead. Spin-out pullback, calm reverse lead (≤ 5.5 m), slew limit 36 m/s, elliptical clamp 0.52 / 0.42. |

Under `prefers-reduced-motion`, Dynamic uses a gentler zoom range (13.8 → 9.4 px/m) and slower rates. Look-Ahead uses a smaller clamp (0.36 / 0.30), shorter leads, a slower gimbal and slew, and no apex preview. Moderate and Close have no motion-dependent terms. The browser suite (§17) confirms that Look-Ahead leads less under reduced motion while the simulation fingerprint stays identical. No cinematic effects (shake, roll or FOV kicks) were added.

## Common interface

```
src/camera.js   stepCamera(cam, state, { cameraId, car, pose, dt, width, height, game, reducedMotion, topSpeed })
                effectiveZoomFor(id, speedRatio, height, reducedMotion)   // pure reference helper
                createCameraState() / resetCameraState()
src/render.js   setCameraMode(renderer, id)   // validates; returns false for unknown ids
                cameraSnapshot(renderer)      // read-only telemetry for tests
```

- `stepCamera` writes only `cam.x`, `cam.y`, `cam.zoom` and its own smoothing state. It reads `car`, `pose` and `game` and never writes to them.
- A mode switch seeds the smoothing from the current offset, so the view never jumps.
- `dt = 0` has no side effects on the camera.
- `main.js` makes exactly one call, `setCameraMode(renderer, resolved.camera)`, from `applyPresentation` whenever the resolved presentation changes. No mode-specific camera code exists anywhere else.

## Coverage by game mode

Every driving mode draws through the same `drawFrame → updateCamera → stepCamera` path, so the chosen camera applies to all of them with no per-mode branches in `main.js`.

| Mode | Camera applies | Mode-specific behaviour (inside `camera.js`, all from research) |
| --- | --- | --- |
| Circuit (all circuits) | Yes | Look-Ahead apex preview on the circuit centreline |
| Circuit Tour rounds | Yes | Same as Circuit. The Tour HUD stays clear (research §96). |
| Practice Pad | Yes | Open pad (`track.pad`): no apex preview |
| Gymkhana (incl. Dockyard Slalom) | Yes | Ready-state focus framing kept in every mode. Moderate to Look-Ahead keep the car out of Classic's 23 px left-edge pinning on Dockyard Slalom. |
| Getaway: Get the Footage | Yes | Urban layout: no apex preview. The pursuit edge arrow appears when the police car is outside a tighter frame (research §98). |
| Getaway: Getaway Driver | Yes | As Get the Footage |
| Driving lessons (tutorial) | Yes | As Practice Pad or Circuit, depending on the lesson stage |

**Documented exceptions (fixed framings, not gameplay cameras):**
- The title-screen backdrop (`drawTitleScene`) uses its own fixed view.
- The Garage paddock showcase uses its own preview canvas.

The gameplay camera never applied to either in v0.12.0 or in the research, and neither changes here.

## Invariants: what a camera change cannot do

| Invariant | Evidence |
| --- | --- |
| No restart, physics reset, timing or scoring change | Browser §11: four camera changes while paused leave `ticks`, `runTime`, car state, laps and scoring identical, and the run resumes normally |
| Simulation identical under every camera | Browser §12: the same scripted 480-tick drive gives **one identical fingerprint** under all 5 cameras plus a mid-run change, in Chromium and Firefox. Unit test: 2,400 ticks on Switchback give an identical simulation under every mode, and with the mode switched every 200 ticks. |
| Paused simulation never advances | Browser §11 (Options and the controls reference both opened while paused) |
| No injected input | Camera code reads input nowhere. Options radio changes swallow repeats (`main.js` options keydown). |
| Ghosts, collisions, laps, records unaffected | The camera module imports nothing from the simulation. Simulation, persistence and ghost modules are byte-identical to `5680bba`. |
| Reduced motion respected | Browser §17; unit research-framing test |

## Defaults

- Desktop: **Dynamic**. Handheld (Steam Deck detected, or Handheld chosen): **Look-Ahead**.
- A player who wants the v0.12.0 view chooses **Classic**.
- Defaults are resolved, never stored (see [PREFERENCE_PERSISTENCE.md](PREFERENCE_PERSISTENCE.md)).
