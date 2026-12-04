# Mini Drifters v0.11.0 — R5B-L1 Cross-Platform Layout Correction Report

| Field | Value |
|---|---|
| **Release Version** | `v0.11.0` — *Four Drift Cars. Zero Good Ideas.* (version unchanged) |
| **Branch / PR** | `release/v0.11.0` · [PR #49](https://github.com/libertaine/mini-drifters/pull/49) |
| **Corrective Candidate Commit** | `1795c71cf616474816a1645dc4d77e2b4353efb3` |
| **Prior Failed PR Head (Preserved)** | `23420ab53dbb3c3127bd2c5a4be8c597cc042647` ([failed hosted run `47265045412`](https://github.com/libertaine/mini-drifters/actions/runs/47265045412), attempt 1) |
| **Previously Qualified R5A Candidate** | `5f5a3d3599db1e5610caa68338bf41a19164fc57` |
| **Accepted R4 Implementation** | `5b082f9cee4a26afafedf82d6c7f64fa8af27dcb` (`src/` unchanged) |
| **Published v0.10.0 Baseline (`main`)** | `9cfffde2cd2ca83d263af9c537c381587aecebaf` (`D:\Projects\mini-drifters` untouched & clean) |
| **Local Release Preview URL** | `http://127.0.0.1:4350/` (serving corrected `style.css` `c211f36f…`) |
| **Gate Status** | **CORRECTED RELEASE-READINESS GATE** *(awaiting targeted visual confirmation in `HUMAN_CONFIRMATION.md` and hosted Ubuntu CI on PR #49)* |

---

## 1. Original Hosted Ubuntu Failures (Preserved Evidence)

On initial hosted qualification of PR #49 ([run `47265045412`](https://github.com/libertaine/mini-drifters/actions/runs/47265045412), commit `23420ab`, attempt 1), `unit` (`1,130` pass, `0` fail, `1` accepted TODO) and `31 / 33` browser suites passed, while **2 browser suites failed** on Ubuntu (`mcr.microsoft.com/playwright:v1.64.1-noble`):

1. **Failure A — `test:gameplay-r4:browser` (Ubuntu Chromium, `1366×768`):**
   - Container: `#gymkhana-menu[data-category="getaway"]` (Roadster Getaway — Get the Footage, Downtown)
   - Failure: `top: 24`, `bottom: 749.125`, sheet height `725.125 px`, vertical `scroll: 5 px` (allowed `<= 1 px`).
2. **Failure B — `test:categories:browser` (Ubuntu Firefox, `1024×600`):**
   - Container: `#gymkhana-menu` (Gymkhana challenge sheet)
   - Failure: `overlay scrolls: 602/600, sheet height 554` (`+2 px` vertical overflow, allowed `<= 1 px`).

The overall R5B publication history therefore had an initial failed hosted qualification on `23420ab` (`47265045412`), followed by this narrowly scoped R5B-L1 layout correction and fresh qualification on `1795c71`.

---

## 2. Established CSS Root Cause

Inspection of `style.css`, `index.html`, `src/gymkhana-ui.js`, and the downloaded Ubuntu CI failure screenshots (`browser-artifacts-gymkhana-getaway`) established four compounding CSS layout causes on the shared `#gymkhana-menu` overlay (used by Gymkhana, Get the Footage, and Getaway Driver):

1. **Unzeroed double title margin added in v0.11.0 (`+10–18 px`):** When `#gymkhana-title` was wrapped in `<div class="tracks-head">` alongside `.sheet-vehicle-pill`, `#tracks-menu #tracks-title` and `#tour-menu #tour-title` set `margin: 0`, but `#gymkhana-menu #gymkhana-title` kept `.sheet-title`'s `margin: 0 0 8px` on top of `.tracks-head`'s `margin-bottom: 10px` (`6px` at `max-height: 620px`) plus `.stations.challenges { margin-top: 12px }`.
2. **Missing short-viewport compaction for plain `#gymkhana-menu` (caused Failure B):** At `@media (max-height: 620px)`, `#tracks-menu`, `#tour-menu`, `#garage-menu`, and `#gymkhana-menu[data-category="getaway"]` all reduced overlay `padding-block` (`8–10px`), sheet padding (`16px 22px 14px`), and button `margin-top` (`10px`). Plain `#gymkhana-menu` (Gymkhana category) lacked those rules, retaining `24px` top + `24px` bottom overlay padding (`48 px` total). With Ubuntu Firefox's taller system sans-serif line metrics (`sheet height = 554 px`), `554 + 48 = 602 px > 600 px`.
3. **No laptop-height (`720–768 px`) vertical breathing room + non-Muscle wrapping (caused Failure A):** Above `620 px`, `#gymkhana-menu` retained `24px` overlay padding (`48 px` total), `30px / 28px` sheet padding, `22px` stripe margin, `14px` `.stats` top margin, `10px` `.stats-note` top margin, and `18px` button top margin. Because non-Muscle `#gymkhana-handling` text (`101` chars vs Muscle's `78` chars) wraps onto two lines and Ubuntu lacks Windows `Impact`/`Trebuchet MS` (falling back to wider Liberation/DejaVu Sans), Roadster Getaway reached `725.125 px` sheet height (`+ 48 px = 773 px > 768 px`).
4. **Reproducibility note:** Local WSL Ubuntu lacks Node.js/Playwright and Docker is unavailable, so exact Linux rendering could not be reproduced locally; however, Windows Playwright with `Arial, sans-serif` fallback fonts closely reproduced Failure A (`getaway-footage` at `1366×768`: `scroll=2` Chromium, `scroll=6` Firefox) and confirmed tight `5.6–6.1 px` margin on Failure B (`gymkhana` at `1024×600`, overflowing `-23 px` under `Verdana`). Hosted `ubuntu-latest` CI provides the definitive Linux verification.

---

## 3. Corrective Implementation (`style.css` Only)

Production changes are strictly confined to `style.css` (`+21 / -5` lines), scoped exclusively to `#gymkhana-menu`, with zero user-agent hacks, zero `overflow: hidden`, and zero changes to `src/`, typography readability, button sizing, focus outlines, or visual hierarchy:

- **Shared `#gymkhana-menu` spacing cleanup (all viewports):**
  - `#gymkhana-menu .tracks-head { margin-bottom: 0; }`
  - `#gymkhana-menu #gymkhana-title { margin: 0; }`
  - `#gymkhana-menu .stats { margin-top: 8px; }`
  - `#gymkhana-menu .stats-note { margin-top: 6px; }`
  - `#gymkhana-menu .medal-next { margin-top: 2px; }`
  - `#gymkhana-menu .actions button { margin-top: 14px; }` (matching `#tracks-menu`)
- **Laptop-height safety margin (`@media (max-height: 780px)`):**
  - `#gymkhana-menu { padding-block: 14px; }`
  - `#gymkhana-menu .sheet.small { padding: 22px 28px 20px; }` (matching `.garage-sheet` tokens)
  - `#gymkhana-menu .sheet.small::before { margin: -22px -28px 16px; }`
  - `#gymkhana-menu .pitch { margin: 6px 0 4px; }`
  - `#gymkhana-menu .howto li { margin-bottom: 2px; }`
- **Unified short-viewport compaction (`@media (max-height: 620px)`):**
  - Generalized existing `#gymkhana-menu[data-category="getaway"]` rules to `#gymkhana-menu` so both Gymkhana and Getaway receive `padding-block: 8px`, `.sheet.small { padding: 16px 22px 14px }`, `.sheet.small::before { margin: -16px -22px 10px }`, `.howto li { margin-bottom: 2px }`, and `.actions button { margin-top: 10px }`.

---

## 4. Before-and-After Layout Measurements (Windows Chromium & Firefox)

Measured across **2,688** menu states (`4` vehicles × `2` handling modes × `3` record states × Gymkhana/Get the Footage/Getaway Driver × `4` viewports × native / Arial / Verdana fallback fonts; raw data in `results/layout-before-summary.json` and `results/layout-after-summary.json`):

| Scenario (Worst Case in Bucket) | Before Sheet / Scroll / Clearance | After Sheet / Scroll / Clearance | Vertical Margin Gained |
|---|---|---|---|
| **Chromium · Getaway Footage · `1366×768` · Arial fallback** *(Failure A analog)* | `722.2 px` · `scroll 2` · **`-2.2 px`** | `640.7 px` · `scroll 0` · **`+99.3 px`** | **`+101.5 px`** |
| **Firefox · Getaway Footage · `1366×768` · Arial fallback** | `726.4 px` · `scroll 6` · **`-6.4 px`** | `642.9 px` · `scroll 0` · **`+97.1 px`** | **`+103.5 px`** |
| **Chromium · Getaway Footage · `1366×768` · native** | `688.6 px` · `scroll 0` · `+31.4 px` | `646.7 px` · `scroll 0` · **`+93.3 px`** | **`+61.9 px`** |
| **Firefox · Gymkhana · `1024×600` · Arial fallback** *(Failure B analog)* | `545.9 px` · `scroll 0` · `+6.1 px` | `518.3 px` · `scroll 0` · **`+65.7 px`** | **`+59.6 px`** |
| **Firefox · Gymkhana · `1024×600` · native** | `546.4 px` · `scroll 0` · `+5.6 px` | `520.3 px` · `scroll 0` · **`+63.7 px`** | **`+58.1 px`** |
| **Firefox · Gymkhana · `1024×600` · Verdana stress** | `575.0 px` · `scroll 23` · **`-23.0 px`** | `548.4 px` · `scroll 0` · **`+35.6 px`** | **`+58.6 px`** |
| **Chromium · Getaway Footage · `1024×600` · native** | `564.9 px` · `scroll 0` · `+19.1 px` | `558.4 px` · `scroll 0` · **`+25.6 px`** | **`+6.5 px`** |
| **Chromium · Getaway Footage · `1280×720` · Arial fallback** | `722.2 px` · `scroll 50` · **`-50.2 px`** | `640.7 px` · `scroll 0` · **`+51.3 px`** | **`+101.5 px`** |
| **Chromium · Getaway Driver · `1366×768` · native** | `714.8 px` · `scroll 0` · `+5.2 px` | `667.2 px` · `scroll 0` · **`+72.8 px`** | **`+67.6 px`** |
| **Firefox · Getaway Driver · `1024×600` · Arial fallback** | `570.1 px` · `scroll 0` · `+13.9 px` | `557.1 px` · `scroll 0` · **`+26.9 px`** | **`+13.0 px`** |

- Across **all** native and `Arial, sans-serif` fallback states (both Chromium & Firefox, all 4 vehicles, all 4 viewports, empty/Bronze/Gold records, Gymkhana/Get the Footage/Getaway Driver): **0 overflows, 0 clipped text elements, 0 overlapping controls**.
- Permanent regression coverage added in `test/gameplay-r4-browser.mjs` Section 7 (`448` menu states per browser = `896` checks across Chromium & Firefox; existing tolerances retained unchanged):
  - Chromium `minClearance`: `1024×600 = +25.6 px`, `1280×720 = +24.8 px`, `1366×768 = +72.8 px`, `1920×1080 = +335.1 px`.
  - Firefox `minClearance`: `1024×600 = +25.7 px`, `1280×720 = +24.9 px`, `1366×768 = +72.9 px`, `1920×1080 = +332.7 px`.

---

## 5. Local Qualification & Release Integrity (`1795c71cf616474816a1645dc4d77e2b4353efb3`)

- **Diff vs `23420ab`:** Only `style.css` (`+21/-5`) and `test/gameplay-r4-browser.mjs` (`+205/-1`); zero changes under `src/`, `index.html`, `package.json`, `docs/`, `docs/media/`, `audio-lab/`, or `radio/`.
- **Focused suites (pre-commit):** `12 / 12` passed (`gameplay-r4`, `categories`, `gymkhana`, `medals`, `dockyard-slalom`, `getaway`, `showmanship`, `getaway-records`, `getaway-driver`, `garage-r2c`, `menus`, `browser`) in Chromium & Firefox.
- **Full qualification on committed `1795c71` (`npm run test:qualify`):**
  - **Unit suite (`59` files):** **`1,130` passed, `0` failed, `1` accepted Dockyard TODO** (`34.79 s`, `exit=0`, F-1 provenance `gitVerified=true` & clean `9cfffde` live cross-check active).
  - **Browser matrix (`33 / 33` suites, Chromium `156.0.8078.4` & Firefox `157.0`):** **`33 / 33` passed** (`6` isolated + `27` concurrent-c2, `0` failures, `0` retries, `1,845.24 s`, `exit=0`).
- **Deterministic parity (`verify-parity.mjs`):** **`102 / 102` BIT-FOR-BIT EXACT**.
- **Ghost compatibility (`ghost-compatibility.mjs`):** **`5 / 5` hashes unchanged**.
- **Superseding 81-file GitHub Pages Publishing Inventory (`results/publishing-inventory.json`):**
  - **Total files:** `81` (`4,214,490 bytes`, `4.019 MiB`; `0` forbidden files; `6 / 6` excluded paths return `404`; Chromium & Firefox `v0.11.0` verified).
  - **Comparison vs historical R5A inventory (`research/v0.11.0-r5a-release/results/publishing-inventory.json`, preserved untouched):** **80 / 81 files byte-for-byte identical**; **only `style.css` changed**:
    - R5A (`5f5a3d3` / `23420ab`): `65,119 B`, SHA-256 `1f6dce13df973c2d9f73583f2161af245351f26af44292d3b1ef20f4cd670733`
    - R5B-L1 (`1795c71`): `65,786 B`, SHA-256 `c211f36f4c0b5fa2c7b27134f9e93250f968bc4cf721e65483efbace78275bb8`
  - **Approved README media (`docs/media/`):** All `3 / 3` hashes byte-for-byte identical to `5f5a3d3`:
    - `docs/media/title_screen.png` (`242,552 B`, `c2a54195e17bfc0b28f0873383be406cf638fd9da0fe5272f06b4aa74efed2fd`)
    - `docs/media/garage.png` (`374,512 B`, `8c19ec4b186527f19625a20f0c70529859a8f80ac3b22786e51c959ac8b95a61`)
    - `docs/media/mini_drifter1.gif` (`6,026,831 B`, `cd1aedadd5c1e8c701bb050d8199150ddb8028bc50ad0884f74b066093aa5807`)
