# Mini Drifters v0.11.0 R2C — Garage Design & Architecture

## 1. Visual Direction & Brand Fit

The production Garage is styled as a **night motorsport paddock bay** directly inside Mini Drifters' existing poster aesthetic:

- **Palette & Framing:** Uses the game's core design tokens (`--charcoal #131417`, `--burnt #cf4a1b`, `--amber #ffb627`, `--ink #f6f1e4`, `--green #5fd38a`) inside the established chamfered `.sheet` overlay.
- **Dynamic Per-Vehicle Accenting:** The Garage sheet's top racing stripe, paddock spotlight glow, stat-bar gradients, and the Title screen's `GARAGE` button accent rail dynamically shift to the selected vehicle's signature color (`#f2542d` Muscle orange, `#27a16a` Roadster British Racing Green, `#e4e7df` Street panda white, `#358cff` Sport cobalt blue).
- **Zero Duplicated Car Art:** Both the large interactive paddock turntable (`#garage-stage`) and all four selection card thumbnails (`.garage-thumb`) render straight through `drawVehicleBody` in `src/vehicle-render.js`, guaranteeing exact silhouette, color, glass, stripe, rollbar, hood-vent, and wing fidelity with on-track gameplay.

---

## 2. Garage Layout Anatomy

```
┌─────────────────────────────────────────────────────────────────────────┐
│ [Dynamic Vehicle Racing Stripe ──────────────][Amber][Cream]            │
│ PADDOCK · FOUR-CAR LINEUP                                               │
│ GARAGE                                   HANDLING [H] [CLASSIC][POWER]  │
├───────────────────────────────────┬─────────────────────────────────────┤
│ [CATEGORY PILL]   [ENGINE PILL]   │ CAR NAME (slanted --poster)         │
│ ┌───────────────────────────────┐ │ TAGLINE (amber uppercase)           │
│ │  Live Counter-Steered         │ │ Character description               │
│ │  Paddock Turntable Canvas     │ │ Power      [████████████░░░]        │
│ │  (#garage-stage)              │ │ Top speed  [██████████████░]        │
│ │  + Headlight beam & brackets  │ │ Agility    [██████░░░░░░░░░]        │
│ └───────────────────────────────┘ │ Drift edge [██████████░░░░░]        │
│ [FOOTPRINT PILL] [EXTENDED RECOVERY*]│ Handling note                    │
│                                   │ [Status / Muscle protection notice] │
├──────────────┬──────────────┬─────┴────────┬────────────────────────────┤
│ MUSCLE [V8]  │ ROADSTER[I4] │ STREET [ITB] │ SPORT [TURBO]              │
│ [Mini Art]   │ [Mini Art]   │ [Mini Art]   │ [Mini Art]                 │
├──────────────┴──────────────┴──────────────┴────────────────────────────┤
│ [DRIVE TRACKS / BACK TO <MODE> (ENTER)]  [BACK (ESC)]                   │
└─────────────────────────────────────────────────────────────────────────┘
```
*\*`EXTENDED RECOVERY` pill (renamed from `S2 RECOVERY` during R2C closure per owner request; presentation-only — the underlying accepted S2 spinout policy is unchanged) is shown exclusively when **Sport + Power** (`sport` + `revised`) is selected.*

---

## 3. Title Screen & Cross-Menu Refresh

- **Refreshed Tagline:** Updated from `ONE OVERPOWERED CAR. ZERO GOOD IDEAS.` to **`FOUR DRIFT CARS. ZERO GOOD IDEAS.`** — matching the expanded lineup while keeping the exact cadence and humor of the original title poster.
- **Dynamic Hero Poster (`src/render.js`):** `setTitleVehicle(renderer, vehicle)` updates the car drifting around Original's night hairpin on the right half of the title screen in real time. Muscle continues to draw via the verbatim native `drawCarBody` path (preserving existing pixel tests), while Roadster, Street, and Sport draw via `drawVehicleBody` with blazing headlights and animated drift smoke.
- **Title Entry Button (`#garage-open`):** Placed cleanly below `Getaway` and above the `How to play` / `Options` row so indices `0–3` of primary gameplay modes (`Tracks`, `Circuit Tour`, `Gymkhana`, `Getaway`) stay undisturbed. Displays the active vehicle name and `V` shortcut badge (`Muscle · V`).
- **Context-Aware Cross-Menu Switching:**
  - `Tracks` and `Gymkhana`/`Getaway` display a clickable active-vehicle pill (`#tracks-vehicle`, `#gymkhana-vehicle`) that opens the Garage remembering the originating sheet.
  - Opening Garage from Title shows **`Drive Tracks`** as the primary CTA; opening Garage from Tracks, Gymkhana, or Getaway dynamically relabels it **`Back to Tracks`**, **`Back to Gymkhana`**, or **`Back to Getaway`** so players return straight to their chosen mode without losing context.
  - `Circuit Tour` hides `#tour-vehicle` completely when Muscle is selected (preserving v0.10.0 layout verbatim) and shows a quiet amber lock pill (`Muscle · Circuit Tour runs Muscle`) whenever a non-Muscle car is selected.

---

## 4. Input, Accessibility & Responsive Design

- **Keyboard:**
  - `V`: Open Garage from Title, Tracks, Gymkhana, or Getaway; press `V` or `Esc` inside Garage to close cleanly back to opener.
  - `ArrowLeft` / `ArrowRight`: Cycle vehicles (or toggle Classic/Power when focused on Handling).
  - `ArrowUp` / `ArrowDown`: Move vertically between Vehicle Cards, Handling Mode, Primary Action, and Back.
  - `1` / `2` / `3` / `4`: Instant direct selection of Muscle / Roadster / Street / Sport inside Garage.
  - `H`: Toggle Classic / Power handling live inside Garage (updates traits, handling note, and `EXTENDED RECOVERY` indicator immediately).
  - `Enter`: Launch `Drive Tracks` (or return to the originating sheet).
- **Mouse:** Direct clicking on any vehicle card, Classic/Power toggle, `Drive Tracks`, `Back`, `#garage-open`, `#tracks-vehicle`, and `#gymkhana-vehicle`.
- **Standard Gamepad:** D-pad Up/Down navigates to `#garage-open`; `A` opens Garage with vehicle cards focused; D-pad Left/Right cycles the 4 cars (and Classic/Power when moved to Handling); `A` activates `Drive Tracks`; `B` backs out cleanly with `.controller-focus` restored.
- **Reduced Motion (`prefers-reduced-motion: reduce`):** Disables turntable heading/wheel sway (`drawGarageStage` freezes deterministically) and disables stat-bar width transitions.
- **Desktop Viewport Coverage:** Tested at `1024×600`, `1280×720`, `1366×768`, and `1920×1080` with both preferred condensed poster fonts and `Arial, sans-serif` fallback — zero scrollbars, zero clipped bounds, zero overlapping controls, all elements reachable via hit-testing.
