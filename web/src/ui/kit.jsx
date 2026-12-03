// Общие элементы интерфейса поверх компонентов React Bits
import { memo, useEffect, useId, useRef, useState } from 'react';
import SpecularButton from '../rb/SpecularButton/SpecularButton.jsx';
import StarBorder from '../rb/StarBorder/StarBorder.jsx';
import HoldButton from '../rb/HoldButton/HoldButton.jsx';
import SpotlightCard from '../rb/SpotlightCard/SpotlightCard.jsx';
import LatticeLoader from '../rb/LatticeLoader/LatticeLoader.jsx';
import Counter from '../rb/Counter/Counter.jsx';
import { t, money } from '../lib/format.js';
import { useStore } from '../lib/store.js';
import { haptic, callPhone, openChat, copyText, local } from '../lib/tg.js';
import { showError, toast } from '../lib/ui-actions.js';
import * as I from './icons.jsx';

export const cx = (...list) => list.filter(Boolean).join(' ');

// Пока действие выполняется, кнопка занята; ошибки показываются сообщением
export function useBusy(action) {
  const [busy, setBusy] = useState(false);
  const alive = useRef(true), lock = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const run = async (...args) => {
    if (lock.current || !action) return;
    haptic('light');
    try {
      const result = action(...args);
      if (!result?.then) return;
      lock.current = true;
      setBusy(true);
      await result;
    } catch (e) { showError(e); }
    lock.current = false;
    if (alive.current) setBusy(false);
  };
  return [busy, run];
}

export function Button({ tone = 'plain', size = 'md', block, icon: Icon, onClick, disabled, className, children, ...rest }) {
  const [busy, run] = useBusy(onClick);
  return (
    <button type="button" className={cx('btn', `btn-${tone}`, `btn-${size}`, block && 'btn-block', busy && 'busy', className)} onClick={run} disabled={disabled} aria-busy={busy || undefined} {...rest}>
      {Icon && <Icon aria-hidden="true" />}{children}
    </button>
  );
}

// Главное действие экрана: кнопка с бегущим бликом
export function Cta({ onClick, disabled, icon: Icon, children, className }) {
  const [busy, run] = useBusy(onClick);
  return (
    <SpecularButton className={cx('cta', busy && 'busy', className)} size="lg" radius={20} tint="#f25d00" tintOpacity={1} textColor="#ffffff"
      lineColor="#ffffff" baseColor="#ffb257" intensity={1.2} idleIntensity={0.6} autoAnimate disabled={disabled} onClick={run} aria-busy={busy || undefined}>
      {Icon && <Icon aria-hidden="true" />}{children}
    </SpecularButton>
  );
}

// Второе по важности действие: огонёк бежит по рамке
export function StarAction({ onClick, icon: Icon, children, className }) {
  const theme = useStore((s) => s.theme);
  const [busy, run] = useBusy(onClick);
  return (
    <StarBorder as="button" className={cx('star-action', busy && 'busy', className)} theme={theme} color="#ff6a00" trailColor="#38a3ff" radius={18} thickness={2} duration={5} stars={2} onClick={run}>
      {Icon && <Icon aria-hidden="true" />}{children}
    </StarBorder>
  );
}

const HOLD = { orange: '#f25d00', blue: '#0b55e0', green: '#0f9d63', red: '#e0313f' };
// Важные и необратимые действия подтверждаются удержанием
export function Hold({ label, done, onHold, tone = 'red', icon: Icon, disabled, hint = true }) {
  const theme = useStore((s) => s.theme);
  const [busy, run] = useBusy(onHold);
  const soft = theme === 'dark' ? '#152552' : '#dfe8fb';
  return (
    <div className="hold">
      <HoldButton className={cx('hold-main', `hold-${tone}`)} size="lg" radius={18} holdTime={1100} backgroundColor={soft}
        textColor={theme === 'dark' ? '#eef4ff' : '#061230'} fillColor={HOLD[tone]} fillTextColor="#ffffff" disabled={disabled || busy}
        icon={Icon ? <Icon aria-hidden="true" /> : null} doneIcon={<I.Check aria-hidden="true" />} doneLabel={done || label} onHold={run}
        onTap={() => toast(t('holdHint'))}>{label}</HoldButton>
      {hint && <div className="hint center">{t('holdHint')}</div>}
    </div>
  );
}

