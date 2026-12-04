# Mini Drifters v0.11.0 — R5B Publication Sequence Plan

> **GATE:** Do **NOT** execute any step below until explicit owner approval of `HUMAN_ACCEPTANCE.md` and explicit **R5B authorization** are granted.

---

## Pre-Conditions Verified Before R5B Begins

- [ ] Owner signs off on the 3 targeted R5A items in `HUMAN_ACCEPTANCE.md` (Roadster Club Sprint balance acceptable / no retune needed, README media approved, version & release presentation approved).
- [ ] Owner explicitly authorizes **R5B publication**.
- [ ] `release/v0.11.0` is clean and locally qualified (candidate `5f5a3d3599db1e5610caa68338bf41a19164fc57` + R5A evidence commit, `0` diff outside `research/`).
- [ ] `D:\Projects\mini-drifters` (`main`) is verified clean at `9cfffde2cd2ca83d263af9c537c381587aecebaf`.

---

## Step-by-Step R5B Publication Sequence

### Step 1 — Push `release/v0.11.0` and Open Pull Request to `main`

```powershell
# From D:\Projects\mini-drifters-v0.11-r2b-integration
git status --short
git push -u origin release/v0.11.0

gh pr create --base main --head release/v0.11.0 \
  --title "Release v0.11.0 — Four Drift Cars. Zero Good Ideas." \
  --body-file research/v0.11.0-r5a-release/RELEASE_NOTES.md
```

### Step 2 — Wait for Hosted Ubuntu CI (`CI and Pages`, Tier 3 Full Regression)

- Because `package.json`, `index.html`, `src/`, `test/support/**`, and `scripts/ci/test-plan.config.mjs` changed relative to `main` (`9cfffde`), the `plan` job automatically classifies the PR as **Tier 3 (Full Regression)**.
- Verify every hosted `ubuntu-latest` job passes on the exact PR head commit:
  - `plan` (Tier 3, `full=true`, all `33` browser suites planned across `circuits`, `menus-input`, `gymkhana-getaway`, `audio-lessons`)
  - `unit` (`npm test` — `1,130` passed, `0` failed, `1` accepted Dockyard TODO, including `test/v010-provenance.test.mjs` and F-5 save-safety tests)
  - `browser (circuits)`, `browser (menus-input)`, `browser (gymkhana-getaway)`, `browser (audio-lessons)` (`33 / 33` suites in Chromium & Firefox)
  - Required check `test` (`verify-results.mjs` confirms all `33 / 33` suites reported exactly once with status `passed`)
- Inspect CI summary and record the hosted run URL. Do **not** merge if any job fails or is skipped.

### Step 3 — Merge PR into `main` & Monitor Deployment Workflow

```powershell
gh pr merge --merge <PR_NUMBER>
```

- Wait for the `push` to `main` workflow run of `CI and Pages` to complete:
  - Full Tier 3 regression (`plan`, `unit`, all 4 `browser` groups, `test`) must pass on the `main` merge commit.
  - `deploy` job assembles the exact 81-file `_site` tree and deploys to GitHub Pages (`https://libertaine.github.io/mini-drifters/`).

### Step 4 — Verify Live GitHub Pages Deployment

```powershell
# Update local production checkout D:\Projects\mini-drifters to new main ONLY after deploy succeeds
git -C D:\Projects\mini-drifters pull --ff-only origin main

# Run live-site smoke verification against published GitHub Pages (verifies live files match checkout)
$env:TEST_URL = "https://libertaine.github.io/mini-drifters/"
npm run test:browser
```

Also verify directly on `https://libertaine.github.io/mini-drifters/`:
- Page title displays `Mini Drifters v0.11.0`, badge displays `v0.11.0`, tagline displays `FOUR DRIFT CARS. ZERO GOOD IDEAS.`.
- Garage (`V`), all 4 cars, Circuit Tour, Gymkhana, Getaway, and existing Muscle browser saves load cleanly.
- Excluded paths (`/research/`, `/test/`, `/docs/`, `/package.json`) return `404`.
- `?analytics=off` opt-out remains intact.

### Step 5 — Create Annotated Tag `v0.11.0` & Push Tag

```powershell
# On the verified main merge commit
git -C D:\Projects\mini-drifters tag -a v0.11.0 -m "Mini Drifters v0.11.0 — Four Drift Cars. Zero Good Ideas."
git -C D:\Projects\mini-drifters push origin v0.11.0
```

### Step 6 — Publish GitHub Release `v0.11.0`

```powershell
gh release create v0.11.0 \
  --title "Mini Drifters v0.11.0 — Four Drift Cars. Zero Good Ideas." \
  --notes-file docs/RELEASE-v0.11.0.md
```

### Step 7 — Post-Release Verification & Housekeeping

- Confirm `https://github.com/libertaine/mini-drifters/releases/tag/v0.11.0` renders cleanly and all links from `README.md` resolve.
- Note that once `D:\Projects\mini-drifters` advances from `9cfffde` to `v0.11.0`, `resolvePinnedV010Checkout()` in `test/support/v010-provenance.mjs` will cleanly skip the optional local live-checkout cross-check (emitting a clear diagnostic) while continuing full cryptographic verification against `test/support/v010/` and Git object `9cfffde`.
- Stop local R5A preview server (`http://127.0.0.1:4350/`) once publication is complete.
