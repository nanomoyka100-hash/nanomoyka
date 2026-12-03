const env = process.env;
const domain = env.RAILWAY_PUBLIC_DOMAIN ? `https://${env.RAILWAY_PUBLIC_DOMAIN}` : '';
const onRailway = Boolean(env.RAILWAY_ENVIRONMENT || env.RAILWAY_ENVIRONMENT_NAME || env.RAILWAY_PROJECT_ID);

export const config = {
  port: Number(env.PORT) || 3000,
  botToken: (env.BOT_TOKEN || '').trim(),
  ownerIds: (env.OWNER_IDS || '').split(/[,\s]+/).filter(Boolean),
  databaseUrl: env.DATABASE_URL || '',
  webappUrl: (env.WEBAPP_URL || domain).replace(/\/+$/, ''),
  tz: env.TZ_NAME || 'Asia/Tashkent',
  apiBase: env.TELEGRAM_API_BASE || 'https://api.telegram.org',
  // Вход без Telegram только для локальной разработки; на Railway всегда выключен.
  devMode: env.DEV_MODE === '1' && !onRailway && env.NODE_ENV !== 'production',
  // Источник фото машин
  wikiApi: env.WIKI_API || 'https://en.wikipedia.org/w/api.php',
  commonsApi: env.COMMONS_API || 'https://commons.wikimedia.org/w/api.php',
  imageHosts: (env.IMAGE_HOSTS || 'upload.wikimedia.org').split(','),
  photoDelayMs: Number(env.PHOTO_DELAY_MS ?? 400),
  photoPrefetch: env.PHOTO_PREFETCH !== '0',
  tickMs: Number(env.TICK_MS) || 15000,
};

export function assertConfig() {
  const missing = [];
  if (!config.databaseUrl) missing.push('DATABASE_URL');
  if (!config.botToken) missing.push('BOT_TOKEN');
  if (missing.length) {
    console.error(`Не заданы переменные: ${missing.join(', ')} (см. README.md)`);
    process.exit(1);
  }
  if (!config.ownerIds.length) console.warn('OWNER_IDS пуст: главная админка никому не доступна. Напишите боту /id.');
  if (!config.webappUrl.startsWith('https://')) console.warn('Нет HTTPS-адреса: сгенерируйте домен в Railway (Settings → Networking).');
}
