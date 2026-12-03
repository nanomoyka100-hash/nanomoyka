import { q, one } from '../db.js';
import { route } from '../router.js';
import { CATEGORIES } from '../catalog.js';
import { createOrder, listOrders, getOrder, view, cancel, acknowledge } from '../orders.js';
import { fail, text, int } from '../util.js';

export const COLORS = ['white', 'black', 'silver', 'gray', 'blue', 'sky', 'red', 'green', 'yellow', 'orange', 'brown', 'beige', 'purple'];

const carView = (c) => ({ id: c.id, brand: c.brand, model: c.model, category: c.category, color: c.color, plate: c.plate, photoId: c.photo_id });

async function carInput(user, b) {
  const brand = text(b.brand, 40), model = text(b.model, 40);
  const plate = String(b.plate ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!brand) fail('bad_brand');
  if (!CATEGORIES.includes(b.category)) fail('bad_category');
  if (!COLORS.includes(b.color)) fail('bad_color');
  if (plate.length < 4 || plate.length > 10) fail('bad_plate');
  let photoId = null;
  if (b.photoId) {
    photoId = text(b.photoId, 64);
    if (!(await one('SELECT 1 AS x FROM photos WHERE id=$1 AND user_id=$2', [photoId, user.id]))) fail('bad_photo');
  }
  return [brand, model, b.category, b.color, plate, photoId];
}
const unique = (e) => { if (e.code === '23505') fail('plate_exists'); throw e; };

export async function insertCar(user, body) {
  const values = await carInput(user, body);
  // Повторная отправка формы регистрации не должна падать на дубле номера.
  const same = await one('SELECT id FROM cars WHERE user_id=$1 AND plate=$2 AND NOT deleted', [user.id, values[4]]);
  if (same && !user.role) await q('UPDATE cars SET deleted=true WHERE id=$1', [same.id]);
  const count = await one('SELECT count(*)::int AS n FROM cars WHERE user_id=$1 AND NOT deleted', [user.id]);
  if (count.n >= 10) fail('too_many');
  const row = await one(
    'INSERT INTO cars(user_id, brand, model, category, color, plate, photo_id) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *',
    [user.id, ...values]).catch(unique);
  return carView(row);
}

route('GET', '/api/cars', 'client', async ({ user }) =>
  (await q('SELECT * FROM cars WHERE user_id=$1 AND NOT deleted ORDER BY id', [user.id])).map(carView));
route('POST', '/api/cars', 'client', ({ user, body }) => insertCar(user, body));
route('PUT', '/api/cars/:id', 'client', async ({ user, body, params }) => {
  const values = await carInput(user, body);
  const row = await one(
    `UPDATE cars SET brand=$3, model=$4, category=$5, color=$6, plate=$7, photo_id=$8
     WHERE id=$1 AND user_id=$2 AND NOT deleted RETURNING *`,
    [int(params[0], 1, 2147483647), user.id, ...values]).catch(unique);
  return row ? carView(row) : fail('car_not_found', 404);
});
route('DELETE', '/api/cars/:id', 'client', async ({ user, params }) => {
  await q('UPDATE cars SET deleted=true WHERE id=$1 AND user_id=$2', [int(params[0], 1, 2147483647), user.id]);
  return { ok: true };
});

route('GET', '/api/orders', 'client', ({ user }) =>
  listOrders({ ...user, isStaff: false }, 'o.client_id=$1', [user.id], 'ORDER BY o.id DESC LIMIT 60'));
route('POST', '/api/orders', 'client', async ({ user, body }) => view(await createOrder(user, body), user));

route('GET', '/api/orders/:id', 'active', async ({ user, params }) => {
  const o = await getOrder(params[0]);
  if (String(o.client_id) !== user.id && !user.isStaff) fail('not_found', 404);
  return view(o, user);
});

const own = async (user, id) => {
  const o = await getOrder(id);
  if (String(o.client_id) !== user.id) fail('not_found', 404);
  return o;
};
route('POST', '/api/orders/:id/ack', 'client', async ({ user, params }) => {
  const o = await own(user, params[0]);
  await acknowledge(user.id, o.id);
  return { ok: true };
});
route('POST', '/api/orders/:id/cancel', 'client', async ({ user, params, body }) => {
  const o = await own(user, params[0]);
  await cancel(user, o.id, body.reason);
  return { ok: true };
});
