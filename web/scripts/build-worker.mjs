import { mkdir, readFile, writeFile } from 'node:fs/promises';

const catalog = await readFile('src/catalog.js', 'utf8');
const rooms = await readFile('server/rooms.js', 'utf8');
const youtube = await readFile('src/youtube.js', 'utf8');
const search = await readFile('server/youtube.js', 'utf8');
const worker = await readFile('server/worker.js', 'utf8');
await mkdir('dist/server', { recursive: true });
await writeFile('dist/server/index.js', [
  catalog.replaceAll(/^export /gm, ''),
  rooms.replace(/^import .*\n/, '').replace(/^export /gm, ''),
  youtube.replaceAll(/^export /gm, ''),
  search.replace(/^import .*\n/, '').replace(/^export /gm, ''),
  worker.replaceAll(/^import .*\n/gm, ''),
].join('\n'));
