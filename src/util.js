export class HttpError extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; }
}
export const fail = (code, status = 400) => { throw new HttpError(status, code); };
export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const text = (v, max = 100) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
export const int = (v, min, max, code = 'bad_input') => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) fail(code);
  return n;
};
export const LANGS = ['ru', 'uz', 'en', 'zh'];
export const money = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
