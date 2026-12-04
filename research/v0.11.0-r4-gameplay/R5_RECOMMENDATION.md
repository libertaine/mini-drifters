# Mini Drifters v0.11.0 — R5 Release Readiness Recommendation

## Current Status

R4 completes all four-vehicle gameplay integration, downgrade-safe Circuit Tour persistence, competition calibration across Circuit Tour / Gymkhana / Getaway, and full qualification testing on `feature/v0.11.0-r4-gameplay`.

R4 is currently paused at the **two required gates before R5**:
1. **Owner human gameplay & calibration acceptance** (`HUMAN_ACCEPTANCE.md`).
2. **Focused independent verification** of the new R4 Circuit Tour storage, downgrade safety, and competition calibration (`INDEPENDENT_REVIEW_HANDOFF.md`).

## Recommended Scope for R5 (Final Release Candidate & Production Release Preparation)

Once both R4 gates are explicitly approved, R5 should remain tightly bounded to release finalization (zero new features or physics changes):

1. **Apply Any Owner-Requested Calibration Tweaks from R4 Playtesting:**
   - Specifically watch for owner feedback on **Roadster Pro Tour (`1.70×` PAR)** feel, **Roadster One Drift Classic (`475`)**, and **Downtown Showmanship Gold** targets across Roadster/Street/Sport.
   - Any post-feedback numerical tweak in `VEHICLE_PAR`, `VEHICLE_MEDAL_TARGETS`, `VEHICLE_URBAN_TARGETS`, or `VEHICLE_PURSUER_OVERRIDES` must be re-verified with unit tests and full qualification.
2. **Version Bump & Release Documentation:**
   - Update `package.json`, `index.html` (`<title>`, `.release-version`), `README.md`, and `docs/` (`CIRCUIT-TOUR.md`, `GYMKHANA.md`, `GETAWAY.md`, `RECORDS.md`, etc.) from `v0.10.0` to `v0.11.0`, documenting the four-car lineup, Garage, per-vehicle records/ghosts/Tour namespaces, and calibrated medals.
   - Review `docs/ANALYTICS.md` and `test/publish.test.mjs` to ensure deployed allowlists, attribution files, and privacy disclosures remain 100% accurate for `v0.11.0`.
3. **Final Pre-Merge Integration & Qualification:**
   - Re-verify clean merge path onto production `main` (`9cfffde`) without unintended changes to untouched subsystems.
   - Run one clean, unbroken `npm run test:qualify` on the exact `v0.11.0` release candidate commit.
   - Obtain final owner release sign-off before merging to `main`, tagging `v0.11.0`, and deploying to GitHub Pages.

## Explicitly Out of Scope for v0.11.0 (Defer to Post-v0.11.0 Backlog)

- Additional vehicles, circuits, Gymkhana challenges, or Getaway cities.
- Redesigning R3's shared non-Muscle save keys (`mini-drifters-vehicle-*-v1`) — accepted documented limitation.
- Resolving the pre-existing accepted Dockyard chicane concrete-cut TODO (`test/environment.test.mjs`).
- Online leaderboards, cloud sync, or multiplayer.
