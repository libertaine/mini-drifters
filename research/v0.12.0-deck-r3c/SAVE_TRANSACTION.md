# Mini Drifters v0.12.0 — DECK-R3C Transactional Save Handling

**Remediation source commit:** `f4bf15f482f0ed9eeeaec202a257472992305e96` (`sourceDirty: false`)  
**Qualified release candidate archive:** `mini-drifters-v0.12.0-linux-x64.tar.gz`  
**Candidate archive SHA-256:** `129ad3803f0d9df28f3c8794357531c495f9f9b795f537a44b1513d29b0c6034`  
**Scope:** Remediation of `R3B-07`, `R3B-08`, and `R3B-10` across `desktop/policy.cjs`, `desktop/main.cjs`, `desktop/scripts/build-linux-x64.mjs`, `docs/STEAM_DECK.md`, `docs/PACKAGING.md`, `test/save-transaction.test.mjs`, and `desktop/scripts/test-electron-remediation.mjs`.

---

## 1. Root Causes Identified in DECK-R3B

1. **Duplicate JSON keys (`R3B-10`):** Standard `JSON.parse()` silently accepts duplicate object property names (e.g., `{"mini-drifters-sound":"off","mini-drifters-sound":"on"}`), keeping only the last occurrence.
2. **Shallow structured-value validation (`R3B-07`):** `validateSaveBundle()` only checked that structured save keys parsed as plain JSON objects. Malformed audio preferences (unknown stations, out-of-range volumes) and malformed ghost payloads (missing samples, bad checksums, wrong clocks) passed import validation and overwrote valid player saves.
3. **Non-transactional sequential `localStorage` writes (`R3B-08`):** `runSaveTransfer()` iterated `Object.entries(plan.writes)` calling `localStorage.setItem(k, v)` without rollback, rollback journaling, or profile locking. A `QuotaExceededError` on a later key left earlier overwrites committed on disk, and headless CLI transfers skipped `requestSingleInstanceLock()`, allowing concurrent access with a running game window.
4. **Shell tilde expansion pitfall (`R3B-10`):** Documentation examples wrote `--export-saves=~/mini-drifters-saves.json`. In POSIX shells, `~` does not expand after `=`, causing the app to resolve a literal `./~/` relative path instead of `$HOME`.

---

## 2. Implemented Remediation Architecture

### 2.1 Strict RFC 8259 JSON Parsing (`parseJsonStrict` / `parseSaveBundleJson`)
- Implemented a zero-dependency recursive-descent RFC 8259 parser in `desktop/policy.cjs`.
- Rejects duplicate keys at **every** nesting depth (both top-level bundle keys and nested structured JSON strings stored inside `localStorage` values).
- Rejects prototype-pollution keys (`__proto__`, `constructor`, `prototype`) at every depth and constructs objects cleanly via `Object.defineProperty`.
- Enforces a bounded nesting depth (`MAX_JSON_DEPTH = 64`), maximum bundle file size (`16 MiB`), and maximum per-key byte length (`6 MiB`).

### 2.2 Full Semantic Validation Across All 23 Allowlisted Save Keys
Before any storage mutation is attempted, `validateSaveBundle()` semantically validates all 23 canonical allowlisted keys against the exact schemas enforced by `src/` modules while preserving full compatibility with both DECK-R2 prototypes and legacy Muscle v0.2.0–v0.10.0 keys:

- **4 scalar preference keys:** exact enum matching (`mini-drifters-sound`, `mini-drifters-handling`, `mini-drifters-vehicle`, `mini-drifters-ghost-mode`).
- **Audio preferences (`mini-drifters-audio`):** validates known keys only, `station` ∈ `{garage-rock, synth-fm, redline-radio, off}`, and finite numeric `musicVolume` / `effectsVolume` ∈ `[0, 100]`.
- **4 ghost stores (`mini-drifters-ghosts*-v1`):** validates store size (`<= 2,500,000` chars), per-entry size (`<= 160,000` chars), valid track IDs and handling modes, matching vehicle ID, `SAMPLE_EVERY = 4` (`120 Hz / 30 Hz`), exact FNV-1a checksum (`checksumPayload`), sample array length, monotonic timestamps, and finite bounded coordinates/velocities — cross-tested directly against `src/ghost-store.js:encodeEntry`.
- **4 track record stores (`mini-drifters-records`, `-v2`, `-v3`, `mini-drifters-vehicle-records-v1`):** validates version tags, track/vehicle/handling keys, and finite non-negative score/lap/combo fields, including legacy v1/v2 formats.
- **2 Gymkhana & 4 Getaway / Getaway Driver stores:** validates mode/challenge IDs, outcome enums (`ghost`, `low-profile`, `lost-them`), and bounded numeric stats/counts.
- **4 Tour stores (`mini-drifters-tour*-v1`):** validates `rules: "tour-1"`, length specs (`sprint` 4 rounds / `grand` 7 rounds), field difficulty, lineup tracks, rival roster marks, completed results, history limit (`<= 12`), and bests.

