const t = require('node:test'), a = require('node:assert'), fs = require('fs'), vm = require('vm');
function env() {
  const rows = [], sent = [], cache = {}, props = { BOT_TOKEN: 'test', SHEET_ID: 's', WEBAPP_URL: 'https://x/exec', HOOK_KEY: 'k' };
  const sh = { getLastRow: () => rows.length, appendRow: r => { if (/^[=+]/.test(r[1])) throw new Error('formula'); rows.push(r.map(v => String(v).replace(/^'/, ''))); }, setFrozenRows() {}, setColumnWidth() { return sh; },
    getRange: (r, c, n) => ({ setFontWeight() {}, getValues: () => rows.slice(r - 1, r - 1 + n).map(x => [x[c - 1]]) }) };
  let made = false; const e2 = {};
  const c = { console: { log() {}, error() {} }, PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k], setProperty: (k, v) => props[k] = v }) },
    SpreadsheetApp: { flush() { if (e2.fail) throw new Error('sheet'); }, openById: () => ({ getSheetByName: () => made ? sh : null, insertSheet: () => (made = true, sh) }) },
    CacheService: { getScriptCache: () => ({ get: k => cache[k], put: (k, v) => cache[k] = v }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    HtmlService: { createHtmlOutput: x => x }, Utilities: { formatDate: () => 'now', getUuid: () => 'u' },
    UrlFetchApp: { fetch: (u, o) => (sent.push(JSON.parse(o.payload)), e2.urls && e2.urls.push(u), { getResponseCode: () => 200, getContentText: () => JSON.stringify({ result: /getMe/.test(u) ? { username: 'iloyou_bot' } : /WebhookInfo/.test(u) ? { url: 'https://x/exec?k=secret', last_error_message: '302' } : e2.updates || true }) }) } };
  vm.createContext(c); vm.runInContext(fs.readFileSync(__dirname + '/../bot/Code.gs', 'utf8'), c);
  let id = 0;
  const post = (text, k = 'k', uid = ++id) => c.doPost({ parameter: { k }, postData: { contents: JSON.stringify({ update_id: uid, message: { chat: { id: 1 }, text } }) } });
  return { rows, sent, post, c, e2, props };
}
t('email попадает в таблицу', () => { const e = env(); e.post('Мой: Ivan.Petrov+1@Mail.ru.'); a.equal(e.rows[1][1], 'ivan.petrov+1@mail.ru'); a.match(e.sent[0].text, /строка 2/); });
t('несколько и повтор', () => { const e = env(); e.post('a@b.ru, c@d.com'); e.post('a@b.ru'); a.equal(e.rows.length, 3); a.match(e.sent[1].text, /уже есть.*строка 2/); });
t('повторная доставка не дублирует', () => { const e = env(); e.post('a@b.ru', 'k', 7); e.post('a@b.ru', 'k', 7); a.equal(e.sent.length, 1); });
t('чужой запрос отклонён', () => { const e = env(); e.post('a@b.ru', 'bad'); a.equal(e.rows.length, 0); a.equal(e.sent.length, 0); });
t('мусор, формула и /start', () => { const e = env(); e.post('привет'); e.post('/start'); e.post('=cmd@x.com'); a.match(e.sent[0].text, /Не вижу/); a.match(e.sent[1].text, /Привет/); a.equal(e.rows[1][1], '=cmd@x.com'); });

t('любой email: кириллица, апостроф, подчёркивание, punycode', () => { for (const m of ['иван@почта.рф', 'ivan@почта.рф', 'иван.petrov@mail.ru', "o'brien@example.com", '_john@example.com', 'user@xn--e1afmkfd.xn--p1ai']) { const e = env(); e.post(m); a.equal(e.rows[1] && e.rows[1][1], m); } });
t('30 адресов записываются все', () => { const e = env(); e.post(Array.from({ length: 30 }, (_, i) => `u${i}@a.ru`).join(' ')); a.equal(e.rows.length, 31); });
t('сбой таблицы: бот просит прислать ещё раз', () => { const e = env(); e.e2.fail = true; e.post('a@b.ru'); a.match(e.sent[0].text, /Не удалось/); });
t('опрос раз в минуту записывает и сдвигает offset', () => { const e = env(); e.e2.updates = [{ update_id: 41, message: { chat: { id: 1 }, text: 'q@w.ru' } }]; e.c.poll(); a.equal(e.rows[1][1], 'q@w.ru'); a.equal(e.props.OFFSET, '42'); });
t('ключ не попадает в журнал', () => { const e = env(); let out = ''; e.c.console.error = x => out = x; e.c.log_(new Error('https://api.telegram.org/bot12:Abc-d/x')); a.equal(out.includes('Abc'), false); });

t('setup подключает вебхук с ключом и создаёт лист', () => { const e = env(); e.c.setup(); a.equal(e.sent[0].url, 'https://x/exec?k=k'); a.equal(e.rows.length, 1); });
t('setup отклоняет адрес не на /exec', () => { const e = env(); e.props.WEBAPP_URL = 'https://x/dev'; a.throws(() => e.c.setup(), /exec/); });
t('status показывает имя и ошибку, но не ключ вебхука', () => { const e = env(), out = []; e.c.console.log = x => out.push(x); e.c.status(); const o = out.join(' '); a.match(o, /@iloyou_bot/); a.match(o, /302/); a.equal(o.includes('secret'), false); });
t('редкие символы сохраняются целиком', () => { for (const m of ['a&b@x.ru', 'a/b@x.ru', 'a#b@x.ru', 'a=b@x.ru', '-a@b.ru', '+a@b.ru', "'a@b.ru"]) { const e = env(); e.post(m); a.equal(e.rows[1] && e.rows[1][1], m); e.post(m); a.equal(e.rows.length, 2, 'повтор ' + m); } });
t('неверный адрес не обрезается и не записывается', () => { for (const m of ['john@mail.ru1', '.ivan@b.ru', 'a..b@x.ru', 'a@b', '@username', 'a@b@c.ru']) { const e = env(); e.post(m); a.equal(e.rows.length, 0, m); a.match(e.sent[0].text, /Не вижу/); } });
t('адрес внутри фразы', () => { const e = env(); e.post('Привет! Почта: <Anna@Mail.ru>, запасная (b@c.com).'); a.deepEqual(e.rows.slice(1).map(r => r[1]), ['anna@mail.ru', 'b@c.com']); });
