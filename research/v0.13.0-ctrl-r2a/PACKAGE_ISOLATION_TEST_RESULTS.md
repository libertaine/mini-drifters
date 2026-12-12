# CTRL-R2A package isolation test results

Candidate archive under test: `mini-drifters-v0.13.0-ctrl-r2a-fcd4ce25ba66-linux-x64.tar.gz`, SHA-256 `e57a16db3b5c0e0da34538f6f54d9255e4a4b12f644a4ce209794083131487e5`, packaged from clean commit `fcd4ce25ba66dfbf7583a44857db6823ccf066c9`. Evidence root: `D:\Projects\_scratch\mini-drifters\ctrl-r2a\`. The contract being tested is in [PACKAGE_ISOLATION_CONTRACT.md](PACKAGE_ISOLATION_CONTRACT.md).

**Scope of the execution environment.** Shell fixtures ran the archive's own `install.sh`, `uninstall.sh`, `install-desktop-entry.sh` and launcher script under WSL2 Ubuntu 24.04. They used a disposable `HOME` inside the scratch folder. Electron checks ran the Windows qualification harness built from the same commit. **Neither is execution of the packaged Linux binary** (R2-21 stays open). No owner installation, owner save, Steam shortcut or system setting was touched.

## 1. Archive integrity and identity

| Check | Result | Evidence |
|---|---|---|
| Archive SHA-256 matches `.sha256`, `build-summary.json` and the manifest `artifact` block | PASS | `build-fcd4ce2\`, `isolation-fcd4ce2-1.console.log` |
| 198 entries, regular files and directories only, single root, unique names | PASS | `package-isolation-fixtures.py` |
| 90 game files: each size and SHA-256 matches the manifest | PASS | same |
| Internal `resources/app/manifest.json` equals the external manifest minus `artifact` | PASS | same |
| 90 packaged game files are byte-identical to the Git blobs at `fcd4ce2` **and** at `7b07a65` | PASS (0 differ at each) | `payload-vs-git-blobs.txt` |
| Manifest `sourceCommit` `fcd4ce2…`, `sourceDirty` false, `evaluation.id` `mini-drifters-ctrl-r2`, `evaluation.version` `v0.13.0-ctrl-r2a` | PASS | same |

## 2. Production profile keeps production identity

A scratch production build from `7b07a65` (`production-7b07a65\mini-drifters-v0.12.0-linux-x64.tar.gz`, SHA-256 `5dc3ed56…7c19`, verification only, not a release) was compared with the evaluation archive (`identity-production-vs-evaluation.txt`):

| Field | Production | Evaluation |
|---|---|---|
| `EVALUATION_BUILD` in `policy.cjs` | `null` | frozen profile |
| package name / productName / version | `mini-drifters` / `Mini Drifters` / `0.12.0` | `mini-drifters-ctrl-r2` / `Mini Drifters CTRL-R2 Evaluation` / `0.13.0-ctrl-r2a` |
| Launcher pair | `mini-drifters`, `mini-drifters-bin` | `mini-drifters-ctrl-r2`, `mini-drifters-ctrl-r2-bin` |
| Default install / config | `Applications/MiniDrifters`, `CONFIG_HOME/mini-drifters` | `Applications/MiniDrifters-CTRL-R2`, `CONFIG_HOME/mini-drifters-ctrl-r2` |
| Desktop entry | `Name=Mini Drifters`, `Icon=mini-drifters`, `StartupWMClass=mini-drifters` | `Name=Mini Drifters CTRL-R2 Evaluation v0.13.0-ctrl-r2a`, `Icon=mini-drifters-ctrl-r2`, `StartupWMClass=mini-drifters-ctrl-r2` |
| Manifest `evaluation` block | absent | present |
| `main.cjs` SHA-256 | `b1c02e6a…5f05` | `b1c02e6a…5f05` (identical) |
| 90-file game payload | identical | identical |

## 3. Shell fixtures, run 1 (`isolation-fcd4ce2-1`, from the interrupted session, re-read here)

Protected sentinels are a v0.12.0 production edition (`~/Applications/MiniDrifters`, `~/.config/mini-drifters`, `mini-drifters.desktop`, icons) and a CTRL-R0A research edition (`MiniDrifters-CTRL-R0`, `mini-drifters-ctrl-r0`). There is also a Steam `shortcuts.vdf`. Their SHA-256 snapshot was compared after **every** step.

| Step | Exit | Outcome |
|---|---:|---|
| 01 clean install | 0 | Dedicated directory and profile; entry carries `X-MiniDriftersEvaluation` and `v0.13.0-ctrl-r2a`. Foreign `XDG_*` directories not created. |
| 02 upgrade | 0 | Evaluation save preserved |
| 03 tampered source | 1 | Integrity failure, installed copy unchanged |
| 04 conflicting desktop entry | 1 | Foreign entry kept verbatim, registration rolled back |
| 05 install `--dir` production | 2 | Refused |
| 06 uninstall `--dir` research `--purge-saves` | 2 | Refused |
| 07 traversal `--dir` | 2 | Refused |
| 08 extracted desktop helper | 2 | Refused outside the dedicated directory |
| 09 launcher `--user-data-dir=<production profile>` | 2 | Refused before exec |
| 10 upgrade killed (SIGKILL) after moving the old copy aside | −9 | Transaction marker kept, target absent |
| 11 recover and upgrade | 0 | Recovered, save preserved, marker cleared |
| 12 purge with profile replaced by a link to the production profile | 1 | Refused, link left |
| 13 normal uninstall | 0 | App and entry removed, saves kept |
| 14 install over a link to the research directory | 1 | Refused |
| 15 install over a desktop entry linked to production's | 1 | Refused |
| 16 reinstall | 0 | |
| 17 `--purge-saves` with a nested link into the production profile | 0 | Evaluation profile removed, link not followed |
| Final | | **Protected production, research, registration and Steam digests unchanged** |

**Earlier failed run on the first remediation archive (retained).** The interrupted session first ran the same script against the `7156a7c` archive (`isolation-7156a7c-1`). The archive integrity checks passed (90 files, 198 entries). Then **01 clean install exited 1**: "extracted source manifest.json schema or version verification failed". The evaluation transform of `install.sh` in `7156a7c` had rewritten the canonical `<title>` check to expect the evaluation title. The packaged `index.html` keeps the base title, because Electron adds the evaluation badge only at runtime, so the installer rejected its own package. Nothing was installed and the fixture stopped. `fcd4ce2` (`desktop/scripts/evaluation-profile.mjs`, +6 lines) restores the canonical title check. It also adds an explicit guard that the manifest `evaluation.id` and `evaluation.version` match the profile. The `fcd4ce2` run above is the run that counts. The `7156a7c` archive (`build-7156a7c\`) is superseded and must not be installed.

## 4. Shell fixtures, supplemental (`isolation-fcd4ce2-4-supplemental`, this session)

Script: `package-isolation-supplemental.py`. Same sentinels, with the snapshot compared after every step. It also checks that nothing is created outside the disposable home. Attempts 2 and 3 stopped on wrong fixture assumptions about inherited trap behaviour (see §6). They are retained with their logs. Attempt 4 is the complete run.

| Fixture | Exit | Outcome |
|---|---:|---|
| S01 fresh install killed (SIGKILL) right after the staging copy | −9 | Marker, lock and staging left; no target |
| S02 rerun install | 0 | Recovered: installed, no marker or staging left |
| S03 fresh install killed right after promotion, before desktop registration | −9 | Target present, no entry, marker kept |
| S04 rerun install | 0 | Registered, no leftovers |
| S05 uninstall killed during inventory-verified removal | −9 | 138 of 197 entries remained; evaluation save intact |
| S06 rerun uninstall | 0 | Removal completed, no leftovers, save kept |
| S07a–d `--dir` with trailing slash, double slash, relative path, empty | 2, 2, 2, 2 | Refused |
| S07e–f uninstall `--dir` production, with and without `--purge-saves` | 2, 2 | Refused |
| S07g `HOME` containing a newline | 1 | Refused |
| S07h `HOME` with a trailing slash | 0 | Upgraded the dedicated target only |
| S07i `HOME` containing `..` | 1 | Refused as an invalid HOME; no directory created |
| S07j launcher `--user-data-dir PATH`, `--disk-cache-dir=`, `--log-net-log=`, `--crash-dumps-dir=`, `--user-data-dir=<research profile>` | 2 each | Refused by the launcher before exec |
| S08 transaction marker is a symlink to a production file | 1 | Refused, link left, install intact |
| S09 marker naming the production directory, installer | 1 | Refused automatic recovery |
| S09b same marker, uninstaller | 1 | Refused automatic cleanup |
| S10a staging sibling is a symlink to the production directory | 1 | Refused |
| S10b backup sibling is a copy of the production directory, installer | 1 | Refused as an orphaned backup |
| S10c same, uninstaller | 1 | Refused; foreign backup preserved |
| S11b fresh install with orphan evaluation icons | 1 | Registration refused, promoted target rolled back |
| S11c install after the icons were removed | 0 | Installed, kept marker recovered |
| S12 `--purge-saves` with a hard link from the evaluation profile to a production save | 0 | Evaluation profile removed. Production save content unchanged, link count back to 1. |
| Final | | **Protected digests unchanged after every step; nothing created outside the disposable home** |

## 5. Windows Electron checks

| Check | Result | Evidence |
|---|---|---|
| Exact harness: CLI version `Mini Drifters CTRL-R2 Evaluation v0.13.0-ctrl-r2a …` with `Candidate commit fcd4ce25…` | PASS | `standalone-fcd4ce2-1` |
| Origin `app://mini-drifters-ctrl-r2`, secure context, no Node globals, title and badge as contracted, badge tooltip shows the full commit | PASS | same |
| `app.getName()`, `userData` and `sessionData` = `<profile>` and `<profile>\session` | PASS | same |
| Offline firewall, traversal, popup and navigation denial on the evaluation origin | PASS | same |
| Save export, import, conflict, overwrite and bad-bundle rejection in the evaluation profile | PASS | same |
| Second GUI on the same profile exits (single-instance lock) | PASS | `process-lock\run-1` |
| Export refused while the profile is open (evaluation and production) | PASS | same |
| Evaluation and production run side by side on separate profiles | PASS | same |
| Export on an unused evaluation profile succeeds while both GUIs run | PASS | same |

