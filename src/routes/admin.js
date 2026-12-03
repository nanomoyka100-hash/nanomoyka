import { config } from '../config.js';
import { q, one, audit, getSettings } from '../db.js';
import { route } from '../router.js';
import { listOrders, remindNow, getOrder } from '../orders.js';
import { send } from '../notify.js';
import { tg } from '../telegram.js';
import { msg } from '../messages.js';
import { emit, dropUser } from '../realtime.js';
import { washStats } from '../ratings.js';
import { fail, text, int } from '../util.js';

const day = (offset = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: config.tz }).format(Date.now() + offset * 86400000);
function range(src) {
  const re = /^\d{4}-\d{2}-\d{2}$/;
  const valid = (v) => re.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);
  const from = src.from || day(-6), to = src.to || day();
  if (!valid(from) || !valid(to) || from > to || Date.parse(to) - Date.parse(from) > 370 * 86400000) fail('bad_range');
  return [from, to];
}
const CLOSED = `(o.closed_at AT TIME ZONE $1)::date BETWEEN $2::date AND $3::date`;

async function report(from, to) {
  const p = [config.tz, from, to];
  const totals = await one(
    `SELECT count(*) FILTER (WHERE status='done')::int AS completed, count(*) FILTER (WHERE status='cancelled')::int AS cancelled,
       COALESCE(sum(total) FILTER (WHERE status='done'),0)::float AS revenue,
       round(avg(extract(epoch FROM ready_at - started_at)/60) FILTER (WHERE status='done' AND started_at IS NOT NULL))::int AS minutes
     FROM orders o WHERE ${CLOSED}`, p);
  // Рейтинг мойки считается по отзывам за период: они переживают очистку заказов
  const rated = await one(
    `SELECT round(avg(wash_rating),1)::float AS rating FROM reviews WHERE (created_at AT TIME ZONE $1)::date BETWEEN $2::date AND $3::date`, p);
  // Живые заказы + архив после очистки
  const byDay = await q(
    `SELECT d::text AS day, sum(completed)::int AS completed, sum(cancelled)::int AS cancelled, sum(revenue)::float AS revenue FROM (
       SELECT (o.closed_at AT TIME ZONE $1)::date AS d, count(*) FILTER (WHERE status='done') AS completed,
         count(*) FILTER (WHERE status='cancelled') AS cancelled, COALESCE(sum(total) FILTER (WHERE status='done'),0) AS revenue
       FROM orders o WHERE ${CLOSED} GROUP BY 1
       UNION ALL SELECT day, completed, cancelled, revenue FROM daily_stats WHERE day BETWEEN $2::date AND $3::date
     ) t GROUP BY d ORDER BY d`, p);
  const byService = await q(
    `SELECT i->'name' AS name, count(*)::int AS count, sum((i->>'price')::int)::float AS revenue
     FROM orders o, jsonb_array_elements(o.items) i WHERE o.status='done' AND ${CLOSED} GROUP BY 1 ORDER BY 3 DESC`, p);
  const byWasher = await q(
    `SELECT COALESCE(u.name, u.first_name, '—') AS name, count(*)::int AS count, sum(o.total)::float AS revenue, round(avg(r.washer_rating),1)::float AS rating
     FROM orders o LEFT JOIN users u ON u.id=o.washer_id LEFT JOIN reviews r ON r.order_id=o.id WHERE o.status='done' AND ${CLOSED} GROUP BY o.washer_id, 1 ORDER BY 3 DESC`, p);
  const byBrand = await q(
    `SELECT o.car->>'brand' AS name, count(*)::int AS count, sum(o.total)::float AS revenue
     FROM orders o WHERE o.status='done' AND ${CLOSED} GROUP BY 1 ORDER BY 2 DESC LIMIT 10`, p);
  const byPay = await q(
    `SELECT o.pay_method AS name, count(*)::int AS count, sum(o.total)::float AS revenue
     FROM orders o WHERE o.status='done' AND ${CLOSED} GROUP BY 1 ORDER BY 3 DESC`, p);
  const sum = (k) => byDay.reduce((a, r) => a + Number(r[k]), 0);
  return {
    from, to, completed: sum('completed'), cancelled: sum('cancelled'), revenue: sum('revenue'),
    average: totals.completed ? Math.round(totals.revenue / totals.completed) : 0,
    archived: sum('completed') - totals.completed, rating: rated.rating, minutes: totals.minutes,
    byDay, byService, byWasher, byBrand, byPay,
  };
}

route('GET', '/api/admin/dashboard', 'admin', async () => {
  const live = await one(
    `SELECT count(*) FILTER (WHERE status='new')::int AS new, count(*) FILTER (WHERE status='accepted')::int AS accepted,
       count(*) FILTER (WHERE status='washing')::int AS washing, count(*) FILTER (WHERE status='ready')::int AS ready,
       count(*) FILTER (WHERE status='ready' AND ack_at IS NULL)::int AS unacked FROM orders`);
  const week = await report(day(-6), day());
  const today = week.byDay.find((d) => d.day === day()) || { completed: 0, cancelled: 0, revenue: 0 };
  const people = await one(
    `SELECT count(*) FILTER (WHERE role='client')::int AS clients,
       count(*) FILTER (WHERE role='washer' AND washer_status='approved' AND on_shift AND NOT blocked)::int AS "onShift",
       count(*) FILTER (WHERE role='washer' AND washer_status='pending')::int AS pending FROM users`);
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = day(i - 6);
    return week.byDay.find((x) => x.day === d) || { day: d, completed: 0, revenue: 0 };
  });
  return { live, today, days, people, rating: await washStats() };
});

