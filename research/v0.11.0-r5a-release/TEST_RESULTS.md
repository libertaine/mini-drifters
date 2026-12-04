# Mini Drifters v0.11.0 — R5A Final Local Qualification Results

## 1. Environment & Candidate Pin

| Field | Value |
|---|---|
| **Qualified Candidate Commit** | `5f5a3d3599db1e5610caa68338bf41a19164fc57` (`release/v0.11.0`, clean working tree throughout) |
| **Published v0.10.0 Checkout** | `D:\Projects\mini-drifters` at `9cfffde2cd2ca83d263af9c537c381587aecebaf` (clean, read-only) |
| **OS** | Windows 11 (x64) |
| **Node.js** | `v24.22.1` (`D:\Projects\_tools\node-v24.22.1-win-x64`) |
| **Playwright** | `1.64.1` (`D:/Projects/Steeped-in-Trouble/node_modules/playwright/index.mjs`) |
| **Chromium** | `156.0.8078.4` (headless) |
| **Firefox** | `157.0` (headless) |
| **Ubuntu Qualification Status** | **NOT EXECUTED LOCALLY** — local WSL Ubuntu has no Node.js or Playwright installed and Docker is not installed. Equivalent Ubuntu commands are documented in §5 below; hosted `ubuntu-latest` CI runs during R5B. |

---

## 2. Full Unbroken Qualification Run (`npm run test:qualify`) — **PASSED**

```powershell
npm run test:qualify -- --concurrency 2 \
  --playwright D:/Projects/Steeped-in-Trouble/node_modules/playwright/index.mjs \
  --out tmp/r5a-qualify-5f5a3d3
```

```
=== QUALIFICATION PASSED [mode=full] (33/33 browser suites passed, unit=success, 1972.45s) ===
```

Raw evidence: [`results/qualification-summary.json`](results/qualification-summary.json), [`results/qualification-plan.json`](results/qualification-plan.json), [`logs/qualification-console.log`](logs/qualification-console.log).

### Phase Summary

| Phase | Executed | Passed | Failed | Todo | Elapsed | Retries |
|---|---:|---:|---:|---:|---:|---:|
| **Unit Regression (`59` test files)** | 1,131 | **1,130** | **0** | 1 *(pre-existing accepted Dockyard chicane TODO, `test/environment.test.mjs:418`)* | `35.42 s` | 0 |
| **Isolated Browser Suites (`concurrency=1`)** | 6 | **6** | **0** | 0 | `700.59 s` | 0 |
| **Concurrent Browser Suites (`concurrency=2`)** | 27 | **27** | **0** | 0 | `1,236.44 s` | 0 |
| **Total Full Qualification** | **1,131 unit + 33 browser** | **1,130 unit + 33/33 browser** | **0** | **1 (accepted)** | **`1,972.45 s`** | **0** |

*Unit count delta vs R4 (`1,120 → 1,130` passing tests):* `+10` new permanent tests added in R5A: `7` F-1 provenance positive/negative tests (`test/v010-provenance.test.mjs`), `2` F-5 save-safety regression tests (`test/gameplay-r4.test.mjs`), and `1` version-consistency publishing test (`test/publish.test.mjs`).

### Per-Suite Browser Qualification Ledger (Chromium `156.0.8078.4` + Firefox `157.0`)

