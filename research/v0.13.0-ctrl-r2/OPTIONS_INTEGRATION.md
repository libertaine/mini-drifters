# Options Integration

## Layout

The existing Options sheet keeps its Radio, volume and Ghost rows unchanged in the left column. A right column adds two sections:

| Section | Row | Choices | Note under the row |
| --- | --- | --- | --- |
| **Camera & Display** | Presentation profile | Automatic · Desktop · Handheld | Where the defaults come from, e.g. "Automatic: no handheld detected, so Desktop defaults." / "Automatic: Steam Deck detected, so Handheld defaults." / "Handheld defaults, as chosen here." |
| | Gameplay camera | Classic · Moderate · Close · Dynamic · Look-Ahead | One line per camera plus "Your choice." or "Desktop default." / "Handheld default." |
| **Controls & Interface** | Controller presentation | Minimalist · Native Console · Adaptive Arcade | One line per style plus the same source wording. After Restore it adds "Presentation defaults restored." When storage is unavailable it adds "Not saved: storage is unavailable, so this lasts until the game closes." |

The action row is **Done** (Esc), **Controller layout** (opens the controls and scoring reference) and **Restore presentation defaults**.

- The radio rows are built from the same data the game uses (`PROFILE_CHOICES`, `CAMERA_MODES`, `CONTROLLER_STYLES`), so Options can never offer a mode that does not exist.
- Research ids (Z0–Z4, A/B/C, "Treatment", "Baseline") never appear. The browser suite (§3) checks the whole Options text and the reference text against a research-word pattern.
- There is no research selector, research label, research reset or onboarding reset.

## Restore presentation defaults

It removes `mini-drifters-presentation-v1`. That returns the profile to Automatic and the camera and controller presentation to the profile's defaults. Audio, radio, ghost, vehicle, handling, records, ghosts and Tour data are untouched. The browser suite (§7) compares every other localStorage key byte-for-byte before and after, along with the radio station and music volume.

## Access

| Input | Behaviour | Evidence |
| --- | --- | --- |
| Mouse | Click any choice; applies immediately | browser §4, §5, §8 |
| Keyboard | Tab between groups and buttons; arrow keys change the choice within a group (standard radio behaviour); Esc or O closes and returns focus to the opener. Held keys cannot walk through the choices, because repeats are swallowed. | browser §4, §10 |
| Controller | D-pad or left stick moves **one stop per radio group** (the checked choice); Left and Right change it; A activates buttons; B closes and returns focus. The focused choice is visibly marked. | browser §9 |
| Steam Deck | Same as controller. The layout fits 1280×800 and 1280×720 with the prompt footer of every style. | browser §16 |

Options opens only from the title, Pause or Results, where the car is never moving. A camera change from Pause leaves the paused run exactly as it was (browser §11).

## Fit and legibility

- **Two columns down to 760 px wide.** Below that the columns stack. That is narrower than any qualification viewport.
- At 1024×600, 1280×720, 1280×800 and 1920×1080, in all three styles, the sheet does not scroll internally. Every button, label, range and note is on screen, and the sheet bottom stays above the prompt footer (browser §16, Chromium and Firefox). A measured example: at 1024×600 the sheet bottom is 543 px with 0 px scroll; at 1280×800 it is 668 px with 0 px scroll.
- Choice labels use the existing station-button type (bold 13 px uppercase, the same as the Radio and Ghost rows). The action-row buttons are 17 px. Under Native Console and Adaptive Arcade, the controller CSS enlarges focus framing for handheld legibility.
- Reduced motion: the Options rows add no animation. The Adaptive Arcade focus pulse and the button transitions turn off under `prefers-reduced-motion` (research CSS, kept).

## Related controller surfaces

- **Pause** gains a **Controls** button (after Options). It opens the same reference. Controller order: Resume, Restart, Skip this step (lessons only), Controls, Options, Return to Title, Sound.
- The **controls and scoring reference** is a modal dialog with focus trapped inside. Esc or B closes it and restores focus to the opener. It fits every qualification viewport in every style (browser §16, after the CTRL-R2 footer-clearance fix described in [FINDINGS.md](FINDINGS.md)).
