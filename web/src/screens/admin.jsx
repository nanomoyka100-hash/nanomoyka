// Разделы администратора мойки: обзор, заказы, отчёты, мойщики
import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { useStore } from '../lib/store.js';
import { useResource } from '../lib/sync.js';
import { go } from '../lib/session.js';
import { t, tr, money, when, isoDay, ACTIVE } from '../lib/format.js';
import { haptic } from '../lib/tg.js';
import { openSheet, toast } from '../lib/ui-actions.js';
import { Badge, Button, Card, Chips, ContactBar, Empty, Field, Head, Input, Lines, Note, Plate, Select, Stat, cx } from '../ui/kit.jsx';
import { CarThumb, WashBay } from '../ui/car.jsx';
import { Loaded } from '../ui/view.jsx';
import { confirmHold } from '../ui/overlays.jsx';
import { Bars, Columns, Steps } from './shared.jsx';
import { washerSheet, overviewSheet } from './reviews.jsx';
import { Stars } from '../ui/kit.jsx';
import * as I from '../ui/icons.jsx';

export const filter = { status: 'active', q: '' };
const period = { preset: '7', from: '', to: '' };

const OrderRow = ({ o, onOpen }) => (
  <button type="button" className="row-card tap order-row" data-order={o.id} onClick={() => { haptic(); onOpen(o.id); }}>
    <CarThumb car={o.car} />
    <span className="grow">
      <b>№{o.id} {o.car.brand} {o.car.model}</b>
      <Plate value={o.car.plate} />
      <span className="hint block">{o.client?.name || '—'}, {when(o.scheduledAt || o.createdAt)}</span>
      <span className="row between"><Badge status={o.status} /><b className="small">{money(o.total)}</b></span>
      {o.status === 'ready' && !o.ackAt && <span className="hint block">{t('notAcked', { n: o.remindCount })}</span>}
    </span>
  </button>
);

