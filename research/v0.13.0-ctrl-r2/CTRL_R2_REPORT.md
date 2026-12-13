# CTRL-R2 Report: Configurable Controller and Camera, Production Integration

**Outcome: PASS WITH DOCUMENTED LIMITATIONS — READY FOR INDEPENDENT CTRL-R2-V.**

This is the integrator's own assessment. It is not CTRL-R2-V, and it is not owner acceptance. The owner's CTRL-R1 PASS covers the research runtime `79307c4` only. This production candidate has not been evaluated by the owner, and it has not been evaluated on Steam Deck hardware (R2-11).

## Identity

| Item | Value |
| --- | --- |
| Worktree | `D:\Projects\_worktrees\mini-drifters\ctrl-r2` (linked worktree of `D:\Projects\mini-drifters`) |
| Branch | `feature/v0.13.0-ctrl-r2` (local, not pushed) |
| Production baseline | `5680bba0d20e49726c7e74e5462c205156e2dea2` (`main`, v0.12.0 line) |
| Research runtime | `79307c4991ec70d72149157ace97eac10f5f34d4` |
| Research docs | `2db466c6c4de474650a7d3be597b9434d11a326b` (accepted package SHA-256 `a77acb8690398a8aefd8d710024c030191118ee1bd3466dc3f65605a7cd34bf1`) |
| **Code candidate** | **`be6f98f25c3ae4d6110fca253ec493ad4e890e50`**: the commit the owner-candidate package was built from |
| Later commits | `976d9f1e7d29b010489567aed54e840127d70c93` (documents, plus the standalone harness file count 81 → 90 in `test/standalone-electron-qualify.mjs`) and the commit that adds this report. Neither changes `src/`, `index.html`, `style.css`, `desktop/` or any other shipped file. |

The commits on the branch, oldest first:

| Commit | Subject |
| --- | --- |
| `6f21415` | feat(v0.13.0): integrate configurable gameplay camera and controller presentation (CTRL-R2) |
| `d278ba7` | fix(v0.13.0): keep non-audio modules free of audio wording (audio-lifecycle import guard) |
| `5273edb` | fix(v0.13.0): keep v0.12.0 keyboard focus and storage behaviour under the new presentation (CTRL-R2) |
| `be6f98f` | docs(v0.13.0): CTRL-R2 qualification ledger, owner evaluation and ARCH-R0 observations |
| `976d9f1` | docs(v0.13.0): CTRL-R2 evidence, compatibility, performance and handoff documents |

`5273edb..be6f98f` changes only files in `research/v0.13.0-ctrl-r2/`. The final unit and browser regressions ran on the `5273edb` tree, which is code-identical to `be6f98f`. Standalone runs 2 and 3 ran on the `be6f98f` package, with the harness's expected file count already set to 90 (committed later in `976d9f1`).

## What was integrated

**Controller styles** (Options → Controls & Interface → *Controller presentation*):

| Production name | Research | Notes |
| --- | --- | --- |
| Minimalist | Treatment A | Light guidance cards that fade with demonstrated skill |
| **Native Console** | Treatment B | **Default for every profile.** Persistent prompt bar, start-line card, Steam Deck glyphs |
| Adaptive Arcade | Treatment C | Fuller guidance that steps back as the player becomes fluent |

v0.12.0's "Legacy" presentation is retired as a choice. Minimalist keeps its behaviours where nothing replaces them (R2-13, R2-15).

**Cameras** (Options → Camera & Display → *Gameplay camera*). The research parameters are carried over byte-identically, with no retuning:

| Production name | Research | Notes |
| --- | --- | --- |
| Classic | Z0 | Pixel-identical to v0.12.0 |
| Moderate | Z1 | |
| Close | Z2 | |
| **Dynamic** | Z3 | **Desktop default** |
| **Look-Ahead** | Z4 | **Handheld default** |

**Platform profile** (Options → Camera & Display → *Presentation profile*): Automatic, Desktop or Handheld.

| Situation | Profile | Camera | Controller style |
| --- | --- | --- | --- |
| Standalone app on Steam Deck hardware (DMI: Valve with Jupiter or Galileo) | Handheld | Look-Ahead | Native Console |
| Standalone app elsewhere, or DMI unreadable | Desktop (fallback) | Dynamic | Native Console |
| Any browser, including a browser on a Steam Deck | Desktop (fallback) | Dynamic | Native Console |
| Manual Handheld | Handheld | Look-Ahead | Native Console |
| Manual Desktop | Desktop | Dynamic | Native Console |

There is no guess from user agent, screen size or input device. Only the standalone app's main process reads DMI and reports it to the page. Precedence for each setting: **saved choice > manual profile > detected profile > fallback (Desktop)**. *Restore presentation defaults* clears only the presentation record.

