// Формы: контакты и машина (у каждого поля есть подсказка)
import { useState } from 'react';
import { api } from '../lib/api.js';
import { tg, haptic } from '../lib/tg.js';
import { getState, useStore } from '../lib/store.js';
import { t, formatPhone, CATEGORIES } from '../lib/format.js';
import { compress, REP } from '../lib/photos.js';
import { toast, showError } from '../lib/ui-actions.js';
import { Button, Chips, Field, Input, Plate, cx } from '../ui/kit.jsx';
import { CarPhoto, CarPicture, COLORS } from '../ui/car.jsx';
import * as I from '../ui/icons.jsx';

export const contactsOf = (user) => ({ name: user.name || user.firstName || '', phone: formatPhone(user.phone || '+998') });

export function checkContacts(v) {
  if (v.name.trim().length < 2) return { name: t('e_bad_name') };
  const digits = v.phone.replace(/\D/g, '');
  if (digits.length < 9 || (digits.startsWith('998') && digits.length !== 12)) return { phone: t('e_bad_phone') };
  return null;
}

export function ContactFields({ value, onChange, errors }) {
  // Контакт приходит боту отдельным сообщением, поэтому ждём, пока сервер его сохранит
  const fromTelegram = () => new Promise((resolve) => {
    tg.requestContact(async (shared) => {
      for (let i = 0; shared && i < 8; i++) {
        await new Promise((r) => setTimeout(r, 900));
        const me = await api('/me').catch(() => null);
        if (me?.user.phoneVerified) { onChange({ phone: formatPhone(me.user.phone) }); break; }
      }
      resolve();
    });
  });
  const typePhone = (text, e) => onChange({ phone: e.nativeEvent.inputType?.startsWith('delete') ? text : formatPhone(text) });
  return (
    <>
      <Field label={t('name')} hint={t('hName')} error={errors?.name}>
        <Input name="name" maxLength={60} autoComplete="name" value={value.name} onChange={(name) => onChange({ name })} />
      </Field>
      <Field label={t('phone')} hint={t('hPhone')} error={errors?.phone} group>
        <Input name="phone" type="tel" inputMode="tel" autoComplete="tel" aria-label={t('phone')} value={value.phone} onChange={typePhone} />
        {tg?.initData && tg.isVersionAtLeast?.('6.9') && <Button size="sm" tone="blue" icon={I.Mobile} onClick={fromTelegram}>{t('fromTg')}</Button>}
      </Field>
    </>
  );
}

// Подсказки находят марку и по-русски, и с частыми опечатками
const ALIASES = {
  Chevrolet: 'шевроле шеви', BYD: 'бид бюд', Chery: 'чери cherry черри', Jetour: 'жетур джетур', 'Li Auto': 'ли лисян lixiang', Kia: 'киа', Hyundai: 'хендай хундай хюндай', Toyota: 'тойота', BMW: 'бмв', 'Mercedes-Benz': 'мерседес мерс mers', Audi: 'ауди', Lexus: 'лексус', Volkswagen: 'фольксваген', Skoda: 'шкода', Haval: 'хавал хавейл', Tank: 'танк', Changan: 'чанган', Deepal: 'дипал', Geely: 'джили', Zeekr: 'зикр', Exeed: 'эксид', Omoda: 'омода', Jaecoo: 'джейку', Leapmotor: 'липмотор', Xpeng: 'икспенг', Xiaomi: 'сяоми', Voyah: 'воя', Hongqi: 'хунчи', Dongfeng: 'донгфенг', Nissan: 'ниссан', Mitsubishi: 'мицубиси митсубиси', Mazda: 'мазда', Honda: 'хонда', Tesla: 'тесла', Porsche: 'порше', 'Land Rover': 'лендровер', Volvo: 'вольво', Ford: 'форд', Daewoo: 'дэу деу', Ravon: 'равон', Lada: 'лада ваз', GAZ: 'газ волга', UAZ: 'уаз', Isuzu: 'исузу', Infiniti: 'инфинити', Genesis: 'генезис',
};
const brandsList = () => getState().catalog?.brands || [];
const findBrand = (v) => {
  const s = v.trim().toLowerCase();
  return brandsList().find((b) => b.name.toLowerCase() === s || (ALIASES[b.name] || '').split(' ').includes(s));
};
const matchBrands = (v) => {
  const s = v.trim().toLowerCase();
  if (!s || findBrand(v)) return brandsList().slice(0, 14);
  return brandsList().filter((b) => `${b.name} ${ALIASES[b.name] || ''}`.toLowerCase().includes(s)).slice(0, 14);
};

export const newCar = (car) => ({ brand: '', model: '', category: 'sedan', color: 'white', plate: '', photoId: null, ...car });

