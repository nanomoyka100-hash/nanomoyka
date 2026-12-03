import { config } from './config.js';
import { q, one, getFlag, setFlag, getSettings } from './db.js';
import { notifyOwners } from './notify.js';
import { emit } from './realtime.js';

const WEEK = 7 * 86400000;

export async function runCleanup() {
  const { retentionDays } = await getSettings();
  // Одним запросом: удалить старые закрытые заказы и прибавить их итоги в дневную статистику.
  const moved = await one(
    `WITH gone AS (
       DELETE FROM orders WHERE status IN ('done','cancelled') AND closed_at < now() - make_interval(days => $1::int)
       RETURNING status, total, closed_at),
     agg AS (
       INSERT INTO daily_stats(day, completed, cancelled, revenue)
       SELECT (closed_at AT TIME ZONE $2)::date, count(*) FILTER (WHERE status='done'),
              count(*) FILTER (WHERE status='cancelled'), COALESCE(sum(total) FILTER (WHERE status='done'),0)
       FROM gone GROUP BY 1
       ON CONFLICT (day) DO UPDATE SET completed = daily_stats.completed + EXCLUDED.completed,
         cancelled = daily_stats.cancelled + EXCLUDED.cancelled, revenue = daily_stats.revenue + EXCLUDED.revenue
       RETURNING 1)
     SELECT count(*)::int AS n FROM gone`, [retentionDays, config.tz]);
  const logs = await q(`DELETE FROM audit WHERE created_at < now() - interval '7 days' RETURNING id`);
  await q(`UPDATE users SET role=NULL, washer_status=NULL WHERE washer_status='rejected' AND updated_at < now() - interval '7 days'`);
  await q(`DELETE FROM cars c WHERE c.deleted AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.car->>'id' = c.id::text)`);
  // Фото, на которые больше никто не ссылается (с запасом в сутки на незавершённые формы)
  const photos = await q(
    `DELETE FROM photos p WHERE p.created_at < now() - interval '1 day'
       AND NOT EXISTS (SELECT 1 FROM cars c WHERE c.photo_id = p.id)
       AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.car->>'photoId' = p.id) RETURNING id`);
  const result = { orders: moved.n, logs: logs.length, photos: photos.length, at: new Date().toISOString() };
  await setFlag('last_cleanup', result.at);
  await setFlag('last_cleanup_result', result);
  emit({ type: 'orders' }, { staff: true });
  return result;
}

let busy = false;
export async function maybeCleanup() {
  if (busy) return;
  busy = true;
  try {
    const last = Date.parse(await getFlag('last_cleanup'));
    if (Date.now() - last < WEEK) return;
    const result = await runCleanup();
    console.log('Очистка выполнена', result);
    await notifyOwners('cleanup', result);
  } finally { busy = false; }
}
