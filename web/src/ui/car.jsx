// Фото машин: своё фото клиента, фото модели, пример кузова и только потом рисунок
import { useEffect, useMemo, useState } from 'react';
import SloshGauge from '../rb/SloshGauge/SloshGauge.jsx';
import { t, STAGES } from '../lib/format.js';
import { useStore } from '../lib/store.js';
import { REP, inCatalog, photoUrl, useCredit } from '../lib/photos.js';
import { cx } from './kit.jsx';

export const COLORS = {
  white: '#f4f6f7', black: '#1d2024', silver: '#c3cbd1', gray: '#737c83', blue: '#1d5fc4', sky: '#6cc3ee', red: '#cf2f36',
  green: '#27885a', yellow: '#f3c623', orange: '#ee7b25', brown: '#7a4b32', beige: '#d6c3a0', purple: '#6d48a8',
};

// Собственные упрощённые силуэты по типу кузова (без логотипов)
const SHAPES = {
  mini: { w: [98, 222], body: 'M64 108Q58 84 78 76L100 68Q116 34 144 32H210Q240 36 248 68L256 86Q262 102 254 108Z', glass: 'M114 68Q126 42 146 42H168V68ZM178 42H208Q230 45 237 68H178Z' },
  sedan: { w: [78, 244], body: 'M18 108Q14 86 36 80L84 70Q114 36 152 34L192 36Q222 42 248 70L292 80Q308 86 304 108Z', glass: 'M100 70Q120 44 150 43H162V70ZM172 43L191 44Q210 48 230 70H172Z' },
  crossover: { w: [78, 244], body: 'M20 108Q14 80 38 73L84 65Q110 26 144 25L222 27Q254 34 272 64Q306 70 304 108Z', glass: 'M101 63Q119 35 144 34H166V63ZM176 34H219Q240 39 254 63H176Z' },
  suv: { w: [78, 244], body: 'M20 108L18 78Q20 68 38 66L78 61L100 22Q104 17 114 17H260Q276 19 282 34L296 66Q306 72 304 108Z', glass: 'M92 60L108 28H158V60ZM168 28H212V60H168ZM222 28H259Q268 29 272 38L282 60H222Z' },
  minivan: { w: [78, 246], body: 'M20 108Q14 80 36 71L62 61Q94 19 130 17H268Q292 21 297 48L304 96Q304 108 292 108Z', glass: 'M79 60Q101 29 128 27H150V60ZM160 27H215V60H160ZM225 27H266Q282 31 285 60H225Z' },
  pickup: { w: [76, 248], body: 'M16 108V78Q18 68 36 66L72 61L96 27Q100 21 110 21H176Q188 23 190 34L194 65H298Q307 67 306 78V108Z', glass: 'M88 60L105 31H138V60ZM148 31H175Q179 32 180 38L183 60H148Z' },
};

export function CarArt({ category = 'sedan', color = 'white' }) {
  const s = SHAPES[category] || SHAPES.sedan;
  const fill = COLORS[color] || COLORS.white;
  return (
    <svg className="car-art" viewBox="0 0 320 142" aria-hidden="true">
      <ellipse cx="160" cy="133" rx="142" ry="6" opacity=".16" />
      <path d={s.body} fill={fill} stroke="#28404d" strokeOpacity=".5" strokeWidth="2" />
      <path d={s.glass} fill="#26485c" />
      {s.w.map((x) => <g key={x}><circle cx={x} cy="108" r="28" fill="#0e1519" /><circle cx={x} cy="108" r="13" fill="#cfd8de" /><circle cx={x} cy="108" r="4" fill="#56626a" /></g>)}
    </svg>
  );
}

const safeCategory = (c) => (REP[c] ? c : 'sedan');

// Список адресов по порядку: своё фото, модель, пример того же кузова
export function photoChain(car) {
  const [brand, model] = REP[safeCategory(car.category)];
  return [
    car.photoId && { url: `/photo/${car.photoId}`, own: true, alt: `${car.brand} ${car.model}` },
    inCatalog(car.brand, car.model) && { url: photoUrl(car.brand, car.model), key: `${car.brand}|${car.model}`, alt: `${car.brand} ${car.model}` },
    { url: photoUrl(brand, model), key: `${brand}|${model}`, sample: true, alt: `${brand} ${model}` },
  ].filter(Boolean);
}

