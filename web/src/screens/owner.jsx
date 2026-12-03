// Разделы главного админа: люди и управление мойкой
import { useState } from 'react';
import { api } from '../lib/api.js';
import { getState } from '../lib/store.js';
import { useResource } from '../lib/sync.js';
import { LANGS, LANG_NAMES } from '../lib/i18n.js';
import { t, tr, money, when, CATEGORIES } from '../lib/format.js';
import { compress } from '../lib/photos.js';
import { haptic } from '../lib/tg.js';
import { openSheet, toast, showError } from '../lib/ui-actions.js';
import { Badge, Button, Card, Chips, ContactBar, Empty, Field, Input, Note, Seg, Select, Switch, TextArea, Cta, cx } from '../ui/kit.jsx';
import { CarPhoto } from '../ui/car.jsx';
import { Loaded } from '../ui/view.jsx';
import { confirmHold, choose } from '../ui/overlays.jsx';
import { washerSheet } from './reviews.jsx';
import { decide, useSearch } from './admin.jsx';
import * as I from '../ui/icons.jsx';

const people = { role: 'all', q: '' };
const userBadge = (u) => (u.isOwner ? <Badge status="ready">{t('m_owner')}</Badge> : u.blocked ? <Badge status="rejected">{t('r_blocked')}</Badge>
  : u.washerStatus === 'pending' ? <Badge status="pending">{t('w_pending')}</Badge>
    : <Badge status={u.role === 'washer' ? 'washing' : u.role === 'admin' ? 'accepted' : 'new'}>{t(`r_${u.role || 'none'}`)}</Badge>);
const name = (u) => u.name || u.firstName || u.id;

function UserSheet({ initial, done, close }) {
  const [user, setUser] = useState(initial);
  const patch = async (body, local) => { await api(`/owner/users/${user.id}`, 'PATCH', body); setUser((u) => ({ ...u, ...local })); toast(t('saved'), 'good'); await done(); };
  const remove = async () => {
    if (!(await confirmHold(t('delUserQ'), () => t('delete')))) return;
    await api(`/owner/users/${user.id}`, 'DELETE'); close(); toast(t('deleted')); await done();
  };
  return (
    <div className="stack">
      <Card className="stack">
        <div className="row between">{userBadge(user)}<span className="hint">ID {user.id}</span></div>
        <ContactBar person={user} />
        {user.cars && <div className="small">{user.cars}</div>}
        <div className="small">{t('ordersN', { n: user.orders })}</div>
      </Card>
      {user.role === 'washer' && <Button icon={I.Star} onClick={() => washerSheet(user.id)}>{t('washerReviews')}</Button>}
      {!user.isOwner && (
        <>
          {user.washerStatus === 'pending' && <div className="row"><Button tone="green" className="grow" onClick={async () => { await decide(user.id, true, done); close(); }}>{t('approve')}</Button><Button tone="danger" className="grow" onClick={async () => { await decide(user.id, false, done); close(); }}>{t('reject')}</Button></div>}
          <Field label={t('role')} hint={t('hRole')} group>
            <Chips value={user.role || ''} onChange={(r) => patch({ role: r || null }, { role: r || null, washerStatus: r === 'washer' ? 'approved' : null })}
              options={['', 'client', 'washer', 'admin'].map((r) => ({ value: r, label: t(`r_${r || 'none'}`) }))} />
          </Field>
          <Button onClick={() => patch({ blocked: !user.blocked }, { blocked: !user.blocked })}>{t(user.blocked ? 'unblock' : 'block')}</Button>
          <Button tone="danger" icon={I.Trash} onClick={remove}>{t('delete')}</Button>
        </>
      )}
    </div>
  );
}

const queryUsers = () => api(`/owner/users?role=${people.role}&q=${encodeURIComponent(people.q)}`);

export function PeopleView() {
  const [role, setRole] = useState(people.role);
  const [q, setQ] = useSearch(people.q, () => res.refresh().catch(() => {}));
  people.role = role; people.q = q;
  const res = useResource(queryUsers, [role], { live: true });
  const open = async (id) => {
    const u = (await queryUsers()).find((x) => x.id === id);
    if (u) openSheet(() => name(u), (close) => <UserSheet initial={u} done={res.refresh} close={close} />);
  };
  return (
    <>
      <h1>{t('people')}</h1>
      <div className="stack">
        <Chips scroll value={role} onChange={setRole} options={['all', 'client', 'washer', 'admin', 'blocked'].map((r) => ({ value: r, label: t(r === 'all' ? 'all' : `r_${r}`) }))} />
        <Field label={t('search')} hint={t('hPeople')}><Input type="search" value={q} onChange={setQ} /></Field>
        <Loaded res={res}>{(users) => (users.length ? (
          <div className="list">
            {users.map((u) => (
              <button type="button" key={u.id} className="row-card tap person" data-user={u.id} onClick={() => { haptic(); open(u.id); }}>
                <span className="avatar" aria-hidden="true">{String(name(u)).slice(0, 1).toUpperCase()}</span>
                <span className="grow"><b>{name(u)}</b><span className="hint block">{u.phone || (u.username ? `@${u.username}` : u.id)}</span></span>
                {userBadge(u)}
              </button>
            ))}
          </div>
        ) : <Empty icon={I.Search} text={t('empty')} />)}</Loaded>
      </div>
    </>
  );
}

