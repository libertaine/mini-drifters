# CTRL-R2A report: remediation and replacement candidate

**Outcome:** **PASS WITH DOCUMENTED LIMITATIONS — READY FOR INDEPENDENT CTRL-R2A-V.** Every CTRL-R2-V finding (V-01 to V-09) is corrected and qualified here. The clean browser gate passed 34/34 and the unit total is 1,168/1,169 with 1 TODO. These remain open: R2-19 (intermittent controller timeout), R2-21 (no native Linux execution of the packaged binary), R2-11 (physical acceptance), and the owner decisions D-1 to D-12.

CTRL-R2A remediates the findings of the independent CTRL-R2-V verification (HOLD) and qualifies a replacement evaluation candidate. It stops at CTRL-R2A-V. This report does not claim independent verification, and it does not authorize owner installation, physical acceptance, CTRL-R3 or publication.

Environment policy applied: `ENV-R2B-3 / PROJECT-BOUNDARY`.

## 1. Identity

| Item | Value |
|---|---|
| Repository, common directory | `D:\Projects\mini-drifters`, `D:/Projects/mini-drifters/.git` |
| Worktree, branch | `D:\Projects\_worktrees\mini-drifters\ctrl-r2`, `feature/v0.13.0-ctrl-r2` (local only, not pushed) |
| Production baseline | `5680bba0d20e49726c7e74e5462c205156e2dea2` (`main`, v0.12.0), unchanged |
| CTRL-R2 head (verified, HOLD) | `f9bb62bf72df1bc69df4cbaf461aca744fc8c13e` (packaged `be6f98f25c3ae4d6110fca253ec493ad4e890e50`) |
| Remediation | `7156a7c12c797445347d63bd874d3b21933210b6` |
| **Packaged commit** | **`fcd4ce25ba66dfbf7583a44857db6823ccf066c9`** |
| Test-only correction | `7b07a65eb3ca1bef0d4e8a2b80b6839d7eea4f23` (**qualified source**) |
| Documentation | The commit that adds this folder (branch head) |
| Replacement archive | `mini-drifters-v0.13.0-ctrl-r2a-fcd4ce25ba66-linux-x64.tar.gz`, SHA-256 `e57a16db3b5c0e0da34538f6f54d9255e4a4b12f644a4ce209794083131487e5`, in `D:\Projects\_scratch\mini-drifters\ctrl-r2a\owner-candidate\` (**not authorized for installation**) |
| Rejected CTRL-R2 archive | `D:\Projects\_scratch\mini-drifters\ctrl-r2\owner-candidate\mini-drifters-ctrl-r2-candidate-be6f98f-linux-x64.tar.gz`, SHA-256 `5344abdffced215d5b01460c13df5cf2c8856866c016c73a75c13768d4e3688c`, retained with `REJECTED-DO-NOT-INSTALL.txt` |

### Packaged commit versus HEAD

The archive was built from clean `fcd4ce2` (`sourceDirty: false`). `7b07a65` changes only `test/tracks-browser.mjs` and `test/tutorial-browser.mjs`, which are not packager inputs. The documentation commit changes only `research/v0.13.0-ctrl-r2a/`. Shipped-file equivalence: all 90 manifest game files are byte-identical to the Git blobs at both `fcd4ce2` and `7b07a65` (`payload-vs-git-blobs.txt`). The packager scripts, `desktop/` and `desktop/linux/` have the same tree entries at both commits. No rebuild was needed.

### Visible identity (consistent across all surfaces)

| Surface | Value |
|---|---|
| Archive file name | `…-v0.13.0-ctrl-r2a-fcd4ce25ba66-linux-x64.tar.gz` |
| Manifest | `sourceCommit fcd4ce25…`, `sourceDirty false`, `evaluation.id mini-drifters-ctrl-r2`, `evaluation.version v0.13.0-ctrl-r2a` |
| Window title | `Mini Drifters CTRL-R2 Evaluation v0.13.0-ctrl-r2a` |
| Version badge, tooltip | `v0.13.0-ctrl-r2a`; "Candidate commit fcd4ce25ba66dfbf7583a44857db6823ccf066c9" |
| `--version` | `Mini Drifters CTRL-R2 Evaluation v0.13.0-ctrl-r2a (standalone-linux-x64, Electron 45.6.1, …)` with the candidate commit line |
| Origin | `app://mini-drifters-ctrl-r2` |
| Desktop entry | `Name=Mini Drifters CTRL-R2 Evaluation v0.13.0-ctrl-r2a`, `StartupWMClass=mini-drifters-ctrl-r2` |
| Install, profile | `~/Applications/MiniDrifters-CTRL-R2`, `~/.config/mini-drifters-ctrl-r2` |
| Instructions | [OWNER_EVALUATION.md](OWNER_EVALUATION.md) uses the same name, hash and paths |

