import { Suspense, lazy, useEffect, useState } from 'react';
import ClickSpark from './rb/ClickSpark/ClickSpark.jsx';
import { useStore } from './lib/store.js';
import { MODES, availableModes } from './lib/session.js';
import { t } from './lib/format.js';
import { Background } from './ui/background.jsx';
import { Header, Nav } from './ui/nav.jsx';
import { Sheets, Toasts } from './ui/overlays.jsx';
import { Boundary } from './ui/boundary.jsx';
import { Loading, Button } from './ui/kit.jsx';
import { BootError, Onboarding, Pending, Status, openModes, openProfile } from './screens/shell.jsx';
import { HomeView, BookView, GarageView } from './screens/client.jsx';
import { ClientReviewsView, MyReviewsView } from './screens/reviews.jsx';
import { QueueView, MineView, HistoryView } from './screens/washer.jsx';
import { OverviewView, OrdersView, ReportsView, StaffView } from './screens/admin.jsx';
import { PeopleView, ManageView } from './screens/owner.jsx';
import * as I from './ui/icons.jsx';

const VIEWS = {
  client: { home: HomeView, book: BookView, garage: GarageView, reviews: ClientReviewsView },
  washer: { queue: QueueView, mine: MineView, history: HistoryView, reviews: MyReviewsView },
  admin: { overview: OverviewView, orders: OrdersView, reports: ReportsView, staff: StaffView },
  owner: { overview: OverviewView, orders: OrdersView, reports: ReportsView, people: PeopleView, manage: ManageView },
};

function Screen() {
  const mode = useStore((s) => s.mode);
  const tab = useStore((s) => s.tab);
  const dir = useStore((s) => s.dir);
  useStore((s) => s.lang);
  const View = VIEWS[mode]?.[tab];
  if (!View) return null;
  // key перезапускает вход экрана при смене вкладки, режима или языка
  return <main id="view"><div key={`${mode}-${tab}`} className={`page ${dir > 0 ? 'go-next' : 'go-prev'}`}><Boundary fallback={<Status icon={I.Offline} title={t('e_server')} />}><View /></Boundary></div></main>;
}

function Content() {
  const me = useStore((s) => s.me);
  const mode = useStore((s) => s.mode);
  useStore((s) => s.lang);
  const { user } = me;
  const modes = availableModes(me);
  if (user.blocked) return <><Header onProfile={openProfile} /><Status icon={I.Lock} title={t('blockedTitle')} sub={t('blockedSub')} /></>;
  if (!modes.length) {
    return (
      <>
        <Header onProfile={openProfile} />
        {user.washerStatus === 'pending' ? <Pending />
          : user.washerStatus === 'rejected' ? <RejectedGate />
            : <Onboarding />}
      </>
    );
  }
  return <><Header onProfile={openProfile} onModes={modes.length > 1 ? openModes : null} />{mode && <Screen />}<Nav /></>;
}

// «Подать заново» открывает регистрацию, пока заявка не будет отправлена снова
function RejectedGate() {
  const [again, setAgain] = useState(false);
  if (again) return <Onboarding />;
  return <Status icon={I.Mail} title={t('rejectedTitle')}><Button tone="orange" size="lg" onClick={() => setAgain(true)}>{t('again')}</Button></Status>;
}

export default function App() {
  const boot = useStore((s) => s.boot);
  const theme = useStore((s) => s.theme);
  return (
    <ClickSpark sparkColor={theme === 'dark' ? '#ffa21f' : '#ff6a00'} sparkSize={9} sparkRadius={26} sparkCount={7} duration={520} extraScale={1}>
      <Background />
      <div id="app">
        {boot === 'loading' && <Loading />}
        {boot === 'error' && <BootError />}
        {boot === 'ready' && <Content />}
      </div>
      <Sheets />
      <Toasts />
    </ClickSpark>
  );
}
