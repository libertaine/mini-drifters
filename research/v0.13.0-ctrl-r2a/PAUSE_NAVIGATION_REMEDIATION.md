# Pause navigation remediation (V-02, R2-16)

## Finding

CTRL-R2-V V-02 (Major, owner and publication blocker) reported this sequence. While racing, press P, Tab to Options, let the selection settle and press controller A. Resume was clicked and the run advanced 51–66 ticks, instead of Options opening with zero tick change. In the reverse direction, with controller focus on Options, keyboard Space did nothing. Baseline v0.12.0 behaved correctly in both directions in Chromium, Firefox and Windows Electron.

## Root cause

The first input from a different device changes the input modality. `pollController` then calls `onDeviceChanged` → `refreshDeviceAwareCopy()`, which rewords prompts for the new device and calls `syncScreens()`. For a paused, live run, `syncScreens` blurred the active element (`src/main.js`, the blur in `syncScreens`). That cleared the button the player had just selected. The sheet's existing tab anchor prevented the entry-time focus logic from running again, so `controllerMenu` fell back to its preferred first action, Resume. The keyboard path lost Space for the same reason: after the refresh there was no focused button to activate.

## Correction (commit `7156a7c`)

* `src/main.js:1828`: `refreshDeviceAwareCopy()` calls `syncScreens({ preserveFocus: true })`. The comment reads "Keep the selected action while updating the copy for a different input device".
* `src/main.js:2245` and `:2319`: `syncScreens` accepts `preserveFocus` and skips the blur only when set. Every other caller, including real sheet entry, keeps the v0.12.0 behaviour. Keyboard and mouse still start with nothing focused and Tab begins at the top. A controller arriving on a sheet that appeared by itself still lands on its first action.
* The controller neutral rule is unchanged. A pad held across a sheet transition, or reconnected with A held, acts only after a release.

No change was made to camera, physics, scoring or simulation code.

## Regression coverage

| Test | What it proves |
|---|---|
| `test/ctrl-r2-browser.mjs` "mixed-device Pause actions, held and repeated A, reconnect gating, restart and title in all three styles" (new in `7156a7c`) | For Minimalist, Native Console and Adaptive Arcade, in Chromium and Firefox: <br>• keyboard Tab to Options then pad A opens Options with an unchanged simulation fingerprint;<br>• A held across the transition acts once;<br>• B returns focus to Options;<br>• a rapid second A acts;<br>• Space after controller focus opens Options;<br>• pointer selection followed by a pad reconnecting with A held is ignored until neutral, then acts on the visible selection;<br>• Resume, Restart and Return to Title by pad act on the focused button. |
| `test/ctrl-r2-browser.mjs` "a change of device rewords the Tour and challenge sheets with no storage read; pause lands a controller on Resume, keyboard Tab starts at the top" (existing) | Device changes still reword copy, and the entry focus rules (R2-16) are intact. |
| `test/controller-browser.mjs`, `test/menus-browser.mjs` (existing, full suites) | Held-A isolation, controller menus, keyboard menus. |
| `test/standalone-electron-qualify.mjs` `mixed_pause_and_restore_failure` (new in `7156a7c`) | Windows Electron: P, P, Tab to Options, pad A opens Options with zero tick change. Escape returns focus to Options, and Space opens it with zero tick change. |

## Results

* Focused CTRL-R2 browser suite, run 5 on the remediation tree: 22/22 checks pass in each of Chromium and Firefox (`ctrl-r2a\targeted-browser-5.log`).
* Windows Electron, exact `fcd4ce2` build: `mixed_pause_and_restore_failure` PASS, ticks unchanged at 609 (`ctrl-r2a\standalone-fcd4ce2-1`).
* Full browser gate on `7b07a65`: see [QUALIFICATION.md](QUALIFICATION.md). `test:ctrl-r2:browser`, `test:controller:browser` and `test:menus:browser` are part of it.

## R2-16 disposition

The baseline keyboard behaviour is preserved and mixed-device operation now works, so V-02 no longer blocks R2-16. The extra Controls stop in the Pause sheet remains an intentional CTRL-R2 change awaiting owner review, as before.

## Limitations

* The input modality still applies its 110 ms rule to prompt wording (R2-03). Copy can briefly keep keyboard wording right after a switch. Actions are not affected.
* Physical controller confirmation on a Steam Deck remains part of R2-11 (owner acceptance) and is not claimed here.
