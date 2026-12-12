# CTRL-R2A package isolation contract

This contract covers the CTRL-R2 evaluation edition that CTRL-R2A built to replace the rejected CTRL-R2 owner archive (V-01). It states what the evaluation edition owns and what it must never touch. Test results are in [PACKAGE_ISOLATION_TEST_RESULTS.md](PACKAGE_ISOLATION_TEST_RESULTS.md).

## How the edition is produced

There is one packager, `desktop/scripts/build-linux-x64.mjs`. It has two profiles.

| | Production (`--profile=production`, the default) | Evaluation (`--profile=ctrl-r2-evaluation`) |
|---|---|---|
| Preconditions | as before (clean Git optional, `--require-clean-git` available) | clean committed Git source required, `--allow-no-git` refused, fresh `--out` directory required |
| Game payload | 90 canonical files, LF-normalised | the same 90 files, byte-identical to production |
| `policy.cjs` | `const EVALUATION_BUILD = null;` | `EVALUATION_BUILD` frozen to the profile below; origin derived from its id |
| `main.cjs` | unchanged | byte-identical to production (SHA-256 `b1c02e6a…5f05` in both) |
| Linux scripts | `desktop/linux/*`, byte-identical to v0.12.0 | the same sources, transformed by `formatEvaluationLinuxScript` with exact single-match replacements |
| Manifest | no `evaluation` block | `evaluation` block (`evaluationManifest()`) listing every path below |

The profile constants are in `desktop/scripts/evaluation-profile.mjs`:

```
id          mini-drifters-ctrl-r2
name        Mini Drifters CTRL-R2 Evaluation
version     v0.13.0-ctrl-r2a
installLeaf MiniDrifters-CTRL-R2
```

## Identities

| Boundary | Published v0.12.0 production | CTRL-R0A research sentinel | CTRL-R2 evaluation edition |
|---|---|---|---|
| Install directory | `~/Applications/MiniDrifters` | `~/Applications/MiniDrifters-CTRL-R0` | `~/Applications/MiniDrifters-CTRL-R2` (fixed; any `--dir` other than this exact string is refused, exit 2) |
| Launcher / binary | `mini-drifters`, `mini-drifters-bin` | — (sentinel fixtures model only the directories, saves and registration below) | `mini-drifters-ctrl-r2`, `mini-drifters-ctrl-r2-bin` |
| Save and settings directory (Linux) | `~/.config/mini-drifters` | `~/.config/mini-drifters-ctrl-r0` | `~/.config/mini-drifters-ctrl-r2`, derived from `$HOME` only; `XDG_CONFIG_HOME` and `XDG_DATA_HOME` are ignored |
| Electron session data | inside the production profile | — | `~/.config/mini-drifters-ctrl-r2/session` |
| App origin | `app://mini-drifters` | `app://mini-drifters-ctrl-r0` | `app://mini-drifters-ctrl-r2` |
| Electron app name | `mini-drifters` | — | `Mini Drifters CTRL-R2 Evaluation` |
| Windows AppUserModelID (harness only) | default | — | `mini-drifters-ctrl-r2` |
| Package metadata | `mini-drifters` / `Mini Drifters` / `0.12.0` | — | `mini-drifters-ctrl-r2` / `Mini Drifters CTRL-R2 Evaluation` / `0.13.0-ctrl-r2a` |
| Desktop entry | `mini-drifters.desktop`, `Name=Mini Drifters`, `StartupWMClass=mini-drifters` | `mini-drifters-ctrl-r0.desktop` | `mini-drifters-ctrl-r2.desktop`, `Name=Mini Drifters CTRL-R2 Evaluation v0.13.0-ctrl-r2a`, `X-MiniDriftersEvaluation=mini-drifters-ctrl-r2`, `StartupWMClass=mini-drifters-ctrl-r2` |
| Icons | `hicolor/{256,512}/apps/mini-drifters.png` | `…/mini-drifters-ctrl-r0.png` | `…/mini-drifters-ctrl-r2.png` |
| Installer lock and transaction marker | `~/Applications/.MiniDrifters.lock`, `.MiniDrifters.txn` | — | `~/Applications/.MiniDrifters-CTRL-R2.lock`, `.MiniDrifters-CTRL-R2.txn` |
| Staging and backup siblings | `.MiniDrifters.staging.*`, `.MiniDrifters.previous.*` | — | `.MiniDrifters-CTRL-R2.staging.*`, `.MiniDrifters-CTRL-R2.previous.*` |
| Single-instance lock | Electron lock in the production profile | — | Electron lock in the evaluation profile |
| Save transfer lock and journal | in the production profile | — | `~/.config/mini-drifters-ctrl-r2/.mini-drifters-save-transfer.lock`, `save-import-journal.json` |
| Save transfer files (Linux) | any path | — | only `~/.config/mini-drifters-ctrl-r2/transfers/<name>.json`, absolute, normalised, not linked, single hard link |
| Uninstall targets | production entry, icons and directory | — | only an entry carrying `X-MiniDriftersEvaluation=mini-drifters-ctrl-r2` and the evaluation `Exec`; inventory-verified files in the evaluation directory |
| `--purge-saves` | production profile | — | only `~/.config/mini-drifters-ctrl-r2`, walked without following links |
| Steam shortcut | owner-created, name "Mini Drifters" | owner-created | owner-created, separate Non-Steam Game pointing at the evaluation launcher. The installer and uninstaller never edit `shortcuts.vdf`. |
| Visible identity | title `Mini Drifters v0.12.0`, badge `v0.12.0` | research labels | title `Mini Drifters CTRL-R2 Evaluation v0.13.0-ctrl-r2a`, badge `v0.13.0-ctrl-r2a`, badge tooltip and `--version` second line `Candidate commit <40-hex packaged commit>` |

