import crypto from 'node:crypto';
import { config } from './config.js';
import { q, getSettings } from './db.js';
import { tg } from './telegram.js';
import { msg } from './messages.js';
import { upsertTelegramUser } from './auth.js';
import { appButton } from './notify.js';
import { acknowledge } from './orders.js';
import { emit } from './realtime.js';

export const webhookSecret = () => crypto.createHash('sha256').update(`webhook:${config.botToken}`).digest('hex');

export async function handleUpdate(update) {
  const cb = update.callback_query;
  if (cb) {
    const user = await upsertTelegramUser(cb.from);
    const m = /^ack:(\d{1,9})$/.exec(cb.data || '');
    if (!m) return tg('answerCallbackQuery', { callback_query_id: cb.id });
    const ok = !user.blocked && await acknowledge(user.id, Number(m[1]));
    await tg('answerCallbackQuery', { callback_query_id: cb.id, text: msg(user.lang, ok ? 'ackDone' : 'ackOld') });
    if (cb.message) {
      const button = appButton(user.lang);
      await tg('editMessageReplyMarkup', { chat_id: cb.message.chat.id, message_id: cb.message.message_id,
        reply_markup: { inline_keyboard: button ? [button] : [] } }).catch(() => {});
    }
    return;
  }
  const message = update.message;
  if (!message?.from || message.chat.type !== 'private') return;
  const user = await upsertTelegramUser(message.from);
  await q('UPDATE users SET bot_ok=true WHERE id=$1', [user.id]);
  const reply = (text, extra = {}) => tg('sendMessage', { chat_id: message.chat.id, text, parse_mode: 'HTML', ...extra });

  if (message.contact) {
    // Принимаем только собственный контакт пользователя
    if (String(message.contact.user_id) !== user.id) return;
    const phone = `+${message.contact.phone_number.replace(/\D/g, '')}`;
    await q('UPDATE users SET phone=$2, phone_verified=true WHERE id=$1', [user.id, phone]);
    emit({ type: 'contact', phone }, { users: [user.id] });
    return reply(msg(user.lang, 'phoneSaved'), { reply_markup: { remove_keyboard: true } });
  }
  if (/^\/id(@\w+)?\b/.test(message.text || '')) return reply(msg(user.lang, 'yourId', { id: user.id }));
  const { washName } = await getSettings();
  const button = appButton(user.lang);
  return reply(
    msg(user.lang, 'welcome', { name: user.name || user.first_name, wash: washName }) + (button ? '' : `\n\n${msg(user.lang, 'noUrl')}`),
    { reply_markup: button ? { inline_keyboard: [button] } : undefined });
}

let stopped = false;
async function poll() {
  let offset = 0;
  while (!stopped) {
    try {
      const updates = await tg('getUpdates', { offset, timeout: 25, allowed_updates: ['message', 'callback_query'] }, { timeout: 35000 });
      for (const u of updates) {
        offset = u.update_id + 1;
        await handleUpdate(u).catch((e) => console.warn('update:', e.message));
      }
    } catch (e) {
      console.warn('polling:', e.message);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

export async function startBot() {
  const me = await tg('getMe');
  console.log(`Бот: @${me.username}`);
  await tg('setMyCommands', { commands: [{ command: 'start', description: 'Открыть / Ochish / Open' }, { command: 'id', description: 'Telegram ID' }] });
  // Имя бота в Telegram = название мойки (Telegram ограничивает частоту смены)
  const { washName } = await getSettings();
  if (me.first_name !== washName) await tg('setMyName', { name: washName }).catch((e) => console.warn(e.message));
  if (config.webappUrl.startsWith('https://')) {
    await tg('setWebhook', { url: `${config.webappUrl}/telegram/webhook`, secret_token: webhookSecret(), allowed_updates: ['message', 'callback_query'] });
    await tg('setChatMenuButton', { menu_button: { type: 'web_app', text: washName.slice(0, 16), web_app: { url: config.webappUrl } } });
    console.log(`Вебхук: ${config.webappUrl}/telegram/webhook`);
  } else {
    await tg('deleteWebhook');
    poll();
  }
}
export const stopBot = () => { stopped = true; };
