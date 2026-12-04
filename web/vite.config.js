import { defineConfig } from 'vite';

async function attachRooms(server) {
  const { openDatabase, roomMiddleware } = await import('./server/local.mjs');
  const db = openDatabase();
  server.middlewares.use(roomMiddleware(db));
  server.httpServer?.once('close', () => db.close());
}

export default defineConfig({
  esbuild: { jsx: 'automatic' },
  build: { outDir: 'dist/client' },
  plugins: [{ name: 'room-api', configureServer: attachRooms, configurePreviewServer: attachRooms }],
});
