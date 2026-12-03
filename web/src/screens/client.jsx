// Разделы клиента: главная с живым трекером, запись и гараж
import { useEffect, useMemo, useState } from 'react';
import BorderGlow from '../rb/BorderGlow/BorderGlow.jsx';
import ElectricBorder from '../rb/ElectricBorder/ElectricBorder.jsx';
import HoloCard from '../rb/HoloCard/HoloCard.jsx';
import SplitFlapText from '../rb/SplitFlapText/SplitFlapText.jsx';
import TiltedCard from '../rb/TiltedCard/TiltedCard.jsx';
import CircularCarousel from '../rb/CircularCarousel/CircularCarousel.jsx';
import LogoLoop from '../rb/LogoLoop/LogoLoop.jsx';
import BounceCards from '../rb/BounceCards/BounceCards.jsx';
import { api, fail } from '../lib/api.js';
import { getState, setState, useStore } from '../lib/store.js';
import { useResource } from '../lib/sync.js';
import { go } from '../lib/session.js';
import { t, tr, money, when, ACTIVE, STAGES } from '../lib/format.js';
import { REP, useCredit } from '../lib/photos.js';
import { openSheet, toast, confetti } from '../lib/ui-actions.js';
import { haptic } from '../lib/tg.js';
import { Badge, Button, Card, ContactBar, Cta, Empty, Field, Head, Input, Lines, Note, Num, Plate, RatingChip, Stars, StarsInput, StarAction, TextArea, Tip, Chips, cx, revealError } from '../ui/kit.jsx';
import { CarPhoto, CarPicture, CarThumb, ColorChip, WashBay, useReadyPhotos } from '../ui/car.jsx';
import { Loaded } from '../ui/view.jsx';
import { confirmHold } from '../ui/overlays.jsx';
import { Steps } from './shared.jsx';
import { washerSheet, overviewSheet } from './reviews.jsx';
import { CarForm, checkCar, newCar } from './forms.jsx';
import * as I from '../ui/icons.jsx';

const emptyBooking = () => ({ carId: null, services: [], when: 'now', custom: '', comment: '' });
let draft = emptyBooking();
const celebrated = new Set();

// Карусель настоящих фото; подпись автора меняется вместе с передней машиной
const SHOWCASE = [['BYD', 'Seal', 'sedan'], ...Object.entries(REP).map(([category, [brand, model]]) => [brand, model, category])]
  .map(([brand, model, category]) => ({ brand, model, category }));
export function Showcase() {
  const ready = useReadyPhotos(SHOWCASE);
  const theme = useStore((s) => s.theme);
  const [index, setIndex] = useState(0);
  const photos = useMemo(() => {
    const seen = new Set();
    return (ready || []).filter((p) => !seen.has(p.url) && seen.add(p.url));
  }, [ready]);
  const items = useMemo(() => photos.map((p) => ({ src: p.url, alt: p.alt, title: p.alt })), [photos]);
  const author = useCredit(photos[index]?.key);
  if (photos.length < 3) return <div className="showcase single"><CarPhoto car={SHOWCASE[0]} credit decor /></div>;
  return (
    <div className="showcase">
      <div className="showcase-stage">
        <CircularCarousel items={items} preset="cylinder" cardWidth={210} aspectRatio={1.5} gap={18} speed={11} cornerRadius={18}
          fadeColor={theme === 'dark' ? '#050b1f' : '#eef4ff'} depthFade={0.5} focusOnClick onChange={setIndex} />
      </div>
      <small className="showcase-credit">{photos[index]?.alt}{author && ` ${author}`}</small>
    </div>
  );
}

export function BrandLoop() {
  const catalog = useStore((s) => s.catalog);
  const logos = useMemo(() => (catalog?.brands || []).map((b) => ({ node: <span className="brand-pill">{b.name}</span>, ariaLabel: b.name })), [catalog]);
  if (!logos.length) return null;
  return <div className="brand-loop"><LogoLoop logos={logos} speed={34} gap={10} logoHeight={34} fadeOut={false} draggable={false} ariaLabel={t('anyBrand')} /></div>;
}