// ——— Услуги ———
function ServiceEdit({ service, done, close }) {
  const [s, setS] = useState(() => structuredClone(service || { name: {}, descr: {}, prices: {}, duration: 30, icon: '💧', active: true, sort: 100 }));
  const [lang, setLang] = useState('ru');
  const [errors, setErrors] = useState({});
  const upd = (key, lng, v) => setS((x) => ({ ...x, [key]: { ...x[key], [lng]: v } }));
  const save = async () => {
    if (!s.name.ru?.trim()) { setLang('ru'); setErrors({ name: t('e_bad_name') }); return; }
    if (CATEGORIES.some((c) => !Number.isInteger(s.prices[c]))) { setErrors({ prices: t('e_bad_price') }); return; }
    await api(service ? `/owner/services/${service.id}` : '/owner/services', service ? 'PUT' : 'POST', s);
    close(); toast(t('saved'), 'good'); await done();
  };
  const remove = async () => {
    if (!(await confirmHold(t('delQ'), () => t('delete')))) return;
    await api(`/owner/services/${service.id}`, 'DELETE'); close(); toast(t('deleted')); await done();
  };
  return (
    <div className="stack">
      <Seg value={lang} onChange={setLang} options={LANGS.map((l) => ({ value: l, label: l.toUpperCase() }))} />
      <Field label={t('svcName', { l: LANG_NAMES[lang] })} hint={t('hSvcName')} error={errors.name}><Input maxLength={60} value={s.name[lang] || ''} onChange={(v) => upd('name', lang, v)} /></Field>
      <Field label={t('svcDescr', { l: LANG_NAMES[lang] })} hint={t('hSvcDescr')}><Input maxLength={150} value={s.descr[lang] || ''} onChange={(v) => upd('descr', lang, v)} /></Field>
      <Field label={t('prices')} hint={t('hPrices')} error={errors.prices} group>
        <div className="stats">{CATEGORIES.map((c) => (
          <label key={c} className="small">{t(`c_${c}`)}
            <input className="input" type="number" inputMode="numeric" min="0" step="5000" value={s.prices[c] ?? ''} onChange={(e) => setS((x) => ({ ...x, prices: { ...x.prices, [c]: e.target.value === '' ? undefined : Number(e.target.value) } }))} />
          </label>
        ))}</div>
      </Field>
      <div className="stats">
        <Field label={t('duration')} hint={t('hDuration')}><Input type="number" min="1" max="1440" value={s.duration} onChange={(v) => setS((x) => ({ ...x, duration: Number(v) }))} /></Field>
        <Field label={t('icon')} hint={t('hIcon')}><Input maxLength={4} value={s.icon} onChange={(v) => setS((x) => ({ ...x, icon: v }))} /></Field>
      </div>
      <Switch checked={s.active} label={t('visible')} onChange={(v) => setS((x) => ({ ...x, active: v }))} />
      <Cta className="wide" onClick={save}>{t('save')}</Cta>
      {service && <Button tone="danger" icon={I.Trash} onClick={remove}>{t('delete')}</Button>}
    </div>
  );
}
const serviceEdit = (service, done) => openSheet(() => (service ? tr(service.name) : t('newService')), (close) => <ServiceEdit service={service} done={done} close={close} />);

