// Тексты бота: [ru, uz, en, zh]
import { LANGS, esc } from './util.js';

const M = {
  open: ['🚿 Открыть приложение', '🚿 Ilovani ochish', '🚿 Open app', '🚿 打开应用'],
  welcome: [
    'Здравствуйте, {name}! 👋\n\n<b>{wash}</b> — запись на мойку и отслеживание машины в реальном времени.\n\nНажмите кнопку ниже.',
    'Assalomu alaykum, {name}! 👋\n\n<b>{wash}</b> — avtoyuvishga yozilish va mashinani real vaqtda kuzatish.\n\nQuyidagi tugmani bosing.',
    'Hello, {name}! 👋\n\n<b>{wash}</b> — book a wash and track your car in real time.\n\nTap the button below.',
    '您好，{name}！👋\n\n<b>{wash}</b> — 在线预约洗车，实时查看进度。\n\n请点击下方按钮。'],
  noUrl: ['Приложение ещё настраивается.', 'Ilova hali sozlanmoqda.', 'The app is still being set up.', '应用正在配置中。'],
  yourId: ['Ваш Telegram ID: <code>{id}</code>', 'Sizning Telegram ID: <code>{id}</code>', 'Your Telegram ID: <code>{id}</code>', '您的 Telegram ID：<code>{id}</code>'],
  phoneSaved: ['✅ Номер сохранён. Вернитесь в приложение.', '✅ Raqam saqlandi. Ilovaga qayting.', '✅ Phone saved. Return to the app.', '✅ 号码已保存，请返回应用。'],
  newOrder: ['🆕 Новый заказ №{id}\n🚗 {car}\n🧾 {services}\n💰 {total} сум{time}', '🆕 Yangi buyurtma №{id}\n🚗 {car}\n🧾 {services}\n💰 {total} so‘m{time}', '🆕 New order #{id}\n🚗 {car}\n🧾 {services}\n💰 {total} UZS{time}', '🆕 新订单 #{id}\n🚗 {car}\n🧾 {services}\n💰 {total} 苏姆{time}'],
  accepted: ['👌 Заказ №{id} принят. Мойщик: {washer}{rating}', '👌 №{id} buyurtma qabul qilindi. Yuvuvchi: {washer}{rating}', '👌 Order #{id} accepted. Washer: {washer}{rating}', '👌 订单 #{id} 已接单。洗车师：{washer}{rating}'],
  acceptedContact: [
    '👌 Заказ №{id} принят.\n🧑‍🔧 Мойщик: <b>{washer}</b>{rating}\n📞 {phone}\nМожно позвонить или написать ему напрямую.',
    '👌 №{id} buyurtma qabul qilindi.\n🧑‍🔧 Yuvuvchi: <b>{washer}</b>{rating}\n📞 {phone}\nUnga qo‘ng‘iroq qilishingiz yoki yozishingiz mumkin.',
    '👌 Order #{id} accepted.\n🧑‍🔧 Washer: <b>{washer}</b>{rating}\n📞 {phone}\nYou can call or message them directly.',
    '👌 订单 #{id} 已接单。\n🧑‍🔧 洗车师：<b>{washer}</b>{rating}\n📞 {phone}\n您可以直接打电话或发消息给他。'],
  writeWasher: ['✍️ Написать мойщику', '✍️ Yuvuvchiga yozish', '✍️ Message the washer', '✍️ 联系洗车师'],
  newReview: ['⭐ Новый отзыв по заказу №{id}\n{stars}{text}', '⭐ №{id} buyurtma bo‘yicha yangi sharh\n{stars}{text}', '⭐ New review for order #{id}\n{stars}{text}', '⭐ 订单 #{id} 收到新评价\n{stars}{text}'],
  washing: ['🫧 Начали мыть вашу машину {car}', '🫧 {car} mashinangizni yuvishni boshladik', '🫧 We started washing your {car}', '🫧 您的 {car} 开始清洗了'],
  ready: ['✅ <b>Ваша машина готова!</b>\n🚗 {car}\n🧾 Заказ №{id} · {total} сум\n\nНажмите «Понял», иначе напомним через {min} мин.', '✅ <b>Mashinangiz tayyor!</b>\n🚗 {car}\n🧾 №{id} buyurtma · {total} so‘m\n\n«Tushundim» tugmasini bosing, aks holda {min} daqiqadan keyin eslatamiz.', '✅ <b>Your car is ready!</b>\n🚗 {car}\n🧾 Order #{id} · {total} UZS\n\nTap “Got it”, or we will remind you in {min} min.', '✅ <b>您的爱车已洗好！</b>\n🚗 {car}\n🧾 订单 #{id} · {total} 苏姆\n\n请点击“知道了”，否则 {min} 分钟后再次提醒。'],
  remind: ['🔔 Напоминание №{n}\n', '🔔 {n}-eslatma\n', '🔔 Reminder #{n}\n', '🔔 第 {n} 次提醒\n'],
  gotIt: ['👍 Понял', '👍 Tushundim', '👍 Got it', '👍 知道了'],
  ackDone: ['Спасибо! Ждём вас.', 'Rahmat! Sizni kutamiz.', 'Thank you! See you soon.', '谢谢！期待您的光临。'],
  ackOld: ['Уже подтверждено', 'Allaqachon tasdiqlangan', 'Already confirmed', '已确认过'],
  clientAck: ['👍 Клиент подтвердил готовность по заказу №{id}', '👍 Mijoz №{id} buyurtma tayyorligini tasdiqladi', '👍 Client confirmed order #{id}', '👍 客户已确认订单 #{id}'],
  done: ['🏁 Заказ №{id} завершён. Спасибо! Оцените мойку в приложении ⭐', '🏁 №{id} buyurtma yakunlandi. Rahmat! Ilovada baholang ⭐', '🏁 Order #{id} completed. Thank you! Rate us in the app ⭐', '🏁 订单 #{id} 已完成。感谢光临！请在应用中评分 ⭐'],
  cancelled: ['❌ Заказ №{id} отменён. {reason}', '❌ №{id} buyurtma bekor qilindi. {reason}', '❌ Order #{id} cancelled. {reason}', '❌ 订单 #{id} 已取消。{reason}'],
  washerRequest: ['🧑‍🔧 Новая заявка мойщика: {name}, {phone}', '🧑‍🔧 Yuvuvchidan yangi ariza: {name}, {phone}', '🧑‍🔧 New washer application: {name}, {phone}', '🧑‍🔧 新的洗车师申请：{name}，{phone}'],
  washerApproved: ['🎉 Вы приняты! Откройте приложение, чтобы брать заказы.', '🎉 Qabul qilindingiz! Buyurtma olish uchun ilovani oching.', '🎉 You are approved! Open the app to take orders.', '🎉 您已通过审核！打开应用即可接单。'],
  washerRejected: ['Ваша заявка мойщика отклонена.', 'Yuvuvchi arizangiz rad etildi.', 'Your washer application was declined.', '您的洗车师申请未通过。'],
  csvReport: ['📊 Отчёт {from} — {to}', '📊 Hisobot {from} — {to}', '📊 Report {from} — {to}', '📊 报表 {from} — {to}'],
  cleanup: ['🧹 Еженедельная очистка базы\nЗаказов в архив: {orders}\nЗаписей журнала: {logs}\nЛишних фото: {photos}\nИтоги по дням сохранены.', '🧹 Bazani haftalik tozalash\nArxivlangan buyurtmalar: {orders}\nJurnal yozuvlari: {logs}\nOrtiqcha rasmlar: {photos}\nKunlik jami saqlandi.', '🧹 Weekly database cleanup\nOrders archived: {orders}\nLog records: {logs}\nUnused photos: {photos}\nDaily totals are kept.', '🧹 每周数据库清理\n归档订单：{orders}\n日志记录：{logs}\n无用照片：{photos}\n每日汇总已保留。'],
};

export function msg(lang, key, vars = {}) {
  const i = Math.max(0, LANGS.indexOf(lang));
  return M[key][i].replace(/\{(\w+)\}/g, (_, k) => esc(vars[k] ?? ''));
}
