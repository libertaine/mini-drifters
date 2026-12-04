# Mini Drifters v0.11.0 — Targeted R5B-L1 Visual Confirmation

## Status

**PENDING TARGETED OWNER VISUAL CONFIRMATION** *(and hosted Ubuntu CI on PR #49).*  
*(Do not merge, tag, release, or deploy until both this targeted visual check and hosted Ubuntu qualification pass.)*

- **Corrective Candidate Commit:** `1795c71cf616474816a1645dc4d77e2b4353efb3` (`release/v0.11.0`, [PR #49](https://github.com/libertaine/mini-drifters/pull/49))
- **Live Local Preview URL:** `http://127.0.0.1:4350/` (serving corrected `style.css` `c211f36f…`)
- **Scope Note:** Only `style.css` (`#gymkhana-menu` vertical spacing) and `test/gameplay-r4-browser.mjs` (layout regression checks) changed. All `src/` gameplay, physics, audio, calibration, persistence, README media, and version files are untouched. Earlier **10/10 R4** and **7/7 R5A** owner acceptances remain valid—**no gameplay re-test is requested**.

---

## Before-and-After Screenshots (`media/`)

| Menu / Viewport | Before (`23420ab`) | After (`1795c71`) |
|---|---|---|
| **Gymkhana · Roadster Power (`1024×600`, Chromium)** | [`media/before-gymkhana-roadster-1024x600.png`](media/before-gymkhana-roadster-1024x600.png) | [`media/after-gymkhana-roadster-1024x600.png`](media/after-gymkhana-roadster-1024x600.png) |
| **Gymkhana · Roadster Power (`1366×768`, Chromium)** | [`media/before-gymkhana-roadster-1366x768.png`](media/before-gymkhana-roadster-1366x768.png) | [`media/after-gymkhana-roadster-1366x768.png`](media/after-gymkhana-roadster-1366x768.png) |
| **Gymkhana · Muscle Classic (`1024×600`, Firefox)** | [`media/before-gymkhana-muscle-firefox-1024x600.png`](media/before-gymkhana-muscle-firefox-1024x600.png) | [`media/after-gymkhana-muscle-firefox-1024x600.png`](media/after-gymkhana-muscle-firefox-1024x600.png) |
| **Getaway · Roadster Power (`1024×600`, Chromium)** | [`media/before-getaway-roadster-1024x600.png`](media/before-getaway-roadster-1024x600.png) | [`media/after-getaway-roadster-1024x600.png`](media/after-getaway-roadster-1024x600.png) |
| **Getaway · Roadster Power (`1366×768`, Chromium)** | [`media/before-getaway-roadster-1366x768.png`](media/before-getaway-roadster-1366x768.png) | [`media/after-getaway-roadster-1366x768.png`](media/after-getaway-roadster-1366x768.png) |

---

## Targeted Visual Checklist (~1–2 Minutes)

Open `http://127.0.0.1:4350/` (or inspect the screenshots above) and check **Gymkhana** and **Getaway → Get the Footage**:

| # | Check | Owner Verdict |
|---|---|---|
| 1 | Gymkhana menu appearance and readability | _Pending_ |
| 2 | Getaway menu appearance and readability | _Pending_ |
| 3 | No noticeable unwanted visual changes | _Pending_ |
| **Gate** | **Authorize resuming R5B merge, tag, release, and Pages verification?** | _Pending_ |
