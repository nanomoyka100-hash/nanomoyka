// Шапка и нижняя панель (Dock из React Bits)
import { useEffect, useState } from 'react';
import Dock from '../rb/Dock/Dock.jsx';
import ShinyText from '../rb/ShinyText/ShinyText.jsx';
import { api } from '../lib/api.js';
import { useStore } from '../lib/store.js';
import { useResource } from '../lib/sync.js';
import { go, MODES } from '../lib/session.js';
import { haptic } from '../lib/tg.js';
import { t } from '../lib/format.js';
import { Button } from './kit.jsx';
import * as I from './icons.jsx';

export function Header({ onProfile, onModes }) {
  const me = useStore((s) => s.me);
  const mode = useStore((s) => s.mode);
  useStore((s) => s.lang);
  const { settings } = me;
  return (
    <header className="top">
      <span className="logo" aria-hidden="true"><I.Drop /></span>
      <div className="grow">
        <h2 className="brand"><ShinyText text={settings.washName} color="#ffffff" shineColor="#ffab4d" speed={2.6} delay={1.4} /></h2>
        <div className="top-sub"><span className={`dot${settings.isOpen ? '' : ' off'}`} />{mode ? t(`m_${mode}`) : settings.hours}</div>
      </div>
      {onModes && <Button size="sm" tone="glass" icon={I.Swap} onClick={onModes}>{t('mode')}</Button>}
      <button type="button" className="iconbtn glass" aria-label={t('profile')} onClick={() => { haptic(); onProfile(); }}><I.Gear /></button>
    </header>
  );
}

export const TAB_ICONS = {
  home: I.Home, book: I.Drop, garage: I.Car, reviews: I.Star, queue: I.List, mine: I.Spark, history: I.History,
  overview: I.Chart, orders: I.Receipt, reports: I.Trend, staff: I.UserCheck, people: I.Users, manage: I.Sliders,
};

const useWidth = () => {
  const [width, setWidth] = useState(innerWidth);
  useEffect(() => { const on = () => setWidth(innerWidth); addEventListener('resize', on); return () => removeEventListener('resize', on); }, []);
  return width;
};

function DockBar({ counts }) {
  const mode = useStore((s) => s.mode);
  const tab = useStore((s) => s.tab);
  const theme = useStore((s) => s.theme);
  useStore((s) => s.lang);
  const width = Math.min(useWidth(), 520);
  const tabs = MODES[mode] || [];
  const gap = 4, pad = 8;
  const size = Math.min(76, Math.floor((width - 16 - pad * 2 - gap * (tabs.length - 1)) / (tabs.length || 1)));
  const items = tabs.map((id) => {
    const Icon = TAB_ICONS[id];
    return {
      label: t(id), badge: counts?.[id] || undefined, className: id === tab ? 'on' : '',
      icon: <span className="nav-face" data-tab={id}><Icon aria-hidden="true" /><small>{t(id)}</small></span>,
      onClick: () => { haptic(); go(id); },
    };
  });
  return (
    <nav className="nav">
      <Dock items={items} theme={theme} baseItemSize={size} magnification={size + 8} distance={110} panelHeight={size + pad * 2} gap={gap}
        roundness={0.62} showLabels={false} showIndicators={false} accentColor="#ff6a00" badgeColor="#e0313f" />
    </nav>
  );
}

function WasherDock() {
  const res = useResource(() => api('/washer/summary'), [], { live: true });
  return <DockBar counts={{ queue: res.data?.queue, mine: res.data?.mine }} />;
}
export const Nav = () => (useStore((s) => s.mode) === 'washer' ? <WasherDock /> : <DockBar />);
