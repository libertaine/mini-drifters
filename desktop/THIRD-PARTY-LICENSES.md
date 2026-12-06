# Third-Party Licenses and Asset Notices — Mini Drifters Standalone Edition

This inventory documents all first-party and third-party components bundled inside the **Mini Drifters v0.12.0** standalone Linux x64 distribution (`mini-drifters-v0.12.0-linux-x64.tar.gz`).

Neither the browser edition (`package.json`) nor the standalone wrapper (`desktop/package.json`) installs third-party runtime npm packages.

---

## 1. Mini Drifters Code & Assets

| Component | Location in Package | License / Terms | Notice File |
|---|---|---|---|
| **Mini Drifters game code & standalone wrapper** (`index.html`, `style.css`, `src/*.js`, `desktop/main.cjs`, `desktop/policy.cjs`, Linux scripts, artwork) | `resources/app/game/`, `resources/app/`, `artwork/` | **MIT License** | `licenses/LICENSE-MINI-DRIFTERS.txt` |
| **Mustang Coyote V8 engine recordings** (`audio-lab/assets/coyote-local/{idle,mid,load,high}.wav`) | `resources/app/game/audio-lab/assets/coyote-local/` | **All rights reserved by the project owner; distributed with Mini Drifters by permission only. NOT MIT and NOT CC0.** | `licenses/LICENSE-AUDIO.md`, `licenses/AUDIO-ATTRIBUTION.md` |
| **Synthesized vehicle voices** (Roadster NA I4, Street 16V ITB, Sport Turbo I4) & **provisional radio loops** (`radio/test-tracks/*.wav`) | `resources/app/game/src/vehicle-audio.js`, `resources/app/game/radio/` | **MIT License** (synthesized locally in code) | `licenses/LICENSE-MINI-DRIFTERS.txt`, `licenses/RADIO-ATTRIBUTION.md` |

---

## 2. Third-Party Audio Assets

| Component | Source / Author | License | Notice File |
|---|---|---|---|
| **Tyre slide recording** (`audio-lab/assets/tire-foley.mp3`) | Joseph SARDIN (BigSoundBank) | **CC0 1.0 Universal (Public Domain Dedication)** | `licenses/AUDIO-ATTRIBUTION.md`, `licenses/LICENSE-AUDIO.md` |
| **Offline Busted announcer voice** (`audio-lab/assets/busted-voice.wav`) | Generated locally with **Kokoro-82M** (hexgrad) | **Apache License 2.0** | `licenses/AUDIO-ATTRIBUTION.md`, `licenses/LICENSE-AUDIO.md` |

---

## 3. Bundled Standalone Runtime (Linux x64)

| Component | Pinned Version | Upstream Source & Verification | License | Notice File in Package |
|---|---|---|---|---|
| **Electron** | `v45.6.1` (released `2026-12-03`, branch `45-x-y`) | `electron-v45.6.1-linux-x64.zip` (`SHA-256: c0970f342bf3d1483195437015f1bb0d319478f6c3d210d538ed21e4222f6a3c`) | **MIT License** | `LICENSE` (archive root) |
| **Chromium** (bundled by Electron) | `156.0.8078.129` | Bundled inside Electron `v45.6.1` | **BSD-3-Clause** and component open-source licenses (including FFmpeg `libffmpeg.so`, Skia, V8, ANGLE, BoringSSL, ICU, zlib, etc.) | `LICENSES.chromium.html` (archive root) |
| **Node.js** (bundled by Electron) | `24.23.0` | Bundled inside Electron `v45.6.1` | **MIT License** and bundled component notices | `LICENSES.chromium.html` (archive root) |

Complete verbatim copyright notices and license texts for Chromium, V8, Node.js, FFmpeg, and every transitive native library inside the Electron runtime are redistributed unmodified in `LICENSES.chromium.html` alongside Electron's `LICENSE` at the root of every extracted standalone archive.
