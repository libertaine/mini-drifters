# Mini Drifters v0.11.0 — Targeted R5A Owner Release-Readiness Review

## Review Status

**PENDING EXPLICIT OWNER FEEDBACK.**  
*(Do not mark complete, merge, tag, release, or deploy until explicit owner feedback and R5B authorization are given.)*

- **Branch:** `release/v0.11.0`
- **Locally Qualified Candidate Commit:** `5f5a3d3599db1e5610caa68338bf41a19164fc57`
- **Local Release Preview URL:** `http://127.0.0.1:4350/`
- **Production `main` (`D:\Projects\mini-drifters`):** Untouched at published v0.10.0 (`9cfffde`).
- **Scope Note:** Completed R4 human acceptance (`10 / 10 PASS`, Circuit Tour entertainment `5 / 5`) remains fully valid because `git diff 5b082f9..5f5a3d3 -- src/` is empty. **No full re-test of Muscle, Street, Sport, Garage, Gymkhana, or Getaway is needed.**

---

## Targeted Three-Item Owner Checklist (~5–10 Minutes)

### 1. Roadster Club Sprint Competition Feel (R4-V Finding F-2)

**Why this single check is requested:** Independent R4-V verification confirmed all `42 / 42` non-Muscle `VEHICLE_PAR` targets reproduce exactly, but noted that Roadster's PAR used vehicle-adapted scripted drivers (`+2.2 m/s²` lateral cornering, `+0.10 s` handbrake tap, lifting targets ~24.8% over plain v0.9.0 scripted tiers). Only real human play can tell whether Roadster Club Sprint feels right as shipped.

**How to test:**
1. Open `http://127.0.0.1:4350/` in a desktop browser (use a Private/Incognito window if you want to leave your regular browser saves untouched).
2. Press **V** (or click **Garage**), select **Roadster**, and choose **Classic** (and optionally try **Power** too).
3. Open **Circuit Tour** and start a **Sprint Tour · Club** (4 rounds).
4. Drive at your normal skill level (use Joker and restarts naturally as you would in any championship).
5. **Question:** Does Roadster Club Sprint competition feel reasonable and fun as shipped?
   - If **yes** (or if you feel additional calibration is unnecessary), confirm **PASS — no retune needed**.
   - If you find Roadster Club Sprint **unacceptably harsh or unfair**, report that and we will stop and present a narrowly scoped remediation proposal (including F-4 versioning review) before changing any production code.

### 2. Updated README Screenshots & Multi-Vehicle Gameplay Animation

Inspect the proposed refreshed README media captured from the live R5A candidate (`README_MEDIA_REVIEW.md`):
- [`docs/media/title_screen.png`](../../docs/media/title_screen.png) (`1366×768`, `236.9 KiB`) — v0.11.0 title screen with `v0.11.0` badge and `FOUR DRIFT CARS. ZERO GOOD IDEAS.`
- [`docs/media/garage.png`](../../docs/media/garage.png) (`1366×768`, `365.7 KiB`) — four-car Garage showcasing all four silhouettes and Sport Power `EXTENDED RECOVERY`
- [`docs/media/mini_drifter1.gif`](../../docs/media/mini_drifter1.gif) (`700×394`, `5.75 MiB`, down from `13.53 MiB`) — 4-vehicle montage featuring Muscle (Original), Roadster (Switchback), Street Power (Dockyard), and Sport Power in Circuit Tour (Redline Mesa)

**Question:** Are the updated README screenshots and gameplay GIF satisfactory for publication?

### 3. Version Metadata & Release Presentation

1. On `http://127.0.0.1:4350/`, confirm the browser tab title displays **`Mini Drifters v0.11.0`**, the top-right badge displays **`v0.11.0`**, and the tagline displays **`FOUR DRIFT CARS. ZERO GOOD IDEAS.`**.
2. Skim [`README.md`](../../README.md), [`CHANGELOG.md`](../../CHANGELOG.md), and [`docs/RELEASE-v0.11.0.md`](../../docs/RELEASE-v0.11.0.md) (and release title *Four Drift Cars. Zero Good Ideas.*).

**Question:** Are the version display, release notes, and README presentation correct?

---

## Owner Decision Record *(To be completed only after explicit owner feedback)*

| # | Item | Owner Verdict | Notes |
|---|---|---|---|
| 1 | Roadster Club Sprint competition feels reasonable *(or report additional calibration unnecessary)* | _Pending_ | |
| 2 | Updated README screenshots and gameplay animation are satisfactory | _Pending_ | |
| 3 | Version and release presentation are correct | _Pending_ | |
| **Gate** | **Authorize R5B publication sequence (`R5B_PUBLICATION_PLAN.md`)?** | _Pending_ | |