function Services() {
  const res = useResource(() => api('/owner/services'), []);
  return (
    <Loaded res={res}>{(list) => (
      <div className="stack">
        <Button tone="orange" icon={I.Plus} onClick={() => serviceEdit(null, res.refresh)}>{t('newService')}</Button>
        <div className="list">
          {list.map((s) => (
            <button type="button" key={s.id} className={cx('row-card tap service', !s.active && 'dim')} onClick={() => serviceEdit(s, res.refresh)}>
              <span className="emoji" aria-hidden="true">{s.icon}</span>
              <span className="grow"><b>{tr(s.name)}</b><span className="hint block">{t('from')}: {money(Math.min(...Object.values(s.prices)))}, {s.duration} {t('min')}</span></span><I.Right aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>
    )}</Loaded>
  );
}

// ——— Марки ———
function BrandEdit({ brand, done, close }) {
  const [b, setB] = useState(() => structuredClone(brand || { name: '', models: [] }));
  const [error, setError] = useState('');
  const model = (i, k, v) => setB((x) => ({ ...x, models: x.models.map((m, j) => (j === i ? (k === 0 ? [v, m[1]] : [m[0], v]) : m)) }));
  const save = async () => {
    if (!b.name.trim()) { setError(t('e_bad_brand')); return; }
    await api(brand ? `/owner/brands/${brand.id}` : '/owner/brands', brand ? 'PUT' : 'POST', b);
    close(); toast(t('saved'), 'good'); await done();
  };
  const remove = async () => {
    if (!(await confirmHold(t('delQ'), () => t('delete')))) return;
    await api(`/owner/brands/${brand.id}`, 'DELETE'); close(); toast(t('deleted')); await done();
  };
  return (
    <div className="stack">
      <Field label={t('brand')} hint={t('hBrand')} error={error}><Input maxLength={40} value={b.name} onChange={(name) => setB((x) => ({ ...x, name }))} /></Field>
      <Field label={t('models')} hint={t('hModels')} group>
        <div className="stack">
          {b.models.map(([m, c], i) => (
            <div className="row" key={i}>
              <Input className="grow" maxLength={40} aria-label={t('model')} value={m} onChange={(v) => model(i, 0, v)} />
              <Select value={c} onChange={(v) => model(i, 1, v)}>{CATEGORIES.map((k) => <option key={k} value={k}>{t(`c_${k}`)}</option>)}</Select>
              <button type="button" className="iconbtn" aria-label={t('delete')} onClick={() => setB((x) => ({ ...x, models: x.models.filter((_, j) => j !== i) }))}><I.Close /></button>
            </div>
          ))}
          <Button size="sm" icon={I.Plus} onClick={() => setB((x) => ({ ...x, models: [...x.models, ['', 'sedan']] }))}>{t('addModel')}</Button>
        </div>
      </Field>
      <Cta className="wide" onClick={save}>{t('save')}</Cta>
      {brand && <Button tone="danger" icon={I.Trash} onClick={remove}>{t('delete')}</Button>}
    </div>
  );
}
const brandEdit = (brand, done) => openSheet(() => brand?.name || t('newBrand'), (close) => <BrandEdit brand={brand} done={done} close={close} />);

function Brands() {
  const res = useResource(() => api('/owner/brands'), []);
  const [q, setQ] = useState('');
  return (
    <Loaded res={res}>{(all) => (
      <div className="stack">
        <Button tone="orange" icon={I.Plus} onClick={() => brandEdit(null, res.refresh)}>{t('newBrand')}</Button>
        <Field label={t('search')} hint={t('hBrand')}><Input type="search" value={q} onChange={setQ} /></Field>
        <div className="list">
          {all.filter((b) => b.name.toLowerCase().includes(q.toLowerCase())).map((b) => (
            <button type="button" key={b.id} className="row-card tap" onClick={() => brandEdit(b, res.refresh)}>
              <span className="grow"><b>{b.name}</b><span className="hint block">{b.models.map((m) => m[0]).join(', ')}</span></span><I.Right aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>
    )}</Loaded>
  );
}

// ——— Фото моделей ———
function CarPhotos() {
  const [brand, setBrand] = useState('Chevrolet');
  const [, bump] = useState(0);
  const { brands } = getState().catalog;
  const chosen = brands.find((b) => b.name === brand) || brands[0];
  const change = async (model, body) => {
    await api('/owner/car-photos', 'POST', { brand: chosen.name, model, ...body });
    getState().me.photoVersion += 1;
    bump((n) => n + 1);
    haptic('success'); toast(t('saved'), 'good');
  };
  const upload = async (model, e) => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    try { await change(model, { action: 'upload', dataUrl: await compress(file) }); } catch (err) { showError(err); }
  };
  return (
    <div className="stack">
      <Field label={t('brand')} hint={t('hCarPhotos')}><Select value={chosen.name} onChange={setBrand}>{brands.map((b) => <option key={b.name}>{b.name}</option>)}</Select></Field>
      {chosen.models.map(([model, category]) => (
        <Card key={model} className="stack">
          <h3>{chosen.name} {model}</h3>
          <CarPhoto car={{ brand: chosen.name, model, category }} credit />
          <div className="row">
            <Button size="sm" tone="blue" className="grow" icon={I.Swap} onClick={() => change(model, { action: 'next' })}>{t('ph_next')}</Button>
            <label className="btn btn-orange btn-sm grow"><I.Camera aria-hidden="true" />{t('ph_upload')}<input type="file" accept="image/*" hidden onChange={(e) => upload(model, e)} /></label>
            <Button size="sm" onClick={() => change(model, { action: 'reset' })}>{t('ph_reset')}</Button>
          </div>
        </Card>
      ))}
    </div>
  );
}

function Settings({ close }) {
  const res = useResource(async () => (await api('/owner/settings')).settings, []);
  const [s, setS] = useState(null);
  const v = s || res.data;
  const set = (patch) => setS((old) => ({ ...(old || res.data), ...patch }));
  const text = (key, label, hint, type = 'text') => (
    <Field label={t(label)} hint={t(hint)}><Input type={type} value={v[key]} onChange={(x) => set({ [key]: type === 'number' ? Number(x) : x })} /></Field>
  );
  return (
    <Loaded res={res}>{() => (
      <div className="stack">
        <Switch checked={v.isOpen} onChange={(x) => set({ isOpen: x })} label={t('isOpen')} />
        {text('washName', 'washName', 'hWashName')}{text('address', 'address', 'hAddress')}{text('phone', 'phone', 'hWashPhone', 'tel')}{text('hours', 'hours', 'hHours')}
        {text('remindMinutes', 'remindMin', 'hRemind', 'number')}{text('retentionDays', 'retention', 'hRetention', 'number')}
        <Switch checked={v.adminCanApprove} onChange={(x) => set({ adminCanApprove: x })} label={t('adminApprove')} />
        <Switch checked={v.shareContacts} onChange={(x) => set({ shareContacts: x })} label={t('shareContacts')} hint={t('hShareContacts')} />
        <Cta className="wide" onClick={async () => { await api('/owner/settings', 'PUT', v); close(); toast(t('saved'), 'good'); }}>{t('save')}</Cta>
      </div>
    )}</Loaded>
  );
}

function Broadcast({ close }) {
  const [audience, setAudience] = useState('clients');
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const send = async () => {
    if (text.trim().length < 2) { setError(t('e_bad_input')); return; }
    setError('');
    const ok = await confirmHold(t('broadcastQ'), () => t('send'), 'orange');
    if (!ok) return;
    const r = await api('/owner/broadcast', 'POST', { audience, text });
    close(); toast(t('sentN', { n: r.count }), 'good');
  };
  return (
    <div className="stack">
      <Field label={t('audience')} hint={t('hAudience')} group><Chips value={audience} onChange={setAudience} options={['clients', 'washers', 'all'].map((a) => ({ value: a, label: t(`aud_${a}`) }))} /></Field>
      <Field label={t('message')} hint={t('hMessage')} error={error}><TextArea maxLength={2000} rows={5} value={text} onChange={setText} /></Field>
      <Cta className="wide" icon={I.Send} onClick={send}>{t('send')}</Cta>
    </div>
  );
}

function Cleanup() {
  const res = useResource(() => api('/owner/settings'), []);
  const run = async () => {
    if (!(await confirmHold(t('runNow'), () => t('confirm'), 'orange'))) return;
    const r = await api('/owner/cleanup', 'POST'); haptic('success'); toast(t('cleaned', { n: r.orders }), 'good'); await res.refresh();
  };
  return (
    <Loaded res={res}>{({ settings, lastCleanup }) => (
      <div className="stack">
        <Card>{t('cleanupInfo', { n: settings.retentionDays })}</Card>
        <Card className="stack"><div>{t('lastRun', { d: when(lastCleanup) })}</div><div>{t('nextRun', { d: when(Date.parse(lastCleanup) + 7 * 86400000) })}</div></Card>
        <Button tone="orange" size="lg" icon={I.Broom} onClick={run}>{t('runNow')}</Button>
      </div>
    )}</Loaded>
  );
}

function Log() {
  const res = useResource(() => api('/owner/audit'), []);
  return (
    <Loaded res={res}>{(list) => (list.length
      ? <div className="list">{list.map((a, i) => <div key={i} className="row-card"><b className="small">{a.action}</b><span className="hint block">{a.details}</span><span className="hint block">{a.actor}, {when(a.at)}</span></div>)}</div>
      : <Empty icon={I.Book} text={t('empty')} />)}</Loaded>
  );
}

const MENU = [
  ['services', I.Tag, () => <Services />], ['brands', I.Car, () => <Brands />], ['carPhotos', I.Camera, () => <CarPhotos />],
  ['settings', I.Gear, (close) => <Settings close={close} />], ['broadcast', I.Megaphone, (close) => <Broadcast close={close} />],
  ['cleanup', I.Broom, () => <Cleanup />], ['log', I.Book, () => <Log />],
];

export function ManageView() {
  return (
    <>
      <h1>{t('manage')}</h1>
      <div className="list">
        {MENU.map(([key, Icon, body]) => (
          <button type="button" key={key} className="row-card tap menu-item" data-menu={key} onClick={() => { haptic(); openSheet(() => t(key), body); }}>
            <span className="orb sm"><Icon aria-hidden="true" /></span><b className="grow">{t(key)}</b><I.Right aria-hidden="true" />
          </button>
        ))}
      </div>
    </>
  );
}
