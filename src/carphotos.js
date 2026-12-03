// Настоящие фото моделей из Wikimedia Commons: сервер находит, скачивает и хранит их в базе.
// Берутся только свободно лицензированные снимки; автор и лицензия показываются в приложении.
import { config } from './config.js';
import { q, one, getFlag, setFlag } from './db.js';

const WIDTH = 960; // стандартная ширина миниатюр Wikimedia
const MAX_BYTES = 2_500_000;
const RETRY_NONE = 3 * 86400000;

// Модели узбекского рынка, которые на Commons известны под другими названиями: [марка, модель, запрос]
const ALIAS = {
  'Chevrolet|Cobalt': ['Chevrolet', 'Cobalt', 'Chevrolet Cobalt sedan 2013'],
  'Chevrolet|Gentra': ['Daewoo', 'Gentra', 'Daewoo Gentra sedan'],
  'Chevrolet|Nexia 2': ['Daewoo', 'Nexia', 'Daewoo Nexia sedan'],
  'Chevrolet|Nexia 3': ['Ravon', 'Nexia', 'Ravon Nexia R3'],
  'Chevrolet|Matiz': ['Daewoo', 'Matiz', 'Daewoo Matiz'],
  'Chevrolet|Damas': ['Daewoo', 'Damas', 'Daewoo Damas'],
  'Chevrolet|Labo': ['Daewoo', 'Labo', 'Daewoo Labo'],
};
// Что показывать первым делом (кузова на форме и главные экраны)
export const PRIORITY = ['Chevrolet|Spark', 'Chevrolet|Malibu', 'Chevrolet|Tracker', 'Toyota|Land Cruiser 300', 'Kia|Carnival', 'Toyota|Hilux', 'BYD|Seal',
  'Chevrolet|Cobalt', 'Chevrolet|Gentra', 'Chevrolet|Onix', 'Chevrolet|Damas', 'BYD|Song Plus', 'Chery|Tiggo 7 Pro', 'Jetour|X70', 'Li Auto|L7', 'Kia|K5'];

