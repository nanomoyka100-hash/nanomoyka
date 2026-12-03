import { T, LANGS } from './i18n.js';
import { getState } from './store.js';

export const ACTIVE = ['new', 'accepted', 'washing', 'ready'];
export const CATEGORIES = ['mini', 'sedan', 'crossover', 'suv', 'minivan', 'pickup'];
export const STAGES = ['rinse', 'foam', 'wash', 'interior', 'dry'];

export function t(key, vars = {}) {
  const row = T[key];
  const s = row ? row[Math.max(0, LANGS.indexOf(getState().lang))] : key;
  return s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
}
export const tr = (obj) => obj?.[getState().lang] || obj?.ru || '';

export const num = (n) => String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
export const money = (n) => `${num(n)} ${t('cur')}`;

const zone = () => getState().me?.tz || 'Asia/Tashkent';
const parts = (d, opts) => new Intl.DateTimeFormat('ru-RU', { timeZone: zone(), ...opts }).format(new Date(d));
export const when = (d) => (d ? parts(d, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', '') : '');
export const clock = (d) => (d ? parts(d, { hour: '2-digit', minute: '2-digit' }) : '');
export const date = (d) => parts(d, { day: '2-digit', month: '2-digit', year: 'numeric' });
export const isoDay = (offset = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: zone() }).format(Date.now() - offset * 86400000);

export function formatPhone(value) {
  const d = value.replace(/\D/g, '').slice(0, 15);
  if (!d.startsWith('998')) return d ? `+${d}` : value.startsWith('+') ? '+' : '';
  return `+${[d.slice(0, 3), d.slice(3, 5), d.slice(5, 8), d.slice(8, 10), d.slice(10, 12)].filter(Boolean).join(' ')}`;
}
