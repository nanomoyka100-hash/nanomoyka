// Разделы мойщика: очередь, мои заказы, история
import { api } from '../lib/api.js';
import { useStore } from '../lib/store.js';
import { useResource } from '../lib/sync.js';
import { go } from '../lib/session.js';
import { t, tr, when, STAGES } from '../lib/format.js';
import { haptic } from '../lib/tg.js';
import { toast, confetti } from '../lib/ui-actions.js';
import { Badge, Button, Card, Chips, ContactBar, Empty, Hold, Lines, Note, Stars, Stat, Switch, Tip, cx } from '../ui/kit.jsx';
import { CarThumb, WashBay } from '../ui/car.jsx';
import { Loaded } from '../ui/view.jsx';
import { choose } from '../ui/overlays.jsx';
import { Plate } from '../ui/kit.jsx';
import * as I from '../ui/icons.jsx';

function Job({ order: o, history, refresh }) {
  const post = async (job, body = {}) => {
    try { await api(`/washer/orders/${o.id}/${job}`, 'POST', body); }
    catch (e) { await refresh(); throw e; }
    haptic('success');
    toast(t('saved'), 'good');
    if (job === 'take') go('mine'); else await refresh();
  };
  const ready = async () => { await post('ready'); confetti(); };
  const done = async () => {
    const payMethod = await choose(t('payQ'), () => ['cash', 'card', 'transfer'].map((v) => ({ value: v, label: t(`pay_${v}`), tone: v === 'cash' ? 'orange' : 'plain' })));
    if (!payMethod) return;
    await post('done', { payMethod }); confetti();
  };
  const stage = async (s) => { await api(`/washer/orders/${o.id}/stage`, 'POST', { stage: s }); await refresh(); };
  return (
    <Card className="job stack" data-order={o.id}>
      <div className="row between"><h3>{t('order', { id: o.id })}</h3><Badge status={o.status} /></div>
      {o.status === 'washing' && <WashBay order={o} credit={false} />}
      <div className="row top-align"><CarThumb car={o.car} /><div className="grow"><b>{o.car.brand} {o.car.model}</b><div className="hint">{t(`col_${o.car.color}`)}, {t(`c_${o.car.category}`)}</div><Plate value={o.car.plate} /></div></div>
      <Lines items={o.items} total={o.total} name={tr} />
      <div className="small">{t('client')}: <b>{o.client?.name || '—'}</b></div>
      {o.status !== 'done' && <ContactBar person={o.client} />}
      {o.scheduledAt && <div className="meta"><I.Clock aria-hidden="true" />{when(o.scheduledAt)}</div>}
      {o.comment && <Note icon={I.Chat}>{o.comment}</Note>}
      {o.status === 'new' && <Button size="lg" tone="orange" block onClick={() => post('take')}>{t('take')}</Button>}
      {o.status === 'accepted' && <div className="row"><Button className="grow" onClick={() => post('release')}>{t('release')}</Button><Button className="grow" tone="orange" onClick={() => post('start')}>{t('start')}</Button></div>}
      {o.status === 'washing' && (
        <>
          <Chips scroll value={o.stage} onChange={stage} options={STAGES.map((s) => ({ value: s, label: t(`sg_${s}`) }))} />
          <Hold tone="green" icon={I.Check} label={t('markReady')} onHold={ready} />
        </>
      )}
      {o.status === 'ready' && (
        <>
          <Note icon={o.ackAt ? I.CheckCircle : I.Bell} tone={o.ackAt ? 'good' : 'warn'}>{o.ackAt ? t('acked') : t('notAcked', { n: o.remindCount })}</Note>
          <Button size="lg" tone="orange" block onClick={done}>{t('handOver')}</Button>
        </>
      )}
      {history && (
        <><div className="row between hint"><span>{when(o.closedAt)}, {t(`pay_${o.payMethod || 'cash'}`)}</span>{o.rating > 0 && <Stars n={o.rating} />}</div>{o.review && <div className="hint">{o.review}</div>}</>
      )}
    </Card>
  );
}

const NAMES = { queue: 'queue', mine: 'mine', history: 'history' };
function Tab({ tab }) {
  const username = useStore((s) => s.me.user.username);
  const res = useResource(async () => {
    const [orders, summary] = await Promise.all([api(`/washer/orders?tab=${tab}`), api('/washer/summary')]);
    return { orders, summary };
  }, [tab], { live: true });
  const shift = async (v) => { await api('/washer/shift', 'POST', { onShift: v }); await res.refresh(); };
  return (
    <>
      <h1>{t(NAMES[tab])}</h1>
      <Loaded res={res}>{({ orders, summary: s }) => (
        <div className="stack">
          {tab !== 'history' && !username && <Note>{t('noUsername')}</Note>}
          {tab === 'queue' && (
            <>
              <Card><Switch checked={s.onShift} onChange={shift} label={t('onShift')} hint={t('hShift')} /></Card>
              <div className="stats">
                <Stat label={t('doneToday')} value={s.doneToday} />
                <Stat label={t('rating')} text={s.rating ? `★ ${s.rating}` : '—'} />
                <Stat wide label={t('earned')} value={s.sumToday} suffix={t('cur')} />
              </div>
            </>
          )}
          {tab !== 'history' && <Tip id={tab} text={tab === 'queue' ? 'tipQueue' : 'tipMine'} />}
          {orders.map((o) => <Job key={o.id} order={o} history={tab === 'history'} refresh={res.refresh} />)}
          {!orders.length && <Empty icon={tab === 'queue' ? I.Drop : I.Spark} text={t('empty')} />}
        </div>
      )}</Loaded>
    </>
  );
}
export const QueueView = () => <Tab tab="queue" />;
export const MineView = () => <Tab tab="mine" />;
export const HistoryView = () => <Tab tab="history" />;