| Suite | Phase | Group | Result | Elapsed |
|---|---|---|---|---:|
| `test:gameplay-audio:browser` | isolated (c=1) | `audio-lessons` | **PASSED** (`exit=0`) | `111.49 s` |
| `test:radio:browser` | isolated (c=1) | `audio-lessons` | **PASSED** (`exit=0`) | `88.27 s` |
| `test:tutorial:browser` | isolated (c=1) | `audio-lessons` | **PASSED** (`exit=0`) | `182.39 s` |
| `test:wheelspin:browser` | isolated (c=1) | `audio-lessons` | **PASSED** (`exit=0`) | `98.46 s` |
| `test:showmanship:browser` | isolated (c=1) | `gymkhana-getaway` | **PASSED** (`exit=0`) | `182.28 s` |
| `test:r2-polish:browser` | isolated (c=1) | `circuits` | **PASSED** (`exit=0`) | `37.70 s` |
| `test:controller:browser` | concurrent (c=2) | `menus-input` | **PASSED** (`exit=0`) | `76.78 s` |
| `test:browser` | concurrent (c=2) | `menus-input` | **PASSED** (`exit=0`) | `35.62 s` |
| `test:audio:browser` | concurrent (c=2) | `audio-lessons` | **PASSED** (`exit=0`) | `9.48 s` |
| `test:coyote:browser` | concurrent (c=2) | `audio-lessons` | **PASSED** (`exit=0`) | `10.15 s` |
| `test:ghost:browser` | concurrent (c=2) | `circuits` | **PASSED** (`exit=0`) | `62.55 s` |
| `test:records:browser` | concurrent (c=2) | `circuits` | **PASSED** (`exit=0`) | `248.99 s` |
| `test:reference-ghost:browser` | concurrent (c=2) | `circuits` | **PASSED** (`exit=0`) | `67.36 s` |
| `test:menus:browser` | concurrent (c=2) | `menus-input` | **PASSED** (`exit=0`) | `32.93 s` |
| `test:scoring:browser` | concurrent (c=2) | `circuits` | **PASSED** (`exit=0`) | `8.15 s` |
| `test:tracks:browser` | concurrent (c=2) | `circuits` | **PASSED** (`exit=0`) | `215.60 s` |
| `test:gymkhana:browser` | concurrent (c=2) | `gymkhana-getaway` | **PASSED** (`exit=0`) | `81.35 s` |
| `test:medals:browser` | concurrent (c=2) | `gymkhana-getaway` | **PASSED** (`exit=0`) | `37.00 s` |
| `test:handling:browser` | concurrent (c=2) | `menus-input` | **PASSED** (`exit=0`) | `448.40 s` |
| `test:dockyard-slalom:browser` | concurrent (c=2) | `menus-input` | **PASSED** (`exit=0`) | `157.51 s` |
| `test:environment:browser` | concurrent (c=2) | `circuits` | **PASSED** (`exit=0`) | `17.35 s` |
| `test:categories:browser` | concurrent (c=2) | `gymkhana-getaway` | **PASSED** (`exit=0`) | `50.45 s` |
| `test:getaway:browser` | concurrent (c=2) | `gymkhana-getaway` | **PASSED** (`exit=0`) | `96.84 s` |
| `test:analytics:browser` | concurrent (c=2) | `menus-input` | **PASSED** (`exit=0`) | `99.84 s` |
| `test:getaway-records:browser` | concurrent (c=2) | `gymkhana-getaway` | **PASSED** (`exit=0`) | `252.26 s` |
| `test:getaway-driver:browser` | concurrent (c=2) | `audio-lessons` | **PASSED** (`exit=0`) | `131.19 s` |
| `test:circuits-r1:browser` | concurrent (c=2) | `circuits` | **PASSED** (`exit=0`) | `63.81 s` |
| `test:vehicles-r2b:browser` | concurrent (c=2) | `audio-lessons` | **PASSED** (`exit=0`) | `29.42 s` |
| `test:tour:browser` | concurrent (c=2) | `audio-lessons` | **PASSED** (`exit=0`) | `79.46 s` |
| `test:garage-r2c:browser` | concurrent (c=2) | `gymkhana-getaway` | **PASSED** (`exit=0`) | `19.50 s` |
| `test:persistence-r3:browser` | concurrent (c=2) | `audio-lessons` | **PASSED** (`exit=0`) | `24.18 s` |
| `test:gameplay-r4:browser` | concurrent (c=2) | `menus-input` | **PASSED** (`exit=0`) | `34.77 s` |
| `test:vehicle-identity-r3a:browser` | concurrent (c=2) | `circuits` | **PASSED** (`exit=0`) | `67.55 s` |

---

## 3. Additional Verification Commands Executed on `5f5a3d3`