// Кто моет машину: рейтинг, отзывы и кнопки связи
function WasherCard({ washer: w }) {
  return (
    <div className="washer-card">
      <div className="row">
        <span className="avatar" aria-hidden="true">{(w.name || '?').slice(0, 1).toUpperCase()}</span>
        <div className="grow"><div className="hint">{t('yourWasher')}</div><b>{w.name || '—'}</b></div>
        <button type="button" className="plain" onClick={() => washerSheet(w.id)}><RatingChip avg={w.rating} count={w.count} /><small>{t('reviews')} ›</small></button>
      </div>
      <ContactBar person={w} />
    </div>
  );
}

// Чистая машина «блестит»: фото на голографической карточке
function ShinyCar({ car }) {
  const list = useMemo(() => [car], [car.brand, car.model, car.photoId, car.category]);
  const ready = useReadyPhotos(list);
  const shot = ready?.[0];
  const author = useCredit(shot && !shot.own ? shot.key : null);
  if (!shot) return <CarPhoto car={car} credit />;
  return (
    <div className="holo-wrap">
      <HoloCard image={shot.url} alt={shot.alt} preset="glitter" intensity={0.5} frame={3} width={Math.min(innerWidth - 72, 360)} radius={18} tiltMax={9} />
      {shot.sample && <small className="hint">{t('sample')}</small>}
      {author && <small className="hint">{author}</small>}
    </div>
  );
}

function Tracker({ order: o, refresh }) {
  const theme = useStore((s) => s.theme);
  const ready = o.status === 'ready';
  const cancel = async () => {
    if (!(await confirmHold(t('cancelQ'), () => t('cancelOrder')))) return;
    await api(`/orders/${o.id}/cancel`, 'POST', {});
    await refresh();
  };
  const ack = async () => { await api(`/orders/${o.id}/ack`, 'POST'); haptic('success'); toast(t('ackOk'), 'good'); await refresh(); };
  const body = (
    <article className="tracker stack" data-order={o.id} data-status={o.status}>
      <div className="row between"><h3>{t('order', { id: o.id })}</h3><Badge status={o.status} /></div>
      {ready && (
        <>
          <div className="center"><h2 className="ready-title">{t('readyTitle')}</h2>{!o.ackAt && <p className="hint">{t('readySub')}</p>}</div>
          {o.ackAt ? <Note icon={I.CheckCircle} tone="good">{t('ackOk')}</Note> : <Cta className="wide" icon={I.Check} onClick={ack}>{t('gotIt')}</Cta>}
        </>
      )}
      {ready ? <ShinyCar car={o.car} /> : <WashBay order={o} />}
      <div className="row between wrap"><div><b>{o.car.brand} {o.car.model}</b><br /><ColorChip color={o.car.color} /></div><Plate value={o.car.plate} /></div>
      <Steps order={o} />
      {o.status === 'washing' && (
        <div className="stage-line"><div className="stage-dots">{STAGES.map((s, i) => <i key={s} className={cx(i <= STAGES.indexOf(o.stage) && 'on')} />)}</div><b>{t(`sg_${o.stage}`)}…</b></div>
      )}
      {o.status === 'new' && o.queuePos > 0 && (
        <div className="queue"><span>{t('queueLabel')}</span>
          <SplitFlapText text={String(o.queuePos).padStart(2, '0')} padTo={2} loop={false} fontSize={46} gap={5} tileColor={theme === 'dark' ? '#0b2a73' : '#061230'} textColor="#ffa21f" />
        </div>
      )}
      {(o.status === 'new' || o.status === 'accepted') && <div className="hint">{t('estimate', { n: o.duration })}</div>}
      {o.scheduledAt && !ready && <div className="meta"><I.Clock aria-hidden="true" />{when(o.scheduledAt)}</div>}
      {o.washer && o.status !== 'new' && <WasherCard washer={o.washer} />}
      <Lines items={o.items} total={o.total} name={tr} />
      {(o.status === 'new' || o.status === 'accepted') && <Button size="sm" tone="danger" onClick={cancel}>{t('cancelOrder')}</Button>}
    </article>
  );
  if (ready && !o.ackAt) {
    return <ElectricBorder color="#ff6a00" glowColor="#ffa21f" borderRadius={26} theme={theme} chaos={0.4} thickness={2}><div className="panel">{body}</div></ElectricBorder>;
  }
  return <ActiveFrame>{body}</ActiveFrame>;
}