**Storage.** There are two new keys: `mini-drifters-presentation-v1` (choices) and `mini-drifters-guidance-v1` (capped guidance progress). Nothing is written at startup. Choices are written only when the player changes one. The guidance record is written at most about 15 times over a lifetime (R2-14). No v0.12.0 key, save format or migration changed. Export bundles exclude the new keys (R2-06).

**Excluded research mechanisms:**

- the treatment selector and F2 cycling;
- `#treatment=` and `#camera=` URL hashes;
- the `ctrlR0` test hook;
- the onboarding reset;
- research labels and ids (`Z0`–`Z4`, `treatment-*`);
- research-only storage keys.

`ctrl-r2-browser` §15 asserts these are absent.

Details: [CONTROLLER_INTEGRATION.md](CONTROLLER_INTEGRATION.md), [CAMERA_INTEGRATION.md](CAMERA_INTEGRATION.md), [PLATFORM_PROFILE_CONTRACT.md](PLATFORM_PROFILE_CONTRACT.md), [PREFERENCE_PERSISTENCE.md](PREFERENCE_PERSISTENCE.md), [OPTIONS_INTEGRATION.md](OPTIONS_INTEGRATION.md), [PRESENTATION_ARCHITECTURE.md](PRESENTATION_ARCHITECTURE.md).

## Changed-file inventory (`5680bba..976d9f1`, from `git diff-tree -r --numstat`)

The range changes 56 files: 7,024 lines added, 115 removed.

The shipped and build files:

| File | + | − | Kind |
| --- | ---: | ---: | --- |
| `src/camera.js` | 436 | 0 | new: research camera body verbatim, ids renamed |
| `src/presentation-profile.js` | 96 | 0 | new: profile, defaults and precedence |
| `src/presentation-preferences.js` | 67 | 0 | new: production storage record |
| `src/presentation.js` | 81 | 0 | new: coordinator |
| `src/input-modality.js` | 321 | 0 | new: research thresholds, single clock (R2-03) |
| `src/controller-guidance.js` | 453 | 0 | new: capped guidance record |
| `src/controller-prompts.js` | 488 | 0 | new: glyphs and wording |
| `src/controller-ui.js` | 1,051 | 0 | new: prompt bar, cards, reference sheet, focus |
| `src/presentation-options-ui.js` | 83 | 0 | new: the two Options sections |
| `src/main.js` | 343 | 36 | wiring, R2-16, R2-17, R2-18 |
| `src/render.js` | 48 | 23 | camera hand-off; Classic draws as v0.12.0 |
| `index.html` | 35 | 15 | Options sections, prompt and card elements |
| `style.css` | 979 | 0 | presentation styles, fit fixes R2-01 and R2-02 |
| `desktop/main.cjs` | 13 | 0 | form-factor hint for `app://` pages only |
| `desktop/policy.cjs` | 64 | 0 | DMI reading and Deck rule |
| `package.json` | 2 | 1 | new test scripts (version unchanged, R2-05) |
| `scripts/ci/test-plan.config.mjs` | 11 | 2 | registers the new suites |
| `CHANGELOG.md` | 17 | 0 | Unreleased entry |
| `docs/CONTROLLERS.md` | 11 | 0 | controller styles |
| `docs/STEAM_DECK.md` | 12 | 0 | Deck defaults and profile |

The tests:

- two new suites: `test/ctrl-r2.test.mjs` (542 lines) and `test/ctrl-r2-browser.mjs` (608 lines);
- fifteen existing browser suites with changed expectations, each listed in the [QUALIFICATION.md](QUALIFICATION.md) ledger;
- `test/standalone-electron-qualify.mjs` (expected file count).

The documents: eighteen new files in `research/v0.13.0-ctrl-r2/`, plus this report.

No change touches:

- the simulation, physics or scoring modules;
- tracks, vehicles or new content;
- save formats or migrations;
- version metadata or release files;
- the README;
- GitHub workflows.

Among the 68 `src/` files at the baseline, only `main.js` and `render.js` changed. [RESEARCH_PROVENANCE.md](RESEARCH_PROVENANCE.md) maps each production module to its research source.

## Qualification

| Run | Baseline `5680bba` | Candidate |
| --- | --- | --- |
| Unit | 1,150: 1,148 pass, 1 fail (R2-10), 1 todo | 1,169: 1,167 pass, 1 fail (R2-10), 1 todo; +19 = `ctrl-r2.test.mjs` |
| Browser suites (Chromium + Firefox) | 33/33 | 34/34; +1 = `test:ctrl-r2:browser` (19 checks per engine) |
| Standalone Electron qualification | not run at baseline | Run 1 timed out (R2-19); runs 2 and 3 passed 12/12 |
| Standalone presentation check | — | 4/4 content sizes and relaunch persistence |
| Linux x64 package build | — | 198 entries verified, 90 game files, clean tree |

