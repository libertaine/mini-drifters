# Mini Drifters v0.11.0 — Refreshed README Media Review

**Approval Status:** **APPROVED BY OWNER (PASS — 3/3 README media items on candidate `5f5a3d3` in `HUMAN_ACCEPTANCE.md`).** Media files remain byte-for-byte identical to `5f5a3d3`.

## 1. Captured Media Inventory (`docs/media/`)

All media below was captured directly from the live R5A candidate (`index.html` at `v0.11.0`, served via `startPagesServer`) in headless Chromium (`156.0.8078.4`) using [`harness/capture-readme-media.mjs`](harness/capture-readme-media.mjs) and actual `driftDriver` gameplay — zero fabricated artwork.

| File | Type | Dimensions | Size | Replaces / Adds | What It Shows |
|---|---|---|---:|---|---|
| [`docs/media/title_screen.png`](../../docs/media/title_screen.png) | PNG | `1366 × 768` | `242,552 B` (`236.9 KiB`) | Refreshes existing `title_screen.png` (was `551.8 KiB`) | Live v0.11.0 title screen showing `v0.11.0` badge, `FOUR DRIFT CARS. ZERO GOOD IDEAS.`, Classic/Power handling, `Tracks / Circuit Tour / Gymkhana / Getaway / Garage (Muscle · V)`, and red Muscle car drifting live with smoke. |
| [`docs/media/garage.png`](../../docs/media/garage.png) | PNG | `1366 × 768` | `374,512 B` (`365.7 KiB`) | New README Garage image | Production four-car Garage showing all 4 silhouettes (`Muscle V8`, `Roadster NA I4`, `Street 16V ITB`, `Sport Turbo I4`), Sport Power turntable preview with green `EXTENDED RECOVERY` badge, trait bars, and blue Sport drifting live on the right canvas. |
| [`docs/media/mini_drifter1.gif`](../../docs/media/mini_drifter1.gif) | Animated GIF | `700 × 394` (`12 fps`, 4-clip montage) | `6,026,831 B` (`5.75 MiB`) | Refreshes existing `mini_drifter1.gif` (was `13.53 MiB` — **57.5% smaller!**) | Actual gameplay montage showcasing all four vehicles' distinct silhouettes, tracks, and Circuit Tour: (1) **Muscle Classic** drifting Original (`36°` smoke, `×1.5` combo), (2) **Roadster Classic** carving Switchback (`ROADSTER · CLASSIC`), (3) **Street Power** sliding Dockyard past containers (`STREET · POWER`), (4) **Sport Power in Circuit Tour** on Redline Mesa (`ROUND 1/4 · JOKER ×2`, live rival target `Next: Dutch`, `SPORT · POWER`). |

## 2. Visual Verification & Sample Inspection Frames

Every static PNG and four midpoint frames + one post-optimization frame from `mini_drifter1.gif` were visually inspected directly:
- `media/gif-sample-clip1.png` — Muscle Classic on Original (red striped car, thick tyre smoke, `97 ×1.5` combo, `60 MPH`, `36°` drift)
- `media/gif-sample-clip2.png` — Roadster Classic on Switchback (emerald open-top convertible with visible cabin/rollbar, `ROADSTER · CLASSIC` badge)
- `media/gif-sample-clip3.png` — Street Power on Dockyard (white/black JDM hatch drifting past `HOOK` board and containers, `STREET · POWER` badge)
- `media/gif-sample-clip4.png` — Sport Power in Circuit Tour on Redline Mesa (blue coupe with `ROUND 1/4 · JOKER ×2`, `P6`, `Next: Dutch 6,271 · +6,272`, `SPORT · POWER` badge)
- `media/gif-optimized-check.png` — Post-`ffmpeg` palette optimization check confirming crisp typography and smooth shading at `5.75 MiB`

## 3. Link & Publishing Hygiene Check

- Automated README local-link check: **52 / 52 local links and embedded media paths resolved (`0` missing)** (`70` total links including external URLs).
- Publishing exclusion verified: `docs/media/*` is **not** copied into GitHub Pages `_site` (`verify-pages-publishing.mjs` confirmed `0` files under `docs/` in the 81-file published payload).
- No unnecessary large binary files or unrelated media were added; net binary footprint under `docs/media/` decreased by ~7.4 MiB compared to v0.10.0 `main` due to optimizing `mini_drifter1.gif` from `13.53 MiB` to `5.75 MiB`.