const GLOW = ['#ff6a00', '#38a3ff', '#0b55e0'];
export function ActiveFrame({ children }) {
  const theme = useStore((s) => s.theme);
  return (
    <BorderGlow className="active-frame" animated backgroundColor={theme === 'dark' ? '#0b1638' : '#ffffff'} borderRadius={26} glowRadius={18} glowColor="24 100 58" colors={GLOW} fillOpacity={theme === 'dark' ? 0.25 : 0.1}>
      {children}
    </BorderGlow>
  );
}

// Две оценки: мойщику и мойке
function RateForm({ order, refresh, close }) {
  const [score, setScore] = useState({ washer: 0, wash: 0 });
  const [review, setReview] = useState('');
  const rows = [order.washer && ['washer', t('rateWasher', { name: order.washer.name || '' })], ['wash', t('rateWash', { name: getState().me.settings.washName })]].filter(Boolean);
  const send = async () => {
    await api(`/orders/${order.id}/rate`, 'POST', { washerRating: score.washer || undefined, washRating: score.wash, review });
    close(); toast(t('thanks'), 'good'); confetti();
    const { wash } = await api('/reviews/summary');
    setState((s) => ({ me: { ...s.me, washRating: wash } }));
    await refresh();
  };
  return (
    <div className="stack">
      {rows.map(([who, label]) => <StarsInput key={who} label={label} value={score[who]} onChange={(n) => setScore((s) => ({ ...s, [who]: n }))} />)}
      <div className="hint">{t('hStars')}</div>
      <Field label={t('review')} hint={t('hReview')}><TextArea maxLength={300} value={review} onChange={setReview} /></Field>
      <Cta className="wide" disabled={rows.some(([who]) => !score[who])} onClick={send}>{t('send')}</Cta>
    </div>
  );
}

function PastOrder({ order: o, refresh }) {
  const repeat = () => { draft = { ...emptyBooking(), carId: o.car.id, services: o.items.map((i) => i.id) }; go('book'); };
  const rate = () => openSheet(() => t('rate'), (close) => <RateForm order={o} refresh={refresh} close={close} />);
  return (
    <article className="row-card past" data-order={o.id}>
      <div className="row top-align">
        <CarThumb car={o.car} />
        <div className="grow">
          <div className="row between wrap"><b>{t('order', { id: o.id })}</b><Badge status={o.status} /></div>
          <div className="hint">{when(o.createdAt)}, {money(o.total)}</div>
          <div className="small">{o.items.map((i) => tr(i.name)).join(', ')}</div>
          {o.cancelReason && <div className="hint">{o.cancelReason}</div>}
        </div>
      </div>
      <div className="past-extra">
        {o.status === 'done' && o.washRating > 0 && (
          <div className="rated">{o.rating > 0 && o.washer && <span>{t('washer')} <Stars n={o.rating} /></span>}<span>{t('washShort')} <Stars n={o.washRating} /></span></div>
        )}
        {o.status === 'done' && o.washer && (o.washer.phone || o.washer.username) && (
          <><div className="small">{t('washer')}: <b>{o.washer.name}</b></div><ContactBar person={o.washer} /></>
        )}
        <div className="row wrap">
          <Button size="sm" icon={I.Repeat} onClick={repeat}>{t('repeat')}</Button>
          {o.status === 'done' && !o.washRating && <Button size="sm" tone="orange" icon={I.Star} onClick={rate}>{t('rate')}</Button>}
        </div>
      </div>
    </article>
  );
}

