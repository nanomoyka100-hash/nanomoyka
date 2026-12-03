// Профиль, тема, режимы и связь с сервером
import { api } from './api.js';
import { tg, local, haptic } from './tg.js';
import { getState, setState } from './store.js';
import { emitSync } from './sync.js';
import { closeAllSheets } from './ui-actions.js';
import { resetCredits } from './photos.js';
import { LANGS } from './i18n.js';

export const MODES = {
  client: ['home', 'book', 'garage', 'reviews'],
  washer: ['queue', 'mine', 'history', 'reviews'],
  admin: ['overview', 'orders', 'reports', 'staff'],
  owner: ['overview', 'orders', 'reports', 'people', 'manage'],
};

export function availableModes(me = getState().me) {
  const u = me?.user;
  if (!u || u.blocked) return [];
  if (u.isOwner) return ['owner', 'admin', 'washer', 'client'];
  if (u.isAdmin) return ['admin'];
  if (u.isWasher) return ['washer'];
  return u.role === 'client' ? ['client'] : [];
}

const systemDark = matchMedia('(prefers-color-scheme: dark)');
export function applyTheme() {
  const pref = getState().me?.user.theme || 'auto';
  const system = tg?.initData ? tg.colorScheme : systemDark.matches ? 'dark' : 'light';
  const theme = pref === 'auto' ? system : pref;
  document.documentElement.dataset.theme = theme;
  try { tg?.setHeaderColor('#0a46c8'); tg?.setBackgroundColor(theme === 'dark' ? '#050b1f' : '#eef4ff'); } catch { /* старые клиенты */ }
  if (getState().theme !== theme) setState({ theme });
}
tg?.onEvent?.('themeChanged', applyTheme);
systemDark.addEventListener('change', applyTheme);

// Выбирает режим и вкладку, подходящие под текущие права
function route(me, { mode, tab }) {
  const modes = availableModes(me);
  const saved = local.get('mode');
  const nextMode = modes.includes(mode) ? mode : modes.includes(saved) ? saved : modes[0] || null;
  const tabs = MODES[nextMode] || [];
  return { mode: nextMode, tab: nextMode === mode && tabs.includes(tab) ? tab : tabs[0] || null };
}

export function applyMe(me) {
  setState((s) => ({ me, lang: me.user.lang, ...route(me, s) }));
  document.documentElement.lang = me.user.lang;
  document.title = me.settings.washName;
  applyTheme();
}

export function go(tab) {
  const { mode, tab: current } = getState();
  if (tab === current) return;
  const tabs = MODES[mode];
  setState({ tab, dir: tabs.indexOf(tab) >= tabs.indexOf(current) ? 1 : -1 });
  window.scrollTo(0, 0);
}

export function setMode(mode) {
  local.set('mode', mode);
  setState({ mode, tab: MODES[mode][0], dir: 1 });
  window.scrollTo(0, 0);
}

export function setBackground(bg) {
  local.set('bg', bg);
  setState({ bg });
  haptic();
}

export async function setPref(patch) {
  applyMe(await api('/profile', 'PATCH', patch));
  haptic();
}

// Регистрация: сохраняет профиль и открывает приложение
export async function register(path, body) {
  try { tg?.requestWriteAccess?.(); } catch { /* не поддерживается */ }
  applyMe(await api(path, 'POST', body));
  connect();
}

// Всё, смена чего перестраивает приложение целиком (фото сюда не входят)
const signature = (me) => JSON.stringify([availableModes(me), me.user.washerStatus, me.user.blocked, me.user.canApprove]);

async function reloadMe() {
  const before = getState().me;
  const me = await api('/me');
  const changed = signature(me) !== signature(before);
  if (me.photoVersion !== before.photoVersion) resetCredits();
  if (changed) closeAllSheets();
  if (JSON.stringify({ ...me, streamToken: 0 }) !== JSON.stringify({ ...before, streamToken: 0 })) applyMe(me);
  else getState().me.streamToken = me.streamToken;
  return changed;
}

let pending = new Set(), timer;
async function sync(types) {
  if (types.has('me') && await reloadMe()) return;
  if (types.has('catalog')) setState({ catalog: await api('/catalog') });
  await emitSync();
}
function queueSync(type) {
  pending.add(type);
  clearTimeout(timer);
  timer = setTimeout(() => { const types = pending; pending = new Set(); sync(types).catch(console.warn); }, 250);
}

let source, retry;
export function connect() {
  source?.close();
  clearTimeout(retry);
  const { me } = getState();
  if (!me || me.user.blocked) return;
  source = new EventSource(`/api/stream?t=${encodeURIComponent(me.streamToken)}`);
  source.onmessage = (e) => queueSync(JSON.parse(e.data).type);
  source.onerror = () => {
    // Сервер перезапустился или права изменились: берём новый токен
    source.close();
    retry = setTimeout(async () => {
      try { if (!(await reloadMe())) queueSync('order'); } catch { /* повторим на следующем круге */ }
      connect();
    }, 3000);
  };
}
// Запасной опрос, если поток событий режется сетью, и возврат в приложение
const poll = () => { if (!document.hidden && getState().me) { queueSync('me'); queueSync('order'); } };
setInterval(poll, 25000);
document.addEventListener('visibilitychange', poll);

export async function boot() {
  try { tg?.ready(); tg?.expand(); tg?.disableVerticalSwipes?.(); } catch { /* старые клиенты */ }
  setState({ boot: 'loading', bootError: null });
  try {
    applyMe(await api('/me'));
    if (!getState().me.user.blocked) setState({ catalog: await api('/catalog') });
    setState({ boot: 'ready' });
    connect();
  } catch (e) {
    let lang = (tg?.initDataUnsafe?.user?.language_code || navigator.language || 'ru').slice(0, 2);
    if (!LANGS.includes(lang)) lang = 'ru';
    setState({ lang, boot: 'error', bootError: e });
    applyTheme();
  }
}
