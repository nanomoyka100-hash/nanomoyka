import crypto from 'node:crypto';
import { config } from './config.js';
import { one, q } from './db.js';
import { fail, LANGS } from './util.js';

const hmac = (key, data) => crypto.createHmac('sha256', key).update(data).digest();
const safeEqual = (a, b) => a.length === b.length && crypto.timingSafeEqual(a, b);

// Проверка подписи Telegram WebApp initData
export function verifyInitData(initData, token = config.botToken, maxAge = 86400) {
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return null;
  params.delete('hash');
  const check = [...params].map(([k, v]) => `${k}=${v}`).sort().join('\n');
  const expected = hmac(hmac('WebAppData', token), check);
  if (!safeEqual(expected, Buffer.from(hash, 'hex'))) return null;
  if (Date.now() / 1000 - Number(params.get('auth_date')) > maxAge) return null;
  try { return JSON.parse(params.get('user')); } catch { return null; }
}

// Короткий токен для потока событий (EventSource не умеет заголовки)
const streamKey = () => hmac('stream', config.botToken);
export function signStream(id) {
  const body = `${id}.${Math.floor(Date.now() / 1000) + 86400}`;
  return `${body}.${hmac(streamKey(), body).toString('hex')}`;
}
export function readStream(token) {
  const [id, exp, sig] = String(token).split('.');
  if (!sig || Number(exp) < Date.now() / 1000) return null;
  return safeEqual(hmac(streamKey(), `${id}.${exp}`), Buffer.from(sig, 'hex')) ? id : null;
}

export function decorate(row) {
  const isOwner = config.ownerIds.includes(String(row.id));
  const blocked = row.blocked && !isOwner;
  const isAdmin = !blocked && row.role === 'admin';
  const isWasher = !blocked && row.role === 'washer' && row.washer_status === 'approved';
  return { ...row, id: String(row.id), blocked, isOwner, isAdmin, isWasher, isStaff: isOwner || isAdmin || isWasher };
}

export async function loadUser(id) {
  const row = await one('SELECT * FROM users WHERE id=$1', [id]);
  return row ? decorate(row) : null;
}

export async function upsertTelegramUser(u) {
  const code = String(u.language_code || '').slice(0, 2);
  const lang = LANGS.includes(code) ? code : 'ru';
  const row = await one(
    `INSERT INTO users(id, username, first_name, lang) VALUES($1,$2,$3,$4)
     ON CONFLICT (id) DO UPDATE SET username=EXCLUDED.username, first_name=EXCLUDED.first_name RETURNING *`,
    [u.id, u.username || null, u.first_name || '', lang]);
  return decorate(row);
}

export async function authenticate(req) {
  let tgUser = null;
  const header = req.headers.authorization || '';
  if (header.startsWith('tma ')) tgUser = verifyInitData(header.slice(4));
  else if (config.devMode && req.headers['x-dev-user']) {
    const id = Number(req.headers['x-dev-user']);
    if (Number.isSafeInteger(id)) tgUser = { id, first_name: `Dev ${id}`, language_code: 'ru' };
  }
  if (!tgUser?.id) fail('unauthorized', 401);
  return upsertTelegramUser(tgUser);
}

export const touchBot = (id, ok) => q('UPDATE users SET bot_ok=$2 WHERE id=$1', [id, ok]);
