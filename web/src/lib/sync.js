// Обновления в реальном времени и загрузка данных экранов
import { useCallback, useEffect, useRef, useState } from 'react';
import { showError } from './ui-actions.js';

const listeners = new Set();
export const onSync = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const emitSync = () => Promise.allSettled([...listeners].map((fn) => fn()));

// load вызывается заново при смене deps; live-данные обновляются по сигналу сервера
export function useResource(load, deps = [], { live = false, onFail } = {}) {
  const [state, setState] = useState({ data: undefined, error: null });
  const latest = useRef(load);
  latest.current = load;
  const seq = useRef(0);
  const refresh = useCallback(async () => {
    const mine = ++seq.current;
    const data = await latest.current();
    if (mine === seq.current) setState({ data, error: null });
    return data;
  }, []);
  const start = useCallback(() => {
    setState((s) => ({ ...s, error: null }));
    refresh().catch((error) => {
      showError(error);
      setState((s) => ({ ...s, error }));
      onFail?.(error);
    });
  }, [refresh]);
  useEffect(() => { start(); return () => { seq.current++; }; }, deps);
  useEffect(() => (live ? onSync(() => refresh().catch(() => {})) : undefined), [live, refresh]);
  return { data: state.data, error: state.error, refresh, retry: start };
}
