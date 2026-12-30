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
  const r = C.recap(s, k, c, '2026-11'); assert.equal(r.biggest.payee, 'Restaurant c'); // Miete ist ein Vertrag und keine Überraschung
  assert.equal(r.a.net, 300000 - 80000 - 9200); assert.equal(r.fixed, 80000);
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

// ---------- Befunde der Durchsicht vom 24.12.2026 ----------
const ACC = [{ id: 'bw', kind: 'giro', source: '', iban: 'DE02600501010000000001' }, { id: 'tr', kind: 'spar', source: 'traderepublic', iban: '' }, { id: 'rv', kind: 'giro', source: 'revolut', iban: '' }, { id: 'rs', kind: 'spar', source: 'revolut', iban: '' }, { id: 'pp', kind: 'giro', source: 'paypal', iban: '' }, { id: 'bar', kind: 'bar', source: 'bar', iban: '' }];
const at = (acc, date, cents, payee, x) => mk(date, cents, payee, { acc, type: '', fmt: 'x', ...x }), world = (txs, x) => st(txs, { accounts: structuredClone(ACC), ...x });
const catsOf = (txs, x) => { const s = world(txs, x), k = C.categorize(s); return txs.map(t => k.get(t.id) + (k.unsure.has(t.id) ? '?' : '')); }, D2 = '2026-12-02';

