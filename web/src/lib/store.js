// Маленькое общее состояние приложения
import { useSyncExternalStore } from 'react';
import { local } from './tg.js';

let state = {
  boot: 'loading', bootError: null,
  me: null, catalog: null, lang: 'ru', theme: 'light',
  mode: null, tab: null, dir: 1,
  bg: local.get('bg') || 'aurora',
  sheets: [], toasts: [],
};
const listeners = new Set();
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

export const getState = () => state;
export function setState(patch) {
  state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
  listeners.forEach((fn) => fn());
}
// Селектор должен возвращать уже существующее значение, а не новый объект
export const useStore = (select) => useSyncExternalStore(subscribe, () => select(state));
