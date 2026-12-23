const t = require('node:test'), a = require('node:assert'), M = require('../site/model.js');
t('штат по данным задания', () => {
  a.equal(M.shiftFor(48), 7); a.equal(M.staffFor(48, 6), 8); a.equal(M.staffFor(48, 5), 10); a.equal(M.staffReserve(), 12);
});
t('вечер и часы подрядчика', () => { a.equal(M.eveningPeople(), 8); a.equal(Math.round(M.contractorHours()), 57); });
t('день запуска', () => {
  a.equal(Math.round(M.hoursFor(420)), 115); a.equal(M.shiftFor(M.hoursFor(420)), 17);
  a.equal(Math.ceil(M.load(420, 12).gapHours / 7), 5);
});
t('статусы сценария', () => {
  a.equal(M.load(176, 6).status, 'deficit'); a.equal(M.load(176, 7).status, 'balance');
  a.equal(M.load(176, 8).status, 'balance'); a.equal(M.load(176, 9).status, 'reserve');
  a.equal(M.load(420, 12).status, 'deficit');
});
t('горячая заявка на 9,8 контакта', () => a.equal((176 / 18).toFixed(1), '9.8'));

const T=require('node:test'),A=require('node:assert'),MM=require('../site/model.js');
T('предел штата 12 и рост потока', () => { const per = 176 / 48, h = 12 * 5; A.equal(Math.floor(h / 1.2 * per), 183); A.equal(Math.round(h * per), 220);
  const x = MM.hoursFor(176 * 176 / 127); A.equal(Math.ceil(x * 7 / 35 * 1.2), 16); });

T('штат под поток: 183 ещё 12, 184 уже 13, 244 это 16', () => { for (const [c, n] of [[92, 7], [176, 12], [183, 12], [184, 13], [244, 16]]) A.equal(MM.reserveFor(MM.hoursFor(c)), n, String(c)); });
T('вечер плотнее в 8,9 раза', () => { const e = MM.D.evening; A.equal(((e.share / e.hours) / ((1 - e.share) / 20)).toFixed(1), '8.9'); });
T('вечерняя потребность: обычный день 8, запуск 19, пик 31', () => A.deepEqual([176, 420, 690].map(c => MM.eveningFor(MM.hoursFor(c))), [8, 19, 31]));
T('8 человек с 15:30 закрывают и день, и вечер', () => { const ev = 48 * .64, day = 48 - ev; A.ok(8 * 4 >= ev); A.ok(8 * 3 >= day); });