// Админ мойки только смотрит и напоминает, главный админ управляет
function OrderSheet({ id, done, close }) {
  const owner = useStore((s) => s.mode === 'owner');
  const [edit, setEdit] = useState({});
  const res = useResource(async () => {
    const [o, washers] = await Promise.all([api(`/orders/${id}`), owner ? api('/admin/washers') : []]);
    return { o, washers };
  }, [id], { live: true, onFail: close });
  const remind = async () => { await api(`/admin/orders/${id}/remind`, 'POST'); toast(t('reminded'), 'good'); await res.refresh(); };
  const apply = async () => { await api(`/owner/orders/${id}`, 'POST', edit); setEdit({}); toast(t('saved'), 'good'); haptic('success'); await res.refresh(); done(); };
  const remove = async () => {
    if (!(await confirmHold(t('delOrderQ'), () => t('delete')))) return;
    await api(`/owner/orders/${id}`, 'DELETE'); close(); toast(t('deleted')); done();
  };
  return (
    <Loaded res={res}>{({ o, washers }) => {
      const status = edit.status ?? o.status, washerId = edit.washerId ?? o.washerId ?? '';
      return (
        <div className="stack">
          <div className="row between"><Badge status={o.status} /><span className="hint">{when(o.createdAt)}</span></div>
          {ACTIVE.includes(o.status) && <WashBay order={o} credit={false} />}
          {o.status !== 'cancelled' && <Steps order={o} />}
          <Card className="stack">
            <div className="row top-align"><CarThumb car={o.car} /><div className="grow"><b>{o.car.brand} {o.car.model}</b><div className="hint">{t(`col_${o.car.color}`)}, {t(`c_${o.car.category}`)}</div><Plate value={o.car.plate} /></div></div>
            <div className="small">{t('client')}: <b>{o.client?.name || '—'}</b>{o.client && !o.client.botOk ? ' (!)' : ''}</div>
            <ContactBar person={o.client} />
            <div className="small">{t('washer')}: <b>{o.washerName || '—'}</b></div>
            {o.scheduledAt && <div className="meta"><I.Clock aria-hidden="true" />{when(o.scheduledAt)}</div>}
            {o.comment && <Note icon={I.Chat}>{o.comment}</Note>}
            {o.cancelReason && <Note icon={I.Closed} tone="warn">{o.cancelReason}</Note>}
            {o.washRating > 0 && <div className="rated">{o.rating > 0 && <span>{t('washer')} <Stars n={o.rating} /></span>}<span>{t('washShort')} <Stars n={o.washRating} /></span></div>}
            {o.review && <div className="small">«{o.review}»</div>}
            <Lines items={o.items} total={o.total} name={tr} />
          </Card>
          {o.status === 'ready' && (
            <>
              <Note icon={o.ackAt ? I.CheckCircle : I.Bell} tone={o.ackAt ? 'good' : 'warn'}>{o.ackAt ? t('acked') : t('notAcked', { n: o.remindCount })}</Note>
              {!o.ackAt && <Button tone="orange" icon={I.Bell} onClick={remind}>{t('remind')}</Button>}
            </>
          )}
          {owner && (
            <Card className="stack">
              <Field label={t('status')} hint={t('hStatus')} group>
                <Chips scroll value={status} onChange={(v) => setEdit((e) => ({ ...e, status: v }))} options={['new', 'accepted', 'washing', 'ready', 'done', 'cancelled'].map((s) => ({ value: s, label: t(`st_${s}`) }))} />
              </Field>
              {status === 'cancelled'
                ? <Field label={t('reason')} hint={t('hReason')}><Input maxLength={200} value={edit.reason || ''} onChange={(reason) => setEdit((e) => ({ ...e, reason }))} /></Field>
                : status !== 'new' && (
                  <Field label={t('assign')} hint={t('hAssign')}>
                    <Select value={washerId} onChange={(v) => setEdit((e) => ({ ...e, washerId: v }))}>
                      <option value="">{t('nobody')}</option>
                      {washers.filter((w) => w.status === 'approved').map((w) => <option key={w.id} value={w.id}>{w.name} ({w.active})</option>)}
                    </Select>
                  </Field>
                )}
              <Button tone="orange" onClick={apply}>{t('apply')}</Button>
              <Button tone="danger" icon={I.Trash} onClick={remove}>{t('delete')}</Button>
            </Card>
          )}
        </div>
      );
    }}</Loaded>
  );
}
export const orderSheet = (id, done) => openSheet(() => t('order', { id }), (close) => <OrderSheet id={id} done={done} close={close} />);

export async function decide(id, approve, done) {
  await api(`/admin/washers/${id}/decide`, 'POST', { approve });
  toast(t('saved'), 'good'); haptic('success'); await done();
}

// Поле поиска ждёт паузы в наборе, чтобы не дёргать сервер на каждую букву
export function useSearch(initial, onSettle) {
  const [text, setText] = useState(initial);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return undefined; }
    const timer = setTimeout(() => onSettle(text), 350);
    return () => clearTimeout(timer);
  }, [text]);
  return [text, setText];
}

