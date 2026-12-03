import crypto from 'node:crypto';
import { config } from '../config.js';
import { q, one, getSettings, getFlag, audit } from '../db.js';
import { route } from '../router.js';
import { signStream } from '../auth.js';
import { notifyOwners, send } from '../notify.js';
import { emit } from '../realtime.js';
import { washStats } from '../ratings.js';
import { fail, text, LANGS } from '../util.js';

export function phone(v) {
  let d = String(v ?? '').replace(/\D/g, '');
  if (d.length === 9) d = `998${d}`;
  if (d.length < 10 || d.length > 15 || (d.startsWith('998') && d.length !== 12)) fail('bad_phone');
  return `+${d}`;
}
const name = (v) => { const n = text(v, 60); if (n.length < 2) fail('bad_name'); return n; };

export async function meView(user) {
  const s = await getSettings();
  const approver = user.isAdmin && s.adminCanApprove;
  return {
    user: {
      id: user.id, name: user.name, firstName: user.first_name, username: user.username, phone: user.phone, phoneVerified: user.phone_verified,
      lang: user.lang, theme: user.theme, role: user.role, washerStatus: user.washer_status, onShift: user.on_shift,
      about: user.about, blocked: user.blocked, isOwner: user.isOwner, isAdmin: user.isAdmin, isWasher: user.isWasher,
      canApprove: user.isOwner || approver, botOk: user.bot_ok,
    },
    settings: { washName: s.washName, address: s.address, phone: s.phone, hours: s.hours, isOpen: s.isOpen, remindMinutes: s.remindMinutes },
    washRating: await washStats(),
    tz: config.tz,
    photoVersion: (await getFlag('photo_version')) || 1,
    streamToken: signStream(user.id),
  };
}
const reload = async (user) => {
  const { loadUser } = await import('../auth.js');
  return meView(await loadUser(user.id));
};

route('GET', '/api/me', 'any', ({ user }) => meView(user));

route('PATCH', '/api/profile', 'active', async ({ user, body }) => {
  const next = {
    name: body.name !== undefined ? name(body.name) : user.name,
    phone: body.phone !== undefined ? phone(body.phone) : user.phone,
    lang: LANGS.includes(body.lang) ? body.lang : user.lang,
    theme: ['auto', 'light', 'dark'].includes(body.theme) ? body.theme : user.theme,
  };
  await q(`UPDATE users SET name=$2, phone=$3, lang=$4, theme=$5,
    phone_verified = phone_verified AND phone IS NOT DISTINCT FROM $3::text, updated_at=now() WHERE id=$1`,
    [user.id, next.name, next.phone, next.lang, next.theme]);
  return reload(user);
});

const canRegister = (u) => !u.role || u.washer_status === 'rejected';

route('POST', '/api/register/client', 'active', async ({ user, body }) => {
  if (!canRegister(user)) fail('already_registered');
  const n = name(body.name), p = phone(body.phone);
  const { insertCar } = await import('./client.js');
  await insertCar(user, body.car || {}); // сначала машина: при ошибке роль не меняется
  await q(`UPDATE users SET name=$2, phone=$3, role='client', washer_status=NULL,
    phone_verified = phone_verified AND phone IS NOT DISTINCT FROM $3::text, updated_at=now() WHERE id=$1`, [user.id, n, p]);
  return reload(user);
});

route('POST', '/api/register/washer', 'active', async ({ user, body }) => {
  if (!canRegister(user)) fail('already_registered');
  const n = name(body.name), p = phone(body.phone);
  await q(`UPDATE users SET name=$2, phone=$3, about=$4, role='washer', washer_status='pending',
    phone_verified = phone_verified AND phone IS NOT DISTINCT FROM $3::text, updated_at=now() WHERE id=$1`,
    [user.id, n, p, text(body.about, 200) || null]);
  await audit(user.id, 'washer.apply', n);
  emit({ type: 'users' }, { staff: true });
  const vars = { name: n, phone: p };
  notifyOwners('washerRequest', vars).catch(() => {});
  if ((await getSettings()).adminCanApprove) {
    for (const a of await q(`SELECT id FROM users WHERE role='admin' AND NOT blocked`)) send(a.id, 'washerRequest', vars);
  }
  return reload(user);
});

route('GET', '/api/catalog', 'active', async () => {
  const services = await q('SELECT id, icon, name, descr, prices, duration FROM services WHERE active ORDER BY sort, id');
  const brands = await q('SELECT name, models FROM brands ORDER BY sort, name');
  return { services, brands };
});

const MAGIC = { 'image/jpeg': [0xff, 0xd8, 0xff], 'image/png': [0x89, 0x50, 0x4e, 0x47], 'image/webp': [0x52, 0x49, 0x46, 0x46] };

export function parseImage(dataUrl) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m) fail('bad_photo');
  const data = Buffer.from(m[2], 'base64');
  if (data.length > 900 * 1024 || !MAGIC[m[1]].every((b, i) => data[i] === b)) fail('bad_photo');
  return { mime: m[1], data };
}

route('POST', '/api/photos', 'active', async ({ user, body }) => {
  const { mime, data } = parseImage(body.dataUrl);
  const recent = await one(`SELECT count(*)::int AS n FROM photos WHERE user_id=$1 AND created_at > now() - interval '1 day'`, [user.id]);
  if (recent.n >= 30) fail('too_many', 429);
  const id = crypto.randomBytes(16).toString('hex');
  await q('INSERT INTO photos(id, user_id, mime, data) VALUES($1,$2,$3,$4)', [id, user.id, mime, data]);
  return { id };
});
