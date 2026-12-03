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

| Module | Original Bytes | Original SHA-256 (LF) | Portable Bytes | Portable SHA-256 (LF) | Git Verified |
|---|---:|---|---:|---|:---:|
| `tour.js` | 20,709 | `f228e259…b543ff1` | 20,918 | `8e51ef85…62bddc88` | Yes |
| `tour-store.js` | 15,846 | `b1328fbb…4626194` | 16,050 | `d84e7613…85189dda` | Yes |
| `records.js` | 14,991 | `a42ff49e…16fcefdd` | 15,225 | `a4404701…572f08f8` | Yes |
| `ghost.js` | 6,412 | `5c20ebc8…bdb8f852` | 6,622 | `36fcdd0d…2cc89916` | Yes |
| `ghost-store.js` | 15,508 | `3fb84209…4e46e69f` | 15,746 | `ae2908bc…bc19666d` | Yes |
| `gymkhana-records.js` | 7,872 | `b5932d58…19dd207e` | 8,115 | `ef08f3f7…a48a106d` | Yes |
| `getaway-records.js` | 10,181 | `3e50828d…8eae1fd8` | 10,423 | `a7718432…2eb9096` | Yes |
| `getaway-driver-records.js` | 7,416 | `428bca31…9e0a2277` | 7,654 | `f2f5ddb5…c870a2d` | Yes |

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

## 5. Exact Provenance Guarantee and Remaining Limitations

- **Guarantee:** Any accidental edit, drift, omission, extra file, manifest mismatch, or coordinated file+manifest edit under `test/support/v010/` fails `npm test` and `npm run test:qualify` in both local full-history clones and shallow hosted CI clones without requiring `D:/Projects/mini-drifters`. Where commit `9cfffde` exists in Git history, every bundled module is additionally proved byte-for-byte identical to `git show 9cfffde:src/<file>`.
- **Remaining limitations:**
  1. In a shallow clone (`fetch-depth: 1`, such as the hosted CI `unit` job), `git show 9cfffde:...` is unavailable; integrity there relies on the pinned SHA-256 digests in `test/support/v010-provenance.mjs` (a Tier 3 file reviewed in code review and verified against real Git history locally and in full-history checkouts).
  2. Three shared modules imported by the portable v0.10.0 persistence files (`src/medals.js`, `src/getaway-missions.js`, `src/getaway-driver.js`) were extended in R4 to add vehicle-specific tables while preserving Muscle defaults (`vehicleId` omitted) identically; the other five shared imports (`track.js`, `handling.js`, `scoring.js`, `tuning.js`, `gymkhana.js`) remain byte-for-byte identical to `9cfffde`. Full application-level downgrade against unmodified `9cfffde` was independently proven in R4-V S1 (Chromium & Firefox) and cross-checked locally against clean `D:/Projects/mini-drifters` (`9cfffde`).
