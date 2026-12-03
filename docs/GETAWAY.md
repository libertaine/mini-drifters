# Get the Footage

Open **Getaway → Get the Footage** and choose **Downtown** or **Industrial**. The mission uses the Classic or Power handling you selected. The game remembers that choice across categories and reloads.

## Film and escape

- Hit all four camera checkpoints in order, driving through each marked band in the direction it faces. The arrow and turn call show where to go. If you miss a camera, follow the recovery cue back to it.
- After camera four, cross the escape gate in the indicated direction. You have 120 seconds.
- The single pursuing cruiser fills **Bust Risk** when it stays close and can see you. Pull away or use a building to break its line of sight. A full meter ends the run.

## Showmanship, pursuit calibration and medals

Showmanship is banked drift plus destruction bonus. A fruit stand adds 150 points and a wooden barricade adds 250, once per object. Breaking them preserves a live drift combo and costs speed. Solid impacts still penalize the combo as usual. You must escape with every shot for your Showmanship to qualify.

From v0.11.0, Showmanship targets and cruiser pursuit envelopes adapt cleanly per vehicle while leaving Muscle unchanged (`src/getaway-urban.js`). Cruiser adjustments for Roadster (`vMax 32.0`, `accel 6.8`, `grip 9.8`, `gripPlan 11.1`) and Street (`vMax 34.0`, `accel 7.7`) are fixed constant caps applied once per run with zero rubber-banding; Muscle and Sport use the original v0.10.0 cruiser (`vMax 35.0`, `accel 8.0`). Every Silver target exceeds the city's maximum smash-only bonus (`550` Downtown, `400` Industrial):

| Vehicle | Downtown Classic (S / G) | Downtown Power (S / G) | Industrial Classic (S / G) | Industrial Power (S / G) |
|---|---:|---:|---:|---:|
| **Muscle** *(v0.10.0 baseline)* | `600 / 1,600` | `900 / 2,600` | `500 / 1,300` | `700 / 2,300` |
| **Roadster** | `600 / 1,000` | `650 / 1,300` | `450 / 950` | `550 / 1,200` |
| **Street** | `600 / 1,400` | `800 / 2,000` | `500 / 1,250` | `650 / 1,850` |
| **Sport** | `600 / 1,600` | `950 / 2,800` | `550 / 1,600` | `850 / 2,800` |

*(Bronze is any completed escape in all vehicles and modes.)*

## Personal bests

Each vehicle, mission, environment and handling combination keeps its own best Showmanship in this browser (Muscle in `mini-drifters-getaway-v1`, Roadster/Street/Sport in `mini-drifters-vehicle-getaway-v1`). A best survives reloads, closing the browser and later visits in the same browser profile. Clearing the site's browser data removes it, and it doesn't sync between browsers or devices. There is no reset button, as for the circuit and Gymkhana records.

- Only a qualifying run sets a best: all four cameras filmed and an escape through the gate. A bust, running out of time, a cancelled upload, a retry or leaving the run never does.
- The highest Showmanship is kept. A lower or equal escape shows its own score and medal but leaves the best, and nothing is saved. A zero-point escape is a real record and earns Bronze.
- The medal is worked out from the saved best with the targets above. It is never stored separately, so it always matches the score.
- The environment sheet shows the best and its medal for the selected handling (`--` until you escape), and each environment button carries its medal. Results mark a saved improvement with `NEW BEST`, and `NEW MEDAL` when the medal is better than the one the old best held.
- If browser storage is unavailable, refused or full, the mission plays normally. The results show the run's medal as "not saved", and a note explains that improvements can't be saved. Damaged saved data is ignored and replaced by the next qualifying escape. Data saved by a newer version of the game is kept untouched and isn't shown or overwritten.

Getaway writes only its own record key. It never writes circuit records, Gymkhana records, laps or reference ghosts. The storage format is in [the records notes](RECORDS.md#getaway-records).

**R** or controller **X** retries. **P** or the controller's **Menu** button pauses. **Escape** or **B** returns from an active Getaway run to its environment selection. From results, **Environments** reopens that same selection. **Return to title** is available on pause and results.
