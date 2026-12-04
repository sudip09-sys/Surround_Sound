import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import { DatabaseSync } from 'node:sqlite';
import { handleApi } from './api.js';

const migrations = new URL('../migrations/', import.meta.url);

/** Apply each migrations/*.sql file once, in order (the same files `wrangler d1 migrations apply` uses). */
function migrate(database) {
  database.exec('CREATE TABLE IF NOT EXISTS local_migrations (name TEXT PRIMARY KEY)');
  // Databases made before migrations were tracked already have the first one.
  if (database.prepare("SELECT 1 FROM sqlite_master WHERE name = 'rooms'").get()) {
    database.prepare('INSERT OR IGNORE INTO local_migrations VALUES (?)').run('0000_rooms.sql');
  }
  for (const name of readdirSync(migrations).filter(file => file.endsWith('.sql')).sort()) {
    if (database.prepare('SELECT 1 FROM local_migrations WHERE name = ?').get(name)) continue;
    database.exec(readFileSync(new URL(name, migrations), 'utf8'));
    database.prepare('INSERT INTO local_migrations VALUES (?)').run(name);
  }
}

/** A SQLite database with the small part of Cloudflare D1's API the app uses. */
export function openDatabase(filename = process.env.SURROUND_DB) {
  if (!filename) {
    mkdirSync('.surround-local', { recursive: true });
    filename = '.surround-local/rooms.sqlite';
  }
  const database = new DatabaseSync(filename);
  database.exec('PRAGMA foreign_keys = ON');
  migrate(database);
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

/** Express/Connect-style middleware that serves /api/ during `vite dev` and `vite preview`. */
export function roomMiddleware(database) {
  return async (req, res, next) => {
    if (!req.url?.startsWith('/api/')) return next();
    const headers = new Headers();
    for (const [name, value] of Object.entries(req.headers)) {
      if (!Array.isArray(value) && value !== undefined) headers.set(name, value);
    }
    const protocol = req.headers['x-forwarded-proto']?.split(',')[0] || 'http';
    const request = new Request(new URL(req.url, `${protocol}://${req.headers.host}`), {
      method: req.method,
      headers,
      ...(['GET', 'HEAD'].includes(req.method) ? {} : { body: Readable.toWeb(req), duplex: 'half' }),
    });
    const response = await handleApi(request, database, { YOUTUBE_API_KEY: process.env.YOUTUBE_API_KEY });
    // Node merges repeated headers; keep Set-Cookie as its own header.
    const out = Object.fromEntries(response.headers);
    const cookies = response.headers.getSetCookie?.() ?? [];
    if (cookies.length) out['set-cookie'] = cookies;
    res.writeHead(response.status, out);
    res.end(Buffer.from(await response.arrayBuffer()));
  };
}
