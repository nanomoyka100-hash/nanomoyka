// Каркас: вход, регистрация, профиль, переключатель режимов
import { Suspense, lazy, useState } from 'react';
import ParticleText from '../rb/ParticleText/ParticleText.jsx';
import GradientText from '../rb/GradientText/GradientText.jsx';
import CurvedLoop from '../rb/CurvedLoop/CurvedLoop.jsx';
import { api } from '../lib/api.js';
import { useStore } from '../lib/store.js';
import { LANGS, LANG_NAMES } from '../lib/i18n.js';
import { t } from '../lib/format.js';
import { availableModes, setMode, setPref, setBackground, register, applyMe, boot } from '../lib/session.js';
import { haptic } from '../lib/tg.js';
import { openSheet, toast, confetti } from '../lib/ui-actions.js';
import { Button, Card, Cta, Empty, Field, Input, Orb, Seg, TextArea, Note, Loading, cx } from '../ui/kit.jsx';
import { BACKGROUNDS } from '../ui/background.jsx';
import { WashBay, CarPhoto } from '../ui/car.jsx';
import { Loaded } from '../ui/view.jsx';
import { Showcase } from './client.jsx';
import { ContactFields, CarForm, checkContacts, checkCar, contactsOf, newCar } from './forms.jsx';
import { revealError } from '../ui/kit.jsx';
import * as I from '../ui/icons.jsx';

export const LangPicker = () => {
  const lang = useStore((s) => s.lang);
  return <Seg label={t('language')} value={lang} onChange={(l) => setPref({ lang: l })} options={LANGS.map((l) => ({ value: l, label: LANG_NAMES[l] }))} />;
};
export const ThemePicker = () => {
  const theme = useStore((s) => s.me.user.theme);
  useStore((s) => s.lang);
  return <Seg label={t('theme')} value={theme || 'auto'} onChange={(v) => setPref({ theme: v })} options={['auto', 'light', 'dark'].map((v) => ({ value: v, label: t(`th_${v}`) }))} />;
};

function BackgroundPicker() {
  const bg = useStore((s) => s.bg);
  useStore((s) => s.lang);
  const names = ['off', ...Object.keys(BACKGROUNDS)];
  return (
    <Field label={t('background')} hint={t('hBackground')} group>
      <div className="bg-grid">
        {names.map((n) => (
          <button type="button" key={n} className={cx('bg-chip', `bgc-${n}`, bg === n && 'on')} aria-pressed={bg === n} onClick={() => setBackground(n)}><span>{t(`bg_${n}`)}</span></button>
        ))}
      </div>
    </Field>
  );
}

import { useResource } from '../lib/sync.js';
function CreditsList() {
  const r = useResource(() => api('/photo-credits'), []);
  return (
    <Loaded res={r}>{(list) => (list.length ? (
      <div className="stack"><div className="hint">Wikimedia Commons</div>
        <div className="list">{list.map((c) => (
          <div className="row-card row" key={c.key}><span className="grow"><b className="small">{c.key.replace('|', ' ')}</b><span className="hint block">{c.author}, {c.license}</span></span>
            {c.url?.startsWith('https://') && <a href={c.url} target="_blank" rel="noopener" aria-label={c.key}><I.External /></a>}</div>
        ))}</div></div>
    ) : <Empty icon={I.Camera} text={t('empty')} />)}</Loaded>
  );
}

function Profile({ close }) {
  const me = useStore((s) => s.me);
  const { user, settings: s } = me;
  const registered = Boolean(user.name);
  const [v, setV] = useState(contactsOf(user));
  const [errors, setErrors] = useState(null);
  const save = async () => {
    const bad = checkContacts(v);
    setErrors(bad);
    if (bad) { haptic('error'); revealError(); return; }
    applyMe(await api('/profile', 'PATCH', v));
    close(); toast(t('saved'), 'good');
  };
  return (
    <div className="stack">
      <Field label={t('language')} group><LangPicker /></Field>
      <Field label={t('theme')} group><ThemePicker /></Field>
      <BackgroundPicker />
      {registered && (
        <Card className="stack">
          <ContactFields value={v} onChange={(p) => setV((o) => ({ ...o, ...p }))} errors={errors} />
          <Button tone="orange" onClick={save}>{t('save')}</Button>
        </Card>
      )}
      <Card className="stack">
        <h3>{t('washInfo')}</h3><b>{s.washName}</b>
        {s.address && <div className="meta"><I.Pin aria-hidden="true" />{s.address}</div>}
        <div className="meta"><I.Clock aria-hidden="true" />{s.hours}</div>
        {s.phone && <a className="meta" href={`tel:${s.phone}`}><I.Phone aria-hidden="true" />{s.phone}</a>}
      </Card>
      <Button size="sm" icon={I.Camera} onClick={() => openSheet(() => t('credits'), () => <CreditsList />)}>{t('credits')}</Button>
      <div className="hint center">{t('yourId', { id: user.id })}</div>
      <div className="hint center legal">{t('madeWith')}</div>
    </div>
  );
}
export const openProfile = () => openSheet(() => t('profile'), (close) => <Profile close={close} />);

export function openModes() {
  openSheet(() => t('mode'), (close) => (
    <div className="stack">
      <div className="hint">{t('hMode')}</div>
      <ModeList close={close} />
    </div>
  ));
}
function ModeList({ close }) {
  const mode = useStore((s) => s.mode);
  const me = useStore((s) => s.me);
  const icons = { owner: I.Crown, admin: I.Shield, washer: I.Spark, client: I.Car };
  return (
    <div className="list">
      {availableModes(me).map((m) => {
        const Icon = icons[m];
        return (
          <button type="button" key={m} className={cx('row-card tap', m === mode && 'on')} data-mode={m} aria-pressed={m === mode} onClick={() => { haptic(); close(); setMode(m); }}>
            <span className="orb sm"><Icon aria-hidden="true" /></span><b className="grow">{t(`m_${m}`)}</b><span className="check"><I.Check /></span>
          </button>
        );
      })}
    </div>
  );
}

