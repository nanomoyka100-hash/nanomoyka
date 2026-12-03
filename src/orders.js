import { config } from './config.js';
import { q, one, getSettings, audit } from './db.js';
import { emitOrder } from './realtime.js';
import { send, sendReady, notifyWashers, clearReminder, carLabel } from './notify.js';
import { washerStats, stars } from './ratings.js';
import { fail, text, int } from './util.js';

export const STAGES = ['rinse', 'foam', 'wash', 'interior', 'dry'];
export const ACTIVE = ['new', 'accepted', 'washing', 'ready'];
const background = (p) => p.catch((e) => console.warn('background:', e.message));

const SELECT = `SELECT o.*, c.name AS client_name, c.phone AS client_phone, c.username AS client_username, c.bot_ok AS client_bot_ok,
  COALESCE(w.name, w.first_name) AS washer_name, w.phone AS washer_phone, w.username AS washer_username,
  w.role AS washer_role, w.washer_status AS washer_state, w.blocked AS washer_blocked,
  rv.avg AS washer_avg, rv.count AS washer_count,
  (SELECT (value->>'shareContacts')::boolean FROM settings WHERE key='app') AS share,
  CASE WHEN o.status='new' THEN (SELECT count(*)::int FROM orders x WHERE x.status='new'
    AND COALESCE(x.scheduled_at, x.created_at) <= COALESCE(o.scheduled_at, o.created_at)) END AS queue_pos
  FROM orders o LEFT JOIN users c ON c.id=o.client_id LEFT JOIN users w ON w.id=o.washer_id
  LEFT JOIN LATERAL (SELECT round(avg(washer_rating),1)::float AS avg, count(washer_rating)::int AS count
    FROM reviews WHERE washer_id=o.washer_id) rv ON true`;

const CONTACT_AFTER_DONE = 86400000;
// Кого клиенту можно показать: действующего мойщика или главного админа, взявшего заказ
const reachable = (id, role, state, blocked) => config.ownerIds.includes(String(id)) || (role === 'washer' && state === 'approved' && !blocked);

// Телефон и Telegram мойщика видит только клиент этого заказа: пока заказ в работе и сутки после.
function washerView(o, mine) {
  if (!o.washer_id) return null;
  const base = { id: String(o.washer_id), name: o.washer_name, rating: o.washer_avg, count: o.washer_count || 0 };
  const open = ['accepted', 'washing', 'ready'].includes(o.status)
    || (o.status === 'done' && Date.now() - new Date(o.closed_at).getTime() < CONTACT_AFTER_DONE);
  if (!mine || !open || o.share === false || !reachable(o.washer_id, o.washer_role, o.washer_state, o.washer_blocked)) return base;
  return { ...base, phone: o.washer_phone || null, username: o.washer_username || null };
}

export function view(o, viewer) {
  const staff = viewer.isStaff;
  const mine = String(o.client_id) === viewer.id;
  return {
    id: o.id, status: o.status, stage: o.stage, car: o.car, items: o.items, total: o.total, duration: o.duration,
    comment: o.comment, scheduledAt: o.scheduled_at, createdAt: o.created_at, acceptedAt: o.accepted_at,
    startedAt: o.started_at, readyAt: o.ready_at, ackAt: o.ack_at, closedAt: o.closed_at,
    cancelReason: o.cancel_reason, remindCount: o.remind_count, payMethod: o.pay_method,
    rating: o.rating, washRating: o.wash_rating, review: o.review, queuePos: o.queue_pos,
    washerId: o.washer_id ? String(o.washer_id) : null, washerName: o.washer_name, washer: washerView(o, mine), mine,
    client: staff ? { id: String(o.client_id), name: o.client_name, phone: o.client_phone, username: o.client_username, botOk: o.client_bot_ok } : undefined,
  };
}

export async function listOrders(viewer, where = 'true', params = [], tail = 'ORDER BY o.id DESC LIMIT 100') {
  return (await q(`${SELECT} WHERE ${where} ${tail}`, params)).map((o) => view(o, viewer));
}
export async function getOrder(id) {
  return (await one(`${SELECT} WHERE o.id=$1`, [int(id, 1, 2147483647, 'not_found')])) || fail('not_found', 404);
}

