import { mkdirSync, readFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import { DatabaseSync } from 'node:sqlite';
import { roomsApi } from './rooms.js';
import { youtubeSearch } from './youtube.js';

export function openDatabase(filename = process.env.SURROUND_DB) {
  if (!filename) {
    mkdirSync('.surround-local', { recursive: true });
    filename = '.surround-local/rooms.sqlite';
  }
  const database = new DatabaseSync(filename);
  database.exec('PRAGMA foreign_keys = ON');
  if (!database.prepare("SELECT 1 FROM sqlite_master WHERE name = 'rooms'").get()) {
    database.exec(readFileSync(new URL('../drizzle/0000_rooms.sql', import.meta.url), 'utf8'));
  }
  return {
    close: () => database.close(),
    prepare(sql) {
      const statement = database.prepare(sql);
      return {
        bind(...args) {
          return {
            first: () => statement.get(...args),
            all: () => ({ results: statement.all(...args) }),
            run: () => statement.run(...args),
          };
        },
      };
    },
  };
}

export function roomMiddleware(database) {
  return async (req, res, next) => {
    if (!req.url?.startsWith('/api/')) return next();
    try {
      const headers = new Headers(req.headersDistinct);
      for (const [name, value] of Object.entries(req.headers)) {
        if (!Array.isArray(value) && value !== undefined) headers.set(name, value);
      }
      const protocol = req.headers['x-forwarded-proto']?.split(',')[0] || 'http';
      const request = new Request(new URL(req.url, `${protocol}://${req.headers.host}`), {
        method: req.method,
        headers,
        ...(['GET', 'HEAD'].includes(req.method) ? {} : { body: Readable.toWeb(req), duplex: 'half' }),
      });
      const response = new URL(request.url).pathname === '/api/youtube/search'
        ? await youtubeSearch(request, process.env.YOUTUBE_API_KEY)
        : await roomsApi(request, database);
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (error) {
      console.error(error);
      res.writeHead(500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'The room service is unavailable. Try again.' }));
    }
  };
}
