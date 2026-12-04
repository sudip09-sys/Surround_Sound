<div align="center">
  <img src="docs/assets/banner.svg" alt="Surround Sound — music without boundaries" width="100%">
  <p><strong>Music worth sharing. Focus worth keeping.</strong></p>
  <p>A web-first music experience and credited native music-client fork, built for a Computer Engineering final project.</p>
  <p>
    <a href="https://night-warranty-sudip.sudipshah402.chatgpt.site"><strong>Launch the live web app</strong></a> •
    <a href="docs/index.html">Project showcase</a> •
    <a href="#quick-start">Quick start</a> •
    <a href="#credits--licensing">Credits</a>
  </p>
</div>

## Overview

**Surround Sound** brings music discovery, synchronized listening, and intentional study sessions together. The web edition is our original implementation. The Android and desktop edition is a clearly credited fork of SimpMusic, with separate platform code and a distinct development application ID.

| Edition | Technology | Status |
| --- | --- | --- |
| Web | React 19 · Vite · JavaScript · SQLite / Cloudflare D1 | Live; 12 automated tests passed |
| Android | Kotlin · Compose Multiplatform · Gradle | Source available; APK not yet verified |
| Desktop | Kotlin · Compose Multiplatform · libmpv | Source available; installer not yet verified |

### The web experience

- **Discover** — Search real Audius releases, listen to eligible full tracks, browse original mood mixes, and view real artist and cover information.
- **Shared Rooms** — Invite another listener using a room code; the host controls the track, queue, playback and seek position.
- **Synced lyrics** — Time-stamped original lyrics on two built-in spoken-word tracks.
- **Study Mode** — Generate mood-based 25- or 50-minute instrumental queues, synchronize the study countdown, and track completed sessions.
- **Personal library** — Favorites, playlists, queue reordering, **Play next**, clearing upcoming tracks, recently played tracks, and local listening statistics. Library data is stored in this browser only and does not sync between devices.
- **Sound controls** — A three-band equalizer with presets (Flat, Bass boost, Vocal, Study, Bright), a sleep timer (15–60 minutes or end of track), and lock-screen / media-key controls through the Media Session API.
- **YouTube songs as tracks** — Featured videos, pasted YouTube / YouTube Music links and (with a server key) search results can be played, queued with **Play next**, liked, saved to playlists and shared in rooms, mixed with built-in and Audius tracks. Playback uses YouTube's official IFrame Player API in a visible player (at least 200 × 200 px, as YouTube requires); the app never extracts or proxies YouTube audio. Without a server-side `YOUTUBE_API_KEY`, in-app search is limited to curated videos, with a link to continue searching on YouTube Music. This is not YouTube Music account or library integration.
  - Limits: the equalizer and timed lyrics do not apply to YouTube videos; ads may play for some viewers; some owners block embedding (the app shows a message and the host skips ahead); phones pause the video when locked or in the background; room sync for videos is looser (re-seek above 2 s drift).

The live site has a room backend. GitHub Pages can host the project showcase, not the room database.

### Native edition

<img src="docs/assets/native-reference.png" alt="Upstream SimpMusic Android and desktop interface references; static preview, not a tested Surround Sound build" width="100%">

*Static native reference based on SimpMusic v2.7.0 screenshots. Native compilation is pending; no APK or desktop installer is being represented as tested.*

The included native code comes from SimpMusic and retains upstream licensing. Its feature set includes lyrics, downloads, listening history, equalization, library features, and shared rooms. Some integrations need registered credentials or specific devices and have not been verified in this fork.

## Repository structure

```text
Surround_Sound/
├── README.md                 # Project overview and setup
├── docs/                     # Static showcase (GitHub Pages-ready)
│   ├── index.html
│   └── assets/
├── web/                      # Original React/Vite browser app
│   ├── src/                  # Player, catalog, room hooks, UI
│   ├── server/               # Room API and YouTube search
│   ├── drizzle/              # Hosted database migration
│   ├── public/               # Demo art, audio, lyrics
│   ├── scripts/              # Worker build and demo generator
│   └── test/                 # Automated behavior checks
└── native/                   # Credited SimpMusic fork
    ├── androidApp/           # Android target
    ├── desktopApp/           # Desktop target
    ├── composeApp/           # Shared Kotlin UI
    ├── core/                 # Vendored pinned core source
    ├── gradle/               # Gradle wrapper/configuration
    ├── LICENSE
    └── README.md
```

## Quick start

