# Mini Drifters v0.11.0 — Release File & Publishing Inventory

## 1. Changed-File Inventory: Accepted R4 (`5b082f9`) → Qualified R5A Candidate (`5f5a3d3`)

### Frozen Production JavaScript (`src/`)

```
git diff --stat 5b082f9..5f5a3d3 -- src/
(empty — 0 files changed, 0 insertions, 0 deletions)
```

Every single gameplay, physics, vehicle, rendering, audio, Garage, Tour, Gymkhana, Getaway, and persistence module under `src/` is **byte-for-byte identical** to the owner-accepted and independently verified R4 commit `5b082f9cee4a26afafedf82d6c7f64fa8af27dcb`.

### Complete Diff `aa0155e..5f5a3d3` (All R5A Changes vs R4 Evidence HEAD)

| Category | Status | File | Purpose |
|---|---|---|---|
| **Release Metadata** | `M` | `package.json` | Version `"0.10.0"` → `"0.11.0"` |
| **Release Metadata** | `M` | `index.html` | `<title>Mini Drifters v0.11.0</title>` & `<span class="release-version">v0.11.0</span>` |
| **CI Config** | `M` | `scripts/ci/test-plan.config.mjs` | Register `CHANGELOG.md` under Tier 1 `docs` rule |
| **Tests (F-1)** | `A` | `test/support/v010-provenance.mjs` | Pinned cryptographic v0.10.0 fixture verifier & live checkout commit-pinning resolver |
| **Tests (F-1)** | `A` | `test/v010-provenance.test.mjs` | Positive & negative tamper-detection tests (kills `m10`, `m11`, coordinated tamper, etc.) |
| **Tests (F-1 & F-5)** | `M` | `test/gameplay-r4.test.mjs` | Wire F-1 provenance verifier + add permanent F-5 (`m5`, `m8`, `m8b`) save-safety regression tests |
| **Tests (F-1)** | `M` | `test/persistence-r3.test.mjs` | Wire F-1 provenance verifier & commit-pinned live-checkout cross-check |
| **Tests (Version)** | `M` | `test/publish.test.mjs` | Assert `index.html` `<title>` and `.release-version` match `package.json` version |
| **Release Docs** | `A` | `CHANGELOG.md` | Concise player-oriented changelog (v0.11.0 + v0.1.0–v0.10.0) |
| **Release Docs** | `A` | `docs/RELEASE-v0.11.0.md` | Complete v0.11.0 release notes, compatibility, and known limits |
| **README & Media** | `M` | `README.md` | Full v0.11.0 refresh (four-car lineup, Garage, Tour, Gymkhana, Getaway, links) |
| **README & Media** | `M` | `docs/media/title_screen.png` | Refreshed v0.11.0 title-screen capture (`1366×768`, `236.9 KiB`) |
| **README & Media** | `A` | `docs/media/garage.png` | Four-car production Garage capture (`1366×768`, `365.7 KiB`) |
| **README & Media** | `M` | `docs/media/mini_drifter1.gif` | Refreshed 4-vehicle + Circuit Tour gameplay GIF (`700×394`, `5.75 MiB`) |
| **Project Docs** | `M` | `docs/ROADMAP.md` | v0.11.0 milestones, known limitations, deferred backlog, uncommitted ideas |
| **Project Docs** | `M` | `docs/CIRCUIT-TOUR.md` | Multi-vehicle Tour, per-vehicle keys, F-2 calibration explanation, F-4 note |
| **Project Docs** | `M` | `docs/RECORDS.md` | Four-vehicle persistence table, downgrade safety, shared non-Muscle key note |
| **Project Docs** | `M` | `docs/GHOST.md` | Per-vehicle ghost keys, silhouettes, 56-slot worst-case quota note |
| **Project Docs** | `M` | `docs/GYMKHANA.md` | 4-vehicle calibrated medal targets & F-3 Roadster One Drift Classic note |
| **Project Docs** | `M` | `docs/GETAWAY.md` | 4-vehicle pursuit caps & Showmanship medal target table |
| **Project Docs** | `M` | `docs/GETAWAY-DRIVER.md` | Per-vehicle completion counts & chase pursuit cap note |
| **Project Docs** | `M` | `docs/GAMEPLAY-AUDIO.md` | Multi-vehicle audio overview (Coyote V8 + Roadster/Street/Sport I4) |
| **Project Docs** | `M` | `docs/CONTROLLERS.md` | Garage D-pad vehicle navigation |
| **Project Docs** | `M` | `docs/DEVELOPMENT.md` | New v0.11.0 modules & 5 new browser suites |
| **Project Docs** | `M` | `docs/CI-TESTING.md` | Updated 33-suite parallel group inventory |
| **R4 Docs (F-2/F-3/N-1)** | `M` | `research/v0.11.0-r4-gameplay/CIRCUIT_TOUR_CALIBRATION.md` | F-2 adapted vs plain methodology correction, Muscle baseline & restart tables |
| **R4 Docs (F-2/F-3)** | `M` | `research/v0.11.0-r4-gameplay/CALIBRATION_METHODOLOGY.md` | F-2 methodology wording fix & F-3 Roadster weave exception |
| **R4 Docs (F-3)** | `M` | `research/v0.11.0-r4-gameplay/GYMKHANA_CALIBRATION.md` | Formalized F-3 accepted documented limitation wording |
| **R4 Docs (Acceptance)** | `M` | `research/v0.11.0-r4-gameplay/HUMAN_ACCEPTANCE.md` | Recorded official 10/10 R4 owner acceptance & 5/5 Tour entertainment |
| **R4 Docs (N-1)** | `M` | `research/v0.11.0-r4-gameplay/INDEPENDENT_REVIEW_HANDOFF.md` | Corrected production file count ("13 production files") |