test('Eigene Überweisungen: nur mit bestätigtem Namen, IBAN oder Anbieter', () => {
  const self = { self: ['Max Muster'] }, own = () => [at('bw', D2, -50000, 'Max Muster'), at('tr', D2, 50000, 'Incoming transfer from Max Muster')];
  assert.deepEqual(catsOf(own(), self), ['Umbuchung', 'Umbuchung']); assert.deepEqual(catsOf([at('tr', D2, 1, 'Incoming transfer from MUSTER, MAX')], self), ['Umbuchung']);
  const s = world(own()), k = C.categorize(s); assert.equal(k.unsure.size, 2); assert.equal(C.selfHint(s, k), 'Max Muster'); s.notSelf = ['Max Muster']; assert.equal(C.selfHint(s, k), '');
  assert.deepEqual(catsOf([at('tr', D2, -50000, 'Max Muster', { iban: ACC[0].iban }), at('bw', D2, 50000, 'Max Muster')]), ['Umbuchung', 'Umbuchung']);
  assert.deepEqual(catsOf([at('tr', D2, 50000, 'Incoming transfer from Tim Muster')], self), ['Einkommen?']);
  assert.deepEqual(catsOf([at('bw', D2, -5000, 'Max Muster'), at('tr', D2, 5000, 'Incoming transfer from Anna Beispiel')], self), ['Umbuchung', 'Einkommen?']);
  assert.deepEqual(catsOf([at('bw', D2, 2500, 'Anna Beispiel', { purpose: 'Sent from Revolut' }), at('rv', D2, -2500, 'Restaurant Adler', { type: 'CARD_PAYMENT' })]), ['Einkommen?', 'Essen gehen']);
  assert.deepEqual(catsOf([at('rv', D2, -30000, 'To EUR Urlaub'), at('rs', D2, 30000, 'To EUR Urlaub', { hint: 'Umbuchung' })]), ['Umbuchung', 'Umbuchung']);
  assert.ok(C.isPerson('Incoming transfer from Max Muster') && !C.isPerson('PayPal Europe') && !C.isPerson('Muster GmbH') && !C.isPerson('Rewe'));
});
test('Revolut: Zahlungen von anderen sind keine Aufladung, Sprache des Exports ist egal', () => {
  const H = 'Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance\n', r = parse(H + 'TOPUP,Current,2026-12-01 08:00:00,2026-12-01 08:00:00,Payment from Firma GmbH,2500.00,0.00,EUR,COMPLETED,2500.00\nTOPUP,Current,2026-12-02 08:00:00,2026-12-02 08:00:00,Top-up by *1234,50.00,0.00,EUR,COMPLETED,2550.00\n');
  assert.deepEqual(r.stmts[0].txs.map(t => t.hint), ['', 'Umbuchung']);
  const de = parse('Art,Produkt,Datum des Beginns,Datum des Abschlusses,Beschreibung,Betrag,Gebühr,Währung,Status,Kontostand\nAufladung,Aktuell,2026-12-02 08:00:00,2026-12-02 08:00:00,Aufladung mit *1234,50.00,0.00,EUR,ABGESCHLOSSEN,2550.00\n'); assert.equal(de.stmts[0].product, 'Current');
  const old = C.mergeTxs([], r.stmts[0].txs, 'rv', 'revolut', id).added, m = C.mergeTxs(old, de.stmts[0].txs, 'rv', 'revolut', id); assert.deepEqual(m.ask, [{ old: old[1].id, id: m.added[0].id, hand: false }]);
});
test('Gehalt vom Restaurant, Kreditkartenabrechnung bleibt offen', () => {
  assert.deepEqual(catsOf([at('bw', D2, 250000, 'Restaurant Adler GmbH', { purpose: 'Lohn/Gehalt 11/2026' }), at('bw', D2, 250000, 'Stadtwerke Musterstadt', { purpose: 'Gehalt' }), at('bw', D2, 250000, 'Muster GmbH', { purpose: 'Entgelt November' }), at('bw', D2, -500, 'Bank', { purpose: 'Entgeltabschluss' }), at('bw', D2, -120000, 'Bank', { purpose: 'Kreditkartenabrechnung 11/26' })]), ['Einkommen', 'Einkommen', 'Einkommen', 'Gebühren & Steuern', 'Umbuchung?']);
});
test('Import: gelöscht bleibt gelöscht, Diktat in anderem Konto wird erfragt, Zwilling nach Name', () => {
  const a = at('bw', D2, -500, 'Laden'), again = { ...a }; delete again.id;
  const m = C.mergeTxs([], [again], 'bw', 'x', id, [{ acc: 'bw', k: C.deletedKey(a) }]); assert.deepEqual([m.added.length, m.deleted], [0, 1]);
  const h = at('bar', D2, -2300, 'Rewe', { fmt: 'hand', cat: 'Lebensmittel', note: 'Fest' }), n = C.mergeTxs([h], [at('rv', D2, -2300, 'REWE Markt')], 'rv', 'revolut', id); assert.equal(n.ask.length, 1);
  const one = C.joinTxs([h, ...n.added], n.ask[0].old, n.ask[0].id); assert.equal(one.length, 1); assert.deepEqual([one[0].id, one[0].cat, one[0].acc, one[0].note], [h.id, 'Lebensmittel', 'rv', 'Rewe · Fest']);
  const b = at('bw', '2026-12-20', -500, 'Bäcker', { fmt: 'hand' }), t = C.mergeTxs([b], [at('bw', '2026-12-21', -500, 'Parkhaus Mitte'), at('bw', '2026-12-21', -500, 'Baecker Huber')], 'bw', 'x', id).added; assert.deepEqual(t.map(x => x.id === b.id), [false, true]);
});
test('Verträge hängen am eigenen Konto, nicht am letzten Diktat; Monatsende; spätes Gehalt', () => {
  const ser = (from, n, cents, p, purpose = '') => Array.from({ length: n }, (_, i) => at('bw', C.addMonths(from, i), cents, p, { purpose }));
  const s = world([...ser('2026-06-01', 6, -80000, 'Hausverwaltung', 'Miete'), at('bar', '2026-12-24', -300, 'Kaffee', { fmt: 'hand' })]); assert.equal(C.detectContracts(s, C.categorize(s), '2026-12-24')[0].active, true);
  const e = world(['2026-07-31', '2026-08-31', '2026-09-30', '2026-11-02'].map(d => at('bw', d, -50000, 'Vermieter', { purpose: 'Miete' }))); assert.equal(C.detectContracts(e, C.categorize(e), '2026-11-10')[0].next, '2026-11-30');
  const g = world([...ser('2026-07-28', 5, 250000, 'Firma', 'Gehalt'), ...ser('2026-08-02', 5, -80000, 'Hausverwaltung', 'Miete')]); g.accounts[0].anchor = { date: '2026-12-29', cents: 100000 };
  const v = C.available(g, C.detectContracts(g, C.categorize(g), '2026-12-29'), '2026-12-29'); assert.deepEqual([v.until, v.free], ['2027-01-28', 20000]);
});
test('Prognose zählt PayPal auch ohne Kontostand; Recap vergleicht gleiche Tage und Monate; Extra-Einnahme', () => {
  const t = []; for (const m of ['2026-09', '2026-10', '2026-11']) for (const [d, c] of [['01', -1000], ['09', -3300], ['23', -700]]) t.push(at('pp', m + '-' + d, c, 'Shop ' + d + m)); const s = world(t); s.accounts[0].anchor = { date: '2026-12-01', cents: 100000 };
  assert.ok(C.forecast(s, C.categorize(s), [], '2026-12-01', 1).perDay < 0);
  const r = world([at('bw', '2026-11-05', -1000, 'Rewe'), at('bw', '2026-11-25', -9000, 'Rewe'), at('bw', '2026-12-05', -2000, 'Rewe')]), x = C.recap(r, C.categorize(r), [], '2026-12', '2026-12-10'); assert.deepEqual([x.diff, x.partial], [1000, true]);
  const y = world([at('bw', '2025-12-05', -1000, 'Rewe'), at('bw', '2026-11-05', -7000, 'Rewe'), at('bw', '2026-12-05', -2000, 'Rewe')]), z = C.recap(y, C.categorize(y), [], '2026', '2026-12-10'); assert.deepEqual([z.diff, z.months, z.a.expense], [1000, 1, 9000]);
  const p = world([...['2026-09-28', '2026-10-28', '2026-11-28'].map(d => at('bw', d, 300000, 'Firma', { purpose: 'Gehalt' })), at('bw', '2026-12-03', 50000, 'Verkauf', { cat: 'Einkommen' })], { pots: C.defaultPots() }), k = C.categorize(p); assert.equal(C.potStats(p, k, C.detectContracts(p, k, '2026-12-10'), '2026-12', '2026-12-10').income, 350000);
});
test('Diktat: Cent nur, wenn sie gemeint sind', () => {
  const T = '2026-12-24', c = (s, cents, date = T) => { const r = C.parseSpoken(s, T, []); assert.deepEqual([r.cents, r.date], [cents, date], s); };
  for (const [s, v] of [['Bei H&M für 40 Euro ein T-Shirt gekauft', -4000], ['bei Rewe für 40 Euro eine Pizza', -4000], ['20 Euro zwei Pizzen beim Italiener', -2000], ['Für 20 Euro 3 Pizzen gekauft', -2000], ['Für 20 Euro 12 Brötchen', -2000], ['23 Euro 50 bei Rewe', -2350], ['zwölf Euro fünfzig für Kaffee', -1250], ['3 Euro 5 Cent Brezel', -305], ['Rewe 20 Komma 50 Euro', -2050], ['Ausgabe Rewe 3 Artikel 23,50', -2350], ['20 Euro von Max zurückbekommen', 2000], ['Max hat mir 20 Euro überwiesen', 2000], ['Rückerstattung Zalando 30 Euro', 3000], ['Einnahmen 50 Euro Flohmarkt', 5000], ['Rewe zwanzig', -2000], ['Rewe zwölf fünfzig', -1250], ['Ausgabe Zara Betrag zwanzig', -2000]]) c(s, v);
  c('Vor 3 Tagen bei Rewe 20 Euro', -2000, '2026-12-21'); c('am 3. Dezember bei Rewe 20 Euro', -2000, '2026-12-03'); c('vor einem Tag Rewe 20 Euro', -2000, '2026-12-23');
});
test('Falsche Dateien, fremde Kontozeilen und alte Stände', () => {
  assert.throws(() => C.parseFile(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 1]).buffer, 'x.png'), /keine Umsatzdatei/); assert.throws(() => parse('Einkaufszettel\nMilch\nBrot'), /keine Umsätze/);
  const r = parse('Auftragskonto;Buchungstag;Buchungstext;Verwendungszweck;Beguenstigter/Zahlungspflichtiger;Kontonummer/IBAN;Betrag;Waehrung;Info\nDE02600501010000000001;01.12.26;X;a;A;;-1,00;EUR;gebucht\nDE89370400440532013000;01.12.26;X;a;B;;-2,00;EUR;gebucht\n4111XXXX1111;01.12.26;X;a;C;;-3,00;EUR;gebucht\n'); assert.deepEqual([r.stmts.length, r.skipped], [2, 1]);
  const old = { accounts: [{ id: 'r', source: 'revolut', product: 'Aktuell' }], txs: [{ id: '1', fmt: 'revolut', hint: 'Umbuchung', payee: 'Payment from Anna Beispiel' }, { id: '2', fmt: 'revolut', hint: 'Umbuchung', payee: 'Top-up by *1' }] }, n = C.migrate(old), once = JSON.stringify(n);
  assert.deepEqual([n.accounts[0].product, n.txs[0].hint, n.txs[1].hint, n.pots.length], ['Current', '', 'Umbuchung', 5]); assert.equal(JSON.stringify(C.migrate(n)), once);
});

