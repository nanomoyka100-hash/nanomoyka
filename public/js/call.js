// Страница звонка: открывается из Telegram во внешнем браузере и сразу набирает номер
const params = new URLSearchParams(location.search);
const digits = params.get('n') || '';
const labels = { ru: 'Позвонить', uz: 'Qo‘ng‘iroq qilish', en: 'Call', zh: '拨打电话' };
if (/^\d{7,15}$/.test(digits)) {
  const link = document.getElementById('call');
  link.href = `tel:+${digits}`;
  link.textContent = `📞 ${labels[params.get('l')] || labels.ru}`;
  link.hidden = false;
  document.getElementById('number').textContent = `+${digits}`;
  location.href = link.href;
}
