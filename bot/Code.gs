/**
 * Telegram-бот «email → Google Таблица» без отдельного сервера.
 * Ключ бота и ID таблицы хранятся в свойствах скрипта: BOT_TOKEN, SHEET_ID, WEBAPP_URL.
 * В коде и в таблице ключа нет.
 */
const SHEET_NAME = 'Задача 2';
const HEADERS = ['Дата и время (МСК)', 'Email'];

function prop_(name) {
  const v = PropertiesService.getScriptProperties().getProperty(name);
  if (!v) throw new Error('Не заполнено свойство скрипта: ' + name);
  return v.trim();
}

/** Запустить один раз после публикации веб-приложения. */
function setup() {
  sheet_();
  if (!/\/exec$/.test(prop_('WEBAPP_URL'))) throw new Error('WEBAPP_URL должен заканчиваться на /exec');
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('HOOK_KEY')) props.setProperty('HOOK_KEY', Utilities.getUuid());
  const url = prop_('WEBAPP_URL') + '?k=' + prop_('HOOK_KEY');
  const ok = tg_('setWebhook', { url: url, allowed_updates: ['message'], drop_pending_updates: true });
  if (!ok) throw new Error('Telegram не принял адрес. Проверьте BOT_TOKEN и WEBAPP_URL.');
  console.log('Готово: бот подключён к таблице.');
}

function doPost(e) {
  try {
    if (e && e.parameter && e.parameter.k === prop_('HOOK_KEY')) handle_(JSON.parse(e.postData.contents));
  } catch (err) {
    log_(err);
  }
  return HtmlService.createHtmlOutput('ok');
}

function handle_(update) {
  const msg = update.message;
  if (!msg || !msg.chat) return;
  const lock = LockService.getScriptLock();
  let reply;
  try {
    lock.waitLock(20000);
    // Telegram может прислать одно сообщение повторно: второй раз его не записываем.
    const cache = CacheService.getScriptCache(), key = 'u' + update.update_id;
    if (cache.get(key)) return;
    reply = reply_(msg.text || msg.caption || '');
    SpreadsheetApp.flush();
    try { cache.put(key, '1', 21600); } catch (err) { log_(err); }
  } catch (err) {
    log_(err);
    reply = 'Не удалось записать. Пришлите email ещё раз через минуту.';
  } finally {
    lock.releaseLock();
  }
  tg_('sendMessage', { chat_id: msg.chat.id, text: reply });
}

function reply_(text) {
  if (/^\/start/.test(text)) return 'Привет! Пришлите email, и я сразу запишу его в таблицу. Можно несколько в одном сообщении.';
  const emails = parseEmails_(text);
  if (!emails.length) return 'Не вижу здесь email. Пример: name@example.com';
  const sh = sheet_(), last = sh.getLastRow();
  const known = last > 1 ? sh.getRange(2, 2, last - 1, 1).getValues().map(function (r) { return String(r[0]).toLowerCase(); }) : [];
  const now = Utilities.formatDate(new Date(), 'Europe/Moscow', 'dd.MM.yyyy HH:mm:ss');
  const lines = emails.map(function (m) {
    const at = known.indexOf(m);
    if (at >= 0) return m + ' уже есть в таблице, строка ' + (at + 2);
    known.push(m);
    sh.appendRow([now, asText_(m)]);
    return 'Записал ' + m + ', строка ' + (known.length + 1);
  });
  return lines.join('\n');
}

/** Делит сообщение на слова и берёт только целые адреса: обрезанный адрес хуже, чем просьба прислать ещё раз. */
function parseEmails_(text) {
  const name = "[\\p{L}\\p{M}\\p{N}!#$%&'’*+/=?^_`{|}~\\-]+";
  const label = '[\\p{L}\\p{N}](?:[\\p{L}\\p{M}\\p{N}\\-]*[\\p{L}\\p{M}\\p{N}])?';
  const email = new RegExp('^' + name + '(?:\\.' + name + ')*@(?:' + label + '\\.)+(?:xn--[a-z0-9\\-]*[a-z0-9]|\\p{L}[\\p{L}\\p{M}]+)$', 'u');
  const words = String(text).normalize('NFC').toLowerCase().split(/[\s,;:<>()\[\]"«»„“”]+/).map(function (w) { return w.replace(/[.!?…]+$/, ''); });
  return words.filter(function (w, i) { return w.length <= 254 && email.test(w) && words.indexOf(w) === i; });
}

/** Адрес может начинаться с = или +. Апостроф впереди велит таблице хранить его текстом, а не формулой. */
function asText_(v) {
  return /^[=+\-']/.test(v) ? "'" + v : v;
}

/** В журнал не должен попасть ключ бота, даже если он есть в тексте ошибки. */
function log_(err) {
  console.error(String(err && err.message).replace(/bot\d+:[\w-]+/g, 'bot***'));
}

/**
 * Запасной способ, если вебхук не доставляет сообщения: запустить один раз.
 * Бот начнёт сам забирать сообщения раз в минуту.
 */
function setupPolling() {
  sheet_();
  if (!tg_('deleteWebhook', {})) throw new Error('Telegram не ответил. Проверьте BOT_TOKEN.');
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'poll') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('poll').timeBased().everyMinutes(1).create();
}

function poll() {
  const props = PropertiesService.getScriptProperties();
  const updates = tg_('getUpdates', { offset: Number(props.getProperty('OFFSET') || 0), allowed_updates: ['message'] }) || [];
  updates.forEach(function (u) {
    handle_(u);
    props.setProperty('OFFSET', String(u.update_id + 1));
  });
}

/** Проверка связи: запустить в редакторе и посмотреть журнал. */
function status() {
  sheet_();
  const me = tg_('getMe', {}), hook = tg_('getWebhookInfo', {}) || {};
  if (!me) throw new Error('Telegram не ответил. Проверьте BOT_TOKEN.');
  console.log('Бот: @' + me.username + '. Таблица доступна.');
  console.log(hook.url ? 'Вебхук подключён, в очереди ' + (hook.pending_update_count || 0) + '.' : 'Вебхук не подключён: запустите setup или setupPolling.');
  if (hook.last_error_message) console.log('Последняя ошибка: ' + hook.last_error_message);
}

function sheet_() {
  const book = SpreadsheetApp.openById(prop_('SHEET_ID'));
  const sh = book.getSheetByName(SHEET_NAME) || book.insertSheet(SHEET_NAME);
  if (sh.getLastRow() === 0) {
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, 2).setFontWeight('bold');
    sh.setColumnWidth(1, 180).setColumnWidth(2, 320);
  }
  return sh;
}

function tg_(method, payload) {
  const r = UrlFetchApp.fetch('https://api.telegram.org/bot' + prop_('BOT_TOKEN') + '/' + method, {
    method: 'post', contentType: 'application/json', payload: JSON.stringify(payload), muteHttpExceptions: true,
  });
  return r.getResponseCode() === 200 ? JSON.parse(r.getContentText()).result : null;
}