test('Ähnliche Buchungen: gleicher Händler ja, Personen und Mehrdeutiges nein', () => {
  const shop = (p, x) => at('rv', D2, -900, p, { type: 'CARD_PAYMENT', ...x });
  assert.deepEqual(catsOf([shop('Trinkkiosk Mitte', { cat: 'Essen gehen' }), shop('SumUp *Trinkkiosk Bahnhof 12'), at('rv', D2, 300, 'Trinkkiosk Mitte', { type: 'CARD_REFUND' })]), ['Essen gehen', 'Essen gehen', 'Essen gehen']);
  assert.deepEqual(catsOf([shop('Trinkkiosk Mitte', { cat: 'Essen gehen' }), shop('Trinkkiosk Nord', { cat: 'Lebensmittel' }), shop('Trinkkiosk Bahnhof')])[2], 'Sonstiges?');
  assert.deepEqual(catsOf([at('bw', D2, -900, 'Maximilian Muster', { type: 'Überweisung', cat: 'Wohnen' }), at('bw', D2, -900, 'Maximilian Beispiel', { type: 'Überweisung' })])[1], 'Sonstiges?');
});
test('Eigene Kategorien entstehen von selbst, bleiben umkehrbar und übergehen keine eigene Wahl', () => {
  const buys = x => [at('rv', '2026-10-02', -2000, 'Cardmarket', x), at('pp', '2026-11-02', -3000, 'Spielekiste', { purpose: 'Pokémon Booster', ...x }), at('bar', '2026-12-02', -500, 'Laden', { fmt: 'hand', purpose: 'Pokémon-Karten', ...x })], base = () => ({ pots: C.defaultPots(), customCats: [], noCats: [] });
  const s = world([...buys(), at('rv', D2, -700, 'Rewe')], base()); let k = C.categorize(s), th = C.newThemes(s, k); assert.deepEqual(th.map(x => [x.name, x.ids.length, x.ready, x.cents]), [['Pokémon-Karten', 3, true, 5500]]);
  C.addTheme(s, th[0]); k = C.categorize(s); assert.deepEqual(s.txs.map(t => k.get(t.id)), ['Pokémon-Karten', 'Pokémon-Karten', 'Pokémon-Karten', 'Lebensmittel']); assert.deepEqual(C.newThemes(s, k), []); assert.equal(k.unsure.size, 0);
  C.renameCat(s, 'Pokémon-Karten', 'Sammlung'); k = C.categorize(s); assert.equal(k.get(s.txs[0].id), 'Sammlung'); assert.deepEqual(C.newThemes(s, k), []);
  C.removeCat(s, 'Sammlung'); k = C.categorize(s); assert.notEqual(k.get(s.txs[0].id), 'Sammlung'); assert.ok(!C.newThemes(s, k).some(x => x.name === 'Pokémon-Karten'));
  const own = world(buys({ cat: 'Shopping' }), base()), i = C.newThemes(own, C.categorize(own)); assert.deepEqual(i.map(x => x.ready), [false]); C.addTheme(own, i[0], true); assert.equal(C.categorize(own).get(own.txs[0].id), 'Pokémon-Karten');
  const two = world(buys().slice(0, 2), base()); assert.deepEqual(C.newThemes(two, C.categorize(two)), []);
  const old = world([...buys(), at('rv', '2027-09-01', -700, 'Rewe')], base()); assert.deepEqual(C.newThemes(old, C.categorize(old)), []);
  const free = world(['01', '05', '09', '13', '17'].map(d => at('rv', '2026-12-' + d, -800, 'WOLLSTUBE ' + d, { type: 'CARD_PAYMENT' })), base()); assert.deepEqual(C.newThemes(free, C.categorize(free)).map(x => x.name), ['Wollstube']);
  const pal = world(['01', '05', '09', '13', '17'].map(d => at('bw', '2026-12-' + d, -800, 'Anna Beispiel', { type: 'Überweisung' })), base()); assert.deepEqual(C.newThemes(pal, C.categorize(pal)), []);
});

