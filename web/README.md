# Surround Sound

Surround Sound is a browser-based music player and a separate final project by **Sudip Sah, Computer Engineering, Gachon University**. It combines a music library, shared listening rooms, synced lyrics, and a study timer that builds a mix for the amount of time the listener has.

**Project status** · First browser build. The player, Audius streaming, YouTube embeds, playlists, timed lyrics, shared rooms, and study mixes are implemented. The class presentation is a separate step.

## Run it

Use Node.js 22.13 or newer and run:

```sh
npm ci
npm run dev
```

Open the address shown in the terminal. To test two devices on the same Wi-Fi, open the computer’s network address on both. An HTTPS address is recommended for the clipboard and browser audio features. Join a room manually with its eight-character code if copying the invite is unavailable.

Run `npm test` for the room, mix, and lyrics tests. Run `npm run build` followed by `npm start` to preview the production frontend with a local SQLite room database. The hosted build puts the frontend in `dist/client` and the Worker in `dist/server`. The Worker uses the `DB` D1 binding for room state. See [CREDITS.md](CREDITS.md) for demo audio and artwork.

**Windows, with full YouTube search:** run `scripts/start-with-youtube.ps1` (for example `powershell -ExecutionPolicy Bypass -File scripts\start-with-youtube.ps1`). It asks for your YouTube Data API key in a pop-up, checks it with Google (1 quota unit), builds the app if needed, starts it on port 4174 and opens your browser. The key stays in that window's memory only and is never written to a file.

## What we’re building

Open the app, pick **Calm**, **Focus**, or **Energy**, and start a **25- or 50-minute** session. Surround Sound builds an instrumental queue, shows how it will fill the time, and fades the music when the session ends. You can also use it as a regular music player without starting a timer.

| Screen | What you can do |
| --- | --- |
| **Discover** | Search Audius by song or artist, stream full tracks released through its public API, and browse the built-in catalog by mood or genre. |
| **YouTube** | Open featured releases or paste an individual YouTube or YouTube Music link to use the official player. |
| **Now Playing** | Play, pause, seek, skip, shuffle, repeat, change volume, and reorder upcoming tracks. Playback continues as you navigate the app. |
| **Library** | Like tracks, create and rename playlists, add or remove songs, and pick up from recently played tracks. |
| **Study Mode** | Choose a mood and duration, preview the generated queue, and start, pause, resume, or end the session. |
| **Shared Rooms** | Host a room, share an invite link or code, and listen to the same track and queue on a second device. |
| **Lyrics** | Follow the highlighted lyric line as a song plays. The highlight updates when you seek. |
| **Listening Stats** | See actual listening time, completed study sessions, and the moods you played most this week. |

The desktop layout puts the current track and upcoming queue next to the catalog. On a phone, a mini-player stays within reach and expands into Now Playing. The visual direction uses dark surfaces, a lime-green accent, and photographic covers for the different moods.

## Music sources

The Discover page shows trending Audius tracks and searches its public catalog as you type. The app streams full tracks directly from the Audius API and shows the releasing artist, cover, duration, and a link to the release. Favorites, playlists, and shared rooms support Audius tracks. Each room participant streams the track directly from its source.

The built-in catalog provides the focus mixes and the two timed lyric sheets. Audius availability depends on the release and the artist’s streaming settings.

Open **YouTube** in the navigation to browse featured releases or paste a video link from YouTube or YouTube Music. Videos play through YouTube’s visible embedded player when the release allows embedding for the viewer. **Open on YouTube** provides the source link. Audius and the built-in tracks use the Surround Sound audio player and Shared Rooms.

App visitors can play eligible embeds without a developer key. To enable broader in-app video search, set `YOUTUBE_API_KEY` in the server environment from a Google Cloud project with YouTube Data API v3 enabled. For local runs, provide it in the shell environment running Vite. For the hosted preview, use a server-side environment variable. Search requests go to the server and return music-category results marked embeddable and playable outside youtube.com. With no key, the search filters the featured list and links to YouTube Music for other results.

