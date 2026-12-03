import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config, assertConfig } from './config.js';
import { initDb, one, closeDb } from './db.js';
import { authenticate, loadUser, readStream } from './auth.js';
import { match, check } from './router.js';
import { openStream, closeStreams } from './realtime.js';
import { handleUpdate, startBot, stopBot, webhookSecret } from './bot.js';
import { processReminders } from './notify.js';
import { maybeCleanup } from './cleanup.js';
import { HttpError } from './util.js';
import './routes/common.js';
import './routes/client.js';
import './routes/washer.js';
import './routes/admin.js';
import './routes/owner.js';
import './routes/photos.js';
import './routes/reviews.js';
import { getPhoto, isCatalogModel, prefetch } from './carphotos.js';

const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml' };
let ready = false;

const json = (res, status, data) => {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(data));
};

async function readJson(req, limit = 1_400_000) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new HttpError(413, 'too_large');
    chunks.push(chunk);
  }
  if (!size) return {};
  try {
    const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    return data && typeof data === 'object' ? data : {};
  } catch { throw new HttpError(400, 'bad_json'); }
}

const hits = new Map();
setInterval(() => hits.clear(), 10000).unref();
function limit(id, max = 150) {
  const n = (hits.get(id) || 0) + 1;
  hits.set(id, n);
  if (n > max) throw new HttpError(429, 'too_many');
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('referrer-policy', 'no-referrer');

  if (p === '/health') return json(res, ready ? 200 : 503, { ok: ready });
  if (!ready) return json(res, 503, { error: 'starting' });

  if (p === '/telegram/webhook' && req.method === 'POST') {
    if (req.headers['x-telegram-bot-api-secret-token'] !== webhookSecret()) return json(res, 403, { error: 'forbidden' });
    const update = await readJson(req);
    json(res, 200, { ok: true });
    return handleUpdate(update).catch((e) => console.warn('update:', e.message));
  }
  if (p === '/api/stream') {
    const id = readStream(url.searchParams.get('t'));
    const user = id && await loadUser(id);
    if (!user || user.blocked) return json(res, 401, { error: 'unauthorized' });
    return openStream(res, user);
  }
  if (p.startsWith('/api/')) {
    const found = match(req.method, p);
    if (!found) return json(res, 404, { error: 'not_found' });
    const user = await authenticate(req);
    limit(user.id);
    check(found.guard, user);
    const body = req.method === 'GET' ? {} : await readJson(req);
    return json(res, 200, await found.handler({ user, body, params: found.params, query: url.searchParams }));
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: 'method' });

  const photo = /^\/photo\/([a-f0-9]{32})$/.exec(p);
  if (photo) {
    const row = await one('SELECT mime, data FROM photos WHERE id=$1', [photo[1]]);
    if (!row) return json(res, 404, { error: 'not_found' });
    res.writeHead(200, { 'content-type': row.mime, 'cache-control': 'private, max-age=31536000, immutable' });
    return res.end(row.data);
  }
  if (p === '/car-photo') {
    const brand = url.searchParams.get('b') || '', model = url.searchParams.get('m') || '';
    limit(`photo:${req.headers['x-forwarded-for']?.split(',')[0] || req.socket.remoteAddress}`, 300);
    const found = (await isCatalogModel(brand, model)) && await getPhoto(brand, model);
    if (!found) return json(res, 404, { error: 'no_photo' });
    res.writeHead(200, { 'content-type': found.mime, 'cache-control': 'public, max-age=604800' });
    return res.end(found.data);
  }
  const file = path.join(PUBLIC, path.normalize(p === '/' ? '/index.html' : p));
  const type = TYPES[path.extname(file)];
  if (!file.startsWith(PUBLIC + path.sep) || !type) return json(res, 404, { error: 'not_found' });
  try {
    const data = await fs.readFile(file);
    res.writeHead(200, { 'content-type': type, 'cache-control': 'no-cache' });
    res.end(data);
  } catch { json(res, 404, { error: 'not_found' }); }
}

const server = http.createServer((req, res) => {
  handle(req, res).catch((e) => {
    if (!(e instanceof HttpError)) console.error(req.method, req.url?.split('?')[0], e);
    if (res.headersSent) return res.end();
    json(res, e.status || 500, { error: e.code && e instanceof HttpError ? e.code : 'server' });
  });
});

async function main() {
  assertConfig();
  server.listen(config.port, '0.0.0.0', () => console.log(`HTTP на порту ${config.port}`));
  await initDb();
  ready = true;
  console.log('База готова');
  const connect = () => startBot().catch((e) => {
    console.error('Бот не запустился:', e.message, '— повтор через 15 с');
    setTimeout(connect, 15000);
  });
  connect();
  if (config.photoPrefetch) prefetch().catch((e) => console.warn('фото:', e.message));
  const tick = () => {
    processReminders().catch((e) => console.error('reminders:', e.message));
    maybeCleanup().catch((e) => console.error('cleanup:', e.message));
  };
  tick();
  setInterval(tick, config.tickMs);
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    stopBot();
    closeStreams();
    server.close();
    Promise.resolve(closeDb()).finally(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  });
}
main().catch((e) => { console.error(e); process.exit(1); });