| Check | Command | Result | Evidence |
|---|---|---|---|
| **Deterministic Parity** | `node research/v0.11.0-r2b-vehicles/harness/verify-parity.mjs` | **102 / 102 EXACT** | `logs/parity.log`, `results/parity-results.json` |
| **Ghost Compatibility** | `node test/support/ghost-compatibility.mjs` | **5 / 5 UNCHANGED** | `logs/ghost-compat.log` |
| **Adversarial Tour Audit** | `node research/v0.11.0-r4-gameplay/harness/r4-tour-audit.mjs` | **19,959 / 19,959 PASS** (`0` fail, `1,200` Tours) | `logs/r4-tour-audit.log`, `results/r4-tour-audit.json` |
| **F-1 & F-5 Mutant Verification** | `node research/v0.11.0-r5a-release/harness/verify-r5a-mutants.mjs` | **5 / 5 KILLED** (`m5`, `m8`, `m8b`, `m10`, `m11`); pristine passes before & after | `logs/mutants.log`, `results/r5a-mutant-verification.json` |
| **GitHub Pages Publishing Check** | `node research/v0.11.0-r5a-release/harness/verify-pages-publishing.mjs ...` | **PASS** (`81` files, `4.019 MiB`, `0` forbidden, `6/6` 404s, Chromium & Firefox verified `v0.11.0`) | `logs/publishing.log`, `results/publishing-inventory.json` |
| **README Links & Media Check** | Node link scanner across `README.md` | **52 / 52 local links & media resolved** (`0` missing) | `README_MEDIA_REVIEW.md` |

---

## 4. Disclosure of Earlier Development-Phase Failures & Corrections (Pre-Qualification)

Per §17, all minor development-phase failures encountered and resolved *before* committing `5f5a3d3` and running final qualification are disclosed transparently:

1. **Untracked `CHANGELOG.md` in pre-commit `npm test`:** Before staging `CHANGELOG.md`, `test/ci-select.test.mjs` failed with `docs: CHANGELOG.md matches nothing` because `git ls-files` only sees tracked files. Resolved by staging and committing `CHANGELOG.md`; `test/ci-select.test.mjs` passed immediately (`33 / 33` assertions).
2. **Media capture script DOM selectors (`capture-readme-media.mjs`):** Two initial iterations of the R5A screenshot helper used incorrect selectors (`#garage-cards`, `#tracks-start`) and tried to `eval` `driftDriver` inside the page instead of running it in Node. Fixed the helper script to use the real UI controls (`KeyV`, `Digit1`–`Digit4`, `KeyH`, `#start`, `#tour-start`) and run `driftDriver` cleanly in Node; capture completed cleanly (`exit=0`).
3. **Mutant helper path resolution (`verify-r5a-mutants.mjs`):** When first executed from the scratch staging directory outside the repository, `ROOT` defaulted to `../../../` instead of the repository path. Added optional `process.argv[2]` repo-root override (preserving default `../../../` inside the repo); re-ran cleanly (`5 / 5` mutants killed, `exit=0`).

Zero failures or retries occurred during the final qualification run on committed candidate `5f5a3d3`.

---

## 5. Equivalent Ubuntu Qualification Instructions (Not Executed Locally)

Because local WSL Ubuntu does not have Node.js or Playwright installed, Ubuntu qualification will execute on GitHub Actions `ubuntu-latest` (`mcr.microsoft.com/playwright:v1.64.1-noble`, Node 24) during R5B. To run equivalent qualification manually on any Ubuntu 24.04 machine or inside the official Playwright container:

```bash
# Option A: Official Playwright Docker image matching .github/workflows/ci.yml
docker run --rm -it --ipc=host \
  -v "$(pwd)":/work -w /work \
  mcr.microsoft.com/playwright:v1.64.1-noble bash -lc '
    npm install --no-save --no-package-lock playwright@1.64.1 &&
    npm run test:qualify -- --concurrency 2 --out tmp/r5a-qualify-ubuntu
  '

# Option B: Native Ubuntu 24.04 with Node.js 24
npm install --no-save --no-package-lock playwright@1.64.1
npx playwright install --with-deps chromium firefox
npm run test:qualify -- --concurrency 2 --out tmp/r5a-qualify-ubuntu
```
