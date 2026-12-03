// Общая обёртка для данных экрана: загрузка, ошибка с повтором, содержимое
import { t } from '../lib/format.js';
import { Button, Loading, Orb } from './kit.jsx';
import * as I from './icons.jsx';

export function Loaded({ res, children }) {
  if (res.data !== undefined) return children(res.data);
  if (!res.error) return <Loading />;
  return <div className="empty"><Orb icon={I.Offline} /><Button tone="orange" size="lg" onClick={res.retry}>{t('retry')}</Button></div>;
}
