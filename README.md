<div align="center">
  <img src="docs/assets/banner.svg" alt="Surround Sound — music without boundaries" width="100%">
  <p><strong>Music worth sharing. Focus worth keeping.</strong></p>
  <p>A web-first music experience and credited native music-client fork, built for a Computer Engineering final project.</p>
  <p>
    <a href="https://surround-sound.surround-sound.workers.dev"><strong>Launch the live web app</strong></a> •
    <a href="docs/index.html">Project showcase</a> •
    <a href="#quick-start">Quick start</a> •
    <a href="#credits--licensing">Credits</a>
  </p>
  <p><a href="https://github.com/sudip09-sys/Surround_Sound/actions/workflows/ci.yml"><img src="https://github.com/sudip09-sys/Surround_Sound/actions/workflows/ci.yml/badge.svg" alt="Web tests"></a></p>
</div>

## The problem

Students increasingly study and unwind **apart**: in different dorms, cities or time zones. Listening to music *together* is still awkward. People share links and count down "3, 2, 1, play", drift out of sync within minutes, and their playlists end up scattered across apps and devices. Focus music, meanwhile, rarely matches the length of a study session.

## Our solution

**Surround Sound** is a web music player built around listening *together* and studying *well*:

1. **Shared Rooms** keep everyone on the same song at the same second. The host plays, pauses or skips, and every guest follows within about half a second, with no app install or account needed.
2. **Study Mode** builds an instrumental mix that lasts exactly as long as your 25- or 50-minute session, and can run inside a room so a study group shares one timer.
3. **One account, every device.** Likes, playlists, history and focus stats are saved to the cloud, so the library on your laptop is there on your phone.
4. **One queue for all your music:** built-in tracks with timed lyrics, independent artists on Audius, and YouTube songs, mixed freely.

## Overview

**Surround Sound** brings music discovery, synchronized listening, and intentional study sessions together. The web edition is our original implementation. The Android and desktop edition is a clearly credited fork of SimpMusic, with separate platform code and a distinct development application ID.

| Edition | Technology | Status |
| --- | --- | --- |
| Web | React 19 · Vite · JavaScript · Cloudflare Workers · D1 (SQLite) | Live on Cloudflare; automated tests run on every push |
| Android | Kotlin · Compose Multiplatform · Gradle | Source available; APK not yet verified |
| Desktop | Kotlin · Compose Multiplatform · libmpv | Source available; installer not yet verified |

### The web experience

- **Discover** — Search real Audius releases, listen to eligible full tracks, browse original mood mixes, and view real artist and cover information.
- **Shared Rooms** — Invite another listener using a room code; the host controls the track, queue, playback and seek position.
- **Synced lyrics** — Time-stamped original lyrics on two built-in spoken-word tracks.
- **Study Mode** — Generate mood-based 25- or 50-minute instrumental queues, synchronize the study countdown, and track completed sessions.
- **Accounts and cloud sync** — Create an account with email and password to save likes, playlists, recently played tracks, listening statistics and focus sessions to the database. Sign in on another device and the same library appears; anything collected before signing in is merged in. Changes from two devices are merged rather than overwritten. Log out clears the library from that browser, and accounts can be deleted together with all their data.
- **Personal library** — Favorites, playlists, queue reordering, **Play next**, clearing upcoming tracks, recently played tracks, and listening statistics. Without an account the library is kept in the browser.
- **Sound controls** — A three-band equalizer with presets (Flat, Bass boost, Vocal, Study, Bright), a sleep timer (15–60 minutes or end of track), and lock-screen / media-key controls through the Media Session API.
- **YouTube songs as tracks** — Featured videos, pasted YouTube / YouTube Music links and (with a server key) search results can be played, queued with **Play next**, liked, saved to playlists and shared in rooms, mixed with built-in and Audius tracks. Playback uses YouTube's official IFrame Player API in a visible player (at least 200 × 200 px, as YouTube requires); the app never extracts or proxies YouTube audio. Without a server-side `YOUTUBE_API_KEY`, in-app search is limited to curated videos, with a link to continue searching on YouTube Music. This is not YouTube Music account or library integration.
  - Limits: the equalizer and timed lyrics do not apply to YouTube videos; ads may play for some viewers; some owners block embedding (the app shows a message and the host skips ahead); phones pause the video when locked or in the background; room sync for videos is looser (re-seek above 2 s drift).