export function Card({ children, className, glow = 'blue', onClick, ...rest }) {
  const theme = useStore((s) => s.theme);
  const tap = onClick && {
    role: 'button', tabIndex: 0, onClick: () => { haptic(); onClick(); },
    onKeyDown: (e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onClick(); } },
  };
  return (
    <SpotlightCard className={cx('card', onClick && 'tap', className)} theme={theme} intensity={theme === 'dark' ? 0.18 : 0.12}
      spotlightColor={glow === 'orange' ? '#ff6a00' : '#2f86ff'} borderGlow={0.8} {...tap} {...rest}>{children}</SpotlightCard>
  );
}

export function Field({ label, hint, error, children, group }) {
  const Tag = group ? 'div' : 'label';
  return (
    <Tag className={cx('field', error && 'bad')} data-bad={error ? '' : undefined}>
      <span className="field-label">{label}</span>
      {children}
      {error ? <span className="field-error" role="alert">{error}</span> : hint && <span className="hint">{hint}</span>}
    </Tag>
  );
}
export const Input = ({ onChange, className, ...rest }) => <input className={cx('input', className)} onChange={(e) => onChange?.(e.target.value, e)} {...rest} />;
export const TextArea = ({ onChange, ...rest }) => <textarea className="input" onChange={(e) => onChange?.(e.target.value, e)} {...rest} />;
export const Select = ({ onChange, children, ...rest }) => <select className="input" onChange={(e) => onChange?.(e.target.value, e)} {...rest}>{children}</select>;

// Показывает первое незаполненное поле, если форма не прошла проверку
export function revealError(root) {
  requestAnimationFrame(() => (root || document).querySelector('[data-bad]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
}

export function Chips({ value, options, onChange, scroll, label }) {
  const box = useRef(null);
  const selected = (v) => (Array.isArray(value) ? value.includes(v) : value === v);
  useEffect(() => {
    const el = scroll && box.current, on = el && el.querySelector('.on');
    if (on) el.scrollTo({ left: on.offsetLeft - el.clientWidth / 2 + on.offsetWidth / 2, behavior: 'smooth' });
  }, [String(value)]);
  return (
    <div ref={box} className={cx('chips', scroll && 'scroll')} role="group" aria-label={label}>
      {options.map((o) => (
        <button type="button" key={o.value} className={cx('chip', selected(o.value) && 'on')} aria-pressed={selected(o.value)} onClick={() => { haptic(); onChange(o.value); }}>{o.label}</button>
      ))}
    </div>
  );
}

export function Seg({ value, options, onChange, label }) {
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div className="seg" role="group" aria-label={label} style={{ '--n': options.length, '--i': index }}>
      <span className="seg-pill" aria-hidden="true" />
      {options.map((o) => (
        <button type="button" key={o.value} className={cx(o.value === value && 'on')} aria-pressed={o.value === value} onClick={() => { haptic(); onChange(o.value); }}>{o.label}</button>
      ))}
    </div>
  );
}

export function Switch({ checked, onChange, label, hint }) {
  const [busy, run] = useBusy(onChange);
  const id = useId();
  return (
    <div className="switch-row">
      <div className="grow"><b id={id}>{label}</b>{hint && <div className="hint">{hint}</div>}</div>
      <button type="button" className={cx('switch', checked && 'on', busy && 'busy')} role="switch" aria-checked={Boolean(checked)} aria-labelledby={id} onClick={() => run(!checked)} />
    </div>
  );
}

export function Plate({ value = '' }) {
  const v = value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  let m = /^(\d{2})([A-Z])(\d{3})([A-Z]{2})$/.exec(v);
  const parts = m ? [m[1], `${m[2]} ${m[3]} ${m[4]}`] : (m = /^(\d{2})(\d{3})([A-Z]{3})$/.exec(v)) ? [m[1], `${m[2]} ${m[3]}`] : null;
  return parts
    ? <span className="plate"><b>{parts[0]}</b><span>{parts[1]}</span><i>UZ</i></span>
    : <span className="plate"><span>{v || '01 A 000 AA'}</span></span>;
}

export const Badge = ({ status, children }) => <span className={`badge s-${status}`}>{children || t(`st_${status}`)}</span>;

export const Stars = ({ n }) => <span className="starline" role="img" aria-label={`${n}/5`}>{[1, 2, 3, 4, 5].map((i) => <I.Star key={i} className={i <= n ? 'on' : ''} />)}</span>;

export function StarsInput({ value, onChange, label }) {
  return (
    <div className="rate-row">
      <b>{label}</b>
      <div className="stars" role="group" aria-label={label}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button type="button" key={n} className={cx(n <= value && 'on')} aria-label={String(n)} aria-pressed={n === value} onClick={() => { haptic(); onChange(n); }}><I.Star /></button>
        ))}
      </div>
    </div>
  );
}