All Electron checks used explicit disposable profiles. The default `%APPDATA%` locations were never used.

## 6. Observations (inherited behaviour, recorded, not changed)

* **O-R2A-2.** When the installer refuses a malformed or foreign `.MiniDrifters-CTRL-R2.txn` and exits before any swap, its v0.12.0 `cleanup_on_exit` trap deletes that marker. The marker path belongs only to this edition, and no other file is affected. A rerun then relies on the existing sibling validation, which still refuses foreign staging and backup entries (S10). The uninstaller keeps the marker and refuses it (S09b).
* **O-R2A-3.** After a swap that is rolled back (S11b), the trap keeps the marker. The next install recovers it (S11c).

Both come from the shared production installer, which is byte-identical to v0.12.0. Changing them would change the published production installer, which is outside CTRL-R2A.

## 7. Not covered

* Native Linux execution of the packaged binary is not covered. That includes: the Linux-only `main.cjs` branches (fixed profile, `HOME` validation, link walks, transfer-path restriction); the Linux Electron single-instance lock; the `--purge-saves` walk against a profile created by Electron itself; window class; Steam Gaming Mode launch; and controller input through Steam Input (R2-21, R2-11).
* An interrupted uninstall at points other than mid-removal. Desktop-entry removal happens before app removal and is covered by S05/S06 only in that order.
