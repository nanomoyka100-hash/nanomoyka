import { q, one, audit } from '../db.js';
import { route } from '../router.js';
import { isCatalogModel, nextPhoto, saveManual, bumpVersion } from '../carphotos.js';
import { parseImage } from './common.js';
import { emit } from '../realtime.js';
import { fail, text } from '../util.js';

// Авторы и лицензии фото (требование свободных лицензий)
route('GET', '/api/photo-credits', 'active', () => q(
  `SELECT key, author, license, source_url AS url FROM car_photos WHERE data IS NOT NULL AND NOT manual ORDER BY key`));

route('GET', '/api/owner/car-photos', 'owner', () => q(
  `SELECT key, data IS NOT NULL AS has, manual FROM car_photos`));

route('POST', '/api/owner/car-photos', 'owner', async ({ user, body }) => {
  const brand = text(body.brand, 40), model = text(body.model, 40);
  if (!(await isCatalogModel(brand, model))) fail('not_found', 404);
  const key = `${brand}|${model}`;
  if (body.action === 'upload') {
    const { mime, data } = parseImage(body.dataUrl);
    await saveManual(key, mime, data);
  } else if (body.action === 'next') {
    const ok = await nextPhoto(brand, model).catch(() => fail('photo_source'));
    if (!ok) fail('no_photo');
  } else if (body.action === 'reset') {
    await one('DELETE FROM car_photos WHERE key=$1', [key]);
  } else fail('bad_input');
  await bumpVersion();
  await audit(user.id, `photo.${body.action}`, key);
  emit({ type: 'me' }, { all: true });
  return { ok: true };
});
