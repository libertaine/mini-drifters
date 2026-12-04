# Mini Drifters v0.11.0 — R4 Legacy & Downgrade Verification

## 1. Portable v0.10.0 Baseline Extraction (Resolving R3-V Portability Limitation)

In R3, live downgrade tests in `test/persistence-r3.test.mjs` only ran when the local sibling checkout `D:\Projects\mini-drifters` existed on disk; hosted CI fell back to structural JSON checks only.

In R4, `research/v0.11.0-r4-gameplay/harness/extract-v010-baseline.mjs` extracted the **8 verbatim v0.10.0 persistence modules** directly from git commit `9cfffde2cd2ca83d263af9c537c381587aecebaf` into `test/support/v010/` alongside `test/support/v010/MANIFEST.json` recording exact LF-normalized SHA-256 digests:

| Extracted File (`test/support/v010/`) | Original `9cfffde` SHA-256 (LF) | Bytes |
|---|---|---:|
| `tour.js` | `f228e259fde37760ed546a36e3da35566003f5cf24aea0b3e66eb5a69b543ff1` | 20,709 |
| `tour-store.js` | `b1328fbbee943cbc09a8d5ebedd1a8cf8883886278232e82fa812f8604626194` | 15,846 |
| `records.js` | `a42ff49e7eafdfbafd874cfa1934c7d36db5f2e2b16c0aef6a0164ea16fcefdd` | 14,991 |
| `ghost.js` | `5c20ebc84b9a79be8b13d9e56873b4df41d513e52e6dbdef3789de04bdb8f852` | 6,412 |
| `ghost-store.js` | `3fb84209df607d23a99d7d0b17fa9212dfcf8544daf7db194a5b27b4e46e69fc` | 15,508 |
| `gymkhana-records.js` | `b5932d58753600d28089257b4c5484a2fb8c9a2911e51ecde303b08f19dd207e` | 7,872 |
| `getaway-records.js` | `3e50828d0274f5a6f0eaee157d83cfad05523e2622e997a07caf24b8eae1fd82` | 10,181 |
| `getaway-driver-records.js` | `428bca310ce8801cb54e75956b59c7d242dcd5821670cf9cc2ec4d669e0a2277` | 7,416 |

- Zero external network dependency.
- Zero machine-specific path dependency (`test/gameplay-r4.test.mjs` and `test/persistence-r3.test.mjs` ALWAYS execute live v0.10.0 modules on every developer machine and hosted CI runner, AND verify `MANIFEST.json` against `git show 9cfffde:src/<file>` when git history is present, PLUS cross-check `D:\Projects\mini-drifters` whenever present on disk).

## 2. Release-Blocking Downgrade & Re-Upgrade Scenario Matrix

Every scenario below was executed against **both** portable `test/support/v010/` and the live untouched v0.10.0 checkout `D:\Projects\mini-drifters` (`9cfffde`):

| Scenario | Verified In | Result |
|---|---|---|
| **v0.9.0 legacy Tour save** (omits `attempt` and `vehicleId`) loads in R4, resolves to Muscle, resumes cleanly, preserves 3-part `bests` key without mutating legacy shape | `test/persistence-r3.test.mjs`, `test/tour-persistence.test.mjs` | **PASS** |
| **v0.10.0 golden profile** (`test/fixtures/v0.10.0-legacy-storage.json`) loads with zero writes on load; Muscle records, legacy scoring, ghost, Gymkhana, Getaway, Driver counts, and active Muscle Tour remain byte-for-byte intact during non-Muscle activity | `test/persistence-r3.test.mjs`, `test/persistence-r3-browser.mjs`, `test/gameplay-r4-browser.mjs` | **PASS** |
| **R4 multi-vehicle Tour creation + downgrade to v0.10.0:** Create, advance, complete, and hold simultaneous active Roadster, Street, and Sport Tours → downgrade to published v0.10.0 → v0.10.0 reads Muscle Tour (`status === 'ok'`), advances & completes it, starts a brand-new v0.10.0 Muscle Tour → re-upgrade to v0.11.0 R4 → BOTH v0.10.0's Muscle progress AND all 3 non-Muscle Tours (active rounds, Joker state, history, 4-part bests) restore cleanly! | `test/gameplay-r4.test.mjs`, `test/persistence-r3.test.mjs`, `harness/r4-tour-audit.mjs` (40 randomized trials: 20 portable + 20 live checkout) | **PASS (40/40)** |
| **Full-domain downgrade (Records + Ghosts + Gymkhana + Getaway + Driver + Tour):** Write Muscle + Roadster/Sport records, ghosts, preference, Muscle Tour, Sport Tour → downgrade to v0.10.0 → v0.10.0 reads/writes Muscle data cleanly → re-upgrade to v0.11.0 → all v0.10.0 Muscle additions + all v0.11.0 non-Muscle records, ghosts, preferences, and Tours survive intact | `test/persistence-r3.test.mjs` (both `portable-v010` and `live-checkout-v010`) | **PASS** |
| **Pre-R4 raw non-Muscle Gymkhana & Getaway bests:** Bests written under R3 (`mini-drifters-vehicle-gymkhana-v1`, `mini-drifters-vehicle-getaway-v1`) immediately display calibrated R4 medals on read with **zero storage writes** and **zero impact** on Muscle keys | `test/gameplay-r4.test.mjs`, `test/gameplay-r4-browser.mjs` (Chromium + Firefox) | **PASS** |

## 3. Verification Commands to Reproduce

```bash
node --test test/gameplay-r4.test.mjs test/persistence-r3.test.mjs
node research/v0.11.0-r4-gameplay/harness/r4-tour-audit.mjs
```
