# Visual Comparison

All captures are headless Chromium 156 on the Windows development host, with mocked frame time so every pose is deterministic. Files are in `D:\Projects\_scratch\mini-drifters\ctrl-r2\evidence\`; their hashes are in [EVIDENCE_MANIFEST.md](EVIDENCE_MANIFEST.md).

## 1. Faithfulness to the accepted research runtime (`79307c4`)

`tools/compare-research-canvas.mjs` drives the same keyboard script, 291 frames from the grid into a drift, in two builds:

- the research build, served read-only from its worktree, with `#treatment=treatment-b&camera=zN`;
- the production candidate, with the matching gameplay camera saved.

`Math.random` (smoke and tyre effects) is seeded identically in both. It then compares the game canvas pixel by pixel, plus the simulation state and the camera state.

| Research → production | 1280×800 canvas pixels differing | 1024×600 canvas pixels differing | Simulation | Camera state (all fields but the renamed id) |
| --- | --- | --- | --- | --- |
| Z0 → Classic | 0 / 1,024,000 | 0 / 614,400 | identical | identical |
| Z1 → Moderate | 0 | 0 | identical | identical |
| Z2 → Close | 0 | 0 | identical | identical |
| Z3 → Dynamic | 0 | 0 | identical | identical |
| Z4 → Look-Ahead | 0 | 0 | identical | identical |

At these poses, production draws exactly what the owner evaluated (`evidence/research-canvas-comparison.json`). The first, unseeded run differed by 1.9–3.6 % of pixels. The cause was the random smoke particles, which also differ between two runs of the same build; seeding removed the difference entirely.

## 2. Against published v0.12.0 (`5680bba`)

The same tool, run against the v0.12.0 snapshot (`evidence/baseline-canvas-comparison.json`):

| Production camera | Pixels differing from v0.12.0 (1280×800) | Simulation vs v0.12.0 |
| --- | --- | --- |
| Classic | **0** (also 0 at 1024×600) | identical |
| Moderate | 52 % | identical |
| Close | 71 % | identical |
| Dynamic | 50 % | identical |
| Look-Ahead | 68 % | identical |

Classic is v0.12.0's camera, pixel for pixel. The other four reframe the same simulation, as intended.

## 3. Screenshot sets

| Set | Count | What it shows |
| --- | --- | --- |
| `visual-candidate/candidate-drift-<camera>-<size>` | 20 | Each camera at one drift pose, at 1024×600, 1280×720, 1280×800 and 1920×1080 |
| `visual-candidate/candidate-{title,options,startline,pause}-<style>-{kbd,pad}-<size>` | 96 | Minimalist, Native Console and Adaptive Arcade, by keyboard and by controller, at all four sizes. The pad shots re-assert the controller after keyboard steps and pause with the Menu button |
| `visual-candidate/candidate-controls-reference-<style>-<size>` | 6 | The controller layout reference in each style, at 1280×800 and 1024×600 |
| `visual-candidate/candidate-{options,drift}-profile-{auto,handheld,desktop}-1280x800` | 6 | Desktop fallback (Dynamic), manual Handheld (Look-Ahead) and manual Desktop |
| `visual-candidate/candidate-{practice,gymkhana-ready}-<camera>-1280x800` | 6 | Practice Pad and a Gymkhana grid under Dynamic, Look-Ahead and Classic |
| `visual-candidate/candidate-deck-browser-{title,driving}-1280x800` | 2 | Steam Deck browser configuration (SteamOS Chrome user agent, a pad): Desktop fallback, driving by pad |
| `visual-baseline/baseline-*` | 38 | The same title, Options, start line, Pause, drift, practice and Gymkhana views in v0.12.0, for side-by-side review |
| `standalone-presentation/standalone-{title,options,driving}-<size>` | 12 | Electron harness at exact content sizes 1024×600 to 1920×1080 |

## 4. What a reviewer will see

- **Options** gains a second column, **Camera & Display** and **Controls & Interface**, with notes in player words ("Handheld defaults, as chosen here.", "About 22% closer, framing where the car is travelling and the next bend. Handheld default."). The radio, volume and ghost column is unchanged. No research names appear (checked by `ctrl-r2-browser` §3).
- **Native Console** (default): a full-width prompt bar with the active device's keys or Steam Deck glyphs, a start-line quick-control card ("R2 Gas · L2 Brake / Rev · L Steer · A Tap Drift · ≡ Pause"), and HUD quick chips (X Ghost, Y Radio, ≡ Pause) with a controller. The keyboard versions show ↑, ↓, ←→, Space and P.
- **Minimalist**: a compact footer chip and a two-line start-line reminder for the first runs.
- **Adaptive Arcade**: live prompts, a risk-versus-bank label, and a live stick diagram in the reference. Its coaching recedes as the eight skills are learned.
- **Pause** gains a **Controls** button. With a controller, Resume is focused. With a keyboard, nothing is focused until Tab (R2-16).
- **HUD and gameplay** are otherwise unchanged. The pill reading "CLASSIC" in the HUD is the handling mode, as in v0.12.0.

Known visual limitation: R2-20 (Options scroll below 600 px height). R2-09 (title handling summary at 1024×600) is pre-existing.