export function OverviewView() {
  const mode = useStore((s) => s.mode);
  const res = useResource(() => api('/admin/dashboard'), [], { live: true });
  const [day, setDay] = useState('');
  return (
    <>
      <h1>{t('overview')}</h1>
      <Loaded res={res}>{({ live, today, days, people, rating }) => {
        const picked = days.find((d) => d.day === day) || days.at(-1);
        return (
          <div className="stack">
            {people.pending > 0 && <Button tone="orange" size="lg" block icon={I.UserCheck} className="attention" onClick={() => go(mode === 'owner' ? 'people' : 'staff')}>{t('pendingN', { n: people.pending })}</Button>}
            <div className="stats"><Stat hero wide label={t('revenueToday')} value={today.revenue} suffix={t('cur')} /></div>
            <div className="stats four">
              {['new', 'accepted', 'washing', 'ready'].map((s) => <Stat key={s} label={t(`st_${s}`)} value={live[s]} onClick={() => { filter.status = s; go('orders'); }} />)}
            </div>
            <div className="stats">
              <Stat label={t('completedToday')} value={today.completed} />
              <Stat label={t('unacked')} value={live.unacked} />
              <Stat label={t('shiftNow')} value={people.onShift} />
              <Stat label={t('clients')} value={people.clients} />
              <Stat wide label={t('washRating')} text={rating.count ? `★ ${rating.avg.toFixed(1)}` : '—'} onClick={overviewSheet}><span className="hint">{t('reviews')} ({rating.count})</span></Stat>
            </div>
            <Head title={t('week')} />
            <Card className="stack"><Columns days={days} selected={picked.day} onSelect={setDay} /><div className="row between"><span>{picked.day}</span><b>{money(picked.revenue)}</b></div><div className="hint">{t('tapBar')}</div></Card>
          </div>
        );
      }}</Loaded>
    </>
  );
}

export function OrdersView() {
  const [status, setStatus] = useState(filter.status);
  const [q, setQ] = useSearch(filter.q, () => res.retryQuiet());
  filter.status = status; filter.q = q;
  const res = useResource(() => api(`/admin/orders?status=${filter.status}&q=${encodeURIComponent(filter.q)}`), [status], { live: true });
  res.retryQuiet = () => res.refresh().catch(() => {});
  const items = ['active', 'new', 'accepted', 'washing', 'ready', 'done', 'cancelled', 'all'];
  return (
    <>
      <h1>{t('orders')}</h1>
      <div className="stack">
        <Chips scroll value={status} onChange={setStatus} options={items.map((s) => ({ value: s, label: t(['active', 'all'].includes(s) ? s : `st_${s}`) }))} />
        <Field label={t('search')} hint={t('hOrderSearch')}><Input type="search" value={q} onChange={setQ} /></Field>
        <Loaded res={res}>{(orders) => (orders.length
          ? <div className="list">{orders.map((o) => <OrderRow key={o.id} o={o} onOpen={(id) => orderSheet(id, res.refresh)} />)}</div>
          : <Empty icon={I.Search} text={t('empty')} />)}</Loaded>
      </div>
    </>
  );
}

function ReportBody({ r, day, setDay }) {
  const days = [];
  for (let d = new Date(`${r.from}T00:00:00Z`); d.toISOString().slice(0, 10) <= r.to; d.setUTCDate(d.getUTCDate() + 1)) {
    const key = d.toISOString().slice(0, 10);
    days.push(r.byDay.find((x) => x.day === key) || { day: key, revenue: 0, completed: 0 });
  }
  const picked = days.find((d) => d.day === day) || days.at(-1);
  const group = (title, rows, label) => rows.length > 0 && <><Head title={t(title)} /><Card><Bars rows={rows.map((x) => ({ label: label(x), value: x.revenue }))} format={(x) => { const row = rows.find((y) => label(y) === x.label); return `${row.count} × ${money(row.revenue)}`; }} /></Card></>;
  return (
    <>
      <div className="stats">
        <Stat hero wide label={t('revenue')} value={r.revenue} suffix={t('cur')} />
        <Stat label={t('completed')} value={r.completed} />
        <Stat label={t('cancelledN')} value={r.cancelled} />
        <Stat label={t('average')} value={Math.round(r.average)} suffix={t('cur')} />
        <Stat label={t('avgTime')} text={r.minutes != null ? `${r.minutes} ${t('min')}` : '—'} />
        <Stat wide label={t('washRating')} text={r.rating ? `★ ${r.rating}` : '—'} />
      </div>
      {r.archived > 0 && <Note icon={I.Database}>{t('archiveNote', { n: r.archived })}</Note>}
      <Head title={t('byDay')} />
      <Card className="stack"><Columns days={days} selected={picked.day} onSelect={setDay} /><div className="row between"><span>{picked.day} ({picked.completed})</span><b>{money(picked.revenue)}</b></div></Card>
      {group('byService', r.byService, (x) => tr(x.name))}
      {group('byWasher', r.byWasher, (x) => `${x.name}${x.rating ? ` ★ ${x.rating}` : ''}`)}
      {group('byBrand', r.byBrand, (x) => x.name)}
      {group('byPay', r.byPay, (x) => t(`pay_${x.name || 'cash'}`))}
    </>
  );
}