route('GET', '/api/admin/orders', 'admin', async ({ user, query }) => {
  const where = [], params = [];
  const status = query.get('status') || 'active';
  if (status === 'active') where.push(`o.status IN ('new','accepted','washing','ready')`);
  else if (status !== 'all') { params.push(status); where.push(`o.status=$${params.length}`); }
  const s = text(query.get('q'), 40);
  if (s) {
    params.push(`%${s.replace(/[%_\\]/g, '\\$&')}%`);
    const n = `$${params.length}`;
    where.push(`(o.id::text ILIKE ${n} OR o.car->>'plate' ILIKE ${n} OR o.car->>'brand' ILIKE ${n} OR c.name ILIKE ${n} OR c.phone ILIKE ${n})`);
  }
  return listOrders({ ...user, isStaff: true }, where.join(' AND ') || 'true', params, 'ORDER BY o.id DESC LIMIT 150');
});

route('POST', '/api/admin/orders/:id/remind', 'admin', async ({ user, params }) => {
  const o = await getOrder(params[0]);
  await remindNow(o.id);
  await audit(user.id, 'order.remind', `#${o.id}`);
  return { ok: true };
});

route('GET', '/api/admin/report', 'admin', ({ query }) => report(...range({ from: query.get('from'), to: query.get('to') })));

const cell = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t]/.test(s)) s = `'${s}`; // защита от формул в Excel
  return `"${s.replace(/"/g, '""')}"`;
};
route('POST', '/api/admin/report/export', 'admin', async ({ user, body }) => {
  const [from, to] = range(body);
  const rows = await listOrders({ ...user, isStaff: true }, CLOSED, [config.tz, from, to], 'ORDER BY o.id');
  const lang = user.lang;
  const head = ['ID', 'Date', 'Status', 'Client', 'Phone', 'Car', 'Plate', 'Services', 'Total', 'Payment', 'Washer', 'Washer rating', 'Wash rating'];
  const when = new Intl.DateTimeFormat('sv-SE', { timeZone: config.tz, dateStyle: 'short', timeStyle: 'short' });
  const lines = rows.map((o) => [o.id, when.format(o.closedAt), o.status, o.client.name, o.client.phone, `${o.car.brand} ${o.car.model}`,
    o.car.plate, o.items.map((i) => i.name[lang] || i.name.ru).join(', '), o.total, o.payMethod, o.washerName, o.rating, o.washRating]);
  const days = (await report(from, to)).byDay.map((d) => [d.day, d.completed, d.cancelled, d.revenue]);
  const csv = '﻿' + [head, ...lines, [], ['Day', 'Completed', 'Cancelled', 'Revenue'], ...days].map((r) => r.map(cell).join(';')).join('\r\n');
  const form = new FormData();
  form.append('chat_id', user.id);
  form.append('caption', msg(lang, 'csvReport', { from, to }));
  form.append('document', new Blob([csv], { type: 'text/csv' }), `report_${from}_${to}.csv`);
  await tg('sendDocument', form, { timeout: 30000 }).catch(() => fail('bot_blocked'));
  return { ok: true, rows: rows.length };
});

route('GET', '/api/admin/washers', 'admin', async () => (await q(
  `SELECT u.id::text, u.name, u.phone, u.username, u.about, u.washer_status AS status, u.on_shift AS "onShift", u.blocked,
     count(o.id) FILTER (WHERE o.status IN ('accepted','washing','ready'))::int AS active,
     count(o.id) FILTER (WHERE o.status='done' AND (o.closed_at AT TIME ZONE $1)::date = (now() AT TIME ZONE $1)::date)::int AS today,
     (SELECT round(avg(washer_rating),1)::float FROM reviews WHERE washer_id=u.id) AS rating,
     (SELECT count(washer_rating)::int FROM reviews WHERE washer_id=u.id) AS reviews
   FROM users u LEFT JOIN orders o ON o.washer_id=u.id WHERE u.role='washer'
   GROUP BY u.id ORDER BY (u.washer_status='pending') DESC, u.on_shift DESC, u.name`, [config.tz])));

// Подтверждение мойщиков: главный админ всегда, админ мойки — только если разрешено в настройках
route('POST', '/api/admin/washers/:id/decide', 'admin', async ({ user, params, body }) => {
  if (!user.isOwner && !(await getSettings()).adminCanApprove) fail('forbidden', 403);
  const id = int(params[0], 1, Number.MAX_SAFE_INTEGER);
  const status = body.approve ? 'approved' : 'rejected';
  const row = await one(`UPDATE users SET washer_status=$2, updated_at=now() WHERE id=$1 AND role='washer' AND washer_status='pending' RETURNING id`, [id, status]);
  if (!row) fail('state_changed', 409);
  await audit(user.id, `washer.${status}`, id);
  if (!body.approve) dropUser(id);
  emit({ type: 'me' }, { users: [id] });
  emit({ type: 'users' }, { staff: true });
  send(id, body.approve ? 'washerApproved' : 'washerRejected');
  return { ok: true };
});
