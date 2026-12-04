# Mini Drifters v0.11.0 — F-1 Legacy Fixture Provenance Verification

## 1. Finding Resolved

Independent R4-V finding **F-1** identified three gaps in the authored downgrade-gate checks for `test/support/v010/`:
1. The `MANIFEST.json` hash assertion in `test/gameplay-r4.test.mjs` lived inside `try { ... } catch {}`, silently swallowing checksum mismatches alongside missing Git objects.
2. The bundled local `.js` files in `test/support/v010/` were never hashed or compared against `MANIFEST.json` or Git commit `9cfffde`, allowing edited fixtures (mutant `m10`) to pass.
3. The optional live-checkout cross-check (`D:/Projects/mini-drifters`) ran silently without verifying commit `9cfffde` or working-tree cleanliness, risking false comparisons once `main` advances past v0.10.0.

## 2. Implemented Provenance Architecture

- **Verifier module:** [`test/support/v010-provenance.mjs`](../../test/support/v010-provenance.mjs) (covered by Tier 3 rule `test-shared` in `scripts/ci/test-plan.config.mjs`).
- **Dedicated unit & negative test suite:** [`test/v010-provenance.test.mjs`](../../test/v010-provenance.test.mjs) (automatically executed by `npm test`, `npm run test:qualify`, and GitHub Actions `unit` job).
- **Release-gate wiring:** Both [`test/gameplay-r4.test.mjs`](../../test/gameplay-r4.test.mjs) and [`test/persistence-r3.test.mjs`](../../test/persistence-r3.test.mjs) invoke `verifyPortableV010Fixtures()` before running portable downgrade cycles and `resolvePinnedV010Checkout()` before optional live-checkout cross-checks.

### Multi-Layer Integrity Checks

1. **Pinned trusted baseline (does not depend on mutable `MANIFEST.json` alone):** `TRUSTED_V010_BASELINE` pins `V010_BASELINE_COMMIT = '9cfffde2cd2ca83d263af9c537c381587aecebaf'` along with each of the 8 modules' exact `originalSha256`, `originalBytes`, `portableSha256`, `portableBytes`, `sharedImports`, and `localImports`.
2. **Strict directory & manifest inventory:** Rejects any missing module, unexpected extra file, or unexpected subdirectory in `test/support/v010/`, and asserts `MANIFEST.json` lists the exact same 8 modules and `baselineCommit`.
3. **Header, import-rewrite, and dual-hash verification (zero Git or external checkout required):** For each module, verifies both exact provenance header lines, exact portable file SHA-256 and byte length, exact allowed `../../../src/<dep>` and `./<dep>` import lists, and reconstructs the original v0.10.0 source to verify its SHA-256 and byte count against both `MANIFEST.json` and `TRUSTED_V010_BASELINE`.
4. **Non-swallowed historical Git comparison:** Probes `git cat-file -e 9cfffde2cd2ca83d263af9c537c381587aecebaf^{commit}` in a tightly scoped availability check. When `9cfffde` is present in the local Git object store, compares every reconstructed module **byte-for-byte** and by SHA-256 against `git show 9cfffde2cd2ca83d263af9c537c381587aecebaf:src/<file>` outside any assertion-catching `try/catch`. When unavailable (e.g., shallow CI `fetch-depth: 1`), falls back transparently to the pinned cryptographic check and reports `gitVerified=false` with the skip reason.
5. **Pinned optional live checkout (`resolvePinnedV010Checkout`):** Supports explicit `MINI_DRIFTERS_V010_CHECKOUT` (failing closed if missing, dirty, or not at `9cfffde`). When unset, checks `D:/Projects/mini-drifters` and runs the optional cross-check **only** if `HEAD === 9cfffde2cd2ca83d263af9c537c381587aecebaf` and `git status --porcelain` is empty; otherwise skips cleanly with an explicit test diagnostic so advancing `main` after v0.11.0 release never compares v0.11.0 against itself.

## 3. Verified Baseline Inventory (`9cfffde2cd2ca83d263af9c537c381587aecebaf`)

Full 64-character SHA-256 digests verified against `git show 9cfffde2cd2ca83d263af9c537c381587aecebaf:src/<file>`, `test/support/v010/<file>`, `test/support/v010/MANIFEST.json`, `test/support/v010-provenance.mjs`, and independent R5A-V verification (`D:\Projects\mini-drifters-review-v0.11-r5a-v-evidence\logs\f1-independent-provenance.log`):

