// Сообщения, нижние окна и конфетти
import { getState, setState } from './store.js';
import { haptic } from './tg.js';
import { T } from './i18n.js';
import { t } from './format.js';

let nextId = 1;

export function toast(message, kind = '') {
  const id = nextId++;
  setState((s) => ({ toasts: [...s.toasts.slice(-3), { id, message, kind }] }));
  setTimeout(() => setState((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })), 3200);
}

export function showError(e) {
  console.warn(e);
  haptic('error');
  toast(T[`e_${e?.code}`] ? t(`e_${e.code}`) : t('e_server'), 'bad');
}

export function closeSheet(id) {
  const sheet = getState().sheets.find((s) => s.id === id);
  if (!sheet || sheet.closing) return;
  setState((s) => ({ sheets: s.sheets.map((x) => (x.id === id ? { ...x, closing: true } : x)) }));
  sheet.onClose?.();
  setTimeout(() => setState((s) => ({ sheets: s.sheets.filter((x) => x.id !== id) })), 240);
}
export const closeAllSheets = () => getState().sheets.forEach((s) => closeSheet(s.id));

// title: функция, чтобы заголовок менялся вместе с языком; render получает функцию закрытия
export function openSheet(title, render, { onClose } = {}) {
  const id = nextId++;
  const close = () => closeSheet(id);
  setState((s) => ({ sheets: [...s.sheets, { id, title, render, close, onClose }] }));
  return { close };
}

const COLORS = ['#ff6a00', '#ffa21f', '#0b55e0', '#38a3ff', '#2fd08b'];
export function confetti() {
  for (let i = 0; i < 60; i++) {
    const c = document.createElement('i');
    c.className = 'confetti';
    c.style.cssText = `left:${Math.random() * 100}%;background:${COLORS[i % 5]};--dx:${(Math.random() - .5) * 180}px;animation-delay:${Math.random() * .45}s`;
    document.body.append(c);
    setTimeout(() => c.remove(), 2700);
  }
}