*(The subsequent R5A evidence commit adds files strictly under `research/v0.11.0-r5a-release/`, with zero diff outside `research/`.)*

---

## 2. Prospective Production GitHub Pages Publishing Inventory (`_site`)

Generated and verified directly from commit `5f5a3d3` using [`harness/verify-pages-publishing.mjs`](harness/verify-pages-publishing.mjs) matching the exact copy commands in `.github/workflows/ci.yml` (`results/publishing-inventory.json`, `logs/publishing.log`):

- **Total Published Files:** **81 files**
- **Total Published Payload Size:** **`4,213,823 bytes` (`4.019 MiB`)**
- **Breakdown:**
  - Root page & styles (`2` files): `index.html` (`26,578 B`), `style.css` (`65,119 B`)
  - Production JavaScript modules (`68` files under `src/*.js`, including all v0.11.0 modules: `vehicles.js`, `vehicle-physics.js`, `vehicle-render.js`, `vehicle-audio.js`, `vehicle-preferences.js`, `spinout-policy.js`, `garage-ui.js`, `session-config.js`, `tour.js`, `tour-store.js`, `tour-ui.js`, `medals.js`, `getaway-urban.js`, `getaway-driver.js`, `analytics.js`, `analytics-tracker.js`, plus all circuit, scenery, physics, scoring, ghost, and audio modules)
  - Audio assets (`7` files): `audio-lab/assets/tire-foley.mp3`, `audio-lab/assets/busted-voice.wav`, `audio-lab/assets/ATTRIBUTION.md`, and the 4 authorized `audio-lab/assets/coyote-local/{idle,mid,load,high}.wav` loops
  - Radio assets (`4` files): `radio/ATTRIBUTION.md` and the 3 provisional station tracks under `radio/test-tracks/*.wav`

*(Note: `2 + 68 + 7 + 4 = 81` files; full path + byte + SHA-256 manifest is stored in [`results/publishing-inventory.json`](results/publishing-inventory.json).)*

### Exclusion & Runtime Serving Verification

- **Excluded from `_site` (0 leaked files):** `research/**`, `test/**`, `docs/**`, `scripts/**`, `.github/**`, `.git/**`, `audio-lab/*.{html,js,css}`, unused `engine-{low,high}.wav`, private Mustang masters, `package.json`, `server.mjs`, `README.md`, `CHANGELOG.md`, `Start Game.cmd`, and all independent review evidence.
- **HTTP 404 probes under `/mini-drifters/`:** `research/v0.11.0-r4-gameplay/REPORT.md`, `test/support/v010/MANIFEST.json`, `docs/RELEASE-v0.11.0.md`, `audio-lab/index.html`, `package.json`, and `server.mjs` all returned **404**.
- **Live serving in Chromium (`156.0.8078.4`) & Firefox (`157.0`):**
  - `document.title` === `"Mini Drifters v0.11.0"` (both engines)
  - `.release-version` === `"v0.11.0"` (both engines)
  - `.tagline` === `"FOUR DRIFT CARS. ZERO GOOD IDEAS."` (both engines)
  - Garage opened (`V`), Sport + Power selected, `EXTENDED RECOVERY` badge visible, Circuit Tour Round 1 launched and driven cleanly in both engines
  - Console errors: `0` · Page errors: `0` · 4xx/5xx responses: `0` · External requests: `0` (analytics properly gated off on localhost; `test/publish.test.mjs` and `test/analytics-browser.mjs` confirm intact published analytics behavior).