## 2. Recovered and new work

The interrupted session had produced `7156a7c` and `fcd4ce2` and the runs below. Each was re-read from its retained evidence rather than from the earlier summary (ledger, 11:03 and 11:37):

| Recovered | State on resume |
|---|---|
| `unit-7156a7c`, `unit-fcd4ce2` | Complete, PASS (1,168/1,169, 1 TODO) |
| `build-7156a7c` | Superseded archive; its installer rejects its own package (O-R2A-7) |
| `isolation-7156a7c-1` | **FAILED**, fixture 01 (O-R2A-7). Nothing installed |
| `build-fcd4ce2` | Archive verified: hash matches `.sha256`, build summary and manifest |
| `isolation-fcd4ce2-1` | Complete, 01–17 PASS, protected digests unchanged |
| `standalone-7156a7c-1` | **FAILED**, consecutive trial 2. Trace retained and analysed |
| `standalone-7156a7c-2`, `standalone-fcd4ce2-1` | PASS (DECK-R2 prototype check SKIP) |
| `linux-fcd4ce2-1`, `wsl-runtime-libraries` | WSL binary probe exit 127; 2 `.deb` files downloaded to scratch only, nothing installed. Discontinued |
| `browser-fcd4ce2` (PID 20588, running on resume) | Left to finish without interference: **FAILED 32/34** (tutorial, tracks), retained |

New in this session:

* commit `7b07a65`;
* unit at `7b07a65`;
* exact `7b07a65` export and fixture verification;
* focused reruns;
* **the gate**;
* controller timing (114 trials);
* supplemental isolation S01–S12 (attempts 2–4);
* process lock check;
* production-profile builds (Linux and Windows) and the identity comparison;
* R2-10 export check;
* payload-versus-blob check;
* owner-candidate packaging and the rejected-archive marker;
* title layout measurement;
* negative controls;
* all documents in this folder.

## 3. Findings

All findings are in [FINDINGS_RESOLUTION_MATRIX.md](FINDINGS_RESOLUTION_MATRIX.md) with root cause, correction, files, coverage, results and limitations.

| Status | Findings |
|---|---|
| Corrected (pending CTRL-R2A-V) | V-01 to V-09; R2-05 (evaluation identity), R2-09 (with V-06), R2-10; R2-16 mixed-device dispatch (with V-02) |
| Preserved | R2-01 to R2-04, R2-17, R2-18, R2-20 |
| Open | **R2-19** (intermittent controller timeout), **R2-21** (native Linux runtime), **R2-11** (physical acceptance) |
| Owner decision | R2-06, R2-07, R2-08, R2-12, R2-13, R2-14, R2-15, R2-16 (Controls stop), V-09 follow-profile, O-R2A-5 |
| New observations | O-R2A-1 to O-R2A-7 |

Remediation documents:

* [PACKAGE_ISOLATION_CONTRACT.md](PACKAGE_ISOLATION_CONTRACT.md) and [PACKAGE_ISOLATION_TEST_RESULTS.md](PACKAGE_ISOLATION_TEST_RESULTS.md): V-01;
* [PAUSE_NAVIGATION_REMEDIATION.md](PAUSE_NAVIGATION_REMEDIATION.md): V-02 and R2-16;
* [PREFERENCE_RESET_REMEDIATION.md](PREFERENCE_RESET_REMEDIATION.md): V-03 and V-09;
* [CONTROLLER_TIMEOUT_INVESTIGATION.md](CONTROLLER_TIMEOUT_INVESTIGATION.md): R2-19;
* [REGRESSION_COVERAGE_REMEDIATION.md](REGRESSION_COVERAGE_REMEDIATION.md): V-07.

