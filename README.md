<div align="center">
  <img src="docs/assets/banner.svg" alt="Surround Sound — music without boundaries" width="100%">
  <p><strong>Music worth sharing. Focus worth keeping.</strong></p>
  <p>A web music player for listening together and studying well, built as a Computer Engineering final project.</p>
  <p>
    <a href="https://surround-sound.surround-sound.workers.dev"><strong>Launch the live app</strong></a> •
    <a href="docs/index.html">Project showcase</a> •
    <a href="#quick-start">Quick start</a> •
    <a href="#how-it-works">How it works</a>
  </p>
  <p><a href="https://github.com/sudip09-sys/Surround_Sound/actions/workflows/ci.yml"><img src="https://github.com/sudip09-sys/Surround_Sound/actions/workflows/ci.yml/badge.svg" alt="Tests"></a></p>
</div>

## The problem

Students increasingly study and unwind **apart**: in different dorms, cities or time zones. Listening to music *together* is still awkward. People share links and count down "3, 2, 1, play", drift out of sync within minutes, and their playlists end up scattered across apps and devices. Focus music, meanwhile, rarely matches the length of a study session.

## The solution

**Surround Sound** is a web music player built around listening *together* and studying *well*:

1. **Shared Rooms** keep everyone on the same song at the same second. The host plays, pauses or skips, and every guest follows within about half a second, with no app install or account needed.
2. **Study Mode** builds an instrumental mix that lasts exactly as long as your 25- or 50-minute session, and can run inside a room so a study group shares one timer.
3. **One account, every device.** Likes, playlists, history and focus stats are saved to the cloud, so the library on your laptop is there on your phone.
4. **One queue for all your music:** built-in tracks with timed lyrics, independent artists on Audius, and YouTube songs, mixed freely.

## Features

| Area | What it does |
| --- | --- |
| **Discover** | Trending and searchable Audius releases, original mood mixes, "Jump back in" and "Quick picks" shelves, genre and mood filters. |
| **YouTube** | Search (server-side key), featured videos and pasted YouTube / YouTube Music links become ordinary tracks: play, **Play next**, like, add to playlists, share in rooms. |
| **Shared Rooms** | Invite by link or 8-character code. The host controls track, queue, seek and pause; guests stay in sync. |
| **Study Mode** | Calm, Focus or Energy mixes sized to 25 or 50 minutes, with pause/resume, fade-out at the deadline and a shared room timer. |
| **Lyrics** | Time-stamped lyrics on two built-in tracks; click a line to jump to it. |
| **Library** | Favourites, playlists, recently played, queue reordering and **Play next**. |
| **Accounts** | Email and password sign-in; the library syncs across devices and merges safely when two devices edit at once. |
| **Listening Stats** | Real listening time (paused time excluded), completed study sessions and top moods this week. |
| **Sound** | Three-band equaliser with presets, sleep timer, lock-screen and media-key controls. |
| **Installable** | Works as an app on phones and desktops (web app manifest and service worker). |

YouTube videos play in YouTube's official IFrame player, shown on screen as YouTube requires. The app never extracts or proxies YouTube audio. Because of that, the equaliser and timed lyrics don't apply to videos, some owners block embedding (the app shows a message and skips ahead), and phones pause the video when locked.

## Quick start

Requires Node.js 22.13 or newer.

```bash
git clone https://github.com/sudip09-sys/Surround_Sound.git
cd Surround_Sound/web
npm ci
npm test
npm run dev
```

