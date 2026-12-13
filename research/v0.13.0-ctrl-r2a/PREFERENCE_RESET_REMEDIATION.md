# Presentation preference reset remediation (V-03, V-09)

## V-03: Restore reported success when the reset was not persisted

**Finding (CTRL-R2-V, Moderate, publication blocker unless accepted).** The test chose camera Close, made `localStorage.removeItem` throw for the presentation key, pressed Restore presentation defaults and reloaded. The Options note said "Presentation defaults restored." and the session switched to defaults. After reload the old Close choice was back, because the record was never removed.

**Root cause.** `restoreDefaults()` in `src/presentation.js` replaced the in-memory choices with `NO_PRESENTATION_CHOICES` *before* writing. It then ignored the write result. `presentation-options-ui.js` set a `restored` flag unconditionally, so the note claimed success whatever happened.

**Correction (commit `7156a7c`).**

* `src/presentation.js:65–71`. `restoreDefaults()` writes first (`writePresentationPreferences(storage, NO_PRESENTATION_CHOICES)`). Only when the result is `'cleared'` does it apply the defaults, refresh and return `true`. Otherwise it returns `false` and leaves the effective choices untouched. Only the presentation key is ever removed.
* `src/presentation-options-ui.js:57–86`. The UI records `restoreResult` as `'cleared'` or `'failed'`. On success it shows "Presentation defaults restored." On failure it shows "Defaults could not be saved. Current settings kept. Try again." Any new pick clears the result.

**Regression coverage** (`test/ctrl-r2-browser.mjs`, "Restore handles denied, unavailable, missing and malformed storage with accurate feedback, retry and reload", new in `7156a7c`). It runs in Chromium and Firefox and covers:

* **Denied removal.** The failure message shows, the Close radio and effective camera stay, and the stored record stays byte-identical. After reload Close is still in effect.
* **Retry after access returns.** The success message shows, the key is gone, an unrelated key (`mini-drifters-ghost-mode`) is untouched, and Dynamic is in effect after reload.
* **A second Restore with no record.** It succeeds and is idempotent.
* **Wholly unavailable storage.** The failure message shows and the session choice is retained.
* **Malformed or invalid record.** Restore succeeds and the key is removed.

The Windows Electron harness (`mixed_pause_and_restore_failure`) reproduces the denied-removal case in the packaged build. It shows the failure note with camera `close` retained. `save_persistence_across_exit_and_relaunch` restores successfully after relaunch, and the key is `null`.

**Results.** The focused suite passes 22/22 in each browser (`targeted-browser-5.log`). The exact `fcd4ce2` Electron harness passes. The full gate is in [QUALIFICATION.md](QUALIFICATION.md).

**Limitation.** When storage is unavailable for the whole session, Restore cannot succeed. The note then says "Defaults could not be saved. Current settings kept. Try again.", and retrying will not help in that session. The player can still pick each default by hand. Whether to apply an unsaved session-only reset in that case is left to the owner (owner decision D-6 in [HANDOFF.md](HANDOFF.md)).

## V-09: re-selecting an inherited choice did not pin it

**Finding (CTRL-R2-V, Info).** With the camera inherited from the profile (for example Dynamic under Desktop), clicking the already-checked Dynamic emitted no `change` event. A later switch to Handheld therefore moved the camera to Look-Ahead, contrary to the player's apparent intent to keep Dynamic.

**Correction (commit `7156a7c`).** `src/presentation-options-ui.js:24–32`. Each radio also handles `click`. Each also handles a non-repeating `Space` keydown while checked, with `preventDefault` so Chromium and Firefox behave the same. Activating the checked choice pins it as an explicit saved choice. Profile, camera and controller style radios all share this helper.

**Regression coverage.** `test/ctrl-r2-browser.mjs` "activating inherited choices by mouse and keyboard pins them across profile changes and reload" (new). Mouse-activate the inherited Dynamic camera and keyboard-Space the inherited Native Console style. Switch to Handheld. The stored record is `{ version: 1, profile: 'handheld', camera: 'dynamic', controllerStyle: 'native-console' }`, Dynamic is still effective, and it survives a reload.

**Remaining decision.** A visible "follow profile" option, as opposed to the implicit pin-on-activate, was not added. This stays with the owner (D-5).
