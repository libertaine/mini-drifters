# Gameplay audio

The owner listened to all three lab engines and chose **Coyote Hybrid** for the **Muscle** car. From **v0.11.0**, the four-car lineup pairs Muscle's recorded Coyote V8 with three distinct Web Audio synthesized inline-four engine voices (`src/vehicle-audio.js`):

- **Muscle:** Recorded **Coyote V8** (4-speed virtual gearbox, falling back to synthesized V8 if loops fail to load).
- **Roadster:** **7,700 RPM NA I4** (5-speed virtual gearbox, lively high-revving naturally aspirated character).
- **Street:** **8,400 RPM 16V ITB** (5-speed virtual gearbox, sharp twin-cam induction bark and exhaust burble).
- **Sport:** **7,400 RPM Turbo I4** (5-speed virtual gearbox, turbo spool whine and off-throttle blow-off valve cues).

All four vehicles share the CC0 sampled tire effect and the same audio lifecycle/mute/volume controls. The sections below describe the Coyote V8 baseline and shared tire/lifecycle architecture in detail.

The owner has listened to an earlier version while driving: the idle and the drifting sound were good, but sustained full throttle had a distracting oscillation and RPM rising without gear changes sounded unnatural. The oscillation is now [corrected](COYOTE-OSCILLATION.md) and the game has virtual gears. The owner listened to both on 2026-11-06 and called them an improvement: see [Listening result](#listening-result). Automated checks show that signal reaches the output, that RPM and tire values move as designed, and that silence is silent. They can't show that it sounds good, which is what the [driving worksheet](GAMEPLAY-AUDIO-WORKSHEET.md) is for.

## Listen to it locally

You need Node 24. The four Coyote loops are in the repository. From the repository root:

```powershell
$env:PORT='4198'
node server.mjs
```

Open <http://127.0.0.1:4198/>, press Enter and drive. Hover over the Sound button to see which engine is playing:

| Tooltip | Engine |
|---|---|
| Engine: Coyote Hybrid (recorded) | The owner's recordings |
| Engine: synthesized fallback (not a recording) | A missing or damaged Coyote bank |

To hear the fallback, set `$env:COYOTE_LOCAL='off'` before starting the server. Only someone with the masters can regenerate the loops, using `scripts/coyote-process.mjs`.

## How it fits together

| File | Job |
|---|---|
| `src/audio-telemetry.js` | Pure mapping from car telemetry to RPM, load and tire values, the virtual gearbox, and all the audio tuning |
| `src/audio.js` | One AudioContext, one engine voice, one tire voice, lifecycle, mute and failure handling |
| `src/audio-voices.js` | Web Audio voices shared with the lab |
| `src/coyote.js`, `src/coyote-model.js` | The Coyote voice and its mapping, shared with the lab |
| `src/main.js` | Calls the controller from gestures, focus changes and each rendered frame |

Audio only reads the game. `readTelemetry` copies eleven values from the car (the eleventh, `wheelspin`, since v0.5.0 R2: see [Wheelspin](#wheelspin)), and the controller otherwise looks only at `game.state` and `game.paused`. No audio module imports the simulation or its tuning, and the simulation doesn't know audio exists.

A run builds 5 sources with Coyote (4 engine layers and 1 tire loop) or 7 with the fallback (6 engine and 1 tire). The lab builds 15. Parameter updates reach the audio graph at most 30 times a second, and only when a value has changed, so a steady idle schedules nothing.

## Engine RPM

The car has no gearbox, so RPM is an audio-only estimate in the lab's 750–7000 range. It uses two mappings and blends between them as the rear slides:

```
in gear = road speed x this gear's ratio + throttle share   (or the launch RPM, if higher)
          + Power's wheelspin x up to 1000 RPM
sliding = coast curve (speed) + throttle flare + spin flare
```

- **In gear:** RPM follows road speed through a virtual four-speed gearbox, described below.
- **Launch:** full throttle at a standstill gives 2750 RPM straight away, as if the clutch were slipping, until road speed catches up.
- **Sliding:** this is the mapping the owner listened to and liked for drifting, and a held power slide uses it unchanged. With the rear wheels spinning, the engine isn't tied to road speed.
- **Reverse:** uses its own line, with a ceiling of 2850 RPM and no gears.

RPM then eases toward the target (0.11 s rising, 0.34 s falling) with a rate limit (5500 and 3000 RPM per second), so it can't jump. Throttle is smoothed separately and sets the engine's character through gain and brightness, without changing pitch. The Coyote mapping limits playback rate to 0.65–1.65.

All of these numbers are starting estimates in `AUDIO_TUNING`, apart from the driving physics.

## Virtual gears

The gears exist only in the sound. They read the same telemetry as everything else and change no acceleration, speed, force, traction, control, score, lap time or simulation state. `stepGears` in `src/audio-telemetry.js` holds the state machine, and `AUDIO_TUNING.gears` holds all its tuning, apart from `src/tuning.js`.

| Gear | Runs out at | Comes back down below |
|---|---|---|
| 1 | 12 m/s | Not applicable |
| 2 | 20 m/s | 8.2 m/s |
| 3 | 29 m/s | 13.6 m/s |
| 4 | Top speed | 19.7 m/s |

- **Upshift:** at each gear's top speed. Over 0.22 s, the throttle's share of RPM and a quarter of the engine load lift and return, and the voice follows pitch faster than usual. In a full-throttle run RPM falls 27–30% in about 0.15 s, then builds in the next gear.
- **Downshift:** when speed falls below the lower gear's lower limit. Pitch rises gently (0.16 s) and the load doesn't dip. A hard stop can skip gears, for example 3 to 1.
- **No hunting:** the gap between the up and down speeds, plus at least 0.7 s between shifts.
- **Drifting:** rear slip of 12° or more holds the gear, and for 0.35 s afterwards. RPM follows the sliding mapping as the slide builds, so a drift sounds as it did and doesn't shift. Power's wheelspin alone never holds the gear, so a car that keeps gaining speed while spinning still changes up rather than sitting on the limiter.
- **Reverse and stopping:** going into reverse, or stopping, isn't a heard shift. The car simply leaves reverse in first.
- **Lifecycle:** the gearbox steps only while the sound model does. A pause freezes a shift partway through, a new run resets it to first, and a finished car settles without shifting.

There's no transmission sound, clutch simulation or gear indicator.

In scripted driving there were 10 shifts a minute on grip, drift and reckless runs, with no back-and-forth and no shift during a held slide. Held power drifts averaged about 5600 RPM. All of this says the gears behave as designed. The owner's view of how they sound is under [Listening result](#listening-result).

## Wheelspin

Since v0.5.0 R2 the engine also reads Power's own wheelspin state (`car.wheelspin`, set by the physics), not only an estimate from rear slip. Spinning rear wheels turn faster than the road, so in gear the engine revs above its road-speed note, by up to 1000 RPM with the wheels fully spinning (`wheelspinOnset` 0.25 to `wheelspinFull` 0.75, scaled by throttle). Unlike the slip estimate this isn't gated on speed, so a burnout against a wall revs too.

- **Smoothing:** the state can flicker five or six times a second. The engine hears it eased, rising in 0.06 s and falling in 0.32 s, so a spin-up is heard at once and a flicker holds the note instead of wobbling it.
- **Slides:** only rear slip hands the engine over to the sliding mapping, as before. In a held power slide that mapping takes the larger of the slip estimate and the wheelspin, and a held slide sounds exactly as it did.
- **Gears:** wheelspin changes no shift. In scripted Power driving on all three circuits the shift count is identical to R1.
- **Classic:** has no wheelspin state, so it hears exactly what it heard in R1. `test/wheelspin-feedback.test.mjs` holds every Classic frame to R1's mapping, kept in `test/support/audio-telemetry-bf7a1b7.mjs`.
- **Tires and load:** unchanged. Wheelspin reaches only the engine's pitch.

The smoke, rubber and dust that go with it are in [WHEELSPIN.md](WHEELSPIN.md).

## Tires

Tire level comes from physical slip and speed. It doesn't read the handbrake key or the score, so a slide that earns no points still sounds like a slide.

| Situation | Level |
|---|---|
| At or below 0.5 m/s | Exactly 0, whatever the slip reads |
| Straight line | 0, even with the rear loosened by the handbrake |
| Ordinary cornering | Up to about 0.14 of scrub |
| Rear slip from 6° to 30° | Rises progressively to full |
| Lower speed | Scales down to 60% of the level at 30 m/s and above |
| Grass | 0.32 of the level, with a much darker filter and slightly lower pitch |

In scripted driving, tire level averaged about 0.005 on straights, 0.12 in grip cornering and 0.81 in held power drifts. It's one continuous loop that changes level, never a retriggered sample.

The tire loop is a 2.2-second excerpt of studio foley, not a recording of a real car sliding, so repetition may be audible. The lab notes already flag this.

## Lifecycle

| State | Sound |
|---|---|
| Menu | Silent, with no AudioContext created |
| Ready | Idle engine |
| Racing | Dynamic engine and tires |
| Paused, muted, focus lost or tab hidden | Gone within about 50 ms, then the context suspends |
| Focus returns | Stays silent, because the game is still paused |
| Finished | Tires fall to silence and the engine fades over about 1.5 s, then the context suspends |
| Restart | Brief 0.35 s gap, then idle from the same graph |

The AudioContext is created or resumed only inside a gesture: Enter, the Start button, R, P or the Sound button. Focus and visibility changes call the controller directly, because animation frames stop in a hidden tab.

If sound fails, the button says **Sound Unavailable** and the game carries on. That covers a browser with no Web Audio, a refused context, a refused or hung output (with an 8 s deadline) and a closed context. Clicking the button or starting a new run tries again. A missing tire file leaves the engine playing, and a missing or damaged Coyote layer switches to the fallback engine.

## Sound control

The **Sound On / Sound Off** button sits under the score. The choice is saved in `localStorage` where that's available, and it defaults to on.

- **Mouse:** a click hands the keyboard straight back to the car.
- **Keyboard:** Tab to the button, then press Enter. Space also works, except while driving, when Space is always the handbrake.

## Recordings and public hosting

The project owner has confirmed they own all rights in the Mustang recordings and has authorized their distribution with Mini Drifters. The terms are in [LICENSE-AUDIO.md](../LICENSE-AUDIO.md): these files are not MIT and not CC0, and no broader reuse is granted.

| Published | Not published |
|---|---|
| `idle.wav`, `mid.wav`, `load.wav` and `high.wav`: short processed loops, about 3.7 s in all | The full masters `Mustang-Dyno.wav` and `Mustang-Dyno_alt.wav` |
| `tire-foley.mp3`: the unmodified CC0 original | `incar-reference.wav`, which the game never used |
| `ATTRIBUTION.md` | The first bank of `load` and `high`, and all analysis output in `.local/` |

`.gitignore` and a test guard the unpublished files, and another test checks each published loop against [the provenance hashes](COYOTE-PROVENANCE.json).

### What the public site includes

The deploy job publishes `audio-lab/assets/tire-foley.mp3` (1.19 MB), the four loops (180 KB) and `audio-lab/assets/ATTRIBUTION.md`. Visitors download the audio only when they start a run. The rest of the lab isn't deployed. **Merging to `main` deploys.** Afterwards, check the live site with `TEST_URL=https://libertaine.github.io/mini-drifters/ npm run test:browser`.

### If the recordings can't load

The game still plays. A missing, damaged or timed-out loop switches the whole engine to the synthesized fallback, and the Sound button's tooltip says so. It's never described as a recording. Tires load separately, so either can fail without the other.

## Testing

| Command | Covers |
|---|---|
| `npm test` | Telemetry, gears, oscillation guards, lifecycle against a fake graph, determinism with and without audio, publishing rules |
| `npm run test:browser` | The original gameplay check, on exactly the published files |
| `npm run test:gameplay-audio:browser` | Real key presses and real Web Audio, measuring output level |
| `npm run test:audio:browser`, `npm run test:coyote:browser` | The lab |

`test:gameplay-audio:browser` reports each pass separately:

| Pass | Files | What it proves |
|---|---|---|
| `public` | Exactly what Pages publishes | Real Coyote decoding and playback through the whole lifecycle, verified against the provenance hashes |
| `fallback` | The same files, with the recordings returning 404 | The fallback engine's whole lifecycle |
| `failures`, `coyote-failures` | Injected failures | Every failure leaves the game drivable |
| `local` | The real local server | The same again, through `server.mjs` |

### Limits of this coverage

- Measured output level shows that signal reached the Web Audio destination. It doesn't show that any speaker played it, or how it sounded.
- Device-less Linux Firefox keeps its documented limit. There, native `resume()` never settles, so CI verifies the bounded failure path and that the game stays drivable. It doesn't verify real-time playback on Linux.
- Firefox has no `cancelAndHoldAtTime`, so `smooth()` falls back to reading `param.value`. A real-time probe at the game's 30 Hz update rate showed Firefox 157 glides matching Chromium 156. This was a one-off measurement and isn't in the test suite.
- CPU use hasn't been profiled on low-power hardware. Headless frame rate while sliding stayed above 60 fps on the desktop used for testing.

## Listening result

The owner listened on 2026-11-06. This is a summary, not a filled-in worksheet, and the browser, output device and volume weren't recorded.

| Question | Owner's answer |
|---|---|
| Is the full-throttle oscillation gone? | Yes |
| Does drifting still sound as good? | A little worse, but still good |
| Is there a slow pulse around 4400–4700 RPM? | Didn't notice one |
| Are the gear changes audible but unobtrusive? | Shifting sounds good |
| Do downshifts and the move from a slide back into gear sound natural? | Yes |
| Is the engine too high-pitched at 3000–5000 RPM? | Fine for now |

## Open questions for listening

These are still open.


- Is the master level right? It's about 5 dB above the lab's bench level, which measured a quiet -30 dBFS RMS while driving. Set it with `masterLevel`.
- Does the foley tire loop hold up during a long drift?
