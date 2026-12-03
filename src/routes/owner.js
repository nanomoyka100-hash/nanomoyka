import { config } from '../config.js';
import { q, one, audit, getSettings, setFlag, getFlag } from '../db.js';
import { route } from '../router.js';
import { CATEGORIES } from '../catalog.js';
import { ownerSet, getOrder, ACTIVE } from '../orders.js';
import { clearReminder, appButton } from '../notify.js';
import { runCleanup } from '../cleanup.js';
import { tg } from '../telegram.js';
import { emit, dropUser } from '../realtime.js';
import { fail, text, int, esc, LANGS } from '../util.js';

const uid = (v) => int(v, 1, Number.MAX_SAFE_INTEGER);
const sid = (v) => int(v, 1, 2147483647);
const catalogChanged = () => emit({ type: 'catalog' }, { all: true });

route('GET', '/api/owner/users', 'owner', async ({ query }) => {
  const where = [], params = [];
  const role = query.get('role');
  if (['client', 'washer', 'admin'].includes(role)) { params.push(role); where.push(`role=$${params.length}`); }
  if (role === 'blocked') where.push('blocked');
  const s = text(query.get('q'), 40);
  if (s) {
    params.push(`%${s.replace(/[%_\\]/g, '\\$&')}%`);
    const n = `$${params.length}`;
    where.push(`(name ILIKE ${n} OR first_name ILIKE ${n} OR username ILIKE ${n} OR phone ILIKE ${n} OR id::text ILIKE ${n}
      OR EXISTS (SELECT 1 FROM cars c WHERE c.user_id=users.id AND c.plate ILIKE ${n}))`);
  }
  const rows = await q(
    `SELECT id::text, name, first_name AS "firstName", username, phone, role, washer_status AS "washerStatus", blocked,
       (SELECT count(*)::int FROM orders o WHERE o.client_id=users.id) AS orders,
       (SELECT string_agg(brand || ' ' || model || ' · ' || plate, ', ') FROM cars c WHERE c.user_id=users.id AND NOT deleted) AS cars
     FROM users ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY created_at DESC LIMIT 150`, params);
  return rows.map((r) => ({ ...r, isOwner: config.ownerIds.includes(r.id) }));
});

const releaseOrders = async (id) => {
  const rows = await q(`UPDATE orders SET status='new', washer_id=NULL, stage=NULL, accepted_at=NULL, started_at=NULL
    WHERE washer_id=$1 AND status IN ('accepted','washing') RETURNING id`, [id]);
  if (rows.length) emit({ type: 'orders' }, { all: true });
};

route('PATCH', '/api/owner/users/:id', 'owner', async ({ user, params, body }) => {
  const id = uid(params[0]);
  if (config.ownerIds.includes(String(id))) fail('forbidden', 403);
  const t = (await one('SELECT * FROM users WHERE id=$1', [id])) || fail('not_found', 404);
  let { role, washer_status: ws, blocked } = t;
  if (body.role !== undefined) {
    if (![null, 'client', 'washer', 'admin'].includes(body.role)) fail('bad_input');
    role = body.role;
    ws = role === 'washer' ? 'approved' : null;
  }
  if (body.blocked !== undefined) blocked = Boolean(body.blocked);
  await q('UPDATE users SET role=$2, washer_status=$3, blocked=$4, updated_at=now() WHERE id=$1', [id, role, ws, blocked]);
  if (blocked || role !== 'washer') await releaseOrders(id);
  await audit(user.id, 'user.update', `${id}: role=${role} blocked=${blocked}`);
  emit({ type: 'me' }, { users: [id] });
  dropUser(id); // переподключение с новыми правами
  return { ok: true };
});

route('DELETE', '/api/owner/users/:id', 'owner', async ({ user, params }) => {
  const id = uid(params[0]);
  if (config.ownerIds.includes(String(id))) fail('forbidden', 403);
  if (await one(`SELECT 1 AS x FROM orders WHERE client_id=$1 AND status IN ('new','accepted','washing','ready')`, [id])) fail('has_active');
  await releaseOrders(id);
  await q('DELETE FROM photos WHERE user_id=$1', [id]);
  await q('DELETE FROM reviews WHERE client_id=$1', [id]);
  await q('DELETE FROM users WHERE id=$1', [id]);
  await audit(user.id, 'user.delete', id);
  dropUser(id);
  return { ok: true };
});

route('POST', '/api/owner/orders/:id', 'owner', async ({ user, params, body }) => {
  await ownerSet(user, params[0], body);
  return { ok: true };
});
route('DELETE', '/api/owner/orders/:id', 'owner', async ({ user, params }) => {
  const o = await getOrder(params[0]);
  if (ACTIVE.includes(o.status)) await clearReminder(o);
  await q('DELETE FROM orders WHERE id=$1', [o.id]);
  await q('DELETE FROM reviews WHERE order_id=$1', [o.id]);
  await audit(user.id, 'order.delete', `#${o.id}`);
  emit({ type: 'orders' }, { users: [o.client_id, o.washer_id], staff: true });
  return { ok: true };
});