test('Geplante Zahlungen: zählen mit, haken sich ab und weichen erkannten Verträgen', () => {
  const T = '2026-12-10', p = x => ({ id: 'p', name: 'Zahnarzt', cents: -30000, date: '2026-12-20', months: 0, acc: 'a', cat: 'Gesundheit', created: '2026-12-01', ...x }), one = (s, d = T, con = []) => C.plannedItems(s, con, d)[0], w = (txs, x) => st(txs, { planned: [p(x)], pots: C.defaultPots(), assets: [], customCats: [], accounts: [{ id: 'a', kind: 'giro', iban: '', anchor: { date: T, cents: 100000 } }] });
  let s = w([mk('2026-12-02', -1000, 'Rewe')]), i = one(s); assert.deepEqual([i.active, i.next, i.over], [true, '2026-12-20', false]);
  assert.equal(C.available(s, [i], T).free, 70000); const k = C.categorize(s), f = C.forecast(s, k, [i], T, 1); assert.equal(f.events.length, 1); assert.equal(f.events[0].cents, -30000);
  const pot = C.potStats({ ...s, potIncome: 100000 }, k, [i], '2026-12', T).rest; assert.deepEqual([pot.planned, pot.budget - pot.spent - pot.planned, pot.left], [30000, pot.left, pot.left]);
  assert.equal(one(w([mk('2026-12-19', -30000, 'PVS Abrechnung')]), '2026-12-19').over, true); assert.equal(one(w([mk('2026-12-19', -28500, 'Zahnarzt Muster')]), '2026-12-19').over, true);
  assert.equal(one(w([mk('2026-12-19', -28500, 'Laden')]), '2026-12-19').over, false); assert.equal(one(w([mk('2026-12-19', 30000, 'Zahnarzt')]), '2026-12-19').over, false);
  assert.equal(one(w([]), '2026-12-28').active, true); assert.equal(one(w([]), '2026-12-31').over, true); assert.equal(one(w([], { done: ['2026-12-20'] })).over, true);
  s = w([], { name: 'Laptop', months: 1, date: '2026-10-31', until: '2027-02-28', done: ['2026-11-30'] }); i = one(s); assert.deepEqual([i.next, i.left], ['2026-12-31', 3]); assert.equal(C.upcoming([i], T, '2027-12-31').length, 3); assert.equal(one(s, '2027-04-01').over, true);
  s = w(series('2026-09-01', 1, 4, -4000, 'Laptop Shop'), { name: 'Laptop', cents: -4000, months: 1, date: '2027-01-01' }); const con = C.detectContracts(s, C.categorize(s), T); assert.equal(con.length, 1); assert.equal(one(s, T, con).active, false);
});
test('Aufgeteilte Buchung zählt in jeder Kategorie einmal, der Kontostand bleibt', () => {
  const t = mk('2026-12-02', -5000, 'Rewe', { split: [{ cat: 'Drogerie', cents: -1200 }], tag: 'Umzug' }), s = st([t, mk('2026-12-03', -800, 'Rewe')], { customCats: [] }), k = C.categorize(s), v = C.spread(s, k), m = C.monthStats(v.state, v.cats, '2026-12');
  assert.deepEqual([m.byCat.Lebensmittel, m.byCat.Drogerie, m.expense], [4600, 1200, 5800]); assert.equal(C.recap(v.state, v.cats, [], '2026-12').frequent.n, 2);
  assert.deepEqual(C.tagStats(v.state, v.cats).map(g => [g.tag, g.n, g.cents]), [['Umzug', 1, 5000]]);
  assert.ok(!C.validSplit(-5000, [{ cents: -5001 }])); assert.ok(!C.validSplit(-5000, [{ cents: 100 }])); assert.ok(C.validSplit(-5000, [{ cents: -5000 }]));
  const plainS = st([mk('2026-12-02', -5000, 'Rewe')]); assert.equal(C.spread(plainS, k).state, plainS);
  const hand = mk('2026-12-02', -5000, 'Rewe', { fmt: 'hand', split: t.split, tag: 'Umzug' }), r = C.mergeTxs([hand], [mk('2026-12-03', -5000, 'REWE Markt')], 'a', 'csv', id); assert.deepEqual([r.added[0].split, r.added[0].tag], [t.split, 'Umzug']);
  s.customCats = [{ name: 'Neu' }]; s.noCats = []; t.split = [{ cat: 'Neu', cents: -100 }]; C.renameCat(s, 'Neu', 'Alt'); assert.equal(t.split[0].cat, 'Alt'); C.removeCat(s, 'Alt'); assert.equal(t.split, undefined);
});
test('Topf mit Übertrag nimmt Rest und Überzug mit, das freie Geld bleibt gleich', () => {
  const pot = x => [{ id: 'k', name: 'Essen', mode: 'fix', cents: 10000, cats: ['Lebensmittel'], ...x }, { id: 'r', name: 'Frei', mode: 'rest', cents: 0, cats: [] }], run = (txs, x) => { const s = st(txs, { pots: pot(x), potIncome: 50000, customCats: [] }); return C.potStats(s, C.categorize(s), [], '2026-12', '2026-12-10'); };
  const low = [mk('2026-10-05', -4000, 'Rewe'), mk('2026-11-05', -7000, 'Rewe'), mk('2026-12-05', -1000, 'Rewe')], on = { carry: true, carryFrom: '2026-10' };
  let r = run(low); assert.deepEqual([r.pots[0].left, r.rest.budget], [9000, 40000]); r = run(low, on); assert.deepEqual([r.pots[0].over, r.pots[0].left, r.rest.budget], [9000, 18000, 40000]);
  r = run(low, { ...on, carryFrom: '2026-11' }); assert.equal(r.pots[0].over, 3000); r = run(low, { ...on, carryFrom: '2026-12' }); assert.equal(r.pots[0].over, 0);
  r = run([mk('2026-11-05', -12000, 'Rewe')], { ...on, carryFrom: '2026-11' }); assert.deepEqual([r.pots[0].over, r.pots[0].left], [-2000, 8000]);
});
test('Sparziele, Notgroschen, Verlauf und gekündigte Verträge', () => {
  const g = { target: 120000, date: '2027-06-10', rate: 10000, entries: [{ cents: 70000 }, { cents: -10000 }] }, s = st([], { assets: [] }), r = C.goalStats(s, g, '2026-12-10'); assert.deepEqual([r.saved, r.left, r.need, r.enough, r.eta, r.done], [60000, 60000, 10000, true, '2027-06-10', false]);
  assert.equal(C.goalStats({ ...s, assets: [{ id: 'd', values: [{ date: '2026-01-01', cents: 130000 }] }] }, { ...g, link: 'd' }, '2026-12-10').done, true); assert.equal(C.goalStats(s, g, '2027-06-10').late, true);
  const w = st([...series('2026-08-05', 1, 5, -50000, 'Hausverwaltung')], { assets: [], customCats: [], accounts: [{ id: 'a', kind: 'giro', iban: '', anchor: { date: '2026-12-10', cents: 100000 } }] }), k = C.categorize(w); assert.equal(C.runway(w, k, '2026-12-10').months, 2);
  const t = C.catTrend(w, k, 'Wohnen', '2026-12', 3); assert.deepEqual([t.rows.map(x => x.m), t.rows[0].v, t.shops[0].n], [['2026-10', '2026-11', '2026-12'], 50000, 3]);
  w.contracts = [{ tx: w.txs[0].id, until: '2027-01-31' }]; const c = C.detectContracts(w, k, '2026-12-10'); assert.equal(C.upcoming(c, '2026-12-10', '2027-06-30').length, 1); w.contracts[0].until = '2026-12-31'; assert.equal(C.ended(C.detectContracts(w, k, '2026-12-10')[0]), true); assert.equal(C.upcoming(C.detectContracts(w, k, '2026-12-10'), '2026-12-10', '2027-06-30').length, 0);
});
test('CSV-Ausgabe lässt sich wieder einlesen und führt keine Formeln aus', () => {
  const s = st([mk('2026-12-02', -123456, '=HYPERLINK("x")', { purpose: 'a;b "c"' }), mk('2026-12-03', 500, 'Rewe')], { customCats: [] }); s.accounts[0].name = 'Giro'; const out = C.toCsv(s, C.categorize(s)); assert.ok(out.includes(`"'=HYPERLINK(""x"")"`)); const r = parse(out); assert.deepEqual(r.stmts[0].txs.map(t => [t.date, t.cents]), [['2026-12-02', -123456], ['2026-12-03', 500]]); assert.equal(r.stmts[0].txs[0].purpose, 'a;b "c"');
});