export function CarPhoto({ car, credit, decor, className }) {
  useStore((s) => s.me?.photoVersion);
  const chain = photoChain(car);
  const id = chain.map((c) => c.url).join();
  const [state, setState] = useState({ id, at: 0, loaded: false });
  const now = state.id === id ? state : { id, at: 0, loaded: false };
  const shot = chain[now.at];
  const author = useCredit(credit && shot && !shot.own && now.loaded ? shot.key : null);
  if (!shot) return <span className={cx('shot drawn loaded', className)}><CarArt category={safeCategory(car.category)} color={car.color} /></span>;
  return (
    <span className={cx('shot', now.loaded && 'loaded', className)}>
      <img key={shot.url} src={shot.url} alt={shot.alt} loading="lazy"
        onLoad={() => setState({ id, at: now.at, loaded: true })} onError={() => setState({ id, at: now.at + 1, loaded: false })} />
      {shot.sample && !decor && <em>{t('sample')}</em>}
      {credit && author && <small className="credit">{author}</small>}
    </span>
  );
}

// Первый адрес из цепочки, который действительно открывается (для компонентов, которым нужна готовая картинка)
export function useReadyPhotos(cars) {
  const version = useStore((s) => s.me?.photoVersion);
  const id = cars.map((c) => `${c.brand}|${c.model}|${c.photoId || ''}`).join() + version;
  const [found, setFound] = useState({ id: '', list: [] });
  useEffect(() => {
    let alive = true;
    const load = (url) => new Promise((resolve) => { const img = new Image(); img.onload = () => resolve(true); img.onerror = () => resolve(false); img.src = url; });
    Promise.all(cars.map(async (car) => {
      for (const shot of photoChain(car)) if (await load(shot.url)) return { ...shot, car };
      return null;
    })).then((list) => { if (alive) setFound({ id, list: list.filter(Boolean) }); });
    return () => { alive = false; };
  }, [id]);
  return useMemo(() => (found.id === id ? found.list : null), [found, id]);
}

export const ColorChip = ({ color }) => <span className="colorchip"><i style={{ background: COLORS[color] || COLORS.white }} />{t(`col_${color}`)}</span>;

// Крупная картинка: своё фото как есть, чужое с подписью цвета машины клиента
export const CarPicture = ({ car }) => (
  <div className="framed"><CarPhoto car={car} credit={!car.photoId} />{!car.photoId && <ColorChip color={car.color} />}</div>
);

export const CarThumb = ({ car }) => <div className="thumb"><CarPhoto car={car} /></div>;

const LEVEL = { new: 4, accepted: 12, ready: 100, done: 100, cancelled: 0 };
const WASH = [28, 46, 64, 78, 92];
export const washLevel = (o) => (o.status === 'washing' ? WASH[Math.max(0, STAGES.indexOf(o.stage))] : LEVEL[o.status] ?? 0);

const many = (n) => Array.from({ length: n }, (_, i) => ({ '--x': `${(i * 61 + 7) % 92 + 3}%`, '--y': `${(i * 37) % 62}%`, '--d': `${-((i * 0.31) % 2.2).toFixed(2)}s`, '--s': `${10 + (i * 7) % 18}px` }));
const Fx = ({ kind, n }) => <div className={`fx ${kind}`} aria-hidden="true">{many(n).map((style, i) => <i key={i} style={style} />)}</div>;
const EFFECTS = { rinse: [['drops', 24]], foam: [['foam', 26]], wash: [['foam', 14], ['bubble', 8]], interior: [['spark', 7]], dry: [['wind', 12]] };

// Бокс мойки: фото машины, эффекты текущего этапа и бак, который наполняется по ходу работы
export function WashBay({ order, credit = true, children }) {
  const theme = useStore((s) => s.theme);
  const { status, stage, car } = order;
  const label = status === 'washing' && stage ? t(`sg_${stage}`) : t(`st_${status}`);
  const effects = status === 'washing' ? EFFECTS[stage] || [] : status === 'ready' || status === 'done' ? [['spark', 10]] : status === 'new' ? [] : [['bubble', 5]];
  return (
    <div className="bay-row">
      <div className={cx('bay', status)}>
        {children || <CarPhoto car={car} credit={credit} />}
        {effects.map(([kind, n]) => <Fx key={kind} kind={kind} n={n} />)}
        <span className="bay-label">{label}</span>
      </div>
      <SloshGauge className="tank" value={washLevel(order)} width={54} height={180} radius={18} ticks={5} unit="%" ariaLabel={t('washProgress')}
        liquidColor={status === 'ready' || status === 'done' ? '#ff6a00' : '#1f7bff'} glassColor={theme === 'dark' ? '#142450' : '#dce7fb'} />
    </div>
  );
}