| Module | Original Bytes | Original SHA-256 (LF) | Portable Bytes | Portable SHA-256 (LF) | Git Verified |
|---|---:|---|---:|---|:---:|
| `tour.js` | 20,709 | `f228e259fde37760ed546a36e3da35566003f5cf24aea0b3e66eb5a69b543ff1` | 20,918 | `8e51ef85f8e15abcd38602865a6cc37e5dc3d64882767898feaf2be762bddc88` | Yes |
| `tour-store.js` | 15,846 | `b1328fbbee943cbc09a8d5ebedd1a8cf8883886278232e82fa812f8604626194` | 16,050 | `d84e76134a281d530cddd7dbf28562e20097867c647357bfc0159d7385189dda` | Yes |
| `records.js` | 14,991 | `a42ff49e7eafdfbafd874cfa1934c7d36db5f2e2b16c0aef6a0164ea16fcefdd` | 15,225 | `a4404701907c9938eb7b070e53517ac0dac3f5bdf0bd52391a060770572f08f8` | Yes |
| `ghost.js` | 6,412 | `5c20ebc84b9a79be8b13d9e56873b4df41d513e52e6dbdef3789de04bdb8f852` | 6,622 | `36fcdd0d3a87f5d769cca30b60964ee5bd2c122cf89afa12621108902cc89916` | Yes |
| `ghost-store.js` | 15,508 | `3fb84209df607d23a99d7d0b17fa9212dfcf8544daf7db194a5b27b4e46e69fc` | 15,746 | `ae2908bc0c11c63b6a05777ddf6c94a782ca62bfe380626fd4cb369dbc19666d` | Yes |
| `gymkhana-records.js` | 7,872 | `b5932d58753600d28089257b4c5484a2fb8c9a2911e51ecde303b08f19dd207e` | 8,115 | `ef08f3f794c09459709737d6d20d15030a5e84108c14387c863ffe36a48a106d` | Yes |
| `getaway-records.js` | 10,181 | `3e50828d0274f5a6f0eaee157d83cfad05523e2622e997a07caf24b8eae1fd82` | 10,423 | `a7718432a5937c2c114e965c26fe489cc4c66ccd5aa4e7607cee4aba22eb9096` | Yes |
| `getaway-driver-records.js` | 7,416 | `428bca310ce8801cb54e75956b59c7d242dcd5821670cf9cc2ec4d669e0a2277` | 7,654 | `f2f5ddb5734156196e76221b8dc5e20012ba69dd94b3c68fbc6c3c9b8c870a2d` | Yes |

## 4. Negative & Mutation Testing Evidence

Executed against committed candidate `5f5a3d3` via `test/v010-provenance.test.mjs` and `harness/verify-r5a-mutants.mjs` (`logs/mutants.log`, `results/r5a-mutant-verification.json`):

| Scenario | Execution | Result |
|---|---|---|
| Pristine `test/support/v010/` (with Git `9cfffde` & shallow-CI `noGit`) | `test/v010-provenance.test.mjs` | **PASS** (`gitVerified=true` locally; portable check passes under `noGit`) |
| **Mutant `m10`** (weaken `tour-store.js` `validBest` to accept 4-part keys) | Isolated mutant run + unit negative test | **KILLED** (`exit=1`; fails `gameplay-r4`, `persistence-r3`, and `v010-provenance` with and without Git) |
| **Mutant `m11`** (corrupt `originalSha256` in `MANIFEST.json`) | Isolated mutant run + unit negative test | **KILLED** (`exit=1`; fails `gameplay-r4`, `persistence-r3`, and `v010-provenance`; never swallowed) |
| **Coordinated tamper** (edit `records.js` body + provenance header SHA + `MANIFEST.json` hash/bytes together, `noGit`) | `test/v010-provenance.test.mjs` | **KILLED** (rejected by pinned `TRUSTED_V010_BASELINE`) |
| Wrong `baselineCommit`, missing `ghost.js`, extra `unexpected.js`, extra subdir, tampered header, stray import rewrite | `test/v010-provenance.test.mjs` | **ALL KILLED** |
| Poisoned `git show` returning mismatched bytes | `test/v010-provenance.test.mjs` | **KILLED** (proves Git assertions are never swallowed) |
| Live checkout at wrong commit or dirty tree | `test/v010-provenance.test.mjs` | Explicit env var **fails closed**; default local dir transparently skipped |
| Pristine candidate restored / verified after mutation testing | `harness/verify-r5a-mutants.mjs` | **PASS** (`git status --porcelain` empty; `test/support/v010/` pristine) |

## 5. Exact Provenance Guarantee, Verified Shared-Module Inventory, and Remaining Limitations

