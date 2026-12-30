// Frei erfundene Beispieldaten, relativ zum heutigen Datum
function demoState(today) {
  let seed = 7, n = 0; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, id = () => 'd' + ++n, pick = a => a[Math.floor(rnd() * a.length)];
  const S = { v: 1, accounts: [{ id: 'bw', name: 'BW-Bank Giro', kind: 'giro', source: '', iban: 'DE02600501010000000001' }, { id: 'rv', name: 'Revolut', kind: 'giro', source: 'revolut', iban: '' }, { id: 'pp', name: 'PayPal', kind: 'giro', source: 'paypal', iban: '' }, { id: 'tr', name: 'Trade Republic', kind: 'spar', source: 'traderepublic', iban: '' }, { id: 'bar', name: 'Bargeld', kind: 'bar', source: 'bar', iban: '' }], txs: [], rules: [], budgets: { Lebensmittel: 38000, 'Essen gehen': 15000, Shopping: 12000, Tanken: 9000 }, contracts: [], assets: [], customCats: [] };
  const add = (acc, date, cents, payee, purpose = '', type = '', x = {}) => { if (date <= today) S.txs.push({ id: id(), acc, date, cents: Math.round(cents), payee, purpose, type, iban: '', creditor: '', fmt: 'demo', ...x }); };
  const start = Core.shiftMonth(today.slice(0, 7), -13);
  for (let i = 0; i <= 13; i++) {
    const ym = Core.shiftMonth(start, i), d = k => ym + '-' + String(Math.min(k, Core.lastOfMonth(ym))).padStart(2, '0'), L = 'Lastschrift';
    add('bw', d(28), i > 7 ? 294500 : 281000, 'Musterfirma GmbH', 'Lohn/Gehalt', 'Gutschrift');
    add('bw', d(1), -84000, 'Hausverwaltung Beispiel', 'Miete Wohnung 4', 'Dauerauftrag'); add('bw', d(3), i > 8 ? -8100 : -7200, 'Stadtwerke Musterstadt', 'Abschlag Strom', L); add('bw', d(5), -3999, 'Telekom Deutschland', 'Festnetz', L);
    add('bw', d(15), -2490, 'FitX', 'Mitgliedsbeitrag', L); add('rv', d(12), i > 10 ? -1499 : -1399, 'Netflix', '', 'CARD PAYMENT'); add('rv', d(20), -1099, 'Spotify', '', 'CARD PAYMENT');
    if (i % 3 === 1) add('bw', d(18), -5508, 'Rundfunk ARD, ZDF, DRadio', 'Rundfunkbeitrag', L);
    if (i === 1 || i === 13) add('bw', d(8), -7120, 'HUK-COBURG', 'Haftpflichtversicherung Jahresbeitrag', L);
    add('bw', d(2), -30000, 'Revolut', 'Aufladung', 'Überweisung'); add('rv', d(3), 30000, 'Top-up', '', 'TOPUP', { hint: 'Umbuchung' });
    add('bw', d(4), -25000, 'Trade Republic', 'Einzahlung', 'Überweisung'); add('tr', d(5), 25000, 'Einzahlung', '', 'CUSTOMER INPAYMENT', { hint: 'Umbuchung' }); add('tr', d(7), -20000, 'World ETF', 'Sparplan', 'BUY', { hint: 'Sparen & Anlage' }); if (i % 3 === 0) add('tr', d(21), 640 + rnd() * 400, 'World ETF', 'Ausschüttung', 'DISTRIBUTION', { hint: 'Kapitalerträge' });
    for (let k = 0; k < 8; k++) add(pick(['bw', 'rv']), d(2 + Math.floor(rnd() * 27)), -(900 + rnd() * 6200), pick(['REWE', 'EDEKA', 'ALDI SÜD', 'LIDL']), '', 'Kartenzahlung');
    for (let k = 0; k < 4; k++) add('rv', d(1 + Math.floor(rnd() * 28)), -(700 + rnd() * 3200), pick(['Pizzeria Beispiel', 'Cafe Muster', 'Lieferando']), '', 'CARD PAYMENT');
    for (let k = 0; k < 2; k++) { const day = d(2 + Math.floor(rnd() * 22)), c = 1200 + Math.round(rnd() * 6000), shop = pick(['Zalando', 'IKEA', 'Decathlon', 'Thalia']); add('pp', day, -c, shop, '', 'Zahlung'); add('pp', day, c, 'Bankgutschrift auf PayPal-Konto', '', 'Bankgutschrift', { hint: 'Umbuchung' }); add('bw', Core.addDays(day, 2), -c, 'PayPal Europe', 'Ihr Einkauf bei ' + shop, L); }
    add('bw', d(10), -(4200 + rnd() * 2500), 'Aral Tankstelle', '', 'Kartenzahlung'); add('bw', d(17), -(900 + rnd() * 1900), 'dm-drogerie markt', '', 'Kartenzahlung'); add('bw', d(14), -(1500 + rnd() * 3000), pick(['Blumen Beispiel', 'M. Muster', 'Kiosk am Eck']), '', 'Überweisung');
  }
  for (const [k, day, c, shop] of [[13, 6, -2499, 'Cardmarket'], [12, 19, -4990, 'Pokémon Center'], [12, 9, -1850, 'Card Corner Beispiel'], [11, 23, -3275, 'Cardmarket']]) add('rv', Core.shiftMonth(start, k) + '-' + String(day).padStart(2, '0'), c, shop, shop === 'Card Corner Beispiel' ? 'Pokémon Booster' : '', 'CARD PAYMENT');
  S.accounts[0].anchor = { date: today, cents: 164230, at: 1 }; S.accounts[1].anchor = { date: today, cents: 21455, at: 1 }; S.accounts[2].anchor = { date: today, cents: 0, at: 1 }; S.accounts[3].anchor = { date: today, cents: 82040, at: 1 };
  S.assets = [{ id: 'dep', name: 'Depot', values: Array.from({ length: 14 }, (_, i) => ({ date: Core.shiftMonth(start, i) + '-01', cents: 410000 + i * 21500 + Math.round(rnd() * 14000) })) }];
  const far = Core.addMonths(today, 2).slice(0, 8), trip = S.txs.filter(t => t.acc === 'rv' && t.cents < 0 && t.type === 'CARD PAYMENT' && t.date.startsWith(Core.shiftMonth(start, 11)) && !/Netflix|Spotify|Cardmarket/.test(t.payee)); for (const t of trip) t.tag = 'Herbsturlaub';
  const big = S.txs.filter(t => /REWE|EDEKA/.test(t.payee) && t.cents < -3000).at(-1); if (big) big.split = [{ cat: 'Drogerie', cents: -1190 }];
  S.planned = [{ id: 'p1', name: 'Zahnarzt', cents: -18000, date: far + '12', months: 0, acc: 'bw', cat: 'Gesundheit', created: today }, { id: 'p2', name: 'Laptop in Raten', cents: -8325, date: far + '20', months: 1, until: Core.addMonths(far + '20', 5), acc: 'bw', cat: 'Kredit & Raten', created: today }];
  S.goals = [{ id: 'g1', name: 'Urlaub Italien', target: 180000, date: Core.addMonths(today, 7), rate: 15000, link: '', entries: [{ date: Core.addMonths(today, -1), cents: 45000 }, { date: today, cents: 15000 }] }, { id: 'g2', name: 'Notgroschen', target: 500000, date: '', rate: 25000, link: 'tr', entries: [] }];
  return S;
}