### 2.3 Profile Serialization, Write-Ahead Rollback Journal, and Compensating Rollback
1. **Mutual exclusion for profile access:** Both interactive GUI sessions and headless `--export-saves` / `--import-saves` invocations now acquire **both** Electron's `app.requestSingleInstanceLock()` and an exclusive lockfile (`.mini-drifters-save-transfer.lock` via `O_CREAT | O_EXCL` with stale-PID cleanup) inside `userDataDir`. Running a save import/export while the game is open fails cleanly with exit code `1` and zero storage mutation.
2. **Minimal internal transfer surface:** Headless transfers and crash recovery load an internal minimal document (`app://mini-drifters/__save_transfer__.html`), served by the custom protocol handler **only** while an active main-process transfer/recovery window is open, avoiding unnecessary gameplay scripts or audio startup.
3. **Conflict detection before mutation:** `planSaveImport(existing, bundle, { overwrite })` checks all keys and detects all conflicts before writing anything. Conflicting imports without `--overwrite` exit with code `2` and leave storage untouched.
4. **Durable write-ahead rollback journal:** Immediately before writing to `localStorage`, `main.cjs` writes `save-import-journal.json` inside `userDataDir` via `writeFileAtomically()` (sibling temp file -> `fsync` -> `rename`), recording the exact `preImage` (`string` or `null`) for every key in `plan.writes`.
5. **Synchronous compensating rollback (`applyTransactionalStorageWrites`):** Inside the renderer `localStorage` transaction:
   - Captures `preImage` for every key being written.
   - Applies writes sequentially; if **any** write throws (such as Chromium's `QuotaExceededError`), rollback runs immediately:
     1. **First**, removes every newly inserted key (`preImage[k] === null`) to reclaim storage quota before restoring prior values.
     2. **Second**, restores every overwritten key (`typeof preImage[k] === 'string'`) back to its exact `preImage[k]`.
     3. **Third**, verifies that every touched key equals its exact `preImage[k]`.
   - Back in the main process, flushes Chromium storage (`session.defaultSession.flushStorageData()`), re-reads `localStorage`, confirms exact equality with `preImage`, removes `save-import-journal.json` only after verified rollback, and exits with code `1`.
6. **Commit & crash recovery (`recoverPendingSaveJournalIfPresent`):**
   - On success, `main.cjs` calls `flushStorageData()`, reads back every written key to verify persistence, and **only then** deletes `save-import-journal.json` (commit point).
   - If the process is killed (`SIGKILL` / crash / power loss) between journal creation and journal deletion, the **next** launch (GUI or CLI) detects `save-import-journal.json`, restores the exact `preImage` via `restoreStorageFromPreImage`, flushes Chromium storage, deletes the journal, and proceeds safely (with `inInternalTransferOrRecovery` guarding `window-all-closed` so destroying the hidden recovery window never terminates startup).
7. **Atomic save export:** `--export-saves=PATH` writes to a sibling temporary file, calls `fsync`, and renames onto `PATH`, ensuring an interrupted export never truncates an existing backup file.
8. **Shell path documentation (`R3B-10`):** Updated `docs/STEAM_DECK.md`, `docs/PACKAGING.md`, `docs/RELEASE-v0.12.0.md`, and the generated `README-STEAMDECK.txt` to use `"$HOME/mini-drifters-saves.json"`.

---

## 3. Honest Persistence Guarantees and Limitations

> **Important:** Chromium `localStorage` is backed by an asynchronous LevelDB store flushed via `session.defaultSession.flushStorageData()`. Sequential `localStorage.setItem()` calls are **not** a kernel-level ACID database transaction.

| Property | Actual Guarantee | Documented Limitation |
| --- | --- | --- |
| **Invalid bundle / bad schema / duplicate keys / prototype keys** | 100% rejected in memory before touching `localStorage` or creating a journal. | None. |
| **Conflict without `--overwrite`** | 100% refused (`exit 2`) before touching `localStorage`. | None. |
| **Mid-write `QuotaExceededError` or storage error** | Compensating rollback removes newly inserted keys first to free quota, restores all earlier overwritten keys, verifies pre-image equality, flushes storage, and exits `1`. | If the underlying filesystem is completely full (`ENOSPC`) at the OS level so LevelDB cannot persist rollback writes, `save-import-journal.json` remains on disk for recovery on next launch once space is available. |
| **Process crash / `SIGKILL` mid-import** | `save-import-journal.json` was `fsync`'d before any `localStorage` mutation; next startup deterministically restores exact `preImage` and flushes storage. | If a sudden power loss corrupts Chromium's underlying LevelDB files themselves (outside application control), LevelDB recovery depends on Chromium's internal WAL/manifest handling. |
| **Concurrent GUI + CLI access** | Refused via `requestSingleInstanceLock()` + exclusive `.mini-drifters-save-transfer.lock`. | Protects the same `userDataDir`; users manually copying raw LevelDB directories while Electron runs remain outside application lock scope. |

---

## 4. Regression Evidence

All suites below passed against the final committed candidate `129ad3803f0d9df28f3c8794357531c495f9f9b795f537a44b1513d29b0c6034`:

1. **Unit tests (`test/save-transaction.test.mjs`, part of `npm test` — 5/5 PASS):**
   - `parseJsonStrict` duplicate keys, prototype pollution (`__proto__`, `constructor`, `prototype`), nesting depth, and malformed JSON.
   - Canonical compatibility across all 23 keys generated directly by `src/ghost-store.js`, `src/records.js`, `src/gymkhana-records.js`, `src/getaway-records.js`, `src/tour-store.js`, and legacy v1/v2 formats.
   - Semantic rejection of invalid ghosts (bad checksum, bad `sampleEvery`, non-finite coordinates, unknown tracks), invalid audio stations/volumes, invalid records/challenges/tours.
   - Mocked `QuotaExceededError` / second-write failure verifying compensating rollback removes new keys before restoring overwritten keys and matches pre-image byte-for-byte.
   - `restoreStorageFromPreImage` crash recovery verification.
2. **Verbatim independent R3B save & policy suite (`electron-policy.mjs` — 9/9 PASS, `final/electron-policy-final.json`):**
   - Previously **6/9 PASS / 3 FAIL** on rejected R3A. Now **9/9 PASS**, including:
     - `duplicate JSON save-key names are rejected` — PASS
     - `semantically invalid ghost and audio preferences are rejected before writing` — PASS
     - `late quota failure preserves the pre-import values` — PASS
     - `actual R2 renderer writes a preference that R3A reads from the same profile` — PASS
3. **R3C live Electron remediation suite (`desktop/scripts/test-electron-remediation.mjs` — save & lock cases PASS, `final/electron-remediation-final.json`):**
   - **Real Chromium `QuotaExceededError` with valid payload:** Constructed a 100% semantically valid `923,408`-byte multi-track encoded ghost payload (`mini-drifters-ghosts-v1`) paired with an earlier valid overwrite (`mini-drifters-sound: "on"`), filled the origin to Chromium's real quota (`199` blocks), confirmed genuine `QuotaExceededError: Failed to execute 'setItem' on 'Storage': Setting the value of 'mini-drifters-ghosts-v1' exceeded the quota.`, and verified post-failure export matched pre-import inventory (`mini-drifters-sound: "off"`, `mini-drifters-vehicle: "street"`) identically.
   - **Interrupted import crash recovery:** Planted a durable `save-import-journal.json` with mutated `localStorage` simulating a mid-write `SIGKILL`, launched Electron, confirmed automatic recovery restored exact pre-import state and removed the journal.
   - **Profile lock serialization:** Launched GUI Electron instance and verified concurrent `--export-saves` and `--import-saves` both fail with exit `1` (`another Mini Drifters instance is currently using this profile. Close it first.`).
   - **DECK-R2 prototype compatibility:** Verified R2 harness writes (`mini-drifters-audio`, `mini-drifters-vehicle: "roadster"`) import/export cleanly under R3C.
4. **Stock standalone qualification (`test/standalone-electron-qualify.mjs` — 13/13 PASS, `final/standalone-electron-qualify.log`):**
   - Confirmed `save_persistence_across_exit_and_relaunch`, `save_export_import_conflict_overwrite_and_validation`, and `deck_r2_prototype_save_compatibility`.