## 4. Qualification

Details are in [QUALIFICATION.md](QUALIFICATION.md).

| Area | Result |
|---|---|
| Unit (62 files) | 1,169 executed, 1,168 pass, 0 fail, 0 skipped, 1 TODO (Dockyard). The count equals CTRL-R2's 1,169; its one failure (R2-10) is resolved |
| Browser gate (34 suites, both engines, exact `7b07a65`) | **34/34 PASS** in one clean run (0 failed, missing, unexpected, duplicate or malformed; no retry) |
| Standalone Windows Electron (packaged `fcd4ce2`) | 14 PASS, 1 optional SKIP |
| Controller timing | 114 trials, 0 invariant violations |
| Package isolation | Fixtures 01–17 and S01–S12 PASS; production identity unchanged; process lock PASS |
| Linux binary execution | Not performed (no approved host) |

## 5. Controller timeout (R2-19)

The new failure (`standalone-7156a7c-1`, trial 2) is classified as **correct enforcement of the v0.12.0 neutral contract under synthetic harness timing**. The harness pressed A before the first poll after reset, so no neutral was sampled and the release made no rising edge. `src/controller.js` is byte-identical to v0.12.0. Realistic timing started 71/72 runs; the one miss is the same mechanism at a 16 ms press. All 60 presses at ≥33 ms started, and the timing negative controls reproduce both the new trace (N1) and the R2-19 candidate mechanism (N2). This explains the CTRL-R2A failure, **not** R2-19. R2-19 failed at the second press, not the first, and kept no samples. Its only demonstrated mechanism (N2) needs a renderer stall of 70 ms or more falling on the release. No stall that large occurred in the 114 trials (maximum 42.7 ms), although CTRL-R2-V recorded a 120 ms gap elsewhere. **R2-19 remains open.** The harness now keeps a full trace from every trial.

## 6. Limitations

* **R2-21:** no execution of the packaged Linux binary. Shell fixtures (WSL) and Windows Electron are not Linux runtime evidence. The Linux-only `main.cjs` branches (fixed evaluation profile, DMI read, `StartupWMClass` grouping, O-R2A-1) were reviewed, not run.
* **R2-19:** open (above).
* **R2-11:** no physical controller or Steam Deck acceptance.
* Inherited installer trap behaviour on transaction markers (O-R2A-2/3) is recorded, not changed.
* The shared renderer accepts the evaluation host for the platform hint (O-R2A-4). It is inert in production.
* Performance numbers are Windows-host only. They are not Steam Deck measurements.
* Trigger-level guidance checks remain unit-only.

## 7. Owner decisions

D-1 to D-12 are in [HANDOFF.md](HANDOFF.md). They include D-11, whether to authorize installing the replacement after CTRL-R2A-V, and D-12, an approved Linux host for R2-21. None were decided here.

## 8. Not changed

Main (`5680bba`), tags (12, none added), releases, GitHub Pages and the remote are untouched, and nothing was pushed. Also unchanged: accepted research, CTRL-R2 and CTRL-R2-V evidence, production installations, the owner's Steam Deck, and camera, physics and scoring behaviour. Exit Game was not implemented. The one addition outside `ctrl-r2a` is a new marker file, `ctrl-r2\owner-candidate\REJECTED-DO-NOT-INSTALL.txt`. No existing file there changed. `src/controller.js` and `desktop/linux/` are byte-identical to v0.12.0. CTRL-R2A did not touch `package.json` (version still 0.12.0) or `CHANGELOG.md`. Their only differences from v0.12.0 come from CTRL-R2: one test script entry and an Unreleased section.

## 9. Handoff

[HANDOFF.md](HANDOFF.md) lists what CTRL-R2A-V should reproduce independently. Evidence: `D:\Projects\_scratch\mini-drifters\ctrl-r2a\` (`LEDGER.md` is authoritative; `SHA256SUMS.txt`). The ledger snapshot is [LEDGER.md](LEDGER.md) and the manifest index is [EVIDENCE_MANIFEST.md](EVIDENCE_MANIFEST.md).
