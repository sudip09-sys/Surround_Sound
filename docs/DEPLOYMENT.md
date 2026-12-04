# GitHub Pages and live hosting

The full web application is already hosted at https://night-warranty-sudip.sudipshah402.chatgpt.site. This is distinct from the GitHub source repository.

The `docs/` folder is a static project showcase. To publish it with GitHub Pages, open repository **Settings → Pages**, set Source to **Deploy from a branch**, select `main` and `/docs`, then Save. GitHub will provide the resulting public site URL. The landing page launches the full hosted player. GitHub Pages alone cannot provide the room API or a D1 database.

Run the full web edition locally with the setup in the root README. Keep environment variables such as `YOUTUBE_API_KEY` on the server. Do not commit credentials.