## Guardrails added by the evaluation profile

1. **Fixed paths.** `install.sh` and `uninstall.sh` compare the raw `--dir` value with `$LEX_HOME/Applications/MiniDrifters-CTRL-R2` before any other work. A trailing slash, a double slash, a relative path, a production or research directory or a traversal is refused with exit 2. `install-desktop-entry.sh` refuses any application directory other than that one.
2. **Ignored overrides.** The installer, uninstaller and desktop helper read only `$HOME`. The launcher removes the production passthrough for `--user-data-dir=` and `--log-net-log=`. Unknown switches are rejected before the binary starts. On Linux, `main.cjs` refuses `--user-data-dir`, `--log-net-log`, `--disk-cache-dir` and `--crash-dumps-dir` even if the binary is started directly, and requires an absolute, normalised, non-root `HOME`.
3. **No links into the profile.** On Linux, `main.cjs` walks the profile path and the session path without following links and refuses a linked or wrongly typed component. It refuses any session file that is not a single-link regular file.
4. **Owned registration only.** The desktop helper refuses to overwrite an entry that lacks the evaluation marker or points at another `Exec`. It also refuses when evaluation icons exist without an owned entry. The uninstaller removes an entry only when both the marker and the evaluation `Exec` match.
5. **Manifest guard.** The installer refuses a package whose manifest lacks `evaluation.id = mini-drifters-ctrl-r2` and `evaluation.version = v0.13.0-ctrl-r2a`.
6. **Inherited production protections remain.** These are SHA-256 inventory verification of the extracted source and the staged tree, transactional swap with a recovery marker, lexical path validation, symlink refusal, and inventory-only removal. Also inherited are the running-binary check, the purge walk that does not follow links, and the save-transfer lock and journal. The four Linux script sources are byte-identical to v0.12.0 (install `8870ff8`, uninstall `cacfafb`, launcher `deb92f9`, desktop helper `3f202c7`).

## What the production profile must keep

A production build from the same source keeps every v0.12.0 identity. It has no evaluation block, launcher `mini-drifters`, origin `app://mini-drifters`, `~/Applications/MiniDrifters`, `~/.config/mini-drifters`, `Name=Mini Drifters` and `StartupWMClass=mini-drifters`. This was verified on a scratch production build from `7b07a65`. See the results document.

## Known limits of this contract

* **Native Linux runtime boundaries are unexecuted (R2-21).** The Linux-only branches of `main.cjs` (fixed profile, `HOME` checks, link walks, transfer-path restriction) were reviewed but not executed. Windows Electron does not take those branches. The packaged Linux binary has not run on an approved Linux host.
* **Window class.** On Linux the runtime app name is `Mini Drifters CTRL-R2 Evaluation`, while the desktop entry declares `StartupWMClass=mini-drifters-ctrl-r2`. If Electron derives `WM_CLASS` from the app name, as it is believed to, KDE Desktop Mode may not associate the window with the entry's icon. Either way the class differs from production's `mini-drifters`, so there is no cross-association with production. This needs confirmation on a native Linux host (observation O-R2A-1).
* **Shared renderer constant.** `src/presentation-profile.js` accepts the evaluation host `mini-drifters-ctrl-r2` as a standalone origin for the platform hint. This is inert in production builds and browsers, because no page can be served from `app://mini-drifters-ctrl-r2` there. Remove it when evaluation builds are retired (O-R2A-4).
