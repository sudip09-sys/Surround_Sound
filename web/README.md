# Surround Sound — developer guide

The application: a React 19 + Vite frontend and a small JSON API that runs as a Cloudflare Worker (D1 database) in production and on Node.js with SQLite locally. See the [root README](../README.md) for the project overview.

## Commands

Requires Node.js 22.13 or newer.

| Command | What it does |
| --- | --- |
| `npm ci` | Install exact dependency versions |
| `npm run dev` | Dev server with hot reload and the API on a local SQLite file |
| `npm test` | Run the automated tests (`node --test`) |
| `npm run build` | Build the site into `dist/client` and bundle the Worker into `dist/server` |
| `npm start` | Serve the production build locally |

To enable full YouTube search locally, set `YOUTUBE_API_KEY` in the shell before `npm run dev` (a key from a Google Cloud project with YouTube Data API v3 enabled). Without it, search falls back to featured videos and a link to YouTube Music. Never put the key in frontend code or commit it.

`SURROUND_DB` chooses the local SQLite file (default `.surround-local/rooms.sqlite`).

## Source layout

```text
src/
├── main.jsx          Entry point: registers the service worker, mounts <App />
├── App.jsx           Owns playback, rooms, study sessions and the library
├── pages/            One component per screen
├── components/       Sidebar, TopBar, PlayerBar, NowPlaying, VideoDock, TrackList, Shelf,
│                     PlaylistDialog, LyricsPanel, SoundPanel, shared Art/IconButton
├── hooks/            usePlayer (audio + YouTube engines), useRooms, useAccount,
│                     useOnlineCatalog, useSleepTimer, useMediaSession, useInstallPrompt,
│                     usePlayback (context used by track rows)
├── lib/              Framework-free logic shared with the server and tests:
│                     catalog and mixes, Audius/YouTube parsing, guest sync maths,
│                     library cleaning and merging, equaliser presets
└── styles.css

server/
├── worker.js         Cloudflare entry: /api → api.js, everything else → static assets
├── api.js            Router, security headers, error handling
├── accounts.js       Sign-up, sign-in, sessions, account deletion, library sync
├── rooms.js          Shared room state and guest presence
├── youtube.js        YouTube Data API search (server-side key)
├── limits.js         Database-backed rate limits
├── ranges.js         HTTP Range support for audio seeking
└── local.mjs         Node.js SQLite adapter and Vite middleware for local runs
```

`migrations/` holds the SQL schema. Locally it is applied automatically; on Cloudflare run `npx wrangler d1 migrations apply surround-sound-rooms --remote`.

## Design notes

**Study Mode.** Tracks matching the chosen mood are added without repeats first; tracks are reused only when needed to fill the session, avoiding back-to-back repeats. The timer works from a deadline rather than counting ticks, so a throttled background tab never adds time. Music fades out at the deadline and the session is recorded.

**Shared Rooms.** The host writes `{track, queue, position, playing}` with a server timestamp. Guests poll every 800 ms, compute the expected position from that timestamp and re-seek only when drift exceeds 1 s (2 s for YouTube). Browsers need one tap before a guest can play audio, so guests see an **Enable room audio** prompt.

**Library sync.** Signed-out libraries live in `localStorage`. On sign-in the local and cloud libraries are merged. Each save sends the version it was based on; a stale save gets `409` plus the server copy, which is merged and retried.

**Lyrics.** `.lrc` files in `public/lyrics`; the current line is found from the player position, so it follows seeks and room playback.

## Assets

Demo tracks, artwork and lyrics are listed in [CREDITS.md](CREDITS.md). Regenerate the demo audio with `python scripts/make-audio.py` (needs NumPy and FFmpeg).
