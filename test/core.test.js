const test = require('node:test'), assert = require('node:assert/strict'), C = require('../src/core.js');
const enc = s => new TextEncoder().encode(s).buffer;
const latin = s => Uint8Array.from(s, c => c.charCodeAt(0)).buffer;
const parse = (s, o) => C.parseFile(enc(s), 'x', o);
let n = 0; const id = () => 't' + ++n;
const mk = (date, cents, payee, extra) => ({ id: id(), acc: 'a', date, cents, payee, purpose: '', type: 'Lastschrift', iban: '', creditor: '', ...extra });
const st = (txs, extra) => ({ accounts: [{ id: 'a', kind: 'giro', iban: '' }], txs, rules: [], budgets: {}, contracts: [], ...extra });
const series = (from, months, count, cents, payee, extra) => Array.from({ length: count }, (_, i) => mk(C.addMonths(from, i * months, +from.slice(8)), cents, payee, extra));

test('Beträge', () => {
  for (const [s, e, d] of [['1.234,56', 123456], ['-12,5', -1250], ['1,234.56', 123456], ['-9.5', -950], ['12,00-', -1200], ['−3,10 €', -310], ['5,00 S', -500], ['5,00 H', 500], ['0,29', 29], ['1.234', 123400, ','], ['abc', null], ['', null], ['+7,00', 700]]) assert.equal(C.parseAmount(s, d), e, s);
});
test('Datum', () => {
  assert.equal(C.parseDate('03.02.26'), '2026-02-03'); assert.equal(C.parseDate('31.02.2026'), null); assert.equal(C.parseDate('2026-01-05'), '2026-01-05');
  assert.equal(C.addMonths('2026-01-31', 1), '2026-02-28'); assert.equal(C.addMonths('2026-12-15', 1), '2027-01-15');
});
test('Sparkasse CSV, Windows-Zeichensatz, vorgemerkt', () => {
  const r = C.parseFile(latin('"Auftragskonto";"Buchungstag";"Valutadatum";"Buchungstext";"Verwendungszweck";"Glaeubiger ID";"Beguenstigter/Zahlungspflichtiger";"Kontonummer/IBAN";"BIC (SWIFT-Code)";"Betrag";"Waehrung";"Info"\n"DE02120300000000202051";"02.12.26";"02.12.26";"FOLGELASTSCHRIFT";"Beitrag; M\xfcller ""A""";"DE98ZZZ";"Fitness";"DE89370400440532013000";"X";"-29,90";"EUR";"Umsatz gebucht"\n"DE02120300000000202051";"03.12.26";"";"";"";"";"X";"";"";"-1,00";"EUR";"Umsatz vorgemerkt"\n'), 'x');
  assert.equal(r.pending, 1); assert.equal(r.stmts[0].iban, 'DE02120300000000202051');
  const t = r.stmts[0].txs[0]; assert.equal(t.cents, -2990); assert.equal(t.purpose, 'Beitrag; Müller "A"'); assert.equal(t.payee, 'Fitness'); assert.equal(t.iban, 'DE89370400440532013000');
});
test('DKB CSV mit Vorspann', () => {
  const r = parse('\uFEFF"Girokonto";"DE02120300000000202051"\n"Kontostand vom 05.12.2026:";"1.000,00 €"\n""\n"Buchungsdatum";"Wertstellung";"Status";"Zahlungspflichtige*r";"Zahlungsempfänger*in";"Verwendungszweck";"Umsatztyp";"IBAN";"Betrag (€)"\n"04.12.26";"04.12.26";"Gebucht";"ICH";"REWE";"Einkauf";"Ausgang";"DE89370400440532013000";"-1.012,40"\n"01.12.26";"01.12.26";"Gebucht";"Firma GmbH";"ICH";"Gehalt";"Eingang";"";"2.500"\n');
  const [a, b] = r.stmts[0].txs; assert.equal(a.payee, 'REWE'); assert.equal(a.cents, -101240); assert.equal(b.payee, 'Firma GmbH'); assert.equal(b.cents, 250000); assert.equal(r.stmts[0].iban, 'DE02120300000000202051');
});
test('ING CSV mit Saldo', () => {
  const r = parse('Umsatzanzeige;Datei\nIBAN;DE02 1203 0000 0000 2020 51\nSaldo;900,00;EUR\n\nBuchung;Wertstellungsdatum;Auftraggeber/Empfänger;Buchungstext;Verwendungszweck;Saldo;Währung;Betrag;Währung\n05.12.2026;05.12.2026;LIDL;Lastschrift;Kauf;900,00;EUR;-50,00;EUR\n05.12.2026;05.12.2026;ALDI;Lastschrift;Kauf;950,00;EUR;-10,00;EUR\n');
  assert.deepEqual(r.stmts[0].anchor, { date: '2026-12-05', cents: 90000 }); assert.equal(r.stmts[0].iban, 'DE02120300000000202051');
});
test('N26, comdirect, Soll/Haben', () => {
  assert.equal(parse('"Booking Date","Value Date","Partner Name","Partner Iban",Type,"Payment Reference","Account Name","Amount (EUR)"\n2026-12-01,2026-12-01,"Spotify, AB",,Presentment,,Main,-9.99\n').stmts[0].txs[0].cents, -999);
  const c = parse('"Umsätze Girokonto"\n"Buchungstag";"Wertstellung (Valuta)";"Vorgang";"Buchungstext";"Umsatz in EUR";\n"offen";"";"";"x";"-1,00";\n"02.12.2026";"02.12.2026";"Lastschrift";"Auftraggeber: Netflix Kto/IBAN: X Buchungstext: Abo Dez";"-13,99";\n');
  assert.equal(c.pending, 1); assert.equal(c.stmts[0].txs[0].payee, 'Netflix'); assert.equal(c.stmts[0].txs[0].purpose, 'Abo Dez');
  assert.deepEqual(parse('Buchungstag;Wert;Umsatzart;Begünstigter / Auftraggeber;Verwendungszweck;Soll;Haben\n1.12.2026;1.12.2026;SEPA;A;x;-5,00;\n2.12.2026;2.12.2026;SEPA;B;y;;7,00\n').stmts[0].txs.map(t => t.cents), [-500, 700]);
});
test('Unbekannte Spalten per Hand zuordnen', () => {
  const s = 'Tag;Wer;Summe\n01.12.2026;Laden;-3,00\n'; const r = parse(s); assert.equal(r.needMapping, true); assert.deepEqual(r.header, ['Tag', 'Wer', 'Summe']);
  assert.equal(parse(s, { mapping: { date: 0, payee: 1, amount: 2 } }).stmts[0].txs[0].cents, -300);
});
test('MT940', () => {
  const r = parse(':20:START\n:25:DE02120300000000202051\n:28C:1/1\n:60F:C261231EUR100,00\n:61:2701021231D12,34NMSCNONREF\n:86:105?00FOLGELASTSCHRIFT?20EREF+123SVWZ+Rechnung De?21zember?31DE89370400440532013000?32Strom?33werk\n:62F:C270102EUR87,66\n-');
  const s = r.stmts[0], t = s.txs[0]; assert.equal(t.date, '2026-12-31'); assert.equal(t.cents, -1234); assert.equal(t.payee, 'Stromwerk'); assert.equal(t.purpose, 'Rechnung Dezember'); assert.deepEqual(s.anchor, { date: '2027-01-02', cents: 8766 });
});
test('Doppelte: erneuter Import, echte Zwillinge, anderes Format', () => {
  const f = [mk('2026-12-01', -350, 'Bäcker'), mk('2026-12-01', -350, 'Bäcker')];
  const a = C.mergeTxs([], f, 'a', 'x', id); assert.equal(a.added.length, 2);
  const b = C.mergeTxs(a.added, [...f, mk('2026-12-02', -1, 'Neu')], 'a', 'x', id); assert.equal(b.added.length, 1); assert.equal(b.dup, 2);
  assert.equal(C.mergeTxs(a.added, [mk('2026-12-01', -350, 'BAECKER GMBH')], 'a', 'camt', id).added.length, 0);
});
test('Kontostand vor und nach dem Stichtag', () => {
  const s = st([mk('2026-12-01', -100, 'A'), mk('2026-12-05', -200, 'B')]); s.accounts[0].anchor = { date: '2026-12-03', cents: 1000 };
  assert.deepEqual(['2026-11-30', '2026-12-03', '2026-12-31'].map(d => C.balanceAt(s, s.accounts[0], d)), [1100, 1000, 800]);
});
test('Kategorien', () => {
  const c = (p, cents = -100, x = {}, ctx = {}) => C.autoCategory(mk('2026-12-01', cents, p, x), { rules: [], own: new Set(), ...ctx });
  assert.equal(c('REWE SAGT DANKE 123'), 'Lebensmittel'); assert.equal(c('AMAZON PRIME'), 'Abos & Streaming'); assert.equal(c('Max Muster', -90000, { purpose: 'Miete Dezember' }), 'Wohnen');
  assert.equal(c('ALDI TALK'), 'Internet & Handy'); assert.equal(c('Unbekannt'), 'Sonstiges'); assert.equal(c('Firma', 100), 'Einkommen');
  assert.equal(c('Ich', -100, { iban: 'DE1' }, { own: new Set(['DE1']) }), 'Umbuchung'); assert.equal(c('Rewe', -100, {}, { rules: [{ match: 'rewe', cat: 'Shopping' }] }), 'Shopping');
});
test('Verträge: erkannt, Preisänderung, zwei beim selben Anbieter, beendet, kein Supermarkt', () => {
  const groceries = Array.from({ length: 50 }, (_, i) => mk(C.addDays('2026-01-03', i * 7), -(3000 + i * 173 % 4000), 'REWE'));
  const s = st([...series('2026-01-31', 1, 12, -90000, 'Vermieter', { purpose: 'Miete' }), ...series('2026-02-05', 1, 8, -1299, 'Netflix'), ...series('2026-10-05', 1, 3, -1499, 'Netflix'),
    ...series('2026-01-02', 1, 12, -2500, 'Allianz Versicherung'), ...series('2026-01-15', 3, 4, -12000, 'Allianz Versicherung'), ...series('2026-01-10', 1, 4, -2990, 'McFit'), ...series('2025-12-01', 12, 2, -7000, 'HUK Coburg'), ...groceries]);
  const k = C.detectContracts(s, C.categorize(s), '2026-12-20'), by = p => k.filter(c => c.payee === p);
  assert.equal(by('Vermieter')[0].months, 1); assert.equal(by('Vermieter')[0].next, '2026-12-31' === by('Vermieter')[0].last ? '2027-01-31' : by('Vermieter')[0].next);
  assert.equal(by('Netflix').length, 1); assert.equal(by('Netflix')[0].cents, -1499);
  assert.deepEqual(by('Allianz Versicherung').map(c => c.months).sort(), [1, 3]);
  assert.equal(by('McFit')[0].active, false); assert.equal(by('HUK Coburg')[0].months, 12); assert.equal(by('REWE').length, 0);
});
test('Vertragsangaben überstehen den Import älterer Buchungen', () => {
  const s = st(series('2026-06-05', 1, 6, -999, 'Spotify')); s.contracts = [{ tx: s.txs[0].id, name: 'Musik' }];
  s.txs.unshift(...series('2026-01-05', 1, 5, -999, 'Spotify')); assert.equal(C.detectContracts(s, C.categorize(s), '2026-11-20')[0].title, 'Musik');
});
test('Frei verfügbar bis zum nächsten Gehalt', () => {
  const s = st([...series('2026-08-28', 1, 4, 300000, 'Firma', { purpose: 'Gehalt', type: 'Gutschrift' }), ...series('2026-09-15', 1, 4, -5000, 'Telekom'), ...series('2026-09-27', 1, 3, -2000, 'Netflix'), ...series('2026-09-02', 1, 4, -80000, 'Miete')]);
  s.accounts[0].anchor = { date: '2026-12-20', cents: 100000 };
  const a = C.available(s, C.detectContracts(s, C.categorize(s), '2026-12-20'), '2026-12-20');
  assert.equal(a.until, '2026-12-28'); assert.equal(a.fixed, -2000); assert.equal(a.free, 98000);
});
test('Monatsauswertung: Umbuchung zählt nicht, Erstattung mindert', () => {
  const s = st([mk('2026-12-01', -5000, 'Zalando'), mk('2026-12-03', 2000, 'Zalando'), mk('2026-12-04', -9999, 'x', { cat: 'Umbuchung' }), mk('2026-12-05', 100, 'Firma')]);
  const r = C.monthStats(s, C.categorize(s), '2026-12'); assert.equal(r.expense, 3000); assert.equal(r.income, 100);
});

