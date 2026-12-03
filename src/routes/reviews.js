import { q, one, audit } from '../db.js';
import { route } from '../router.js';
import { getOrder } from '../orders.js';
import { send } from '../notify.js';
import { emit } from '../realtime.js';
import { washStats, washerStats, spread } from '../ratings.js';
import { fail, text, int } from '../util.js';

const changed = (users = []) => emit({ type: 'order' }, { users, staff: true });

// Клиент оценивает мойщика и мойку один раз после завершения заказа
route('POST', '/api/orders/:id/rate', 'client', async ({ user, params, body }) => {
  const o = await getOrder(params[0]);
  if (String(o.client_id) !== user.id) fail('not_found', 404);
  const wash = int(body.washRating, 1, 5, 'rate_wash');
  const washer = o.washer_id ? int(body.washerRating, 1, 5, 'rate_washer') : null;
  const comment = text(body.review, 300) || null;
  const author = String(user.name || user.first_name || '').split(' ')[0].slice(0, 30);
  // Одним запросом: пометить заказ и записать отзыв, повторная оценка невозможна
  const row = await one(
    `WITH rated AS (
       UPDATE orders SET rating=$2::int, wash_rating=$3::int, review=$4::text
       WHERE id=$1 AND status='done' AND wash_rating IS NULL RETURNING id, client_id, washer_id, car)
     INSERT INTO reviews(order_id, client_id, client_name, washer_id, washer_rating, wash_rating, text, car)
     SELECT id, client_id, $5::text, washer_id, $2::int, $3::int, $4::text, concat_ws(' ', car->>'brand', NULLIF(car->>'model', ''))
     FROM rated ON CONFLICT (order_id) DO NOTHING RETURNING washer_id`,
    [o.id, washer, wash, comment, author]);
  if (!row) fail('state_changed', 409);
  changed([o.client_id, o.washer_id]);
  if (washer && String(o.washer_id) !== user.id) {
    send(o.washer_id, 'newReview', { id: o.id, stars: '★'.repeat(washer) + '☆'.repeat(5 - washer), text: comment ? `\n«${comment}»` : '' });
  }
  return { ok: true };
});

// Общий рейтинг мойки и список мойщиков (без телефонов)
route('GET', '/api/reviews/summary', 'active', async () => ({
  wash: { ...(await washStats()), stars: await spread('wash_rating') },
  washers: await q(
    `SELECT u.id::text, COALESCE(u.name, u.first_name) AS name, u.about,
       round(avg(r.washer_rating),1)::float AS avg, count(r.washer_rating)::int AS count
     FROM users u LEFT JOIN reviews r ON r.washer_id=u.id
     WHERE u.role='washer' AND u.washer_status='approved' AND NOT u.blocked
     GROUP BY u.id ORDER BY avg DESC NULLS LAST, count DESC, name`),
}));

// Без параметра — отзывы о мойке, ?washer=ID|me — о мойщике
route('GET', '/api/reviews', 'active', async ({ user, query }) => {
  const target = query.get('washer');
  let subject = null, col = 'wash_rating', where = 'true', params = [];
  if (target) {
    const id = target === 'me' ? user.id : int(target, 1, Number.MAX_SAFE_INTEGER);
    subject = await one(
      `SELECT id::text, COALESCE(name, first_name) AS name, about FROM users u WHERE id=$1
       AND (role='washer' OR EXISTS (SELECT 1 FROM reviews r WHERE r.washer_id=u.id))`, [id]);
    if (!subject && target !== 'me') fail('not_found', 404);
    [col, where, params] = ['washer_rating', 'washer_id=$1', [id]];
  }
  const stats = params.length ? await washerStats(params[0]) : await washStats();
  const rows = await q(
    `SELECT order_id AS id, client_name AS name, ${col} AS rating, text, car, hidden, created_at AS at
     FROM reviews WHERE ${col} IS NOT NULL AND ${where} ORDER BY created_at DESC, order_id DESC LIMIT 60`, params);
  // Скрытый комментарий видит только главный админ; оценка в рейтинге остаётся
  const items = rows.map((r) => (r.hidden && !user.isOwner ? { ...r, text: null } : r));
  return { subject, ...stats, stars: await spread(col, where, params), items };
});

route('PATCH', '/api/owner/reviews/:id', 'owner', async ({ user, params, body }) => {
  const row = await one('UPDATE reviews SET hidden=$2 WHERE order_id=$1 RETURNING order_id',
    [int(params[0], 1, 2147483647), Boolean(body.hidden)]);
  if (!row) fail('not_found', 404);
  await audit(user.id, body.hidden ? 'review.hide' : 'review.show', `#${row.order_id}`);
  changed();
  return { ok: true };
});
