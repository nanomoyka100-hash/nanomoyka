// Рейтинги и отзывы: о каждом мойщике и о мойке в целом
import { api } from '../lib/api.js';
import { getState, useStore } from '../lib/store.js';
import { useResource } from '../lib/sync.js';
import { t, date } from '../lib/format.js';
import { openSheet, toast } from '../lib/ui-actions.js';
import { Button, Card, Empty, Head, Num, RatingChip, Stars, cx } from '../ui/kit.jsx';
import { Loaded } from '../ui/view.jsx';
import * as I from '../ui/icons.jsx';

// Крупная оценка и сколько раз поставили каждую звезду
function Score({ data, title }) {
  const { avg, count } = data;
  return (
    <Card className="score" glow="orange">
      {title && <h3 className="score-title">{title}</h3>}
      <div className="score-main">
        <span className="score-num">{count ? <Num value={avg} decimals={1} size={50} /> : '—'}</span>
        <Stars n={Math.round(avg || 0)} />
        <span className="hint">{count ? t('ratingsN', { n: count }) : t('noRating')}</span>
      </div>
      <div className="score-bars">
        {[5, 4, 3, 2, 1].map((s) => (
          <div className="score-row" key={s}><span>{s}</span><div className="meter"><i style={{ width: `${count ? (data.stars[s] / count) * 100 : 0}%` }} /></div><span>{data.stars[s]}</span></div>
        ))}
      </div>
    </Card>
  );
}

function ReviewList({ items, refresh }) {
  const owner = useStore((s) => Boolean(s.me.user.isOwner && s.mode === 'owner'));
  if (!items.length) return <Empty icon={I.Star} text={t('noReviews')} />;
  const moderate = async (r) => { await api(`/owner/reviews/${r.id}`, 'PATCH', { hidden: !r.hidden }); toast(t('saved'), 'good'); await refresh(); };
  return (
    <div className="list">
      {items.map((r) => (
        <article key={r.id} className={cx('row-card review', r.hidden && 'hidden-review')}>
          <div className="row between"><b>{r.name || t('client')}</b><Stars n={r.rating} /></div>
          {r.text && <p>{r.text}</p>}
          <div className="hint">{[r.car, date(r.at)].filter(Boolean).join(', ')}</div>
          {r.hidden && <div className="hint">{t('hiddenNote')}</div>}
          {owner && (r.text || r.hidden) && <Button size="sm" onClick={() => moderate(r)}>{t(r.hidden ? 'showReview' : 'hideReview')}</Button>}
        </article>
      ))}
    </div>
  );
}

// Отзывы об одном мойщике
function WasherReviews({ id, close }) {
  const res = useResource(() => api(`/reviews?washer=${id}`), [id], { live: true, onFail: close });
  return (
    <Loaded res={res}>{(data) => (
      <div className="stack">
        {data.subject && <div><h2>{data.subject.name}</h2>{data.subject.about && <p className="hint">{data.subject.about}</p>}</div>}
        <Score data={data} />
        <ReviewList items={data.items} refresh={res.refresh} />
      </div>
    )}</Loaded>
  );
}
export const washerSheet = (id) => openSheet(() => t('washerReviews'), (close) => <WasherReviews id={id} close={close} />);

// Общий рейтинг мойки, мойщики и последние отзывы
const loadOverview = async () => {
  const [summary, wash] = await Promise.all([api('/reviews/summary'), api('/reviews')]);
  return { summary, wash };
};
function Overview({ close }) {
  const res = useResource(loadOverview, [], { live: true, onFail: close });
  return (
    <Loaded res={res}>{({ summary, wash }) => (
      <div className="stack">
        <Score data={summary.wash} title={getState().me.settings.washName} />
        {summary.washers.length > 0 && (
          <>
            <Head title={t('ourWashers')} />
            <div className="list">
              {summary.washers.map((w) => (
                <button type="button" className="row-card tap person" key={w.id} onClick={() => washerSheet(w.id)}>
                  <span className="avatar" aria-hidden="true">{(w.name || '?').slice(0, 1).toUpperCase()}</span>
                  <span className="grow"><b>{w.name}</b>{w.about && <span className="hint block">{w.about}</span>}</span>
                  <RatingChip avg={w.avg} count={w.count} />
                </button>
              ))}
            </div>
          </>
        )}
        <Head title={t('washReviews')} />
        <ReviewList items={wash.items} refresh={res.refresh} />
      </div>
    )}</Loaded>
  );
}
export const overviewSheet = () => openSheet(() => t('reviews'), (close) => <Overview close={close} />);

// Вкладка клиента
export function ClientReviewsView() {
  return <><h1>{t('reviews')}</h1><Overview /></>;
}

// Вкладка мойщика: свой рейтинг и отзывы
export function MyReviewsView() {
  const res = useResource(() => api('/reviews?washer=me'), [], { live: true });
  return (
    <>
      <h1>{t('myReviews')}</h1>
      <Loaded res={res}>{(data) => (
        <div className="stack">
          <Score data={data} />
          <Button size="lg" block tone="blue" icon={I.Star} onClick={overviewSheet}>{t('washRating')}</Button>
          <ReviewList items={data.items} refresh={res.refresh} />
        </div>
      )}</Loaded>
    </>
  );
}