Open the address Vite prints. `npm run build` followed by `npm start` serves the production build with a local SQLite database. To try rooms, open two browser windows, create a room in one and join with its code in the other. See [web/README.md](web/README.md) for the developer guide and [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for hosting.

## Repository structure

```text
Surround_Sound/
├── .github/workflows/ci.yml   # Tests and build on every push
├── docs/                      # Static project showcase and deployment notes
└── web/                       # The application
    ├── src/
    │   ├── App.jsx            # App state: playback, rooms, study sessions, library
    │   ├── pages/             # Discover, YouTube, Library, Study, Rooms, Stats, Account
    │   ├── components/        # Sidebar, top bar, player bar, Now Playing, track lists…
    │   ├── hooks/             # Player engine, rooms, account sync, media session…
    │   ├── lib/               # Pure logic: catalog, mixes, sync maths, library merge
    │   └── styles.css
    ├── server/                # API: accounts, library sync, rooms, search, rate limits
    ├── migrations/            # Database schema (SQL)
    ├── public/                # Demo audio, artwork, lyrics, icons, service worker
    ├── scripts/               # Worker bundler and demo-audio generator
    └── test/                  # Automated tests (node --test)
```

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

- **Frontend:** a React 19 single-page app built with Vite. Built-in and Audius tracks play through the Web Audio API (for the equaliser and fades); YouTube songs play in YouTube's official player. One player hook switches between the two engines, so the queue, rooms and controls don't need to know which is playing.
- **Backend:** one Cloudflare Worker serves the site and the JSON API. The same API code runs on Node.js with SQLite for local development and tests ([`web/server/local.mjs`](web/server/local.mjs)).
- **Database:** Cloudflare D1 (SQLite) with tables `users`, `sessions`, `libraries`, `rooms`, `room_members`, `rate_limits` and `search_cache` ([migrations](web/migrations/)).
- **Rooms:** the host writes playback state with a server timestamp. Guests poll every 0.8 s, compute where the track should be, and re-seek when they drift more than 1 s (2 s for videos). Each device fetches its own audio.
- **Sync:** library changes are saved about 1.5 s after an edit (listening-time counters at most once a minute, and when the tab closes). Every save names the version it was based on. If another device saved in between, the server answers `409` with its copy, and the browser merges both before saving again.

### API

| Method & path | Purpose |
| --- | --- |
| `POST /api/auth/signup` · `POST /api/auth/login` · `POST /api/auth/logout` | Create an account, sign in, sign out (sets or clears an HttpOnly session cookie) |
| `GET /api/auth/me` · `DELETE /api/auth/account` | Who is signed in; delete the account and its data (password required) |
| `GET /api/library` · `PUT /api/library` | Load or save the signed-in user's library (`409` on a conflicting save) |
| `POST /api/rooms` · `GET`/`PUT`/`DELETE /api/rooms/:code` | Create, read, update and close a room (host key required to change it) |
| `POST`/`DELETE /api/rooms/:code/presence` | Join or leave a room as a guest |
| `GET /api/youtube/search?q=` | YouTube search through the server's key (cached for 24 h) |
| `GET /api/health` | Health check |

### Security and reliability

- Passwords are hashed with **PBKDF2-SHA256** (100,000 iterations, random salt per user) and are never stored or logged in plain text.
- Sessions use random 256-bit tokens in **HttpOnly, Secure, SameSite=Lax** cookies. Only a SHA-256 hash of each token is stored, so a database leak does not reveal usable sessions.
- Writes from other websites are refused (origin check against cross-site request forgery).
- **Rate limits** stored in the database cover sign-in attempts (per network and per email), new accounts, new rooms, library saves and YouTube searches.
- The YouTube API key exists only as a server secret. Search results are cached for 24 hours, and a daily cap protects the free quota.
- Everything saved from a browser is validated on the server: unknown fields are dropped, lists are capped, track IDs are checked, and only `https` artwork and Audius/YouTube links are kept.
- Responses carry `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options` and `Permissions-Policy` headers.

## Testing

- **Automated:** 20 tests (`npm test`) run on GitHub for every push. They cover accounts (sign-up, sessions, log-out, wrong passwords, brute-force lockout, cross-site write blocking, account deletion), library sync (per-user isolation, conflicts, merging, server-side cleaning), the search cache and quota limits, rooms, study mixes, lyrics, Audius and YouTube parsing, HTTP Range responses, guest sync decisions, queue edits, the equaliser and the sleep timer.
- **Accessibility:** an axe-core audit of every page reports no violations.
- **Live site, checked with automated desktop Chrome** against https://surround-sound.surround-sound.workers.dev:
  - An Audius track streamed and its elapsed time advanced.
  - Clicking the 0:27 lyric of **Last Train Home** moved playback to 0:27 and highlighted that line.
  - A guest in a phone-sized window joined by code and followed the host's track change, seek, pause and resume within 0.4 s.
  - A 25-minute study session started and counted down with audio playing.
  - Accounts and sync: a guest's likes and playlist moved into a new account, a second browser logged in and received the same library, a playlist made there appeared on the first after a reload, and log-out and account deletion behaved as expected (10 of 10 checks, twice).
  - A cross-site logout request was refused (`403`); a repeated search was served from the cache (`x-cache: hit`).
  - YouTube search returned videos with lengths; a video queued after a built-in track, saved to a playlist, survived a refresh, and a room guest loaded the same video.
  - Built-in audio is served with `206 Partial Content`, so lyric jumps and room seeks work directly.
  - No horizontal scrolling on any page at phone width.
- **By hand:** the live site on a real phone.
- **Not tested:** iPhone Safari, YouTube ads, and rooms with more than one guest.

## Credits & licensing

- **Author:** Sudip Sah · Computer Engineering · Gachon University.
- Demo audio was synthesised for this project by [`web/scripts/make-audio.py`](web/scripts/make-audio.py); see [web/CREDITS.md](web/CREDITS.md) for audio, artwork and lyrics.
- Audius tracks are streamed from the [Audius public API](https://docs.audius.co/api/) and remain the work of their artists. YouTube videos play through the [YouTube IFrame Player API](https://developers.google.com/youtube/iframe_api_reference) under YouTube's terms. Content from both stays attributed to its source and rights holders.
- Built with React, Vite, lucide-react icons and Cloudflare Workers.