const TRH = 'datetime,date,account_type,category,type,asset_class,name,symbol,shares,price,amount,fee,tax,currency,original_amount,original_currency,fx_rate,description,transaction_id,counterparty_name,counterparty_iban,payment_reference,mcc_code\n';
test('Trade Republic: Betrag + Gebühr + Steuer, Stückbuchungen, Kategorien', () => {
  const s = TRH + '2026-12-01T10:00:00Z,2026-12-01,DEFAULT,TRADING,BUY,FUND,World ETF,IE00,1.5,81.70,-122.550000,-1.00,,EUR,,,,Kauf,id1,,,,\n2026-12-02T10:00:00Z,2026-12-02,DEFAULT,CASH,DIVIDEND,STOCK,ACME,US00,,,10.000000,,-2.50,EUR,,,,Div,id2,,,,\n2026-12-03T10:00:00Z,2026-12-03,DEFAULT,CASH,CARD_ORDERING_FEE,,,,,,0.000000,-5.00,,EUR,,,,Trade Republic Card,id3,,,,\n2026-12-04T10:00:00Z,2026-12-04,DEFAULT,CORPORATE_ACTION,SPLIT,STOCK,ACME,US00,3,,,,,EUR,,,,,id4,,,,\n2026-12-05T10:00:00Z,2026-12-05,DEFAULT,CASH,CARD_TRANSACTION,,Kiezladen,,,,-7.350000,,,EUR,,,,,id5,,,,5411\n';
  const r = parse(s), x = r.stmts[0].txs; assert.deepEqual(x.map(t => t.cents), [-12355, 750, -500, -735]); assert.equal(r.stmts[0].source, 'traderepublic');
  const state = st(C.mergeTxs([], x, 'a', r.fmt, id).added), k = C.categorize(state);
  assert.deepEqual(state.txs.map(t => k.get(t.id)), ['Sparen & Anlage', 'Kapitalerträge', 'Gebühren & Steuern', 'Lebensmittel']);
  const m = C.monthStats(state, k, '2026-12'); assert.deepEqual([m.income, m.expense, m.saved], [750, 1235, 12355]);
  assert.equal(C.mergeTxs(state.txs, parse(s).stmts[0].txs, 'a', r.fmt, id).added.length, 0);
});
test('Revolut: Gebühr, Status, Fremdwährung, Sparprodukt, Saldo', () => {
  const r = parse('Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance\nTOPUP,Current,2026-12-01 08:00:00,2026-12-01 08:01:00,Top-up by *1234,100.00,0.00,EUR,COMPLETED,100.00\nCARD_PAYMENT,Current,2026-12-02 08:00:00,2026-12-03 09:00:00,Cafe,-61.25,0.61,EUR,COMPLETED,38.14\nCARD_PAYMENT,Current,2026-12-04 08:00:00,,Shop,-5.00,0.00,EUR,PENDING,\nCARD_PAYMENT,Current,2026-12-04 08:00:00,2026-12-04 08:00:00,Shop,-5.00,0.00,USD,COMPLETED,1\nTRANSFER,Savings,2026-12-04 08:00:00,2026-12-04 08:00:00,To pocket,5.00,0.00,EUR,COMPLETED,5.00\n');
  assert.deepEqual(r.stmts[0].txs.map(t => t.cents), [10000, -6186]); assert.deepEqual(r.stmts[0].anchor, { date: '2026-12-03', cents: 3814 });
  assert.equal(r.pending, 1); assert.equal(r.foreign, 1); assert.equal(r.stmts[1].kind, 'spar');
});
const PP = '\uFEFF"Datum","Uhrzeit","Zeitzone","Name","Typ","Status","Währung","Brutto","Gebühr","Netto","Transaktionscode","Zugehöriger Transaktionscode","Auswirkung auf Guthaben"\n"01.12.2026","10:00:00","CET","Zalando SE","Zahlung im Einzugsverfahren","Abgeschlossen","EUR","-20,00","0,00","-20,00","A1","","Soll"\n"01.12.2026","10:00:00","CET","","Bankgutschrift auf PayPal-Konto","Abgeschlossen","EUR","20,00","0,00","20,00","A2","A1","Haben"\n"02.12.2026","10:00:00","CET","US Shop","Express-Kaufabwicklung","Abgeschlossen","USD","-25,00","0,00","-25,00","B1","","Soll"\n"02.12.2026","10:00:00","CET","","Allgemeine Währungsumrechnung","Abgeschlossen","USD","25,00","0,00","25,00","B2","B1","Haben"\n"02.12.2026","10:00:00","CET","","Allgemeine Währungsumrechnung","Abgeschlossen","EUR","-23,10","0,00","-23,10","B3","B1","Soll"\n"03.12.2026","10:00:00","CET","Hotel","Allgemeine Autorisierung","Ausstehend","EUR","-99,00","0,00","-99,00","C1","","Memo"\n';
test('PayPal: Fremdwährung mit Händlername, Autorisierung, Kauf zählt neben der Banklastschrift nur einmal', () => {
  const r = parse(PP), x = r.stmts[0].txs; assert.deepEqual(x.map(t => [t.payee, t.cents]), [['Zalando SE', -2000], ['Bankgutschrift auf PayPal-Konto', 2000], ['US Shop', -2310]]); assert.equal(r.foreign, 0);
  const s = st([mk('2026-12-04', -2000, 'PayPal Europe S.a.r.l.', { purpose: 'Ihr Einkauf bei Zalando' }), mk('2026-12-04', -2000, 'Restaurant')]);
  s.accounts.push({ id: 'p', kind: 'giro', source: 'paypal' }); s.txs.push(...C.mergeTxs([], x, 'p', r.fmt, id).added);
  const k = C.categorize(s); assert.equal(k.get(s.txs[0].id), 'Umbuchung'); assert.equal(k.get(s.txs[1].id), 'Essen gehen');
  assert.equal(C.monthStats(s, k, '2026-12').expense, 2000 + 2000 + 2310);
});
test('PayPal-Lastschrift ohne importiertes PayPal bleibt Ausgabe', () => { const s = st([mk('2026-12-04', -2000, 'PayPal', { purpose: 'Zalando' })]); assert.equal(C.monthStats(s, C.categorize(s), '2026-12').expense, 2000); });
test('Prognose, Plan, Vermögen, Recap', () => {
  const s = st([...series('2026-08-28', 1, 4, 300000, 'Firma', { purpose: 'Gehalt', type: 'Gutschrift' }), ...series('2026-09-02', 1, 4, -80000, 'Miete'), ...['2026-09', '2026-10', '2026-11'].map((m, i) => mk(m + '-11', -[9100, 9000, 9200][i], 'Restaurant ' + 'abc'[i]))], { budgets: { Wohnen: 90000, 'Essen gehen': 10000 }, assets: [{ values: [{ date: '2026-11-01', cents: 500000 }, { date: '2026-12-01', cents: 510000 }] }] });
  s.accounts[0].anchor = { date: '2026-12-20', cents: 100000 };
  const k = C.categorize(s), c = C.detectContracts(s, k, '2026-12-20'), f = C.forecast(s, k, c, '2026-12-20', 1), last = f.points.at(-1);
  assert.equal(f.perDay, -300); assert.equal(last.date, '2027-01-20'); assert.equal(last.cents, 100000 + 300000 - 80000 - 31 * 300);
  assert.deepEqual(C.plan(s, c), { income: 300000, fixed: 80000, byCat: { Wohnen: 80000 }, budgets: 20000, rest: 200000 });
  assert.equal(C.netWorth(s, '2026-12-20').total, 610000); assert.equal(C.netWorth(s, '2026-11-15').assets, 500000);
  const r = C.recap(s, k, c, '2026-11'); assert.equal(r.biggest.payee, 'Miete'); assert.equal(r.a.net, 300000 - 80000 - 9200); assert.equal(r.fixed, 80000);
});