const range = () => (period.preset === 'custom' ? [period.from || isoDay(6), period.to || isoDay(0)] : [isoDay(Number(period.preset) - 1), isoDay(0)]);

export function ReportsView() {
  const [preset, setPreset] = useState(period.preset);
  const [, bump] = useState(0);
  const [day, setDay] = useState('');
  period.preset = preset;
  const res = useResource(() => { const [from, to] = range(); return api(`/admin/report?from=${from}&to=${to}`); }, [preset, period.from, period.to]);
  const pick = (v) => { if (v === 'custom') [period.from, period.to] = range(); setPreset(v); };
  const exportCsv = async () => { const [from, to] = range(); await api('/admin/report/export', 'POST', { from, to }); toast(t('exported'), 'good'); };
  const dates = (key) => (v) => { period[key] = v; bump((n) => n + 1); };
  return (
    <>
      <h1>{t('reports')}</h1>
      <div className="stack">
        <Chips value={preset} onChange={pick} options={[['1', 'd_today'], ['7', 'd_7'], ['30', 'd_30'], ['custom', 'd_custom']].map(([value, k]) => ({ value, label: t(k) }))} />
        {preset === 'custom' && <div className="row"><Field label={t('dateFrom')}><Input type="date" value={period.from} onChange={dates('from')} /></Field><Field label={t('dateTo')}><Input type="date" value={period.to} onChange={dates('to')} /></Field></div>}
        <div className="hint">{t('hPeriod')}</div>
        <Loaded res={res}>{(r) => <><ReportBody r={r} day={day} setDay={setDay} /><Button tone="orange" size="lg" block icon={I.Csv} onClick={exportCsv}>{t('exportCsv')}</Button></>}</Loaded>
      </div>
    </>
  );
}

export function StaffView() {
  const canApprove = useStore((s) => s.me.user.canApprove);
  const res = useResource(() => api('/admin/washers'), [], { live: true });
  return (
    <>
      <h1>{t('staff')}</h1>
      <Loaded res={res}>{(list) => (
        <div className="stack">
          <Button icon={I.Star} onClick={overviewSheet}>{t('reviews')}</Button>
          {list.map((w) => (
            <Card key={w.id} className="stack" data-washer={w.id}>
              <div className="row between"><h3>{w.name}</h3><Badge status={w.blocked ? 'rejected' : w.status}>{t(w.blocked ? 'r_blocked' : `w_${w.status}`)}</Badge></div>
              {w.about && <div className="small">{w.about}</div>}
              <ContactBar person={w} />
              {w.status === 'approved' && (
                <>
                  <div className="hint">{t(w.onShift ? 'shiftOn' : 'shiftOff')}, {t('activeN', { n: w.active })}, {t('doneToday')}: {w.today}</div>
                  <Button size="sm" onClick={() => washerSheet(w.id)}>{w.reviews ? `★ ${w.rating.toFixed(1)}, ` : ''}{t('reviews')} ({w.reviews})</Button>
                </>
              )}
              {w.status === 'pending' && (canApprove
                ? <div className="row"><Button tone="green" className="grow" onClick={() => decide(w.id, true, res.refresh)}>{t('approve')}</Button><Button tone="danger" className="grow" onClick={() => decide(w.id, false, res.refresh)}>{t('reject')}</Button></div>
                : <div className="hint">{t('approveOwner')}</div>)}
            </Card>
          ))}
          {!list.length && <Empty icon={I.UserCheck} text={t('empty')} />}
        </div>
      )}</Loaded>
    </>
  );
}