### Web (recommended for the class demonstration)

Install Node.js 22.13+ and Git.

```bash
git clone https://github.com/sudip09-sys/Surround_Sound.git
cd Surround_Sound/web
npm ci
npm test
npm run dev
```

Open the local address printed by Vite. For the production build use `npm run build` and `npm start`. To test rooms, open two browser tabs, create a room, join with its code, and compare host and guest playback. Browser autoplay can require a separate guest tap to start audio.

### Native (development build)

Install JDK 21 and Android Studio with the SDK platform specified by the Gradle configuration (37.2). From the `native/` folder:

```bat
gradlew.bat :composeApp:mpvSetupAll -PisFullBuild=false
gradlew.bat :desktopApp:run -PisFullBuild=false
gradlew.bat :androidApp:assembleDebug -PisFullBuild=false
```

On macOS/Linux use `./gradlew` instead of `gradlew.bat`. Android debug APK output, after a successful build, is under `native/androidApp/build/outputs/apk/debug/`. See the [native README](native/README.md) for details and upstream prerequisites. The original signing and release validation requirements remain intact.

## How it works

```mermaid
flowchart LR
    UI[React web player] --> Audio[Local audio / Audius]
    UI --> Video[Official YouTube embed]
    UI --> Store[Browser library and stats]
    UI --> API[Room API]
    API --> DB[(SQLite / D1)]
    API --> Guest[Guest browser]
```

Host state is written with a server timestamp; guests poll the room service and align their playback to the reported state. They fetch audio independently. Study mixes select matching instrumental tracks and build a queue to cover the selected session duration.

## Demo checklist

1. Search an artist in Discover and play an eligible release.
2. Play Last Train Home and seek to a timestamped lyric.
3. Create a room, join from a second browser, and compare play/pause and seek.
4. Generate a study mix and show the timer and previewed queue.
5. Save a playlist, refresh, and show it persists.

## Testing / current limits

- Web unit tests: **13 passed** (rooms including YouTube track IDs, study mixes, lyrics, Audius metadata, YouTube link parsing, search filtering and song lengths, YouTube tracks, HTTP Range responses, guest sync decisions, queue edits, equalizer and sleep-timer helpers).
- YouTube tracks, checked in desktop Chrome (automated, 2026-12-04, local build): a featured video loaded in the official player and its time advanced; the player bar paused it; **Play next** put a video after a built-in track; a video saved to a playlist survived refresh; a room guest loaded the same video (host 0:08, guest 0:07); switching the host back to a built-in track hid the video on both sides. Not tested: real phones, ads, or search with a live API key.
- Seeking fix: the live host served MP3s without HTTP Range support, so lyric jumps and room seeks did not move playback. The Worker now answers Range requests for `/audio/*` files, and the player falls back to an in-memory copy of a built-in track when the host still cannot seek. Verified in Chrome against a local server that ignores Range: lyric jump landed at 0:27, and a guest followed host seek, pause and resume within 0.05 s.
- Web production build: **passed**.
- Live browser smoke test (2026-12-04): built-in audio and the synced lyrics panel loaded for **Last Train Home**; an Audius track streamed and its playback position advanced.
- On the public deployment, a second tab joined a room by code, followed the host from **Last Train Home** to **Soft Circuit**, and received the paused playback position. Guest playback may require **Enable room audio**. YouTube embeds are not covered by this room test.
- **Adventure of a Lifetime** played in the official YouTube embed. Searching for Coldplay used the curated fallback, not full catalog search. Physical iPhone behavior was not tested.
- Native Gradle dependency/build errors blocked a verified installer. The native source is included, not an executable release.

## Credits & licensing

- **Final project:** Sudip Sah · Computer Engineering · Gachon University.
- **Web edition:** Original implementation for this project. See [asset credits](web/CREDITS.md) and [web documentation](web/README.md).
- **Native edition:** [SimpMusic v2.7.0](https://github.com/maxrave-dev/SimpMusic/tree/v2.7.0), by maxrave-dev and contributors. Source base `30a8614ab5849f0d7f33b29b8292c04a532d5898`; vendored [core](https://github.com/maxrave-dev/core) revision `36db877b583bd262f70d716bb5db81366c9dd256`. The [GPL-3.0 license](native/LICENSE) and [core license](native/core/LICENSE) are retained. The native fork adds branding, a distinct development package ID, and About attribution; inherited functionality is not claimed as original.
- Audius and YouTube content remains attributed to its source and is governed by the respective platform and rights holders.