- **Guarantee:** Any accidental edit, drift, omission, extra file, manifest mismatch, or coordinated file+manifest edit under `test/support/v010/` fails `npm test` and `npm run test:qualify` in both local full-history clones and shallow hosted CI clones without requiring `D:/Projects/mini-drifters`. Where commit `9cfffde` exists in Git history, every bundled module is additionally proved byte-for-byte identical to `git show 9cfffde:src/<file>`.
- **Independent R5A-V Closure (`F-1: CLOSED`):** Independent verification (`D:\Projects\mini-drifters-review-v0.11-r5a-v-evidence`, verdict **PASS WITH DOCUMENTED LIMITATIONS**, technical clearance for R5B: **YES**) recomputed all 8 module hashes, bytes, headers, import lists, and byte-for-byte reconstructions directly from Git `9cfffde` (`61 / 61` gate checks passed), killed `14 / 14` mutants in E1 (full history), `8 / 8` in E2 (depth-1 hosted-CI equivalent), and `3 / 3` in E3 (no git), exercised L1–L7 live-checkout pinning with real Git, and verified participation in `npm test` and `npm run test:qualify -- --unit-only`.
- **Verified Shared-Module Inventory (`9cfffde..5f5a3d3`, all 8 direct `../../../src/` imports — none changed between R4 `5b082f9` and R5A `5f5a3d3`):**
  - **Changed in file bytes since `9cfffde` (3 modules):**
    - `src/gymkhana.js` — changed in R2B (`0cb37b7`, vehicle dimensions and spinout-policy scoring); `GYMKHANA_CHALLENGES` and `challengeById` consumed by v0.10.0 `gymkhana-records.js` remain identical to `9cfffde`.
    - `src/medals.js` — extended in R4 (`5b082f9`) with vehicle-specific tables while preserving Muscle defaults and `MEDALS` consumed by v0.10.0 `getaway-records.js` identically.
    - `src/getaway-driver.js` — changed in R2B (`0cb37b7`) and R4 (`5b082f9`) while preserving `DRIVER_OUTCOMES` and `GETAWAY_DRIVER` consumed by v0.10.0 `getaway-driver-records.js` identically.
  - **Byte-for-byte identical to `9cfffde` (5 modules):**
    - `src/track.js`, `src/handling.js`, `src/scoring.js`, `src/tuning.js`, and `src/getaway-missions.js`.
    - *Transitive data note for `src/getaway-missions.js`:* `src/getaway-missions.js` itself did not change, but its transitive dependency `src/getaway-urban.js` changed in R2B (`0cb37b7`) and R4 (`5b082f9`) to add per-vehicle fields (`vehicleMedalTargets`, `pursuerTuningByVehicle`) to the exported `GETAWAY_MISSIONS` definitions. Because v0.10.0 `getaway-records.js` reads only `def.id`, `def.variant`, `def.medalTargets`, and `recordRules(def)`, independent R5A-V verification confirmed an identical derived index and identical medals across all `48,048` `(environment, handling, score)` points (`logs/f1-getaway-records-surface.log`, `logs/f1-shared-import-surface.log`, `logs/f1-gymkhana-shared-import.log`).
- **Remaining independently documented limitations (preserved into R5B):**
  1. **Shallow Git history (L-1):** In a shallow clone (`fetch-depth: 1`, such as the hosted CI `unit` job) or no-git export, `git show 9cfffde:...` is unavailable; integrity there relies on the pinned SHA-256 digests in `test/support/v010-provenance.mjs` (a Tier 3 file reviewed in code review and verified against real Git history in full-history checkouts, where even a limit probe rewriting fixture, manifest, and verifier together is caught by the Git comparison).
  2. **Shared-module dependencies (L-2):** Portable v0.10.0 fixtures import the candidate's current shared `src/` modules listed above (3 changed in bytes plus 1 transitive data change via `src/getaway-urban.js`). Every symbol consumed by the v0.10.0 records modules is verified identical, and fully unmodified v0.10.0 code is covered by the live checkout cross-check and independent R4-V S1 browser downgrade verification (Chromium & Firefox).
  3. **Automatic disabling of historical checkout cross-check (L-3):** The optional local live-checkout cross-check runs only while `D:/Projects/mini-drifters` is clean at `9cfffde` (or when `MINI_DRIFTERS_V010_CHECKOUT` explicitly points to a clean `9cfffde` checkout). Once `main` advances after publication, the default path skips itself cleanly with an explicit diagnostic while cryptographic fixture verification and full-history Git comparison continue running.