// Возвращает готовые данные машины или ошибки по полям
export function checkCar(v) {
  if (v.uploading) { toast(t('uploading')); return {}; }
  const brand = findBrand(v.brand)?.name || v.brand.trim();
  if (!brand) return { errors: { brand: t('e_bad_brand') } };
  const n = v.plate.replace(/\s/g, '');
  if (n.length < 4 || n.length > 10) return { errors: { plate: t('e_bad_plate') } };
  const { uploading, ...car } = v;
  return { car: { ...car, brand, model: v.model.trim() } };
}

export function CarForm({ value: v, onChange, errors }) {
  useStore((s) => s.catalog);
  const [shown, setShown] = useState(null);
  const brand = findBrand(v.brand);
  const models = brand?.models || [];
  const typed = v.model.trim().toLowerCase();
  const exact = models.some(([m]) => m.toLowerCase() === typed);
  const set = (patch) => onChange((old) => ({ ...old, ...patch }));
  const upload = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    set({ uploading: true });
    toast(t('uploading'));
    try { set({ photoId: (await api('/photos', 'POST', { dataUrl: await compress(file) })).id, uploading: false }); }
    catch (err) { set({ uploading: false }); showError(err); }
  };
  const typeModel = (model) => {
    const hit = models.find(([m]) => m.toLowerCase() === model.trim().toLowerCase());
    set(hit ? { model, category: hit[1] } : { model });
  };
  return (
    <div className="stack">
      <div className="preview">
        <CarPicture car={v} />
        <Plate value={v.plate} />
      </div>
      <Field label={t('brand')} hint={t('hBrand')} error={errors?.brand} group>
        <Input name="brand" maxLength={40} autoComplete="off" placeholder="Chevrolet" aria-label={t('brand')} value={v.brand} onChange={(text) => set({ brand: text })} />
        <Chips scroll value={brand?.name} options={matchBrands(v.brand).map((b) => ({ value: b.name, label: b.name }))}
          onChange={(name) => set(brand?.name === name ? { brand: name } : { brand: name, model: '' })} />
      </Field>
      <Field label={t('model')} hint={t('hModel')} group>
        <Input name="model" maxLength={40} autoComplete="off" placeholder="Cobalt" aria-label={t('model')} value={v.model} onChange={typeModel} />
        <Chips scroll value={models.find(([m]) => m.toLowerCase() === typed)?.[0]}
          options={models.filter(([m]) => exact || m.toLowerCase().includes(typed)).map(([m]) => ({ value: m, label: m }))}
          onChange={(m) => set({ model: m, category: models.find(([name]) => name === m)[1] })} />
      </Field>
      <Field label={t('category')} hint={t('hCategory')} group>
        <div className="tiles">
          {CATEGORIES.map((c) => (
            <button type="button" key={c} className={cx('tile', v.category === c && 'on')} aria-pressed={v.category === c} onClick={() => { haptic(); set({ category: c }); }}>
              <CarPhoto car={{ brand: REP[c][0], model: REP[c][1], category: c }} decor />
              <span>{t(`c_${c}`)}</span>
            </button>
          ))}
        </div>
      </Field>
      <Field label={t('color')} hint={t('hColor')} group>
        <div className="swatches">
          {Object.entries(COLORS).map(([k, c]) => (
            <button type="button" key={k} className={cx('swatch', v.color === k && 'on')} style={{ '--c': c }} title={t(`col_${k}`)} aria-label={t(`col_${k}`)} aria-pressed={v.color === k}
              onClick={() => { haptic(); set({ color: k }); setShown(k); }} />
          ))}
        </div>
        <span className="color-name" key={shown}>{t(`col_${v.color}`)}</span>
      </Field>
      <Field label={t('plate')} hint={t('hPlate')} error={errors?.plate}>
        <Input name="plate" className="plate-input" maxLength={14} autoCapitalize="characters" autoComplete="off" placeholder="01 A 123 BC" value={v.plate}
          onChange={(text) => set({ plate: text.toUpperCase().replace(/[^A-Z0-9 ]/g, '') })} />
      </Field>
      <Field label={t('photo')} hint={t('hPhoto')} group>
        <div className="row wrap">
          <label className={cx('btn btn-blue btn-sm', v.uploading && 'busy')}><I.Camera aria-hidden="true" />{t('addPhoto')}<input type="file" accept="image/*" hidden onChange={upload} /></label>
          {v.photoId && <Button size="sm" tone="danger" icon={I.Trash} onClick={() => set({ photoId: null })}>{t('removePhoto')}</Button>}
        </div>
      </Field>
    </div>
  );
}