export async function createOrder(user, body) {
  const settings = await getSettings();
  if (!settings.isOpen) fail('closed');
  const car = await one('SELECT * FROM cars WHERE id=$1 AND user_id=$2 AND NOT deleted',
    [int(body.carId, 1, 2147483647), user.id]) || fail('car_not_found');
  const ids = [...new Set(Array.isArray(body.serviceIds) ? body.serviceIds : [])].slice(0, 20).map((i) => int(i, 1, 2147483647));
  if (!ids.length) fail('choose_service');
  const services = await q(`SELECT * FROM services WHERE active AND id IN (${ids.map((_, i) => `$${i + 1}`).join(',')}) ORDER BY sort, id`, ids);
  if (services.length !== ids.length) fail('service_unavailable');
  if (await one(`SELECT 1 AS x FROM orders WHERE status IN ('new','accepted','washing','ready') AND client_id=$1 AND car->>'plate'=$2`, [user.id, car.plate])) fail('car_busy');

  let scheduledAt = null;
  if (body.scheduledAt) {
    const d = new Date(body.scheduledAt);
    const diff = d.getTime() - Date.now();
    if (Number.isNaN(diff) || diff < -60000 || diff > 14 * 86400000) fail('bad_time');
    scheduledAt = d;
  }
  // Цены берутся только из базы — клиент не может их подменить.
  const items = services.map((s) => ({ id: s.id, icon: s.icon, name: s.name, price: Number(s.prices[car.category] || 0), duration: s.duration }));
  const snapshot = { id: car.id, brand: car.brand, model: car.model, category: car.category, color: car.color, plate: car.plate, photoId: car.photo_id };
  const row = await one(
    `INSERT INTO orders(client_id, car, items, total, duration, comment, scheduled_at) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [user.id, JSON.stringify(snapshot), JSON.stringify(items), items.reduce((a, i) => a + i.price, 0),
      items.reduce((a, i) => a + i.duration, 0), text(body.comment, 300) || null, scheduledAt]);
  emitOrder(row);
  background(notifyWashers(row));
  return getOrder(row.id);
}

// Атомарная смена статуса: условие WHERE не даёт двум людям сделать одно и то же.
async function move(sql, params) {
  const row = await one(`${sql} RETURNING *`, params);
  if (!row) fail('state_changed', 409);
  emitOrder(row);
  return row;
}
const mineClause = (user, n) => (user.isOwner ? `$${n}::bigint IS NOT NULL` : `washer_id=$${n}`);

// Сообщение клиенту «заказ принят»: имя, рейтинг и, если разрешено, контакты мойщика
async function notifyAccepted(order, user) {
  const { shareContacts } = await getSettings();
  const stats = await washerStats(user.id);
  const vars = { id: order.id, washer: user.name || user.first_name, rating: stats.count ? ` ${stars(stats)}` : '' };
  const share = shareContacts && (user.phone || user.username);
  const url = user.username ? `https://t.me/${user.username}` : user.phone ? `https://t.me/${user.phone}` : null;
  await send(order.client_id, share ? 'acceptedContact' : 'accepted',
    { ...vars, phone: [user.phone, user.username && `@${user.username}`].filter(Boolean).join(' · ') },
    share ? { rows: [[{ text: 'writeWasher', url }]] } : {});
}

export const washer = {
  async take(user, id) {
    const row = await move(`UPDATE orders SET status='accepted', washer_id=$2, accepted_at=now() WHERE id=$1 AND status='new'`, [id, user.id]);
    background(notifyAccepted(row, user));
  },
  async release(user, id) {
    const row = await one(`SELECT washer_id FROM orders WHERE id=$1`, [id]);
    await move(`UPDATE orders SET status='new', washer_id=NULL, accepted_at=NULL, stage=NULL WHERE id=$1 AND status='accepted' AND ${mineClause(user, 2)}`, [id, user.id]);
    emitOrder({ id, status: 'new', washer_id: row?.washer_id });
  },
  async start(user, id) {
    const row = await move(`UPDATE orders SET status='washing', stage='rinse', started_at=now() WHERE id=$1 AND status='accepted' AND ${mineClause(user, 2)}`, [id, user.id]);
    background(send(row.client_id, 'washing', { car: carLabel(row.car) }));
  },
  async stage(user, id, body) {
    if (!STAGES.includes(body.stage)) fail('bad_input');
    await move(`UPDATE orders SET stage=$3 WHERE id=$1 AND status='washing' AND ${mineClause(user, 2)}`, [id, user.id, body.stage]);
  },
  async ready(user, id) {
    const row = await move(
      `UPDATE orders SET status='ready', stage=NULL, ready_at=now(), ack_at=NULL, remind_count=0,
       remind_next_at = now() + make_interval(mins => $3::int)
       WHERE id=$1 AND status='washing' AND ${mineClause(user, 2)}`, [id, user.id, (await getSettings()).remindMinutes]);
    background(sendReady(row));
  },
  async done(user, id, body) {
    const pay = ['cash', 'card', 'transfer'].includes(body.payMethod) ? body.payMethod : 'cash';
    const row = await move(`UPDATE orders SET status='done', closed_at=now(), pay_method=$3, remind_next_at=NULL WHERE id=$1 AND status='ready' AND ${mineClause(user, 2)}`, [id, user.id, pay]);
    background(clearReminder(row).then(() => send(row.client_id, 'done', { id: row.id })));
  },
};

export async function acknowledge(clientId, id) {
  const row = await one(`UPDATE orders SET ack_at=now(), remind_next_at=NULL WHERE id=$1 AND client_id=$2 AND status='ready' AND ack_at IS NULL RETURNING *`, [id, clientId]);
  if (!row) return false;
  emitOrder(row);
  background(clearReminder(row).then(() => row.washer_id && send(row.washer_id, 'clientAck', { id: row.id })));
  return true;
}

export async function cancel(actor, id, reason, force = false) {
  const guard = force ? `status IN ('new','accepted','washing','ready')` : `status IN ('new','accepted') AND client_id=$3`;
  const params = [id, text(reason, 200) || null];
  if (!force) params.push(actor.id);
  const row = await move(`UPDATE orders SET status='cancelled', closed_at=now(), cancel_reason=$2, remind_next_at=NULL WHERE id=$1 AND ${guard}`, params);
  background(clearReminder(row));
  if (force) background(send(row.client_id, 'cancelled', { id: row.id, reason: row.cancel_reason || '' }));
  if (row.washer_id && String(row.washer_id) !== actor.id) background(send(row.washer_id, 'cancelled', { id: row.id, reason: row.cancel_reason || '' }));
}

// Ручное управление из главной админки
export async function ownerSet(owner, id, body) {
  const current = await getOrder(id);
  const status = body.status || current.status;
  if (![...ACTIVE, 'done', 'cancelled'].includes(status)) fail('bad_input');
  if (status === 'cancelled') return cancel(owner, current.id, body.reason, true);
  let washerId = current.washer_id;
  if (body.washerId !== undefined) {
    washerId = body.washerId ? int(body.washerId, 1, Number.MAX_SAFE_INTEGER) : null;
    if (washerId && !(await one(`SELECT 1 AS x FROM users WHERE id=$1 AND role='washer' AND washer_status='approved'`, [washerId]))) fail('not_found', 404);
  }
  if (status === 'new') washerId = null;
  else if (!washerId && status !== 'done') washerId = owner.id;
  const changed = status !== current.status;
  const closed = status === 'done';
  const row = await move(
    `UPDATE orders SET status=$2::text, washer_id=$3, stage = CASE WHEN $2::text='washing' THEN COALESCE(stage,'rinse') END,
     closed_at = CASE WHEN $4::boolean THEN COALESCE(closed_at, now()) END, cancel_reason=NULL,
     ack_at = CASE WHEN $5::boolean THEN NULL ELSE ack_at END,
     ready_at = CASE WHEN $2::text='ready' THEN COALESCE(ready_at, now()) WHEN $2::text='done' THEN ready_at END,
     remind_count = CASE WHEN $5::boolean THEN 0 ELSE remind_count END,
     remind_next_at = CASE WHEN $2::text<>'ready' THEN NULL WHEN $5::boolean THEN now() + make_interval(mins => $6::int) ELSE remind_next_at END
     WHERE id=$1`,
    [current.id, status, washerId, closed, changed, (await getSettings()).remindMinutes]);
  if (current.washer_id && String(current.washer_id) !== String(washerId)) emitOrder({ ...row, washer_id: current.washer_id });
  await audit(owner.id, 'order.set', `#${row.id} ${current.status} → ${status}`);
  if (changed && status === 'ready') background(sendReady(row));
  else if (status !== 'ready') background(clearReminder(current));
}

export async function remindNow(id) {
  const row = await one(
    `UPDATE orders SET remind_count=remind_count+1, remind_next_at=now() + make_interval(mins => $2::int)
     WHERE id=$1 AND status='ready' AND ack_at IS NULL RETURNING *`, [id, (await getSettings()).remindMinutes]);
  if (!row) fail('state_changed', 409);
  emitOrder(row);
  await sendReady(row);
}
