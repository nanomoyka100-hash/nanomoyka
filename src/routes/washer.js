import { config } from '../config.js';
import { q, one } from '../db.js';
import { route } from '../router.js';
import { listOrders, getOrder, washer } from '../orders.js';
import { emit } from '../realtime.js';
import { washerStats } from '../ratings.js';
import { fail } from '../util.js';

route('GET', '/api/washer/orders', 'washer', async ({ user, query }) => {
  const viewer = { ...user, isStaff: true };
  const tab = query.get('tab') || 'queue';
  if (tab === 'queue') return listOrders(viewer, `o.status='new'`, [], 'ORDER BY COALESCE(o.scheduled_at, o.created_at) LIMIT 100');
  if (tab === 'mine') return listOrders(viewer, `o.washer_id=$1 AND o.status IN ('accepted','washing','ready')`, [user.id], 'ORDER BY o.id');
  return listOrders(viewer, `o.washer_id=$1 AND o.status='done'`, [user.id], 'ORDER BY o.closed_at DESC LIMIT 50');
});

route('GET', '/api/washer/summary', 'washer', async ({ user }) => {
  const s = await one(
    `SELECT count(*) FILTER (WHERE status='done' AND (closed_at AT TIME ZONE $2)::date = (now() AT TIME ZONE $2)::date)::int AS "doneToday",
       COALESCE(sum(total) FILTER (WHERE status='done' AND (closed_at AT TIME ZONE $2)::date = (now() AT TIME ZONE $2)::date),0)::int AS "sumToday",
       count(*) FILTER (WHERE status IN ('accepted','washing','ready'))::int AS mine
     FROM orders WHERE washer_id=$1`, [user.id, config.tz]);
  const queue = await one(`SELECT count(*)::int AS n FROM orders WHERE status='new'`);
  const { avg, count } = await washerStats(user.id);
  return { ...s, rating: avg, reviews: count, queue: queue.n, onShift: user.on_shift };
});

route('POST', '/api/washer/shift', 'washer', async ({ user, body }) => {
  await q('UPDATE users SET on_shift=$2 WHERE id=$1', [user.id, Boolean(body.onShift)]);
  emit({ type: 'users' }, { staff: true });
  return { onShift: Boolean(body.onShift) };
});

route('POST', '/api/washer/orders/:id/:action', 'washer', async ({ user, params, body }) => {
  const [id, action] = params;
  if (!Object.hasOwn(washer, action)) fail('not_found', 404);
  const o = await getOrder(id);
  await washer[action](user, o.id, body);
  return { ok: true };
});