The live site has a full backend (rooms, accounts, cloud library and search). GitHub Pages hosts only the static project showcase.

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
│   ├── server/               # API: accounts, library sync, rooms, search, rate limits
│   ├── drizzle/              # Database migrations (rooms; accounts and sync)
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
    subgraph Browser["Browser (React 19)"]
      UI[Player UI] --> Local[(Browser storage)]
    end
    UI -->|HTTPS /api| Worker[Cloudflare Worker]
    UI --> Audius[Audius streams]
    UI --> YT[YouTube IFrame player]
    Worker --> D1[(Cloudflare D1 · SQLite)]
    Worker -->|server-side key| YTAPI[YouTube Data API]
```

- **Frontend:** React 19 single-page app built with Vite. Built-in tracks play through the Web Audio API (three-band equalizer); YouTube songs play in YouTube's official player.
- **Backend:** one Cloudflare Worker serves the site and the JSON API. The same API code also runs on Node.js with SQLite for local development and tests ([`web/server/local.mjs`](web/server/local.mjs)).
- **Database:** Cloudflare D1 (SQLite) with tables `users`, `sessions`, `libraries`, `rooms`, `room_members`, `rate_limits` and `search_cache` ([migrations](web/drizzle/)).
- **Rooms:** the host writes playback state with a server timestamp; guests poll every 0.8 s and correct drift above 1 s (2 s for videos). Each device fetches its own audio.
- **Sync:** library changes are saved about 1.5 s after an edit (listening-time counters at most once a minute, and when the tab closes). Every save names the version it was based on; if another device saved in between, the server answers `409` with its copy, and the browser merges both before saving again.

### API

| Method & path | Purpose |
| --- | --- |
| `POST /api/auth/signup` · `POST /api/auth/login` · `POST /api/auth/logout` | Create an account, sign in, sign out (sets or clears an HttpOnly session cookie) |
| `GET /api/auth/me` · `DELETE /api/auth/account` | Who is signed in; delete the account and its data (password required) |
| `GET /api/library` · `PUT /api/library` | Load or save the signed-in user's library (`409` on a conflicting save) |
| `POST /api/rooms` · `GET`/`PUT`/`DELETE /api/rooms/:code` | Create, read, update and close a room (host key required to change it) |
| `POST`/`DELETE /api/rooms/:code/presence` | Join or leave a room as a guest |
| `GET /api/youtube/search?q=` | YouTube search through the server's key (cached for 24 h) |

### Security and reliability

- Passwords are hashed with **PBKDF2-SHA256** (100,000 iterations, random salt per user); they are never stored or logged in plain text.
- Sessions use random 256-bit tokens in **HttpOnly, Secure, SameSite=Lax** cookies; only a SHA-256 hash of each token is stored, so a database leak does not reveal usable sessions.
- Writes from other websites are refused (origin check against cross-site request forgery).
- **Rate limits** stored in the database: sign-in attempts (per network and per email), new accounts, new rooms, library saves and YouTube searches.
- The YouTube API key exists only as a Cloudflare secret. Search results are cached for 24 hours, and a daily cap keeps the free quota from running out during a demo.
- Everything saved from a browser is validated on the server: unknown fields are dropped, lists are capped, track IDs are checked, and only `https` artwork and Audius/YouTube links are kept.
- Responses carry `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options` and `Permissions-Policy` headers.

## Demo checklist

1. Search an artist in Discover and play an eligible release.
2. Play Last Train Home and seek to a timestamped lyric.
3. Create a room, join from a second browser, and compare play/pause and seek.
4. Generate a study mix and show the timer and previewed queue.
5. Create an account, save a playlist, then log in on a phone and show the same playlist there.

## Testing / current limits

- Automated tests: **20 passed** (`npm test`), and they run on GitHub for every push. They cover accounts (sign-up, sessions, log-out, wrong passwords, brute-force lockout, cross-site write blocking, account deletion), library sync (per-user isolation, conflict detection, merging, server-side cleaning of unsafe data), the YouTube search cache and quota limits, rooms, study mixes, lyrics, Audius and YouTube parsing, HTTP Range responses, guest sync decisions, queue edits, and the equalizer and sleep-timer helpers.
- Web production build: **passed**.
- **Live site (Cloudflare Workers), verified 2026-12-04** with automated desktop Chrome against https://surround-sound.surround-sound.workers.dev:
  - **Discover:** an Audius track streamed and its elapsed time advanced.
  - **Timed lyrics:** clicking the 0:27 line of **Last Train Home** moved playback to 0:27 and highlighted that line. Tracks without lyrics show a clear empty state.
  - **Shared rooms:** a guest in a phone-sized window joined by code, tapped **Enable room audio**, and followed the host's track change (**Last Train Home** → **Soft Circuit**), seek, pause and resume within 0.4 s; closing the room returned the guest with a message.
  - **Study Mode:** a 25-minute session started and its timer counted down with audio playing.
  - **Accounts and sync:** a guest liked a song and made a playlist, then created an account, and both moved into it. The session survived a refresh. A second, phone-sized browser saw an error for a wrong password, then logged in and received the same library. A playlist made on the phone appeared on the laptop after a reload. Logging out cleared the laptop's library, and deleting the account made its login stop working. This flow passed 10 of 10 checks on the live site twice in a row.
  - **Security checks:** a cross-site logout request was refused (`403`); a repeated YouTube search was served from the cache (`x-cache: hit`) without using quota; security headers are present on pages.
  - **Library:** a playlist survived a page refresh.
  - **Sound and queue:** equalizer presets, sleep timer, **Play next** and **Clear** worked; a failed Audius stream offered **Play a built-in track**.
  - **YouTube search:** full search is on (server-side `YOUTUBE_API_KEY` secret). Searching "Kesariya" returned 12 videos with lengths, and the first one played in YouTube's official player.
  - **YouTube tracks:** videos played and paused from the player bar; a video queued after a built-in track and saved to a playlist survived refresh; a room guest loaded the same video (host 0:11, guest 0:10); switching back to a built-in track hid the video for host and guest.
  - **Layout:** no horizontal scrolling on any page at phone width; the YouTube player sits above the player bar on phones and above the Now Playing panel on desktop.
- **Curated mode** (no key), checked on the earlier host https://night-warranty-sudip.sudipshah402.chatgpt.site: the search-setup banner, its **Open YouTube Music** and **Paste a link** buttons, playing a pasted YouTube Music link, and the phone layout of the banner all passed.
- **Seeking:** Cloudflare answers `Range` requests for built-in audio with `206 Partial Content`, so lyric jumps and room seeks work directly. On hosts that ignore `Range`, the player falls back to an in-memory copy of the track.
- **Not tested:** real phones (including iPhone Safari), YouTube ads, full YouTube search with a live `YOUTUBE_API_KEY`, and rooms with more than one guest.
- Native Gradle dependency/build errors blocked a verified installer. The native source is included, not an executable release.

## Credits & licensing

- **Final project:** Sudip Sah · Computer Engineering · Gachon University.
- **Web edition:** Original implementation for this project. See [asset credits](web/CREDITS.md) and [web documentation](web/README.md).
- **Native edition:** [SimpMusic v2.7.0](https://github.com/maxrave-dev/SimpMusic/tree/v2.7.0), by maxrave-dev and contributors. Source base `30a8614ab5849f0d7f33b29b8292c04a532d5898`; vendored [core](https://github.com/maxrave-dev/core) revision `36db877b583bd262f70d716bb5db81366c9dd256`. The [GPL-3.0 license](native/LICENSE) and [core license](native/core/LICENSE) are retained. The native fork adds branding, a distinct development package ID, and About attribution; inherited functionality is not claimed as original.
- Audius and YouTube content remains attributed to its source and is governed by the respective platform and rights holders.