// Экран с одним сообщением: заблокирован, заявка на проверке, отклонена
export const Status = ({ icon, title, sub, children }) => (
  <div className="center-screen"><Orb icon={icon} /><h1>{title}</h1>{sub && <p className="muted">{sub}</p>}{children}</div>
);

export function Pending() {
  return (
    <div className="stack pad">
      <WashBay order={{ status: 'washing', stage: 'foam', car: { brand: 'Chevrolet', model: 'Tracker', category: 'crossover', color: 'sky' } }} credit={false} />
      <h1>{t('pendingTitle')}</h1><p className="muted">{t('pendingSub')}</p>
    </div>
  );
}

// Регистрация: роль, контакты, машина
export function Onboarding({ start = 'role' }) {
  const me = useStore((s) => s.me);
  useStore((s) => s.lang);
  const { user, settings } = me;
  const [step, setStep] = useState(start);
  const [draft, setDraft] = useState({ ...contactsOf(user), about: user.about || '', car: newCar() });
  const [errors, setErrors] = useState(null);
  const patch = (p) => setDraft((d) => ({ ...d, ...p }));
  const fail = (e) => { setErrors(e); haptic('error'); revealError(); };
  const next = () => {
    const bad = checkContacts(draft);
    if (bad) return fail(bad);
    setErrors(null); setStep('car');
  };
  const finish = async () => {
    const r = checkCar(draft.car);
    if (r.errors) return fail(r.errors);
    if (!r.car) return;
    await register('/register/client', { name: draft.name, phone: draft.phone, car: r.car });
    haptic('success'); confetti();
  };
  const apply = async () => {
    const bad = checkContacts(draft);
    if (bad) return fail(bad);
    await register('/register/washer', { name: draft.name, phone: draft.phone, about: draft.about });
    haptic('success'); confetti();
  };
  const go = (s) => { setErrors(null); setStep(s); window.scrollTo(0, 0); };
  const back = (to) => <button type="button" className="iconbtn" aria-label={t('back')} onClick={() => go(to)}><I.Left /></button>;
  return (
    <div className="onboard stack" key={step}>
      {step === 'role' && (
        <>
          <LangPicker /><ThemePicker />
          <div className="brandmark">
            <ParticleText text={settings.washName} fontSize="clamp(2.6rem, 15vw, 4.6rem)" fontWeight={800} fontFamily="Unbounded, sans-serif" color="#ff6a00" highlightColor="#38a3ff" density={5} particleSize={2} intro="gather" scatter={120} />
          </div>
          <Showcase />
          <h2 className="welcome"><GradientText colors={['#ff6a00', '#ffa21f', '#38a3ff', '#0b55e0']} animationSpeed={7}>{t('welcome')}</GradientText></h2>
          <p className="muted center">{t('welcomeSub')}</p>
          <h2>{t('whoAreYou')}</h2>
          <button type="button" className="role role-sun" onClick={() => go('client')}><Orb icon={I.Car} /><span className="grow"><b>{t('imClient')}</b><small>{t('imClientSub')}</small></span><I.Right /></button>
          <button type="button" className="role role-blue" onClick={() => go('washer')}><Orb icon={I.Spark} /><span className="grow"><b>{t('imWasher')}</b><small>{t('imWasherSub')}</small></span><I.Right /></button>
        </>
      )}
      {step === 'client' && (
        <>
          <div className="row">{back('role')}<h1 className="grow">{t('contacts')}</h1></div>
          <div className="meter big"><i style={{ width: '50%' }} /></div>
          <ContactFields value={draft} onChange={patch} errors={errors} />
          <Cta className="wide" onClick={next}>{t('next')}</Cta>
        </>
      )}
      {step === 'car' && (
        <>
          <div className="row">{back('client')}<h1 className="grow">{t('yourCar')}</h1></div>
          <div className="meter big"><i style={{ width: '100%' }} /></div>
          <CarForm value={draft.car} onChange={(f) => patch({ car: typeof f === 'function' ? f(draft.car) : f })} errors={errors} />
          <Cta className="wide" icon={I.Check} onClick={finish}>{t('register')}</Cta>
        </>
      )}
      {step === 'washer' && (
        <>
          <div className="row">{back('role')}<h1 className="grow">{t('imWasher')}</h1></div>
          <ContactFields value={draft} onChange={patch} errors={errors} />
          <Note icon={I.Phone}>{t('washerContactNote')}</Note>
          <Field label={t('about')} hint={t('hAbout')}><TextArea maxLength={200} value={draft.about} onChange={(about) => patch({ about })} /></Field>
          <Cta className="wide" onClick={apply}>{t('sendRequest')}</Cta>
        </>
      )}
    </div>
  );
}

export function BootError() {
  const err = useStore((s) => s.bootError);
  useStore((s) => s.lang);
  const auth = err?.code === 'unauthorized';
  return (
    <Status icon={auth ? I.Mobile : I.Offline} title={t(auth ? 'openInTg' : 'e_network')} sub={auth ? t('openInTgSub') : ''}>
      <Button tone="orange" size="lg" onClick={() => (auth ? location.reload() : boot())}>{t('retry')}</Button>
    </Status>
  );
}
