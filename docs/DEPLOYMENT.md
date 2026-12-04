# Deployment

The application runs on Cloudflare Workers at https://surround-sound.surround-sound.workers.dev. One Worker serves the built site and the `/api` routes; data lives in a Cloudflare D1 (SQLite) database.

## Deploying the app

From `web/`, after `npx wrangler login`:

1. `npm ci && npm test && npm run build`
2. `npx wrangler deploy`. This uses `web/wrangler.jsonc`: Worker `dist/server/index.js`, static assets `dist/client`, and the D1 database `surround-sound-rooms` bound as `DB`.

First-time setup, or after adding a file to `web/migrations/`:

- `npx wrangler d1 migrations apply surround-sound-rooms --remote` creates or updates the tables.
- `npx wrangler secret put YOUTUBE_API_KEY` stores the YouTube Data API key as a server secret (optional; without it, search falls back to featured videos).

The key lives only in Cloudflare's secret store. It is never in the repository or in the frontend build.

## Continuous integration

`.github/workflows/ci.yml` installs dependencies, runs the tests and builds the app on every push and pull request.

## Project showcase (GitHub Pages)

`docs/` is a static overview page. To publish it, open the repository's **Settings → Pages**, choose **Deploy from a branch**, select `main` and `/docs`, and save. GitHub Pages serves only that page; the app itself, with its API and database, runs on Cloudflare.
