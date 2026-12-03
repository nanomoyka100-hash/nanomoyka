import { one, q } from './db.js';

const AVG = (col) => `SELECT round(avg(${col}),1)::float AS avg, count(${col})::int AS count FROM reviews`;
export const washStats = () => one(AVG('wash_rating'));
export const washerStats = (id) => one(`${AVG('washer_rating')} WHERE washer_id=$1`, [id]);
export const stars = ({ avg, count }) => `★ ${avg.toFixed(1)} (${count})`;

// Сколько оценок на каждую звезду: {1: n, …, 5: n}
export async function spread(col, where = 'true', params = []) {
  const rows = await q(`SELECT ${col} AS s, count(*)::int AS n FROM reviews WHERE ${col} IS NOT NULL AND ${where} GROUP BY 1`, params);
  return Object.fromEntries([1, 2, 3, 4, 5].map((s) => [s, rows.find((r) => r.s === s)?.n || 0]));
}