Counts reconcile exactly: planned = registered = executed. There are 0 missing, unexpected, duplicate or malformed results. See [QUALIFICATION.md](QUALIFICATION.md).

## Faithfulness and simulation

- Production and research were driven through the same seeded run at 1280×800 and 1024×600 ([VISUAL_COMPARISON.md](VISUAL_COMPARISON.md)). For every pair (Classic/Z0, Moderate/Z1, Close/Z2, Dynamic/Z3, Look-Ahead/Z4):
  - 0 canvas pixels differ;
  - simulation state is identical;
  - camera state is identical apart from the renamed id.
- Against v0.12.0, Classic differs by 0 pixels. Simulation state is identical under every camera.
- Provenance recomputed at `be6f98f`:
  - the camera body hash matches;
  - the input thresholds are identical;
  - 840 zoom-curve samples differ by at most 0.
- Save compatibility:
  - the persistence suites pass;
  - standalone export, import and relaunch pass;
  - fresh storage gets no startup write.

## Performance (desktop only)

The measurements were taken in headless Chromium at 1280×800, with 600 frames × 3 repetitions:

- mean frame cost: 1.52–1.76 ms in every configuration, against 1.66 ms for v0.12.0;
- p95: 0.30–0.37 ms;
- p99: 0.57–0.77 ms.

In the standalone Electron app on Windows:

- cold start: 642 ms;
- average frame pacing: 11.8 ms.

No regression was measured. **These are desktop numbers and say nothing about Steam Deck performance.** See [PERFORMANCE_COMPARISON.md](PERFORMANCE_COMPARISON.md).

## Findings, decisions and limits

The full list is in [FINDINGS.md](FINDINGS.md). In summary:

- **Fixed in this branch** (R2-01 to R2-04, R2-16 to R2-18):
  - two research fit overflows;
  - the modality clock mix;
  - a guard wording issue;
  - keyboard focus on self-opening sheets, which now follows v0.12.0;
  - a research defect where a change of device re-read Tour storage and could silently drop a Tour;
  - a stale prompt `data-kind`.
- **Open:**
  - R2-11 (Major): no Steam Deck hardware evaluation yet;
  - R2-19 (Minor): one intermittent standalone harness timeout, not reproduced in two full reruns and a 12-iteration loop.
- **Decisions taken without the owner:**
  - R2-12: Native Console is also shown to keyboard players;
  - R2-13: Tour retire confirms for every device under Native Console and Adaptive Arcade;
  - R2-14: the bounded guidance record is written for every player;
  - R2-15: the v0.12.0 practice hint is kept where no card shows;
  - R2-16 and R2-17 narrow research behaviour to keep v0.12.0's rules.
- **Limitations:**
  - R2-05: the version stays 0.12.0;
  - R2-06: export bundles exclude the new keys;
  - R2-07: a docked Deck stays Handheld;
  - R2-08: a browser on a Deck starts with Desktop defaults;
  - R2-20: Options scrolls 3–6 px below 600 px height;
  - R2-21: the Linux ELF was not executed here.
- **Pre-existing:** R2-09 (title overlap at 1024×600) and R2-10 (CRLF unit test).

Observations for the later architecture phase are in [ARCH_R0_OBSERVATIONS.md](ARCH_R0_OBSERVATIONS.md).

## Owner candidate

| Item | Value |
| --- | --- |
| Folder | `D:\Projects\_scratch\mini-drifters\ctrl-r2\owner-candidate\` |
| Archive | `mini-drifters-ctrl-r2-candidate-be6f98f-linux-x64.tar.gz` |
| Archive SHA-256 | `5344abdffced215d5b01460c13df5cf2c8856866c016c73a75c13768d4e3688c` |
| Evaluation guide | [OWNER_EVALUATION.md](OWNER_EVALUATION.md) |

The candidate runs from its own folder with its own `--user-data-dir`. It never uses `install.sh`, and it leaves the installed game and its saves alone. The guide lists the 12 focus points. **Owner testing has not been requested**; it follows CTRL-R2-V.

## Remaining before publication

See [HANDOFF.md](HANDOFF.md):

1. Independent CTRL-R2-V.
2. Owner evaluation on Steam Deck.
3. Owner decisions on R2-12 to R2-15, and acknowledgement of R2-16 and R2-17.
4. CTRL-R3: Exit Game and lifecycle.
5. Release preparation:
   - version 0.13.0, notes and README;
   - package rebuild;
   - hosted Linux verification (R2-21);
   - a full qualification rerun on the release commit.
6. Merge, tag, release and Pages, each with separate owner authorization.

## Unchanged

- `main` was not modified.
- Nothing was pushed, tagged, released or deployed to Pages.
- The research worktree, the v0.12.0 artifacts and the owner's installed game were not touched.
- No commercial work was done.