const BAD = /interior|dashboard|cockpit|engine|motor bay|logo|badge|emblem|wheel|tyre|tire|seat|trunk|boot|steering|rear|back view|crash|wreck|police|taxi|ambulance|rally|racing|concept|toy|scale model|diagram|map/i;
const FREE = /^(cc[ -]|cc0|public domain|pd|gfdl|no restrictions|attribution)/i;
const norm = (s) => ` ${String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;

export function titleMatches(title, brand, model) {
  const t = norm(title);
  const brandWord = norm(brand).trim().split(' ')[0];
  const words = norm(model).trim().split(' ').filter((w, i) => w && !(i > 0 && ['pro', 'plus'].includes(w)));
  return t.includes(` ${brandWord} `) && words.every((w) => t.includes(` ${w} `));
}

const strip = (html) => String(html || '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/\s+/g, ' ').trim();

async function api(base, params) {
  const url = `${base}?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', ...params })}`;
  const res = await fetch(url, { headers: { 'user-agent': userAgent() }, signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error(`Wikimedia ${res.status}`);
  const data = await res.json();
  if (data.error) throw new Error(`Wikimedia: ${data.error.code}`);
  return (data.query?.pages || []).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
}
const userAgent = () => `Nanomoyka/1.1 (${config.webappUrl || 'car wash mini app'}) node`;
const IMAGE = { prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: String(WIDTH) };

function usable(page) {
  const info = page.imageinfo?.[0];
  if (!info || info.mime !== 'image/jpeg' || info.width < 640) return null;
  const ratio = info.width / info.height;
  const meta = info.extmetadata || {};
  const license = strip(meta.LicenseShortName?.value);
  if (ratio < 1.15 || ratio > 2.4 || !FREE.test(license) || /\b(nc|nd)\b/i.test(license)) return null;
  return { url: info.thumburl || info.url, page: info.descriptionurl, license, author: strip(meta.Artist?.value).slice(0, 80) || 'Wikimedia Commons' };
}

export async function candidates(brand, model) {
  const [b, m, query] = ALIAS[`${brand}|${model}`] || [brand, model, `${brand} ${model}`];
  const found = [];
  // 1. Главное фото статьи Википедии — обычно самый удачный ракурс
  if (!ALIAS[`${brand}|${model}`]) {
    const pages = await api(config.wikiApi, { generator: 'search', gsrsearch: query, gsrlimit: '5', prop: 'pageimages', piprop: 'name', pilicense: 'free' });
    const names = pages.filter((p) => p.pageimage && titleMatches(p.title, b, m)).slice(0, 2).map((p) => `File:${p.pageimage}`);
    if (names.length) found.push(...(await api(config.commonsApi, { titles: names.join('|'), ...IMAGE })).map(usable));
  }
  // 2. Поиск по Commons
  const files = await api(config.commonsApi, { generator: 'search', gsrnamespace: '6', gsrsearch: `${query} filetype:bitmap`, gsrlimit: '30', ...IMAGE });
  const matched = files.filter((p) => titleMatches(p.title, b, m) && !BAD.test(p.title));
  matched.sort((x, y) => /front/i.test(y.title) - /front/i.test(x.title));
  found.push(...matched.map(usable));
  return [...new Map(found.filter(Boolean).map((c) => [c.page || c.url, c])).values()].slice(0, 12);
}

async function download(url) {
  if (!config.imageHosts.includes(new URL(url).host)) throw new Error('unexpected image host');
  const res = await fetch(url, { headers: { 'user-agent': userAgent() }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`image ${res.status}`);
  const data = Buffer.from(await res.arrayBuffer());
  if (data.length > MAX_BYTES || !(data[0] === 0xff && data[1] === 0xd8)) throw new Error('bad image');
  return data;
}

export async function bumpVersion() {
  await setFlag('photo_version', ((await getFlag('photo_version')) || 1) + 1);
}

async function save(key, { mime = null, data = null, found = null, idx = 0, manual = false }) {
  await q(`INSERT INTO car_photos(key, mime, data, author, license, source_url, idx, manual, updated_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,now())
    ON CONFLICT (key) DO UPDATE SET mime=EXCLUDED.mime, data=EXCLUDED.data, author=EXCLUDED.author, license=EXCLUDED.license,
      source_url=EXCLUDED.source_url, idx=EXCLUDED.idx, manual=EXCLUDED.manual, updated_at=now()`,
  [key, mime, data, found?.author || null, found?.license || null, found?.page || null, idx, manual]);
}
export const saveManual = (key, mime, data) => save(key, { mime, data, manual: true });

// Запросы к Wikimedia идут по одному, с паузой
let chain = Promise.resolve();
const enqueue = (job) => {
  const run = chain.then(job);
  chain = run.catch(() => {}).then(() => new Promise((r) => setTimeout(r, config.photoDelayMs)));
  return run;
};
const inflight = new Map();
const failed = new Map();

async function fetchModel(key, skip) {
  const [brand, model] = key.split('|');
  const list = await candidates(brand, model);
  for (let n = 0; n < Math.min(list.length, 4); n++) {
    const idx = (skip + n) % list.length;
    try {
      const data = await download(list[idx].url);
      await save(key, { mime: 'image/jpeg', data, found: list[idx], idx });
      return true;
    } catch (e) {
      if (n === Math.min(list.length, 4) - 1) throw e;
    }
  }
  // Фото нет — запоминаем, чтобы не искать на каждом открытии. Уже сохранённое фото не стираем.
  await q('INSERT INTO car_photos(key) VALUES($1) ON CONFLICT (key) DO UPDATE SET updated_at=now()', [key]);
  return false;
}

const row = (key) => one('SELECT mime, data, idx, manual, updated_at FROM car_photos WHERE key=$1', [key]);

function request(key, skip = 0) {
  if (!inflight.has(key)) {
    inflight.set(key, enqueue(() => fetchModel(key, skip))
      .catch((e) => { failed.set(key, Date.now()); console.warn(`фото ${key}: ${e.message}`); throw e; })
      .finally(() => inflight.delete(key)));
  }
  return inflight.get(key);
}

export async function isCatalogModel(brand, model) {
  const b = await one('SELECT models FROM brands WHERE name=$1', [brand]);
  return Boolean(b?.models.some(([m]) => m === model));
}

// Возвращает готовое фото; при первом обращении скачивает (ждём не дольше waitMs)
export async function getPhoto(brand, model, waitMs = 12000) {
  const key = `${brand}|${model}`;
  const saved = await row(key);
  if (saved?.data) return saved;
  if (saved && Date.now() - saved.updated_at < RETRY_NONE) return null;
  if (Date.now() - (failed.get(key) || 0) < 5 * 60000) return null;
  let timer;
  await Promise.race([request(key).catch(() => {}), new Promise((r) => { timer = setTimeout(r, waitMs); })]);
  clearTimeout(timer);
  const fresh = await row(key);
  return fresh?.data ? fresh : null;
}

export async function nextPhoto(brand, model) {
  const key = `${brand}|${model}`;
  const saved = await row(key);
  failed.delete(key);
  await inflight.get(key)?.catch(() => {});
  return request(key, saved?.data && !saved.manual ? saved.idx + 1 : 0);
}

export async function prefetch() {
  for (const key of PRIORITY) {
    const [brand, model] = key.split('|');
    if (await isCatalogModel(brand, model)) await getPhoto(brand, model, 30000);
  }
}
