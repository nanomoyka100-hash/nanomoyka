import { tg } from './tg.js';

export async function api(path, method = 'GET', body) {
  const headers = { 'content-type': 'application/json' };
  const dev = new URLSearchParams(location.search).get('dev'); // действует только при DEV_MODE=1 на сервере
  if (tg?.initData) headers.authorization = `tma ${tg.initData}`;
  else if (dev) headers['x-dev-user'] = dev;
  let res, data;
  try {
    res = await fetch(`/api${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
    data = await res.json();
  } catch { throw Object.assign(new Error('network'), { code: 'network' }); }
  if (!res.ok) throw Object.assign(new Error(data.error), { code: data.error, status: res.status });
  return data;
}

export const fail = (code) => Object.assign(new Error(code), { code });