export const RatingChip = ({ avg, count }) => (count
  ? <span className="rating-chip"><I.Star aria-hidden="true" /> {avg.toFixed(1)} <small>({count})</small></span>
  : <span className="rating-chip none">{t('noRating')}</span>);

export const Note = ({ icon: Icon = I.Bulb, tone, children }) => <div className={cx('note', tone && `note-${tone}`)}><Icon aria-hidden="true" /><span className="grow">{children}</span></div>;

export function Tip({ id, text }) {
  const [hidden, setHidden] = useState(() => Boolean(local.get(`tip:${id}`)));
  if (hidden) return null;
  return (
    <div className="note">
      <I.Bulb aria-hidden="true" /><span className="grow">{t(text)}</span>
      <button type="button" className="note-close" aria-label={t('close')} onClick={() => { local.set(`tip:${id}`, '1'); setHidden(true); }}><I.Close /></button>
    </div>
  );
}

export const Orb = ({ icon: Icon }) => <span className="orb" aria-hidden="true"><Icon /></span>;
export const Empty = ({ icon = I.Drop, text, children }) => <div className="empty"><Orb icon={icon} /><p className="muted">{text}</p>{children}</div>;

export const Loading = () => (
  <div className="loading"><LatticeLoader label={t('loading')} pattern="ripple" color="var(--sun)" cellSize={9} gap={4} fontSize={15} showTimer={false} /></div>
);

const COUNT = { useGrouping: true };
export const Num = memo(({ value, size = 30, decimals }) => <Counter className="num" value={value} fontSize={size} locale="ru-RU" format={COUNT} decimals={decimals} duration={0.8} fade={0.15} />);

export function Stat({ label, value, text, suffix, decimals, onClick, wide, hero, children }) {
  const long = typeof value === 'number' && value >= 1_000_000;
  const size = hero ? (long ? 34 : 42) : long ? 22 : 28;
  const body = (
    <>
      <span className="stat-label">{label}</span>
      <span className="stat-value">
        {text !== undefined ? <span className="num" style={{ fontSize: size }}>{text}</span> : <Num value={value} size={size} decimals={decimals} />}
        {suffix && <span className="stat-suffix">{suffix}</span>}
      </span>
      {children}
    </>
  );
  const className = cx('stat', wide && 'wide', hero && 'hero-stat');
  return onClick
    ? <button type="button" className={cx(className, 'tap')} onClick={() => { haptic(); onClick(); }}>{body}</button>
    : <div className={className}>{body}</div>;
}

export function Lines({ items, total, name }) {
  return (
    <div className="lines">
      {items.map((i, k) => <div key={k}><span>{i.icon} {name(i.name)}</span><span>{money(i.price)}</span></div>)}
      <div className="total"><span>{t('total')}</span><span>{money(total)}</span></div>
    </div>
  );
}

// Кнопки связи: позвонить, написать в Telegram, скопировать номер
export function ContactBar({ person }) {
  const lang = useStore((s) => s.lang);
  const { phone, username } = person || {};
  if (!phone && !username) return null;
  const copy = async () => { const ok = await copyText(phone); toast(t(ok ? 'copied' : 'e_copy'), ok ? 'good' : 'bad'); };
  const chat = () => { openChat({ phone, username }); if (!username) toast(t('tgByPhone')); };
  return (
    <div className="contact-block">
      <div className="contacts">
        {phone && <Button tone="green" size="sm" icon={I.Phone} onClick={() => callPhone(phone, lang)}>{t('call')}</Button>}
        <Button tone="blue" size="sm" icon={I.Send} onClick={chat}>Telegram</Button>
        {phone && <Button size="sm" icon={I.Copy} className="btn-copy" aria-label={t('copyPhone')} title={t('copyPhone')} onClick={copy} />}
      </div>
      <div className="hint contact-line">{[phone, username && `@${username}`].filter(Boolean).join(', ')}</div>
    </div>
  );
}

export const Head = ({ title, children }) => <div className="section-head"><h2>{title}</h2>{children}</div>;