export function HomeView() {
  const me = useStore((s) => s.me);
  const res = useResource(() => api('/orders'), [], { live: true });
  useEffect(() => {
    for (const o of res.data || []) if (o.status === 'ready' && !o.ackAt && !celebrated.has(o.id)) { celebrated.add(o.id); confetti(); haptic('success'); }
  }, [res.data]);
  const { settings, user, washRating } = me;
  return (
    <>
      <h1>{t('hello', { name: user.name || user.firstName })}</h1>
      <Loaded res={res}>{(orders) => {
        const active = orders.filter((o) => ACTIVE.includes(o.status)).sort((a, b) => (b.status === 'ready') - (a.status === 'ready') || b.id - a.id);
        const past = orders.filter((o) => !ACTIVE.includes(o.status)).slice(0, 15);
        return (
          <div className="stack">
            {!user.botOk && <Note icon={I.BellOff} tone="warn">{t('botOff')}</Note>}
            {!settings.isOpen && <Note icon={I.Closed} tone="warn">{t('closedNow')}</Note>}
            {active.map((o) => <Tracker key={o.id} order={o} refresh={res.refresh} />)}
            {!active.length && (
              <section className="hero">
                <Showcase />
                <h2>{t('welcome')}</h2>
                <p className="muted">{t('welcomeSub')}</p>
                <Cta className="wide" icon={I.Drop} onClick={() => go('book')}>{t('bookNow')}</Cta>
              </section>
            )}
            {active.length > 0 && <StarAction className="wide" icon={I.Drop} onClick={() => go('book')}>{t('bookNow')}</StarAction>}
            <button type="button" className="row-card tap wash-rating" onClick={() => { haptic(); overviewSheet(); }}>
              <b className="grow">{t('washRating')}</b><RatingChip avg={washRating?.avg} count={washRating?.count} /><I.Right aria-hidden="true" />
            </button>
            <Tip id="home" text="tipHome" />
            {past.length > 0 && <><Head title={t('history')} /><div className="list">{past.map((o) => <PastOrder key={o.id} order={o} refresh={res.refresh} />)}</div></>}
          </div>
        );
      }}</Loaded>
    </>
  );
}

function CarSheet({ car, done, close }) {
  const [value, setValue] = useState(() => newCar(car));
  const [errors, setErrors] = useState(null);
  const save = async () => {
    const result = checkCar(value);
    setErrors(result.errors || null);
    if (result.errors) { haptic('error'); revealError(); }
    if (!result.car) return;
    const saved = await api(car ? `/cars/${car.id}` : '/cars', car ? 'PUT' : 'POST', result.car);
    close(); toast(t('saved'), 'good'); await done(saved);
  };
  const remove = async () => {
    if (!(await confirmHold(t('delCarQ'), () => t('delete')))) return;
    await api(`/cars/${car.id}`, 'DELETE'); close(); toast(t('deleted')); await done();
  };
  return (
    <div className="stack">
      <CarForm value={value} onChange={setValue} errors={errors} />
      <Cta className="wide" icon={I.Check} onClick={save}>{t('save')}</Cta>
      {car && <Button tone="danger" icon={I.Trash} onClick={remove}>{t('delete')}</Button>}
    </div>
  );
}
const carSheet = (car, done) => openSheet(() => t(car ? 'editCar' : 'addCar'), (close) => <CarSheet car={car} done={done} close={close} />);

// Три разные машины веером, когда гараж ещё пуст
function CarFan() {
  const ready = useReadyPhotos(SHOWCASE.slice(0, 3));
  const images = useMemo(() => (ready || []).map((p) => p.url), [ready]);
  const author = useCredit(ready?.[1]?.key);
  if (images.length < 3) return null;
  return <div className="fan"><BounceCards images={images} containerWidth={270} containerHeight={150} cardSize={120} spread={62} borderWidth={4} radius={18} pushDistance={50} />{author && <small className="hint">{author}</small>}</div>;
}

function NoCars({ onAdd }) {
  return <Empty icon={I.Car} text={t('needCar')}><CarFan /><Cta icon={I.Plus} onClick={onAdd}>{t('addCar')}</Cta></Empty>;
}

const TIMES = [['now', 'now'], ['1h', 'in1h'], ['3h', 'in3h'], ['tm', 'tomorrow'], ['custom', 'pickTime']];

