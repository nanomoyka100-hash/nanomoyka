// Шаги заказа, графики и диалоги, общие для нескольких разделов
import { t, clock, ACTIVE } from '../lib/format.js';
import { haptic } from '../lib/tg.js';
import { cx } from '../ui/kit.jsx';
import * as I from '../ui/icons.jsx';

export function Steps({ order: o }) {
  const at = o.status === 'done' ? 3 : ACTIVE.indexOf(o.status);
  const times = [o.createdAt, o.acceptedAt, o.startedAt, o.readyAt];
  const finished = o.status === 'ready' || o.status === 'done';
  return (
    <ol className="steps" style={{ '--at': Math.max(0, at) }}>
      {ACTIVE.map((s, i) => (
        <li key={s} className={cx(i <= at && 'on', i === at && !finished && 'now')} aria-current={i === at ? 'step' : undefined}>
          <b>{i < at || finished ? <I.Check aria-hidden="true" /> : i + 1}</b>
          <span>{t(`st_${s}`)}</span>
          <small>{i <= at ? clock(times[i]) : ''}</small>
        </li>
      ))}
    </ol>
  );
}

export function Columns({ days, selected, onSelect }) {
  const max = Math.max(1, ...days.map((d) => d.revenue));
  const every = Math.ceil(days.length / 6);
  return (
    <div className={cx('columns', days.length > 12 && 'dense')}>
      {days.map((d, i) => (
        <button type="button" key={d.day} className={cx(d.day === selected && 'on')} aria-label={d.day} aria-pressed={d.day === selected} onClick={() => { haptic(); onSelect(d.day); }}>
          <span><i style={{ height: `${(d.revenue / max) * 100}%`, animationDelay: `${Math.min(i * 40, 500)}ms` }} /></span>
          <small>{days.length <= 8 || i % every === 0 ? `${d.day.slice(8)}.${d.day.slice(5, 7)}` : ''}</small>
        </button>
      ))}
    </div>
  );
}

export function Bars({ rows, format }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="bars">
      {rows.map((r, i) => (
        <div key={`${r.label}-${i}`}>
          <div className="row between"><span className="grow">{r.label}</span><b>{format(r)}</b></div>
          <div className="meter"><i style={{ width: `${Math.max(2, (r.value / max) * 100)}%` }} /></div>
        </div>
      ))}
    </div>
  );
}
