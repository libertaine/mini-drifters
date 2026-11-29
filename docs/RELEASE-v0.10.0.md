# Mini Drifters v0.10.0 — Reliability and cleanup

Version 0.10.0 is a reliability release. It adds no tracks, cars or modes, and driving is
unchanged. It makes Circuit Tour saves more dependable, keeps impact and result feedback in step
with the game, corrects a few presentation details, and strengthens the project's testing.

## What's changed

- **Circuit Tour saves are more reliable.** If a save fails, Tour progress kept in the current
  window can be saved again from Continue or the Tour's exit actions. Continuing, replacing or retiring a Tour
  checks the saved attempt first, so a stale tab can't overwrite or retire a newer Tour that way.
  When you agree to replace damaged Tour data, readable history and bests are kept where possible,
  and damaged data is reported before it is replaced.
- **Impact feedback follows the hit.** Significant impacts deliver their sound, sparks and camera
  shake even during fast or grouped frames, including a hit just before the result. A redraw never
  replays an impact that was already shown. With reduced motion on, you still get collision sparks
  but no camera shake.
- **Result sounds are more dependable.** When the sound device is still waking up or going to
  sleep, for example just after you unmute, a result cue such as BUSTED, a circuit result, a
  Gymkhana medal or a Tour trophy can wait up to one second and then play once. It is dropped if
  you mute, turn effects to zero, leave the window, restart or return to the menu, and it never
  plays late for a different run.
- **Paused and reduced-motion presentation.** In Get the Footage and Getaway Driver, the guide
  arrow and minimap markers now hold still while the game is paused and on the result screen, and
  animate again when you drive. The game follows a change to your system's reduced-motion setting
  without a reload, and the Getaway city view now honours it.
- **Clearer Tour menu.** Continue names the saved Tour's length, field, handling and round, for
  example *Sprint Tour · Club · Classic · Round 1 of 4*. If retiring a Tour fails, the message says
  why, and keyboard and controller focus stays on a usable control.
- **A rendering correctness fix in Getaway guidance.** The fallback guidance's nearby-building
  search now measures buildings by their edges rather than their centres. On the Downtown and
  Industrial maps it gives the same hints as before, so you won't see different arrows.
- **Testing and CI.** A supported qualification command (`npm run test:qualify`) runs the unit
  suite and the browser suites in Chromium and Firefox, runs six timing-sensitive suites on their
  own, keeps every first attempt's results, and checks that every planned suite reported exactly
  once. Test selection and the publishing checks cover the files Pages deploys, including the
  BUSTED voice.

## Compatibility

- Classic and Power handling, physics, drift scoring (`scoring-2`), lap validation, Gymkhana and
  Getaway rules, Tour rules (`tour-1`) and medal thresholds are unchanged from v0.9.0.
- All seven circuits and both cities are unchanged. Record and ghost identities are preserved, and
  `GHOST_COMPATIBILITY` stays 1.
- Every storage key keeps its name and version: circuit records (`mini-drifters-records-v3`),
  reference ghosts (`mini-drifters-ghosts-v1`), Gymkhana (`mini-drifters-gymkhana-v1`), Get the
  Footage (`mini-drifters-getaway-v1`), Getaway Driver (`mini-drifters-getaway-driver-v1`), Circuit
  Tour (`mini-drifters-tour-v1`, store version 1) and preferences. Saves from v0.9.0 load
  unchanged, and an active v0.9.0 Tour continues.
- The analytics event contract is unchanged.
- The audio files, music and volumes are unchanged.

## Known limits

- **Window-only Tour progress** still ends when you reload or close the window.
- **Browser storage limits remain.** Tours are coordinated between tabs without an atomic
  cross-tab lock, so two tabs rewriting identically can't be told apart, and a tab still running
  an older version checks less until it is reloaded. If storage is unavailable, full or refused,
  play continues and the menus say what could not be saved.
- **Dockyard's chicane shortcut remains an accepted limitation.** Its regression test stays
  explicitly `TODO`.
- **Tour history** is kept but not yet shown in the game.
- **Desktop browsers only**, with a keyboard or a standard-mapped controller.
- **Local-only storage.** Records, ghosts and Tours stay in this browser, with no sync and no
  in-game reset.

## Qualification

The release candidate is qualified on its exact commit before release: the full unit suite and all
28 browser suites in both Chromium and Firefox, with the six timing-sensitive suites isolated, plus
the publishing, test-selection and desktop layout checks. The one accepted `TODO` is the Dockyard
chicane regression test. The totals and hosted run links are recorded in the pull request and the
GitHub release.

Some intermittent Firefox BUSTED test failures from earlier versions have not been attributed to
the audio timing corrected here. How often that timing occurred in normal play was not measured.