// Услуги и цены
function serviceInput(b) {
  const pick = (src, max) => Object.fromEntries(LANGS.map((l) => [l, text(src?.[l], max)]).filter(([, v]) => v));
  const name = pick(b.name, 60);
  if (!name.ru) fail('bad_name');
  const prices = Object.fromEntries(CATEGORIES.map((c) => [c, int(b.prices?.[c], 0, 100000000, 'bad_price')]));
  return [JSON.stringify(name), JSON.stringify(pick(b.descr, 150)), JSON.stringify(prices),
    int(b.duration, 1, 1440), text(b.icon, 4) || '💧', b.active !== false, int(b.sort ?? 100, 0, 10000)];
}
route('GET', '/api/owner/services', 'owner', () => q('SELECT * FROM services ORDER BY sort, id'));
route('POST', '/api/owner/services', 'owner', async ({ user, body }) => {
  const row = await one('INSERT INTO services(name, descr, prices, duration, icon, active, sort) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id', serviceInput(body));
  await audit(user.id, 'service.add', body.name?.ru);
  catalogChanged();
  return row;
});
route('PUT', '/api/owner/services/:id', 'owner', async ({ user, params, body }) => {
  const row = await one('UPDATE services SET name=$2, descr=$3, prices=$4, duration=$5, icon=$6, active=$7, sort=$8 WHERE id=$1 RETURNING id',
    [sid(params[0]), ...serviceInput(body)]);
  if (!row) fail('not_found', 404);
  await audit(user.id, 'service.update', body.name?.ru);
  catalogChanged();
  return row;
});
route('DELETE', '/api/owner/services/:id', 'owner', async ({ user, params }) => {
  await q('DELETE FROM services WHERE id=$1', [sid(params[0])]);
  await audit(user.id, 'service.delete', params[0]);
  catalogChanged();
  return { ok: true };
});

// Марки и модели
function brandInput(b) {
  const name = text(b.name, 40);
  if (!name) fail('bad_brand');
  const models = (Array.isArray(b.models) ? b.models : []).slice(0, 80)
    .map((m) => [text(m?.[0], 40), m?.[1]]).filter(([n, c]) => n && CATEGORIES.includes(c));
  return [name, JSON.stringify(models)];
}
const dup = (e) => { if (e.code === '23505') fail('exists'); throw e; };
route('GET', '/api/owner/brands', 'owner', () => q('SELECT id, name, models FROM brands ORDER BY sort, name'));
route('POST', '/api/owner/brands', 'owner', async ({ user, body }) => {
  const row = await one('INSERT INTO brands(name, models) VALUES($1,$2) RETURNING id', brandInput(body)).catch(dup);
  await audit(user.id, 'brand.add', body.name);
  catalogChanged();
  return row;
});
route('PUT', '/api/owner/brands/:id', 'owner', async ({ user, params, body }) => {
  const row = await one('UPDATE brands SET name=$2, models=$3 WHERE id=$1 RETURNING id', [sid(params[0]), ...brandInput(body)]).catch(dup);
  if (!row) fail('not_found', 404);
  await audit(user.id, 'brand.update', body.name);
  catalogChanged();
  return row;
});
route('DELETE', '/api/owner/brands/:id', 'owner', async ({ user, params }) => {
  await q('DELETE FROM brands WHERE id=$1', [sid(params[0])]);
  await audit(user.id, 'brand.delete', params[0]);
  catalogChanged();
  return { ok: true };
});

route('GET', '/api/owner/settings', 'owner', async () => ({
  settings: await getSettings(), lastCleanup: await getFlag('last_cleanup'), lastResult: await getFlag('last_cleanup_result'),
}));
route('PUT', '/api/owner/settings', 'owner', async ({ user, body }) => {
  const next = {
    washName: text(body.washName, 40) || fail('bad_name'),
    address: text(body.address, 120), phone: text(body.phone, 30), hours: text(body.hours, 40),
    isOpen: Boolean(body.isOpen), adminCanApprove: Boolean(body.adminCanApprove),
    shareContacts: Boolean(body.shareContacts ?? true),
    remindMinutes: int(body.remindMinutes, 1, 120), retentionDays: int(body.retentionDays, 7, 365),
  };
  await setFlag('app', next);
  await audit(user.id, 'settings.update');
  emit({ type: 'me' }, { all: true });
  return next;
});

route('POST', '/api/owner/cleanup', 'owner', async ({ user }) => {
  const result = await runCleanup();
  await audit(user.id, 'cleanup', JSON.stringify(result));
  return result;
});

let sending = false;
route('POST', '/api/owner/broadcast', 'owner', async ({ user, body }) => {
  const message = String(body.text || '').split('\n').map((l) => text(l, 500)).join('\n').trim().slice(0, 2000);
  if (message.length < 2) fail('bad_input');
  if (sending) fail('busy', 409);
  const filter = { clients: `role='client'`, washers: `role='washer' AND washer_status='approved'`, all: 'true' }[body.audience] || fail('bad_input');
  const list = await q(`SELECT id, lang FROM users WHERE NOT blocked AND bot_ok AND ${filter}`);
  await audit(user.id, 'broadcast', `${body.audience}: ${list.length}`);
  sending = true;
  (async () => {
    for (const u of list) {
      const button = appButton(u.lang);
      await tg('sendMessage', { chat_id: String(u.id), text: esc(message), parse_mode: 'HTML', reply_markup: button ? { inline_keyboard: [button] } : undefined })
        .catch((e) => console.warn('broadcast:', e.message));
      await new Promise((r) => setTimeout(r, 50));
    }
  })().finally(() => { sending = false; });
  return { count: list.length };
});

route('GET', '/api/owner/audit', 'owner', () => q(
  `SELECT a.id, a.action, a.details, a.created_at AS at, COALESCE(u.name, u.first_name, a.actor::text) AS actor
   FROM audit a LEFT JOIN users u ON u.id=a.actor ORDER BY a.id DESC LIMIT 100`));