test('Diktierte Einträge', () => {
  const A = [{ id: 'b', name: 'BW-Bank' }, { id: 'r', name: 'Revolut', source: 'revolut' }, { id: 'c', name: 'Bargeld', source: 'bar' }], T = '2026-12-23'; // Mittwoch
  const eq = (s, e) => { const r = C.parseSpoken(s, T, A); assert.deepEqual([r.cents, r.payee, r.purpose, r.date, r.acc], [e[0], e[1], e[2] || '', e[3] || T, e[4] || null], s); };
  eq('Ausgabe Rewe Betrag 23,50', [-2350, 'Rewe']);
  eq('Ausgabe Rewe Betrag 23 Euro 50', [-2350, 'Rewe']);
  eq('Ich habe gerade bei Rewe für 23 Euro Sachen gekauft', [-2300, 'Rewe']);
  eq('Ich habe grade bei H&M für 45,99 € eine Hose gekauft', [-4599, 'H&M', 'Hose']);
  eq('Gestern bei Edeka für fünfundzwanzig Euro und 30 Cent eingekauft', [-2530, 'Edeka', '', '2026-12-22']);
  eq('Tanken 60 Euro mit Revolut', [-6000, 'Tanken', '', T, 'r']);
  eq('Kaffee 3,20 € bar bezahlt', [-320, 'Kaffee', '', T, 'c']);
  eq('Einnahme Flohmarkt 40 Euro', [4000, 'Flohmarkt']);
  eq('50 Euro von Oma bekommen', [5000, 'Oma']);
  eq('Am 3.12. beim Bäcker 4 Euro', [-400, 'Bäcker', '', '2026-12-03']);
  eq('Am Montag im Kino zwölf Euro ausgegeben', [-1200, 'Kino', '', '2026-12-21']);
  eq('Ausgabe Miete 1.250 Euro von BW Bank', [-125000, 'Miete', '', T, 'b']);
  eq('80 Cent Brötchen', [-80, 'Brötchen']);
  eq('Rewe', [null, 'Rewe']);
});
test('Echte Buchung ersetzt den diktierten Eintrag', () => {
  const h = mk('2026-12-20', -2300, 'Rewe', { fmt: 'hand', cat: 'Shopping' }), r = C.mergeTxs([h], [mk('2026-12-22', -2300, 'REWE SAGT DANKE'), mk('2026-12-22', -2300, 'X')], 'a', 'csv', id);
  assert.deepEqual(r.replaced, [h.id]); assert.equal(r.added[0].id, h.id); assert.equal(r.added[0].cat, 'Shopping'); assert.notEqual(r.added[1].id, h.id);
});
test('Bar erfasste Ausgaben stecken in der Abhebung und zählen nicht doppelt', () => {
  const s = st([mk('2026-12-01', -10000, 'Geldautomat'), mk('2026-12-02', -3000, 'Restaurant', { acc: 'c', fmt: 'hand' })]); s.accounts.push({ id: 'c', kind: 'bar', source: 'bar' });
  const r = C.monthStats(s, C.categorize(s), '2026-12'); assert.equal(r.expense, 10000); assert.equal(r.byCat.Bargeld, 7000); assert.equal(C.periodStats(s, C.categorize(s), '2026').expense, 10000);
});
test('Diktierter Eintrag am Stichtag senkt den Kontostand', () => {
  const s = st([mk('2026-12-20', -500, 'Rewe', { fmt: 'hand', at: 20 }), mk('2026-12-20', -700, 'Alt', { fmt: 'hand', at: 5 })]); s.accounts[0].anchor = { date: '2026-12-20', cents: 1000, at: 10 };
  assert.equal(C.balanceAt(s, s.accounts[0], '2026-12-23'), 500);
});
test('Dauerauftrag aufs eigene Sparkonto mindert das verfügbare Geld, zählt aber nicht als Ausgabe', () => {
  const s = st(series('2026-09-27', 1, 3, -25000, 'Trade Republic')); s.accounts[0].anchor = { date: '2026-12-20', cents: 100000 }; s.accounts.push({ id: 'tr', kind: 'spar', source: 'traderepublic' });
  s.txs.push(...series('2026-09-28', 1, 3, 25000, 'Einzahlung', { acc: 'tr', hint: 'Umbuchung' }));
  const k = C.categorize(s), c = C.detectContracts(s, k, '2026-12-20'); assert.equal(C.available(s, c, '2026-12-20').free, 75000); assert.equal(C.plan(s, c).fixed, 0); assert.equal(C.monthStats(s, k, '2026-11').expense, 0);
});
test('Töpfe: jede Ausgabe einmal, Fixkosten mit Erwartetem, Sparen ohne Doppelzählung, Rest', () => {
  const s = st([...series('2026-08-28', 1, 4, 300000, 'Firma', { purpose: 'Gehalt', type: 'Gutschrift' }), ...series('2026-09-02', 1, 4, -80000, 'Miete'), ...series('2026-09-27', 1, 3, -2000, 'Netflix'), ...series('2026-09-04', 1, 4, -25000, 'Trade Republic'), mk('2026-12-05', -5000, 'Rewe'), mk('2026-12-06', -10000, 'Lufthansa'), mk('2026-12-07', 1000, 'Lufthansa', { cat: 'Reisen' })], { pots: C.defaultPots() });
  s.accounts.push({ id: 'tr', kind: 'spar', source: 'traderepublic' }); s.txs.push(...series('2026-09-05', 1, 4, 25000, 'Einzahlung', { acc: 'tr', hint: 'Umbuchung' }), ...series('2026-09-07', 1, 4, -20000, 'ETF', { acc: 'tr', hint: 'Sparen & Anlage' }));
  s.pots = s.pots.filter(p => !['essen', 'tank'].includes(p.id)); s.pots.splice(2, 0, { id: 'u', name: 'Urlaub', icon: '', mode: 'fix', cents: 15000, cats: ['Reisen'] });
  const k = C.categorize(s), r = C.potStats(s, k, C.detectContracts(s, k, '2026-12-20'), '2026-12', '2026-12-20'), by = Object.fromEntries(r.pots.map(p => [p.id, [p.spent, p.budget, p.left]]));
  assert.deepEqual(by, { fix: [80000, 82000, 2000], spar: [25000, 25000, 0], u: [9000, 15000, 6000], frei: [5000, 178000, 173000] }); assert.equal(r.days, 12);
  s.potIncome = 100000; assert.equal(C.potStats(s, k, C.detectContracts(s, k, '2026-12-20'), '2026-12', '2026-12-20').rest.budget, -22000);
});
test('Töpfe Essen und Tanken: Durchschnitt als Vorschlag, diktiertes Tanken landet richtig', () => {
  const t = [['2026-08-01', 1, 'x', 'Umbuchung'], ...['09', '10', '11'].flatMap((m, i) => [[`2026-${m}-05`, -[20000, 21000, 25000][i], 'Rewe'], [`2026-${m}-0${i + 6}`, -[3000, 4000, 5000][i], 'Pizzeria']]), ['2026-12-03', -9000, 'Edeka']].map(([d, c, p, cat]) => mk(d, c, p, cat ? { cat } : {}));
  const d = C.parseSpoken('Tanken 60 Euro', '2026-12-10', []), s = st([...t, mk(d.date, d.cents, d.payee)], { pots: C.defaultPots(), potIncome: 200000 }), k = C.categorize(s), r = C.potStats(s, k, [], '2026-12', '2026-12-20'), g = id => { const p = r.pots.find(x => x.id === id); return [p.spent, p.budget, p.basis]; };
  const kurz = { ...s, txs: s.txs.filter(x => x.date >= '2026-11') }; assert.equal(C.potStats(kurz, k, [], '2026-12', '2026-12-20').pots.find(p => p.id === 'essen').basis, false);
  s.pots[1] = { ...s.pots[1], mode: 'fix', cents: 5000 }; assert.equal(C.potStats(s, k, [], '2026-12', '2026-12-20').rest.budget, 200000 - 9000 - 6000);
  assert.deepEqual(g('essen'), [9000, 26000, true]); assert.deepEqual(g('tank'), [6000, 6000, false]); assert.equal(r.rest.budget, 200000 - 32000);
});
