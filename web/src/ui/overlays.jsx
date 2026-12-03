// Нижние окна, всплывающие сообщения и подтверждения
import { useEffect, useRef } from 'react';
import { useStore, getState } from '../lib/store.js';
import { openSheet } from '../lib/ui-actions.js';
import { tg } from '../lib/tg.js';
import { t } from '../lib/format.js';
import { Button, Hold, cx } from './kit.jsx';
import { Boundary } from './boundary.jsx';
import * as I from './icons.jsx';

const top = () => getState().sheets.filter((s) => !s.closing).at(-1);
tg?.BackButton?.onClick(() => top()?.close());

function Sheet({ sheet }) {
  const panel = useRef(null);
  useEffect(() => {
    const before = document.activeElement;
    panel.current?.focus({ preventScroll: true });
    return () => before?.focus?.({ preventScroll: true });
  }, []);
  const title = typeof sheet.title === 'function' ? sheet.title() : sheet.title;
  return (
    <div className={cx('layer', sheet.closing && 'out')}>
      <div className="shade" onClick={sheet.close} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={panel}>
        <div className="sheet-head"><h2 className="grow">{title}</h2><button type="button" className="iconbtn" aria-label={t('close')} onClick={sheet.close}><I.Close /></button></div>
        <div className="sheet-body"><Boundary fallback={<p className="muted center">{t('e_server')}</p>}>{sheet.render(sheet.close)}</Boundary></div>
      </div>
    </div>
  );
}

export function Sheets() {
  const sheets = useStore((s) => s.sheets);
  useStore((s) => s.lang); useStore((s) => s.me); useStore((s) => s.catalog); useStore((s) => s.theme);
  const open = sheets.filter((s) => !s.closing).length;
  useEffect(() => {
    document.documentElement.classList.toggle('locked', open > 0);
    try { open ? tg?.BackButton.show() : tg?.BackButton.hide(); } catch { /* нет кнопки */ }
  }, [open]);
  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape') top()?.close(); };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);
  return <div id="sheets">{sheets.map((s) => <Sheet key={s.id} sheet={s} />)}</div>;
}

export function Toasts() {
  const toasts = useStore((s) => s.toasts);
  return <div id="toasts" aria-live="polite">{toasts.map((x) => <div key={x.id} className={cx('toast', x.kind)}>{x.message}</div>)}</div>;
}

// Выбор одного варианта; закрытие окна означает отказ
export function choose(title, options) {
  return new Promise((resolve) => {
    let answer = null;
    openSheet(title, (close) => (
      <div className="stack">
        {options().map((o) => <Button key={o.value} size="lg" block tone={o.tone} onClick={() => { answer = o.value; close(); }}>{o.label}</Button>)}
      </div>
    ), { onClose: () => resolve(answer) });
  });
}

// Подтверждение удержанием: случайное нажатие ничего не сделает
export function confirmHold(question, label, tone = 'red') {
  return new Promise((resolve) => {
    let answer = false;
    openSheet(question, (close) => (
      <div className="stack">
        <Hold tone={tone} label={label()} onHold={() => { answer = true; setTimeout(close, 450); }} />
        <Button size="lg" block onClick={close}>{t('cancel')}</Button>
      </div>
    ), { onClose: () => resolve(answer) });
  });
}
