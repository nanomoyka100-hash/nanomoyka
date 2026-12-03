import { config } from './config.js';

export async function tg(method, payload = {}, { timeout = 15000, retry = true } = {}) {
  const isForm = payload instanceof FormData;
  const res = await fetch(`${config.apiBase}/bot${config.botToken}/${method}`, {
    method: 'POST',
    headers: isForm ? undefined : { 'content-type': 'application/json' },
    body: isForm ? payload : JSON.stringify(payload),
    signal: AbortSignal.timeout(timeout),
  });
  const data = await res.json().catch(() => ({ ok: false, description: `HTTP ${res.status}` }));
  if (!data.ok) {
    const wait = data.parameters?.retry_after;
    if (wait && wait <= 30 && retry) {
      await new Promise((r) => setTimeout(r, wait * 1000));
      return tg(method, payload, { timeout, retry: false });
    }
    const err = new Error(`${method}: ${data.description}`);
    err.code = data.error_code;
    throw err;
  }
  return data.result;
}