function BookForm({ cars, refresh }) {
  const catalog = useStore((s) => s.catalog);
  const open = useStore((s) => s.me.settings.isOpen);
  const [b, setB] = useState(draft);
  const set = (patch) => setB((old) => (draft = { ...old, ...patch }));
  if (!cars.length) return <NoCars onAdd={() => carSheet(null, async (saved) => { set({ carId: saved?.id }); await refresh(); })} />;
  const car = cars.find((c) => c.id === b.carId) || cars[0];
  const { services } = catalog;
  const chosen = services.filter((s) => b.services.includes(s.id));
  const total = chosen.reduce((a, s) => a + (s.prices[car.category] || 0), 0);
  const minutes = chosen.reduce((a, s) => a + s.duration, 0);
  const toggle = (id) => { haptic(); set({ services: b.services.includes(id) ? b.services.filter((x) => x !== id) : [...b.services, id] }); };
  const submit = async () => {
    let at = null;
    const hours = { '1h': 1, '3h': 3 }[b.when];
    if (hours) at = new Date(Date.now() + hours * 3600000);
    if (b.when === 'tm') { at = new Date(Date.now() + 86400000); at.setHours(10, 0, 0, 0); }
    if (b.when === 'custom') {
      at = new Date(b.custom);
      if (!b.custom || Number.isNaN(at.getTime())) throw fail('bad_time');
    }
    await api('/orders', 'POST', { carId: car.id, serviceIds: chosen.map((s) => s.id), scheduledAt: at?.toISOString(), comment: b.comment });
    draft = emptyBooking();
    toast(t('orderSent'), 'good'); haptic('success'); confetti();
    go('home');
  };
  return (
    <div className="stack">
      <Tip id="book" text="tipBook" />
      <Head title={t('stepCar')}><Button size="sm" icon={I.Plus} onClick={() => carSheet(null, async (saved) => { set({ carId: saved?.id }); await refresh(); })}>{t('add')}</Button></Head>
      {cars.length > 1 && <Chips scroll value={car.id} onChange={(carId) => set({ carId })} options={cars.map((c) => ({ value: c.id, label: `${c.brand} ${c.model}, ${c.plate}` }))} />}
      <div className="preview"><CarPicture car={car} /><div className="row between wrap"><b>{car.brand} {car.model}, {t(`c_${car.category}`)}</b><Plate value={car.plate} /></div></div>
      <Head title={t('stepServices')} />
      <div className="list">
        {services.map((s) => {
          const on = b.services.includes(s.id);
          return (
            <button type="button" key={s.id} className={cx('row-card tap service', on && 'on')} aria-pressed={on} onClick={() => toggle(s.id)}>
              <span className="emoji" aria-hidden="true">{s.icon}</span>
              <span className="grow"><b>{tr(s.name)}</b><span className="hint block">{tr(s.descr)}</span><span className="price">{money(s.prices[car.category])}</span><span className="hint"> {s.duration} {t('min')}</span></span>
              <span className="check" aria-hidden="true"><I.Check /></span>
            </button>
          );
        })}
      </div>
      <Head title={t('stepTime')} />
      <Chips value={b.when} options={TIMES.map(([value, label]) => ({ value, label: t(label) }))} onChange={(v) => set({ when: v })} />
      {b.when === 'custom' && <Input type="datetime-local" aria-label={t('pickTime')} value={b.custom} onChange={(custom) => set({ custom })} />}
      <div className="hint">{t('hTime')}</div>
      <Field label={t('comment')} hint={t('hComment')}><TextArea maxLength={300} value={b.comment} onChange={(comment) => set({ comment })} /></Field>
      <div className="checkout">
        <div className="grow">
          <div className="hint">{chosen.length ? `${t('total')}, ${minutes} ${t('min')}` : t('chooseServices')}</div>
          <div className="checkout-sum"><Num value={total} size={total >= 1_000_000 ? 22 : 27} /><span>{t('cur')}</span></div>
        </div>
        <Cta disabled={!chosen.length || !open} onClick={submit}>{t('sendOrder')}</Cta>
      </div>
    </div>
  );
}

export function BookView() {
  const res = useResource(() => api('/cars'), []);
  return <><h1>{t('bookNow')}</h1><Loaded res={res}>{(cars) => <BookForm cars={cars} refresh={res.refresh} />}</Loaded></>;
}

export function GarageView() {
  const res = useResource(() => api('/cars'), []);
  return (
    <>
      <h1>{t('garage')}</h1>
      <Loaded res={res}>{(cars) => (
        <div className="stack">
          <Tip id="garage" text="tipGarage" />
          {cars.map((c) => (
            <TiltedCard key={c.id} depth={10}>
              <Card className="garage-car" data-car={c.id} onClick={() => carSheet(c, res.refresh)}>
                <CarPicture car={c} />
                <div className="row between wrap"><div><h3>{c.brand} {c.model}</h3><span className="hint">{t(`col_${c.color}`)}, {t(`c_${c.category}`)}</span></div><Plate value={c.plate} /></div>
              </Card>
            </TiltedCard>
          ))}
          {!cars.length ? <NoCars onAdd={() => carSheet(null, res.refresh)} /> : <Cta className="wide" icon={I.Plus} onClick={() => carSheet(null, res.refresh)}>{t('addCar')}</Cta>}
          <BrandLoop />
        </div>
      )}</Loaded>
    </>
  );
}
