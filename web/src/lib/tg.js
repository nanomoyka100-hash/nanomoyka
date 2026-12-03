// Всё, что связано с Telegram: звонок, чат, вибрация
export const tg = window.Telegram?.WebApp;
export const inTelegram = () => Boolean(tg?.initData);

export function haptic(kind = 'light') {
  try {
    const h = tg?.HapticFeedback;
    if (!h) return;
    if (['success', 'error', 'warning'].includes(kind)) h.notificationOccurred(kind); else h.impactOccurred(kind);
  } catch { /* старые клиенты */ }
}

export const digits = (v) => String(v || '').replace(/\D/g, '');

// Внутри Telegram ссылки tel: не открываются, поэтому звонок идёт через страницу в браузере
export function callPhone(phone, lang) {
  const n = digits(phone);
  if (inTelegram()) tg.openLink(`${location.origin}/call.html?n=${n}&l=${lang}`);
  else location.href = `tel:+${n}`;
}

export function openChat({ phone, username }) {
  const link = username ? `https://t.me/${encodeURIComponent(username)}` : `https://t.me/+${digits(phone)}`;
  if (inTelegram() && tg.openTelegramLink) tg.openTelegramLink(link); else window.open(link, '_blank', 'noopener');
}

export async function copyText(value) {
  try { await navigator.clipboard.writeText(value); return true; } catch { /* запасной способ ниже */ }
  const area = Object.assign(document.createElement('textarea'), { value, readOnly: true });
  area.style.cssText = 'position:fixed;opacity:0';
  document.body.append(area);
  area.select();
  const ok = document.execCommand('copy');
  area.remove();
  return ok;
}

// Настройки, которые живут только на этом телефоне
export const local = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* приватный режим */ } },
};
