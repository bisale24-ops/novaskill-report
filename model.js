// Данные задания и все расчёты страницы. Цифры в тексте берутся отсюда же, поэтому не расходятся.
(function (root) {
  const D = {
    months: {
      jun: { name: 'Июнь', in: 'в июне', contacts: 92, hot: 9 },
      jul: { name: 'Июль', in: 'в июле', contacts: 127, hot: 14 },
      aug: { name: 'Август', in: 'в августе', contacts: 176, hot: 18 },
    },
    launch: { contacts: 420, peak: 690, peakHot: 86, days: 2 },
    evening: { share: 0.64, hours: 4 },
    team: { staff: 12, shift: 9.2, calls: 96, messages: 118, phoneMin: 128, activeHours: 6.2 },
    funnel: {
      warm: { name: 'Тёплые контакты', steps: [100, 64, 18, 7] },
      hot: { name: 'Горячие заявки', steps: [100, 82, 61, 43] },
    },
    hoursNow: 48, usefulPerShift: 7, reserve: 0.2,
  };
  // 48 часов даны для текущего (августовского) потока; для других дней пересчёт пропорционален контактам.
  const hoursFor = (contacts) => D.hoursNow * contacts / D.months.aug.contacts;
  const shiftFor = (hours) => Math.ceil(hours / D.usefulPerShift);
  const staffFor = (hours, days) => Math.ceil(+(hours * 7 / (D.usefulPerShift * days)).toFixed(6));
  const reserveFor = (hours) => Math.ceil(+(hours * 7 / (D.usefulPerShift * 5) * (1 + D.reserve)).toFixed(6));
  const staffReserve = () => reserveFor(D.hoursNow);
  function load(contacts, managers) {
    const hours = hoursFor(contacts), per = hours / managers, ratio = per / D.usefulPerShift;
    const status = ratio > 1 ? 'deficit' : ratio >= 0.8 ? 'balance' : 'reserve';
    return { hours, per, ratio, status, contactsPer: contacts / managers,
      gapHours: Math.max(0, hours - managers * D.usefulPerShift), need: shiftFor(hours) };
  }
  const M = { D, hoursFor, shiftFor, staffFor, reserveFor, staffReserve, load,
    // сколько людей одновременно нужно с 18:30 до 22:30; до 0,05 человека округляем вниз
    eveningFor: (hours) => Math.ceil(hours * D.evening.share / D.evening.hours - 0.05),
    eveningPeople: () => M.eveningFor(D.hoursNow),
    contractorHours: () => D.team.shift * D.team.activeHours };
  if (typeof module !== 'undefined') module.exports = M; else root.Model = M;
})(this);
