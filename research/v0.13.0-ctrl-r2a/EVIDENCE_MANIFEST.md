# CTRL-R2A evidence manifest

Evidence root: `D:\Projects\_scratch\mini-drifters\ctrl-r2a\` (scratch, outside the repository). Every regular file under it is hashed in `SHA256SUMS.txt` at the root, with relative paths. It lists 7,675 files and was generated at 12:06 by `make-sha256sums.sh`. SHA-256 of `SHA256SUMS.txt`: `ae0809748699c50c7d404adc083570892ab286500703177176e22fb0d7aa7842`. The script excludes `LEDGER.md`, which is still being appended, and `SHA256SUMS.txt` itself. It hashes only regular files, so symbolic links planted by the isolation fixtures are listed neither as links nor as their targets.

The package has its own manifest: `owner-candidate\PACKAGE_SHA256SUMS.txt` (verified with `sha256sum -c`).

| Path | What it is | Session | Outcome |
|---|---|---|---|
| `LEDGER.md` | Authoritative incremental ledger. Snapshot in [LEDGER.md](LEDGER.md) | both | — |
| `FINDINGS_RESOLUTION_MATRIX.md` | Initial planned matrix from the interrupted session, preserved as written | interrupted | superseded by the repository matrix |
| `exact-fcd4ce2-source.tar`, `exact-fcd4ce2-browser-source\` | `git archive` of the packaged commit used for the diagnostic browser run | interrupted | includes that run's `artifacts\` |
| `exact-7b07a65-source.tar`, `exact-7b07a65-browser-source\` | `git archive` of the qualified source used for the gate | resumed | SHA-256 `5cdf2211…2531` |
| `browser-fixtures-*.txt`, `fixture-list.txt` | Audio and radio fixture checks against Git blobs | both | complete |
| `unit-7156a7c\`, `unit-fcd4ce2\`, `unit-7b07a65\` (+ `.console.log`) | Unit qualification | both | 1,168/1,169 + 1 TODO each |
| `targeted-units-1.log`, `targeted-browser-1…5.log` | Focused checks during remediation | interrupted | 1–4 found defects later fixed; 5 passes |
| `build-7156a7c\` | First remediation archive and harness | interrupted | **superseded** (O-R2A-7) |
| `build-fcd4ce2\` (+ `.console.log`) | Packaged candidate archive, manifest, build summary, Windows harness | interrupted | verified |
| `owner-candidate\` | Copy of the candidate for CTRL-R2A-V, `NOT-AUTHORIZED-PENDING-CTRL-R2A-V.txt`, `PACKAGE_SHA256SUMS.txt` | resumed | not authorized |
| `standalone-7156a7c-1\` | Windows Electron harness, first remediation build | interrupted | **FAILED**, trial 2 (trace retained) |
| `standalone-7156a7c-2\`, `standalone-fcd4ce2-1\` | Windows Electron harness | interrupted | PASS, DECK-R2 SKIP |
| `isolation-7156a7c-1\` | Shell fixtures on the first archive | interrupted | **FAILED**, fixture 01 (O-R2A-7) |
| `isolation-fcd4ce2-1\` | Shell fixtures 01–17 | interrupted | PASS |
| `isolation-fcd4ce2-2-supplemental\`, `…-3-…\` | Supplemental fixtures, wrong fixture assumptions | resumed | stopped, retained |
| `isolation-fcd4ce2-4-supplemental\` | Supplemental fixtures S01–S12 | resumed | PASS |
| `package-isolation-fixtures.py`, `package-isolation-supplemental.py` | Fixture scripts | both | — |
| `linux-fcd4ce2-1\`, `linux-runtime-probe.py`, `linux-renderer-check.py`, `wsl-runtime-libraries\` | WSL binary probe and two downloaded `.deb` files (not installed) | interrupted | discontinued; not Linux qualification |
| `production-7b07a65\`, `production-7b07a65-win\` | Production-profile verification builds | resumed | identity unchanged; not releases |
| `identity-check.py`, `identity-production-vs-evaluation.txt` | Profile identity comparison | resumed | PASS |
| `payload-vs-git-blobs.txt` | 90 packaged files against Git blobs at `fcd4ce2` and `7b07a65` | resumed | 0 differ |
| `process-lock\` | Process-lock and export-lock checks with disposable profiles | resumed | PASS |
| `r2-10-exact-export.log` | R2-10 in a fresh CRLF export | resumed | 1/1 pass |
| `controller-timing\` | Timing instrument, per-target traces, aggregate | resumed | 114 trials, 0 violations |
| `trace-summary.cjs` | Reads the retained `controller-samples-*.json` traces | resumed | — |
| `title-layout\` | V-06 measurement script, baseline and CTRL-R2 trees, results | resumed | 1024×600 clearance 6 → 10 px; no overlap or scroll |
| `negative-controls\` | M1, M2, M3 mutated trees, runner, logs, `results.txt` | resumed | all four runs FAIL as expected |
| `browser-fcd4ce2\` (+ `.console-4.log`) | Diagnostic full browser run of the packaged commit | interrupted, finished during resume | **FAILED 32/34**, retained |
| `browser-7b07a65\` (+ `.console.log`) | **Gate**, with `artifacts-snapshot\` of the tree's generated artifacts | resumed | **PASS 34/34**, one clean run |
| `win-disposable-local*\`, `final-win-disposable-local\` | Empty disposable `LOCALAPPDATA` roots from interrupted-session harness runs | interrupted | empty |
| `candidate-sha.txt`, `initial-remediation-sha.txt` | Commit ids recorded during the interrupted session | interrupted | — |

Outside this root, CTRL-R2A added one file and changed nothing: `D:\Projects\_scratch\mini-drifters\ctrl-r2\owner-candidate\REJECTED-DO-NOT-INSTALL.txt`. Temporary files went to `D:\Projects\_scratch\mini-drifters\tmp\` (`TEMP`/`TMP`). The worktree's project-defined `.cache\electron` holds the verified Electron downloads.