[Audius API](https://docs.audius.co/api/) · [Audius Open Music License](https://openaudiofoundation.org/open-music-license.pdf) · [YouTube embedded player](https://developers.google.com/youtube/iframe_api_reference) · [YouTube Data API search](https://developers.google.com/youtube/v3/docs/search/list)

## Release the web app first

The final-project submission is the responsive web app. Open the same link on a laptop or phone to browse, join a room, or follow lyrics. An installable web app can come after the browser release if we want a home-screen icon. A later Android or iOS app can reuse the catalog, lyric files, room server, and mix-building logic. Native screens, background playback, and lock-screen controls can be handled in that phase.

[Installing progressive web apps](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Installing)

## Where we can improve on SimpMusic

SimpMusic already has a Radio Builder, a sleep timer, synced listening rooms, synced lyrics, and on-device listening analytics. Our goal is to make the **study-session workflow** better by putting the mix, timer, and progress in one place. Performance and usability claims should come from testing a working build.

| SimpMusic feature | Surround Sound’s approach | How we’ll demonstrate it |
| --- | --- | --- |
| **Radio Builder** creates a station from artists, songs, and genres. | Study Mode uses mood, energy, and track durations to build a queue for a fixed amount of time. It previews any repeats and explains why tracks fit the session. | Generate a 25-minute calm mix and a 50-minute focus mix. Compare the queue, mood tags, and estimated coverage. |
| **Sleep Timer** fades out music when its timer ends. | A study session connects the timer with the mix. The listener can pause both together, resume from the same track position, and see which sessions they completed. | Pause midway, resume, and watch music fade when the timer finishes. |
| **Listen Together** synchronizes playback across devices. | Start with a browser invite that a guest can open without signing in. The follow-on feature is a **shared Study Mode** that combines the room, generated mix, and common timer. | Join from a phone. Show the guest catching up when they join halfway through a track, then seek on the host device. |
| **Synced lyrics** include word-by-word highlighting and romanization. | Start with readable line-by-line lyrics for two or three vocal tracks. Guests can keep lyrics open while the host controls playback. | Seek to the chorus and check that the highlighted line follows on both devices. |
| **Wrapped and listening analytics** recap listening history. | The weekly view focuses on study habits. It shows completed sessions and time actually spent listening, with time spent paused or buffering excluded. | Complete one short test session, pause a second one, and check the weekly totals against the time heard. |

[SimpMusic repository and feature list](https://github.com/maxrave-dev/SimpMusic) · [SimpMusic releases](https://github.com/maxrave-dev/SimpMusic/releases)

## How Study Mode works

1. Filter the catalog to tracks tagged for the selected mood. Use the chosen energy level and recent listening history to rank the candidates.
2. Add different tracks first. Compare their total duration with the session length and reuse tracks only when needed to cover the remaining time. Avoid immediate repeats whenever two or more tracks match.
3. Preview the queue before playback. Show the total duration, how many repeats are needed, and whether the last track will fade before it ends. If there are no matches, ask the listener to select a different mood.
4. Start the timer after playback begins. Pause or resume the timer and audio together. Use a deadline to calculate remaining time so a delayed browser callback does not add extra time to the session.
5. Fade out near the end, stop playback, and record the session. If a mobile browser suspends the page, check the deadline when the page becomes active again. Record interrupted sessions separately from completed ones.

**Example** · If four calm tracks run for 18 minutes total, a 25-minute session uses all four before repeating tracks to cover the remaining seven minutes. The preview identifies the repeats and shows where the final track will fade.

## How shared rooms work

1. The host picks a track or queue and creates a room. The app gives them an invite link and a join code. A guest can join with a display name.
2. A room API backed by SQLite locally and Cloudflare D1 when hosted records the room’s current track, queue, playback state, position, and the server time when that position was set. The server verifies host permissions before accepting playback changes.
3. Each device plays the same original file or opens the same Audius stream. Guests check the room state about every 800 milliseconds and calculate where the track should be using the server timestamp. A guest taps **Join audio** to start playback when the browser requires a gesture.
4. A guest who joins late or reconnects receives the latest room state. A device that falls behind adjusts its position. Test that it returns to within about one second of the host under normal connections.

The initial room supports host-controlled play, pause, seek, skip, and a guest list. Closing the room returns guests to their own player. Once shared playback works reliably, add a room-wide study timer and a generated focus mix as one flow.

[Browser autoplay guide](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay)

## How synced lyrics work

Add timed lyrics to two or three vocal tracks alongside the instrumental catalog. Use `.lrc` files with a start timestamp for each line. The player uses its audio position to highlight the current line and updates the highlight after a seek, including during room playback. A track without timed lyrics displays a short **Lyrics unavailable** message. Use original lyrics or lyrics we have permission to display.

## What we’ll need

| Requirement | Choice for the first release |
| --- | --- |
| **Frontend** | React, Vite, JavaScript, and responsive CSS. Node.js 22 LTS (22.13 or newer) and npm for development. |
| **Audio playback** | One browser audio element keeps playback going across screens. Use the Web Audio API to adjust volume and fade out at the end of a session. Test that path on iPhone Safari, with a simple stop at the deadline as the fallback if fading is unavailable. |
| **Music catalog** | Start with at least eight tracks, including two or three vocal tracks for lyrics and enough instrumentals for the three study moods. Each track needs a title, artist, duration, genre, mood tags, energy level, artwork, and an audio file. The current catalog has ten demo tracks, including two with spoken verses and timed lyrics. |
| **Audio, artwork, and lyric rights** | Use original material or content we have permission to distribute with the app. Keep a credits file with the creator, source, and license where applicable. |
| **Room service** | Use a same-origin HTTP room API with timestamped playback state, SQLite locally, and Cloudflare D1 when hosted. Rooms expire after six hours and are separate from the listener’s private browser library. |
| **Saved data** | Browser storage for playlists, favorites, preferences, listening history, and session summaries. Each browser has its own library. A database can come later with accounts and cross-device library sync. |
| **Testing and delivery** | A separate Git repository, a hosted demo, and a source ZIP. Test with desktop Chrome and iPhone Safari before submitting. |

SimpMusic documents its use of undocumented YouTube Music APIs. Our player uses original audio and tracks available through Audius’s public streaming API. Playback through that API requires no Audius account for the public tracks shown in the app.

[Browser audio reference](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement) · [Web Audio volume reference](https://developer.mozilla.org/en-US/docs/Web/API/GainNode) · [Browser storage reference](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage) · [Vite deployment guide](https://vite.dev/guide/static-deploy.html)

## Build order

| Milestone | Deliverable | Pass condition |
| --- | --- | --- |
| **1. Build the player** | App shell, catalog, search, and queue controls. | Play a catalog track, visit another screen, seek, and advance to the next track. |
| **2. Build the library and lyrics** | Saved favorites and playlists, recently played tracks, and timed lyrics for selected vocal tracks. | Reload and check that your changes survive. Seek through a vocal track and check that the highlight follows. |
| **3. Build Shared Rooms** | Host controls, guests, invites, and state recovery. | Join from an iPhone, seek from the host laptop, and verify that a reconnecting guest catches up. |
| **4. Build Study Mode** | Mix generation, queue preview, timer, pause and resume, fade-out, and session records. | Generate a mix for two different lengths. Verify that pausing freezes the timer, and that finishing records one completed session. |
| **5. Finish and verify** | Listening stats, responsive layout, project credits, and a hosted build. Add shared Study Mode once the room and solo timer tests pass. | Run the demo on desktop and iPhone. Verify an unavailable audio file produces a clear error and a way to continue. |

Listening totals should measure time the player was actually playing. Seeking ahead should leave the total unchanged. A refresh should preserve library data and return the player to an idle state.

## Final presentation

1. Open the hosted app, find a vocal track with timed lyrics, and save it in a playlist.
2. Create a room on the laptop and join from a phone. Seek to the chorus as host and show playback and lyric highlights catching up on the phone.
3. Open Study Mode and compare two generated mixes. Explain how mood, duration, and recent plays affect the order. If the shared timer has passed testing, start the mix in the room.
4. Run a short test session to show pause, resume, fade-out, and completion in the weekly view.
5. Reload the app to show that the playlist and session history are still available.

The submission package will contain the hosted demo link, source code, README, asset credits, and a short record of the tested flows. The development commands are listed above.
