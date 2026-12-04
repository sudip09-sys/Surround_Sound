# GitHub Pages and live hosting

The full web application is hosted on Cloudflare Workers at https://surround-sound.surround-sound.workers.dev. This is distinct from the GitHub source repository. (An earlier copy at https://night-warranty-sudip.sudipshah402.chatgpt.site still runs, without full YouTube search.)

## Redeploying the web app (Cloudflare)

From `web/`, after `npx wrangler login`:

1. `npm ci && npm test && npm run build`
2. `npx wrangler deploy` — uses `web/wrangler.jsonc` (Worker `dist/server/index.js`, assets `dist/client`, D1 database `surround-sound-rooms` bound as `DB`).
3. First time only: `npx wrangler d1 migrations apply surround-sound-rooms --remote` creates the room tables, and `npx wrangler secret put YOUTUBE_API_KEY` stores the YouTube key as a server secret.

The key lives only in Cloudflare's secret store. It is never in the repository or the frontend build.

The `docs/` folder is a static project showcase. To publish it with GitHub Pages, open repository **Settings → Pages**, set Source to **Deploy from a branch**, select `main` and `/docs`, then Save. GitHub will provide the resulting public site URL. The landing page launches the full hosted player. GitHub Pages alone cannot provide the room API or a D1 database.

Run the full web edition locally with the setup in the root README. Keep environment variables such as `YOUTUBE_API_KEY` on the server. Do not commit credentials.
