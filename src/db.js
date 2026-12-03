import pg from 'pg';
import { config } from './config.js';
import { BRANDS, SERVICES } from './catalog.js';

let pool;

export async function q(text, params = []) {
  const res = await pool.query(text, params);
  return res.rows;
}
export const one = async (text, params) => (await q(text, params))[0] || null;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    id BIGINT PRIMARY KEY, username TEXT, first_name TEXT, name TEXT, phone TEXT,
    phone_verified BOOLEAN NOT NULL DEFAULT false, lang TEXT NOT NULL DEFAULT 'ru', theme TEXT NOT NULL DEFAULT 'auto',
    role TEXT, washer_status TEXT, about TEXT, on_shift BOOLEAN NOT NULL DEFAULT true,
    blocked BOOLEAN NOT NULL DEFAULT false, bot_ok BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS photos (
    id TEXT PRIMARY KEY, user_id BIGINT NOT NULL, mime TEXT NOT NULL, data BYTEA NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS cars (
    id SERIAL PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    brand TEXT NOT NULL, model TEXT NOT NULL DEFAULT '', category TEXT NOT NULL, color TEXT NOT NULL,
    plate TEXT NOT NULL, photo_id TEXT, deleted BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now())`,
  `CREATE UNIQUE INDEX IF NOT EXISTS cars_owner_plate ON cars(user_id, plate) WHERE NOT deleted`,
  `CREATE TABLE IF NOT EXISTS services (
    id SERIAL PRIMARY KEY, name JSONB NOT NULL, descr JSONB NOT NULL, prices JSONB NOT NULL,
    duration INT NOT NULL DEFAULT 30, icon TEXT NOT NULL DEFAULT '💧', active BOOLEAN NOT NULL DEFAULT true,
    sort INT NOT NULL DEFAULT 100)`,
  `CREATE TABLE IF NOT EXISTS brands (id SERIAL PRIMARY KEY, name TEXT NOT NULL UNIQUE, models JSONB NOT NULL, sort INT NOT NULL DEFAULT 100)`,
  `CREATE TABLE IF NOT EXISTS orders (
    id SERIAL PRIMARY KEY, client_id BIGINT NOT NULL, washer_id BIGINT, car JSONB NOT NULL, items JSONB NOT NULL,
    total INT NOT NULL, duration INT NOT NULL, status TEXT NOT NULL DEFAULT 'new', stage TEXT, comment TEXT,
    scheduled_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), accepted_at TIMESTAMPTZ,
    started_at TIMESTAMPTZ, ready_at TIMESTAMPTZ, ack_at TIMESTAMPTZ, closed_at TIMESTAMPTZ,
    cancel_reason TEXT, remind_next_at TIMESTAMPTZ, remind_count INT NOT NULL DEFAULT 0, remind_msg_id INT,
    pay_method TEXT, rating INT, review TEXT)`,
  // rating — оценка мойщика, wash_rating — оценка мойки
  `ALTER TABLE orders ADD COLUMN IF NOT EXISTS wash_rating INT`,
  // Отзывы живут отдельно от заказов: недельная очистка их не трогает
  `CREATE TABLE IF NOT EXISTS reviews (
    order_id INT PRIMARY KEY, client_id BIGINT NOT NULL, client_name TEXT, washer_id BIGINT, washer_rating INT,
    wash_rating INT NOT NULL, text TEXT, car TEXT, hidden BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now())`,
  `CREATE INDEX IF NOT EXISTS reviews_washer ON reviews(washer_id)`,
  `CREATE INDEX IF NOT EXISTS orders_status ON orders(status)`,
  `CREATE INDEX IF NOT EXISTS orders_client ON orders(client_id)`,
  `CREATE INDEX IF NOT EXISTS orders_created ON orders(created_at)`,
  `CREATE TABLE IF NOT EXISTS car_photos (
    key TEXT PRIMARY KEY, mime TEXT, data BYTEA, author TEXT, license TEXT, source_url TEXT,
    idx INT NOT NULL DEFAULT 0, manual BOOLEAN NOT NULL DEFAULT false, updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS daily_stats (day DATE PRIMARY KEY, completed INT NOT NULL DEFAULT 0, cancelled INT NOT NULL DEFAULT 0, revenue BIGINT NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value JSONB NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS audit (id SERIAL PRIMARY KEY, actor BIGINT, action TEXT NOT NULL, details TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now())`,
];

export const DEFAULT_SETTINGS = {
  washName: 'Nanomoyka', address: '', phone: '', hours: '09:00 – 22:00', isOpen: true,
  remindMinutes: 5, retentionDays: 30, adminCanApprove: false, shareContacts: true,
};

export async function initDb() {
  pool = new pg.Pool({ connectionString: config.databaseUrl, max: 10 });
  pool.on('error', (e) => console.error('db pool:', e.message));
  // База на Railway может подниматься чуть дольше приложения.
  for (let attempt = 1; ; attempt++) {
    try { await pool.query('SELECT 1'); break; } catch (e) {
      if (attempt >= 30) throw e;
      console.log(`Жду базу данных (${attempt}): ${e.message}`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  for (const sql of SCHEMA) await q(sql);

  if (!(await one('SELECT 1 AS x FROM services LIMIT 1')) && !(await getFlag('seeded_services'))) {
    for (const [i, s] of SERVICES.entries()) {
      await q('INSERT INTO services(name, descr, prices, duration, icon, sort) VALUES($1,$2,$3,$4,$5,$6)',
        [JSON.stringify(s.name), JSON.stringify(s.descr), JSON.stringify(s.prices), s.duration, s.icon, (i + 1) * 10]);
    }
    await setFlag('seeded_services', true);
  }
  if (!(await getFlag('seeded_brands'))) {
    for (const [i, b] of BRANDS.entries()) {
      await q('INSERT INTO brands(name, models, sort) VALUES($1,$2,$3) ON CONFLICT (name) DO NOTHING',
        [b.name, JSON.stringify(b.models), i]);
    }
    await setFlag('seeded_brands', true);
  }
  // Переименование: старое название по умолчанию меняется, своё название владельца остаётся
  const saved = await getFlag('app');
  if (saved?.washName === 'AquaShine') await setFlag('app', { ...saved, washName: 'Nanomoyka' });
  // Оценки из прошлой версии переносятся в отзывы один раз
  if (!(await getFlag('migrated_reviews'))) {
    await q(`INSERT INTO reviews(order_id, client_id, client_name, washer_id, washer_rating, wash_rating, text, car, created_at)
      SELECT o.id, o.client_id, split_part(COALESCE(u.name, u.first_name, ''), ' ', 1), o.washer_id,
        CASE WHEN o.washer_id IS NOT NULL THEN o.rating END, o.rating, o.review,
        concat_ws(' ', o.car->>'brand', NULLIF(o.car->>'model', '')), COALESCE(o.closed_at, o.created_at)
      FROM orders o LEFT JOIN users u ON u.id=o.client_id WHERE o.rating IS NOT NULL ON CONFLICT (order_id) DO NOTHING`);
    await q('UPDATE orders SET wash_rating=rating WHERE rating IS NOT NULL AND wash_rating IS NULL');
    await setFlag('migrated_reviews', true);
  }
  if (!(await getFlag('last_cleanup'))) await setFlag('last_cleanup', new Date().toISOString());
}

export async function getFlag(key) {
  const row = await one('SELECT value FROM settings WHERE key=$1', [key]);
  return row ? row.value : null;
}
export async function setFlag(key, value) {
  await q('INSERT INTO settings(key, value) VALUES($1,$2) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value',
    [key, JSON.stringify(value)]);
}
export async function getSettings() {
  return { ...DEFAULT_SETTINGS, ...(await getFlag('app') || {}) };
}
export async function audit(actor, action, details = '') {
  await q('INSERT INTO audit(actor, action, details) VALUES($1,$2,$3)', [actor, action, String(details).slice(0, 300)]);
}
export const closeDb = () => pool?.end();
