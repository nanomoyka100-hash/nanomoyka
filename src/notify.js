import { config } from './config.js';
import { q, one, getSettings } from './db.js';
import { tg } from './telegram.js';
import { msg } from './messages.js';
import { touchBot } from './auth.js';
import { money } from './util.js';

export const appButton = (lang) => config.webappUrl.startsWith('https://')
  ? [{ text: msg(lang, 'open'), web_app: { url: config.webappUrl } }] : null;

// Никогда не роняет бизнес-операцию, если Telegram недоступен.
export async function send(userId, key, vars = {}, { rows = [], prefix = '', open = true } = {}) {
  try {
    const user = await one('SELECT lang FROM users WHERE id=$1', [userId]);
    const lang = user?.lang || 'ru';
    const buttons = rows.map((r) => r.map((b) => ({ ...b, text: msg(lang, b.text) })));
    const app = open && appButton(lang);
    if (app) buttons.push(app);
    const head = prefix ? msg(lang, prefix, vars) : '';
    const res = await tg('sendMessage', {
      chat_id: String(userId), text: head + msg(lang, key, vars), parse_mode: 'HTML',
      reply_markup: buttons.length ? { inline_keyboard: buttons } : undefined,
    });
    await touchBot(userId, true);
    return res.message_id;
  } catch (e) {
    if (e.code === 403) await touchBot(userId, false).catch(() => {});
    console.warn('notify:', e.message);
    return null;
  }
}

export const carLabel = (car) => `${car.brand} ${car.model} · ${car.plate}`;

export async function notifyOwners(key, vars) {
  await Promise.all(config.ownerIds.map((id) => send(id, key, vars)));
}

export async function notifyWashers(order) {
  const washers = await q(`SELECT id, lang FROM users WHERE role='washer' AND washer_status='approved' AND on_shift AND NOT blocked`);
  for (const w of washers) {
    const time = order.scheduled_at
      ? `\n🕒 ${new Intl.DateTimeFormat('ru-RU', { timeZone: config.tz, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(order.scheduled_at)}` : '';
    await send(w.id, 'newOrder', {
      id: order.id, car: carLabel(order.car), total: money(order.total), time,
      services: order.items.map((i) => i.name[w.lang] || i.name.ru).join(', '),
    });
  }
}

async function dropMessage(chatId, messageId) {
  if (messageId) await tg('deleteMessage', { chat_id: String(chatId), message_id: messageId }).catch(() => {});
}
export const clearReminder = (order) => dropMessage(order.client_id, order.remind_msg_id);

// Первое сообщение «готово» и все повторы
export async function sendReady(order) {
  const { remindMinutes } = await getSettings();
  const n = order.remind_count;
  const id = await send(order.client_id, 'ready',
    { id: order.id, car: carLabel(order.car), total: money(order.total), min: remindMinutes, n },
    { prefix: n > 0 ? 'remind' : '', rows: [[{ text: 'gotIt', callback_data: `ack:${order.id}` }]] });
  if (!id) return;
  // Пока слали, клиент мог подтвердить: тогда новое напоминание убираем.
  const fresh = await one(
    `UPDATE orders SET remind_msg_id=$2 WHERE id=$1 AND status='ready' AND ack_at IS NULL RETURNING id`, [order.id, id]);
  if (!fresh) return dropMessage(order.client_id, id);
  await dropMessage(order.client_id, order.remind_msg_id);
}

let busy = false;
export async function processReminders() {
  if (busy) return;
  busy = true;
  try {
    const { remindMinutes } = await getSettings();
    // Атомарно «забираем» должников, чтобы два экземпляра не отправили дважды.
    const due = await q(
      `UPDATE orders SET remind_next_at = now() + make_interval(mins => $1::int), remind_count = remind_count + 1
       WHERE status='ready' AND ack_at IS NULL AND remind_next_at <= now() RETURNING *`, [remindMinutes]);
    for (const order of due) await sendReady(order);
  } finally { busy = false; }
}
