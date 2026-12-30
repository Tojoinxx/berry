// Reine Rechenlogik ohne DOM und ohne Netzwerk. Beträge sind immer ganze Cent, Daten immer JJJJ-MM-TT.
const Core = (() => {
  'use strict';

  // ---------- Datum ----------
  const pad = n => String(n).padStart(2, '0');
  const toDay = iso => Math.round(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 864e5);
  const fromDay = d => new Date(d * 864e5).toISOString().slice(0, 10);
  const addDays = (iso, n) => fromDay(toDay(iso) + n);
  const lastOfMonth = ym => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate();
  const addMonths = (iso, n, dom) => {
    const m = +iso.slice(0, 4) * 12 + +iso.slice(5, 7) - 1 + n;
    const ym = Math.floor(m / 12) + '-' + pad(m % 12 + 1);
    return ym + '-' + pad(Math.min(dom || +iso.slice(8, 10), lastOfMonth(ym)));
  };
  function parseDate(s) {
    s = String(s || '').trim();
    let m, y, mo, d;
    if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) [, y, mo, d] = m;
    else if ((m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})\b/))) [, d, mo, y] = m;
    else if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/))) [, d, mo, y] = m;
    else return null;
    y = +y < 100 ? 2000 + +y : +y;
    if (+mo < 1 || +mo > 12 || +d < 1) return null;
    const ym = y + '-' + pad(+mo);
    return +d > lastOfMonth(ym) ? null : ym + '-' + pad(+d);
  }

  // ---------- Beträge ----------
  // dec: Dezimalzeichen der Spalte. Ohne Angabe entscheidet der Einzelwert.
  function parseAmount(s, dec) {
    s = String(s ?? '').replace(/[\s\u00a0\u202f'€]|EUR/g, '').replace(/[−–]/g, '-');
    let neg = false, m;
    if ((m = s.match(/^(.*?)([-+SH])$/))) { neg = m[2] === '-' || m[2] === 'S'; s = m[1]; }
    if (/^[-+]/.test(s)) { if (s[0] === '-') neg = !neg; s = s.slice(1); }
    if (!/^\d[\d.,]*$|^[.,]\d+$/.test(s)) return null;
    dec = dec || guessDecimal([s]);
    s = s.split(dec === ',' ? '.' : ',').join('');
    const p = s.split(dec);
    if (p.length > 2) return null;
    const frac = (p[1] || '').padEnd(3, '0');
    const c = +(p[0] || 0) * 100 + +frac.slice(0, 2) + (+frac[2] >= 5 ? 1 : 0);
    return neg && c ? -c : c;
  }
  function guessDecimal(values) {
    let comma = 0, dot = 0;
    for (const v of values) {
      const t = String(v).replace(/[^\d.,]/g, ''), c = t.lastIndexOf(','), d = t.lastIndexOf('.');
      if (c >= 0 && d >= 0) c > d ? comma++ : dot++;
      else if (/,\d{1,2}$/.test(t)) comma++;
      else if (/\.\d{1,2}$/.test(t)) dot++;
    }
    return dot > comma ? '.' : ',';
  }

  // ---------- Text ----------
  // Gemerkt, weil jede Auswertung dieselben Texte wieder braucht. Liegt nur im Arbeitsspeicher und verschwindet beim Sperren.
  const seenText = new Map();
  const norm = s => { s = String(s || ''); let v = seenText.get(s); if (v === undefined) { if (seenText.size > 40000) seenText.clear(); seenText.set(s, v = plain(s)); } return v; };
  const plain = s => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const cleanIban = s => { const t = String(s || '').replace(/\s/g, '').toUpperCase(); return /^[A-Z]{2}\d{2}[A-Z0-9]{8,30}$/.test(t) ? t : ''; };
  function decode(buf) {
    const b = new Uint8Array(buf);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1252').decode(b); }
  }

  // ---------- CSV ----------
  function csvRows(text, delim) {
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"' && !cur.trim()) { q = true; cur = ''; }
      else if (c === delim) { row.push(cur.trim()); cur = ''; }
      else if (c === '\n') { row.push(cur.trim()); rows.push(row); row = []; cur = ''; }
      else if (c !== '\r') cur += c;
    }
    if (cur || row.length) { row.push(cur.trim()); rows.push(row); }
    return rows.filter(r => r.some(x => x));
  }
  // Spaltennamen der gängigen deutschen Bankexporte, in Reihenfolge der Bevorzugung
  const COLS = {
    date: ['buchungstag', 'buchungsdatum', 'buchung', 'booking date', 'completed date', 'datum', 'date', 'belegdatum'],
    valuta: ['wertstellung', 'valutadatum', 'wertstellungsdatum', 'wertstellung valuta', 'valuta', 'wert', 'value date'],
    payee: ['beguenstigter zahlungspflichtiger', 'name zahlungsbeteiligter', 'auftraggeber empfaenger', 'beguenstigter auftraggeber', 'auftraggeber beguenstigter', 'partner name', 'zahlungsempfaenger in', 'zahlungsempfaenger', 'empfaenger', 'payee', 'name', 'transaktionsbeschreibung', 'description', 'beschreibung'],
    payer: ['zahlungspflichtige r', 'zahlungspflichtiger'],
    purpose: ['verwendungszweck', 'payment reference', 'transaktionsbeschreibung zusatz', 'vwz', 'reference', 'referenz'],
    text: ['buchungstext', 'umsatzart', 'vorgang', 'umsatztyp', 'type', 'typ'],
    amount: ['betrag', 'umsatz in eur', 'betrag eur', 'betrag in eur', 'amount eur', 'buchungsbetrag', 'amount', 'umsatz'],
    debit: ['soll', 'belastung', 'ausgang'], credit: ['haben', 'gutschrift', 'eingang'],
    iban: ['kontonummer iban', 'iban zahlungsbeteiligter', 'partner iban', 'iban', 'gegenkonto iban'],
    own: ['auftragskonto', 'iban auftragskonto', 'iban kontoinhaber'],
    balance: ['saldo nach buchung', 'saldo', 'balance'],
    currency: ['waehrung', 'buchungswaehrung', 'currency'],
    creditor: ['glaeubiger id'], status: ['status', 'info', 'state'], fee: ['fee']
  };
  function mapHeader(row) {
    const h = row.map(norm), map = {};
    for (const k in COLS) for (const name of COLS[k]) { const i = h.indexOf(name); if (i >= 0) { map[k] = i; break; } }
    return map;
  }
  const usable = m => m.date != null && (m.amount != null || m.debit != null && m.credit != null);
  function readTable(text) {
    text = text.replace(/^\uFEFF/, '');
    let best = null;
    for (const d of [';', ',', '\t']) {
      const rows = csvRows(text, d);
      for (let i = 0; i < Math.min(rows.length, 30); i++) {
        const map = mapHeader(rows[i]), score = Object.keys(map).length;
        if (usable(map) && (!best || score > best.score)) best = { rows, head: i, map, score };
      }
    }
    if (best) return best;
    const all = [';', ',', '\t'].map(d => csvRows(text, d));
    const wide = r => r.reduce((a, x) => a + (x.length > 2 ? x.length : 0), 0);
    const rows = all.sort((a, b) => wide(b) - wide(a))[0] || [];
    const width = Math.max(0, ...rows.map(r => r.length));
    return { rows, head: Math.max(0, rows.findIndex(r => r.length === width)), map: null };
  }
  // ---------- Trade Republic, Revolut, PayPal ----------
  const MCC = [[5411, 5411, 'Lebensmittel'], [5422, 5499, 'Lebensmittel'], [5811, 5814, 'Essen gehen'], [5541, 5542, 'Tanken'], [4111, 4131, 'Mobilität'], [7523, 7523, 'Mobilität'],
    [5912, 5912, 'Gesundheit'], [8011, 8099, 'Gesundheit'], [6010, 6011, 'Bargeld'], [3000, 3999, 'Reisen'], [4511, 4511, 'Reisen'], [4722, 4722, 'Reisen'], [7011, 7011, 'Reisen'],
    [5815, 5818, 'Abos & Streaming'], [7832, 7999, 'Sport & Freizeit'], [4812, 4814, 'Internet & Handy'], [7230, 7230, 'Drogerie'], [5200, 5399, 'Shopping'], [5600, 5735, 'Shopping'], [5940, 5999, 'Shopping']];
  const mccCat = m => (MCC.find(x => +m >= x[0] && +m <= x[1]) || [])[2] || '';
  function parseSpecial(text) {
    text = text.replace(/^\uFEFF/, '');
    for (const d of [',', ';', '\t']) {
      const rows = csvRows(text, d);
      for (let i = 0; i < Math.min(rows.length, 10); i++) {
        const h = rows[i].map(norm), has = (...n) => n.every(x => h.includes(x));
        const col = (...n) => { for (const x of n) { const k = h.indexOf(x); if (k >= 0) return k; } return -1; };
        const body = rows.slice(i + 1);
        if (has('datetime', 'account type', 'category', 'type', 'amount', 'transaction id')) return tradeRepublic(body, col);
        if (has('type', 'product', 'started date', 'amount', 'fee', 'state') || has('art', 'produkt', 'betrag', 'gebuehr') && col('status', 'state') >= 0) return revolut(body, col);
        if (col('transaktionscode', 'transaction id') >= 0 && col('brutto', 'gross') >= 0 && col('netto', 'net') >= 0) return paypal(body, col);
      }
    }
    return null;
  }
  const base = { iban: '', creditor: '' };
  const done = (stmts, source, info) => ({ stmts: stmts.map(s => ({ iban: '', anchor: null, source, ...s })), fmt: source, skipped: 0, pending: 0, foreign: 0, ...info });
  function tradeRepublic(body, col) {
    const c = {}; for (const k of ['date', 'datetime', 'category', 'type', 'name', 'symbol', 'amount', 'fee', 'tax', 'currency', 'description', 'transaction id', 'counterparty name', 'counterparty iban', 'payment reference', 'mcc code']) c[k] = col(k);
    const txs = []; let skipped = 0, foreign = 0;
    for (const r of body) {
      const g = k => c[k] < 0 ? '' : r[c[k]] || '', type = g('type').toUpperCase(), date = parseDate(g('date')) || parseDate(g('datetime'));
      const sums = ['amount', 'fee', 'tax'].map(k => parseAmount(g(k), '.')); // Geldwirkung = Betrag + Gebühr + Steuer, alle mit Vorzeichen
      if (!date) { skipped++; continue; }
      const cents = sums.reduce((a, b) => a + (b || 0), 0);
      if (sums.every(x => x == null) || cents === 0) continue; // reine Stückbuchungen (Splits, Depotüberträge)
      if (g('currency') && g('currency').toUpperCase() !== 'EUR') { foreign++; continue; }
      const trade = g('category').toUpperCase() === 'TRADING' || /^(BUY|SELL|FINAL_MATURITY|TILG)/.test(type);
      const hint = trade || /SAVEBACK|ROUND/.test(type) && cents < 0 ? 'Sparen & Anlage' : /DIVIDEND|DISTRIBUTION|INTEREST|EARNINGS|BONUS|SAVEBACK/.test(type) ? 'Kapitalerträge'
        : /TAX/.test(type) || /FEE/.test(type) ? 'Gebühren & Steuern' : /INPAYMENT/.test(type) ? 'Umbuchung' : '';
      const card = /^CARD/.test(type);
      txs.push({ ...base, date, cents, payee: g('counterparty name') || (card ? g('name') || g('description') : g('name') || g('description')) || type, purpose: g('payment reference') || g('description'), type: type.replace(/_/g, ' '), iban: cleanIban(g('counterparty iban')), ref: g('transaction id'), hint, mcc: g('mcc code') });
    }
    return done([{ label: 'Trade Republic', txs }], 'traderepublic', { skipped, foreign });
  }
  const MAIN = /^(current|aktuell|girokonto)$/i, FROM = /^(payment from|zahlung von|überweisung von) /i;
  function revolut(body, col) {
    const c = { type: col('type', 'art'), product: col('product', 'produkt'), start: col('started date', 'datum des beginns', 'startdatum'), end: col('completed date', 'datum des abschlusses', 'abschlussdatum'), text: col('description', 'beschreibung'), amount: col('amount', 'betrag'), fee: col('fee', 'gebuehr'), cur: col('currency', 'waehrung'), state: col('state', 'status'), bal: col('balance', 'kontostand', 'saldo') };
    const by = new Map(); let skipped = 0, pending = 0, foreign = 0;
    const dec = guessDecimal(body.map(r => r[c.amount] || ''));
    for (const r of body) {
      const g = k => c[k] < 0 ? '' : r[c[k]] || '';
      if (!/^(completed|abgeschlossen)$/i.test(g('state'))) { pending++; continue; }
      if (g('cur').toUpperCase() !== 'EUR') { foreign++; continue; }
      const date = parseDate(g('end')) || parseDate(g('start')), amt = parseAmount(g('amount'), dec), fee = parseAmount(g('fee'), dec) || 0;
      if (!date || amt == null) { skipped++; continue; }
      let p = g('product') || 'Current'; const own = MAIN.test(p); if (own) p = 'Current'; // deutsche und englische Exporte meinen dasselbe Konto
      const s = by.get(p) || { label: own ? 'Revolut' : 'Revolut ' + p, product: p, kind: own ? 'giro' : 'spar', rows: [], txs: [] }; by.set(p, s);
      const cents = amt - fee; if (!cents) continue;
      const topup = /top.?up|aufladung/i.test(g('type')) && !FROM.test(g('text')), t = { ...base, date, cents, payee: g('text') || g('type'), purpose: '', type: g('type'), hint: topup || !own && !/interest|zinsen/i.test(g('type') + g('text')) ? 'Umbuchung' : /interest|zinsen/i.test(g('type')) ? 'Kapitalerträge' : /atm|bargeld/i.test(g('type')) ? 'Bargeld' : '' };
      s.txs.push(t); s.rows.push({ at: g('end') || g('start'), bal: parseAmount(g('bal'), dec), date });
    }
    const stmts = [...by.values()].map(({ rows, ...s }) => {
      let last = null; for (const x of rows) if (x.bal != null && (!last || x.at >= last.at)) last = x;
      return { ...s, anchor: last ? { date: last.date, cents: last.bal } : null };
    });
    return done(stmts, 'revolut', { skipped, pending, foreign });
  }
  function paypal(body, col) {
    const c = { date: col('datum', 'date'), name: col('name'), type: col('typ', 'beschreibung', 'type', 'description'), status: col('status'), cur: col('waehrung', 'currency'), net: col('netto', 'net'), id: col('transaktionscode', 'transaction id'), rel: col('zugehoeriger transaktionscode', 'reference txn id'), subj: col('betreff', 'subject'), item: col('artikelbezeichnung', 'item title'), impact: col('auswirkung auf guthaben', 'balance impact'), bal: col('guthaben', 'balance') };
    const g = (r, k) => c[k] < 0 ? '' : r[c[k]] || '', byId = new Map(body.map(r => [g(r, 'id'), r])), isFx = t => /waehrungsumrechnung|currency conversion/.test(norm(t));
    const dec = guessDecimal(body.map(r => g(r, 'net'))), converted = new Set(), txs = []; let skipped = 0, pending = 0; const fx = [];
    for (const r of body) {
      const type = g(r, 'type'), nt = norm(type), date = parseDate(g(r, 'date')), cents = parseAmount(g(r, 'net'), dec), eur = !g(r, 'cur') || g(r, 'cur').toUpperCase() === 'EUR';
      if (g(r, 'status') && !/^(abgeschlossen|completed)$/i.test(g(r, 'status'))) { pending++; continue; }
      if (/^memo$/i.test(g(r, 'impact')) || /autorisierung|authorization|einbehalt|hold /.test(nt)) continue; // ändert das Guthaben nicht
      if (!date || cents == null) { skipped++; continue; }
      if (!eur) { if (!isFx(type)) fx.push(r); continue; }
      if (!cents) continue;
      let name = g(r, 'name'), src = r;
      if (isFx(type)) { converted.add(g(r, 'rel')); src = byId.get(g(r, 'rel')) || r; name = g(src, 'name') || name; } // Kauf in Fremdwährung: Name steht in der Ursprungszeile
      const funding = /bankgutschrift|bank deposit|abbuchung|withdrawal|bank account|bankkonto|guthaben abgebucht/.test(nt);
      txs.push({ ...base, date, cents, payee: name || type || 'PayPal', purpose: g(src, 'item') || g(src, 'subj') || type, type, ref: g(r, 'id'), hint: funding ? 'Umbuchung' : '' });
    }
    const rows = body.filter(r => /^EUR$/i.test(g(r, 'cur')) && parseAmount(g(r, 'bal'), dec) != null && parseDate(g(r, 'date')) && !/^memo$/i.test(g(r, 'impact')) && /^(abgeschlossen|completed)$/i.test(g(r, 'status')));
    const desc = rows.length && parseDate(g(rows[0], 'date')) > parseDate(g(rows[rows.length - 1], 'date')), last = desc ? rows[0] : rows[rows.length - 1];
    const anchor = last ? { date: parseDate(g(last, 'date')), cents: parseAmount(g(last, 'bal'), dec) } : null;
    const foreign = fx.filter(r => !converted.has(g(r, 'id')) && !converted.has(g(r, 'rel'))).length;
    return done([{ label: 'PayPal', txs, anchor }], 'paypal', { skipped, pending, foreign });
  }

  function parseCsv(text, manual) {
    const special = !manual && parseSpecial(text); if (special) return special;
    const t = readTable(text), map = manual || t.map;
    if (!map && (t.rows.length < 2 || (t.rows[t.head] || []).length < 2)) throw new Error('Darin stehen keine Umsätze. Du brauchst den CSV-Export deiner Bank.');
    if (!map) return { needMapping: true, header: t.rows[t.head] || [], sample: t.rows.slice(t.head + 1, t.head + 4) };
    const body = t.rows.slice(t.head + 1), get = (r, k) => map[k] == null ? '' : r[map[k]] || '';
    const dec = guessDecimal(body.flatMap(r => [get(r, 'amount'), get(r, 'debit'), get(r, 'credit')]).filter(Boolean));
    const txs = [], ibans = {}; let skipped = 0, pending = 0, foreign = 0;
    for (const r of body) {
      const date = parseDate(get(r, 'date')) || parseDate(get(r, 'valuta'));
      let cents = map.amount != null ? parseAmount(get(r, 'amount'), dec) : null;
      if (cents == null && map.debit != null) {
        const s = parseAmount(get(r, 'debit'), dec), h = parseAmount(get(r, 'credit'), dec);
        if (s != null || h != null) cents = (h || 0) - Math.abs(s || 0);
      }
      if (/vorgemerkt|pending|reverted|declined/i.test(get(r, 'status')) || /^offen$/i.test(get(r, 'date'))) { pending++; continue; }
      if (!date || cents == null) { skipped++; continue; }
      const cur = get(r, 'currency').toUpperCase();
      if (/^[A-Z]{3}$/.test(cur) && cur !== 'EUR') { foreign++; continue; }
      const fee = parseAmount(get(r, 'fee'), dec); if (fee) cents -= Math.abs(fee);
      let payee = map.payer != null && cents > 0 ? get(r, 'payer') : get(r, 'payee');
      let purpose = get(r, 'purpose'), type = get(r, 'text'), m;
      if (!payee && (m = type.match(/(?:Auftraggeber|Empfänger|Zahlungsempfänger):\s*(.*?)\s*(?:Kto\/IBAN:|BLZ\/BIC:|Buchungstext:|$)/))) { // comdirect
        payee = m[1]; const p = type.match(/Buchungstext:\s*(.*)/); purpose = purpose || (p ? p[1] : type);
        type = r[t.rows[t.head].map(norm).indexOf('vorgang')] || '';
      }
      if (!payee) payee = purpose || type;
      const own = cleanIban(get(r, 'own')); if (own) ibans[own] = (ibans[own] || 0) + 1;
      txs.push({ date, cents, payee, purpose, type, iban: cleanIban(get(r, 'iban')), creditor: get(r, 'creditor'), own, bal: parseAmount(get(r, 'balance'), dec) });
    }
    // DKB und ING nennen die eigene IBAN im Kopfbereich
    const pre = t.rows.slice(0, t.head).flat().join(' ').match(/DE\d{2}(?: ?\d{4}){4} ?\d{2}/);
    const iban = pre ? cleanIban(pre[0]) : Object.keys(ibans)[0] || '';
    let anchor = null;
    if (txs.length && txs.every(x => x.bal != null)) {
      const desc = txs[0].date >= txs[txs.length - 1].date, max = txs.reduce((a, x) => x.date > a ? x.date : a, '');
      const day = txs.filter(x => x.date === max), last = desc ? day[0] : day[day.length - 1];
      anchor = { date: max, cents: last.bal };
    }
    return finish([{ iban, txs, anchor }], 'csv:' + (t.rows[t.head] || []).map(norm).join('|'), { skipped, pending, foreign }, ibans);
  }
  function finish(stmts, fmt, info, ibans) {
    if (ibans && Object.keys(ibans).length > 1) { // eine Datei, mehrere Konten
      info = { ...info, skipped: info.skipped + stmts[0].txs.filter(x => !x.own).length };
      stmts = Object.keys(ibans).map(i => ({ iban: i, txs: stmts[0].txs.filter(x => x.own === i), anchor: null }));
    }
    for (const s of stmts) s.txs = s.txs.map(({ own, bal, ...x }) => ({ ...x, payee: x.payee.replace(/\s+/g, ' ').trim(), purpose: x.purpose.replace(/\s+/g, ' ').trim() }));
    return { stmts, fmt, ...info };
  }

  // ---------- CAMT.052/053 (XML) ----------
  function parseCamt(text, Parser) {
    const doc = new Parser().parseFromString(text, 'application/xml');
    const kids = (n, name) => n ? Array.from(n.childNodes).filter(c => c.localName === name) : [];
    const at = (n, path) => path.split('/').reduce((a, p) => a && kids(a, p)[0], n);
    const val = (n, path) => { const x = at(n, path); return x ? x.textContent.trim() : ''; };
    const list = [...Array.from(doc.getElementsByTagNameNS('*', 'Stmt')), ...Array.from(doc.getElementsByTagNameNS('*', 'Rpt'))];
    if (!list.length) throw new Error('Diese XML-Datei enthält keinen Kontoauszug im CAMT-Format.');
    const by = new Map(); let pending = 0, skipped = 0, foreign = 0;
    const signed = n => { const c = parseAmount(val(n, 'Amt'), '.'); return c == null ? null : val(n, 'CdtDbtInd') === 'DBIT' ? -c : c; };
    for (const st of list) {
      const iban = cleanIban(val(st, 'Acct/Id/IBAN')) || val(st, 'Acct/Id/Othr/Id');
      const s = by.get(iban) || { iban, txs: [], anchor: null }; by.set(iban, s);
      for (const b of kids(st, 'Bal')) if (['CLBD', 'ITBD'].includes(val(b, 'Tp/CdOrPrtry/Cd'))) {
        const date = parseDate(val(b, 'Dt/Dt') || val(b, 'Dt/DtTm')), cents = signed(b);
        if (date && cents != null && (!s.anchor || date >= s.anchor.date)) s.anchor = { date, cents };
      }
      for (const e of kids(st, 'Ntry')) {
        if ((val(e, 'Sts/Cd') || val(e, 'Sts')) === 'PDNG') { pending++; continue; }
        const date = parseDate(val(e, 'BookgDt/Dt') || val(e, 'BookgDt/DtTm') || val(e, 'ValDt/Dt')), total = signed(e);
        if (!date || total == null) { skipped++; continue; }
        const ccy = at(e, 'Amt').getAttribute('Ccy'); if (ccy && ccy !== 'EUR') { foreign++; continue; }
        const tds = kids(e, 'NtryDtls').flatMap(d => kids(d, 'TxDtls'));
        const part = d => {
          const amt = signed(d) ?? (() => { const c = parseAmount(val(d, 'AmtDtls/TxAmt/Amt'), '.'); return c == null ? null : total < 0 ? -c : c; })();
          return amt;
        };
        // Sammelbuchung nur aufteilen, wenn die Teile genau die Summe ergeben
        const parts = tds.map(part), split = tds.length > 1 && parts.every(x => x != null) && parts.reduce((a, b) => a + b, 0) === total;
        (split ? tds : [tds[0]]).forEach((d, i) => {
          const cents = split ? parts[i] : total, side = cents < 0 ? 'Cdtr' : 'Dbtr';
          const name = val(d, `RltdPties/${side}/Nm`) || val(d, `RltdPties/${side}/Pty/Nm`);
          const purpose = kids(at(d, 'RmtInf'), 'Ustrd').map(x => x.textContent).join(' ').trim();
          const type = val(e, 'AddtlNtryInf');
          s.txs.push({ date, cents, payee: name || purpose || type, purpose, type, iban: cleanIban(val(d, `RltdPties/${side}Acct/Id/IBAN`)), creditor: val(d, 'RltdPties/Cdtr/Id/PrvtId/Othr/Id') || val(d, 'RltdPties/Cdtr/Pty/Id/PrvtId/Othr/Id') });
        });
      }
    }
    return finish([...by.values()], 'camt', { skipped, pending, foreign });
  }

  // ---------- MT940 ----------
  function parseMt940(text) {
    const by = new Map(); let s = null, tx = null, skipped = 0;
    const fields = text.replace(/\r/g, '').split(/\n(?=:\d{2}[A-Z]?:|-\n|-$)/);
    const d6 = x => parseDate(`20${x.slice(0, 2)}-${x.slice(2, 4)}-${x.slice(4, 6)}`);
    for (const f of fields) {
      const m = f.trim().match(/^:(\d{2}[A-Z]?):([\s\S]*)$/); if (!m) continue;
      const v = m[2];
      if (m[1] === '25') { const id = v.trim(); s = by.get(id) || { iban: cleanIban(id) || id, txs: [], anchor: null }; by.set(id, s); tx = null; }
      else if (!s) continue;
      else if (m[1] === '61') {
        const p = v.match(/^(\d{6})(\d{4})?(R?[CD])[A-Z]?(\d+,\d*)/); tx = null;
        if (!p) { skipped++; continue; }
        const val = d6(p[1]); let date = val;
        if (p[2]) { // Buchungstag ohne Jahr: das Jahr nehmen, das der Valuta am nächsten liegt
          const y = +val.slice(0, 4), c = [y - 1, y, y + 1].map(j => parseDate(`${j}-${p[2].slice(0, 2)}-${p[2].slice(2)}`)).filter(Boolean);
          date = c.sort((a, b) => Math.abs(toDay(a) - toDay(val)) - Math.abs(toDay(b) - toDay(val)))[0] || val;
        }
        const c = parseAmount(p[4], ','), neg = p[3] === 'D' || p[3] === 'RC';
        tx = { date, cents: neg ? -c : c, payee: '', purpose: '', type: '', iban: '', creditor: '' }; s.txs.push(tx);
      } else if (m[1] === '86' && tx) {
        const raw = v.replace(/\n/g, ''), sub = {}, sep = raw.match(/^\d{3}([^\w\s])/);
        if (sep) for (const x of raw.slice(3).split(sep[1]).filter(Boolean)) { const k = x.slice(0, 2); if (/^\d\d$/.test(k)) sub[k] = x.slice(2); }
        const g = (a, b) => Object.keys(sub).filter(k => +k >= a && +k <= b).sort().map(k => sub[k]).join('');
        tx.type = sub['00'] || ''; tx.payee = (sub['32'] || '') + (sub['33'] || ''); tx.iban = cleanIban(sub['31']);
        tx.purpose = sep ? g(20, 29) + g(60, 63) : raw;
        const c = tx.purpose.match(/CRED\+([A-Z0-9]+)/), z = tx.purpose.match(/SVWZ\+(.*?)(?=(?:EREF|KREF|MREF|CRED|DEBT|ABWA|ABWE|IBAN|BIC)\+|$)/);
        if (c) tx.creditor = c[1]; if (z) tx.purpose = z[1];
        tx.payee = tx.payee || tx.purpose || tx.type; tx = null;
      } else if (m[1] === '62F') {
        const p = v.match(/^([CD])(\d{6})[A-Z]{3}(\d+,\d*)/);
        if (p) { const date = d6(p[2]), c = parseAmount(p[3], ','); if (date && (!s.anchor || date >= s.anchor.date)) s.anchor = { date, cents: p[1] === 'D' ? -c : c }; }
      }
    }
    return finish([...by.values()], 'mt940', { skipped, pending: 0, foreign: 0 });
  }

  function parseFile(buf, name, { Parser, mapping } = {}) {
    const b = new Uint8Array(buf);
    if (b[0] === 0x50 && b[1] === 0x4b) throw new Error('Das ist ein ZIP- oder Excel-Archiv. Bitte entpacken bzw. als CSV speichern und die einzelnen Dateien importieren.');
    if (b[0] === 0x25 && b[1] === 0x50) throw new Error('PDF-Auszüge lassen sich nicht zuverlässig lesen. Bitte bei der Bank CSV, CAMT oder MT940 exportieren.');
    const text = decode(buf);
    if (/[\u0000-\u0008\u000e-\u001f]/.test(text.slice(0, 2000))) throw new Error('Das ist keine Umsatzdatei. Du brauchst den CSV-Export deiner Bank.');
    if (/^\uFEFF?\s*</.test(text)) return parseCamt(text, Parser);
    if (/(^|\n):20:/.test(text) && /\n:61:|\n:62F:/.test(text)) return parseMt940(text);
    return parseCsv(text, mapping);
  }

  // ---------- Kategorien ----------
  const CATS = {
    Einkommen: ['gehalt', 'lohn', 'bezuege', 'rente', 'kindergeld', 'elterngeld', 'bafoeg', 'arbeitslosengeld', 'familienkasse', 'salary'],
    Wohnen: ['miete', 'kaltmiete', 'warmmiete', 'hausgeld', 'nebenkosten', 'vonovia', 'deutsche wohnen', 'baufinanzierung', 'hausverwaltung', 'grundsteuer'],
    'Strom & Heizung': ['strom', 'stadtwerke', 'eon', 'e on', 'vattenfall', 'enbw', 'rwe', 'octopus energy', 'tibber', 'ewe', 'mainova', 'rheinenergie', 'lichtblick', 'naturstrom', 'fernwaerme', 'abschlag gas', 'energie'],
    'Internet & Handy': ['telekom', 'vodafone', 'telefonica', 'o2', '1und1', '1 1 telecom', '1 1 internet', 'congstar', 'drillisch', 'freenet', 'aldi talk', 'rundfunk', 'rundfunkbeitrag', 'ard zdf', 'fraenk', 'winsim', 'm net', 'netcologne'],
    Versicherung: ['versicherung', 'versicherungs', 'allianz', 'huk', 'huk coburg', 'axa', 'ergo', 'debeka', 'devk', 'cosmosdirekt', 'cosmos', 'signal iduna', 'generali', 'hansemerkur', 'getsafe', 'wgv', 'techniker krankenkasse', 'haftpflicht', 'hausrat'],
    'Abos & Streaming': ['netflix', 'spotify', 'disney', 'disney plus', 'dazn', 'youtube', 'google one', 'apple com bill', 'icloud', 'amazon prime', 'prime video', 'audible', 'wow', 'sky', 'rtl', 'adobe', 'microsoft 365', 'openai', 'anthropic', 'patreon', 'playstation network', 'nintendo'],
    Lebensmittel: ['rewe', 'edeka', 'aldi', 'lidl', 'penny', 'netto', 'kaufland', 'norma', 'tegut', 'alnatura', 'denns', 'globus', 'hit markt', 'nahkauf', 'baeckerei', 'metzgerei', 'getraenke', 'flink', 'picnic', 'hellofresh', 'bioladen', 'backhaus', 'baecker', 'metzger', 'kamps', 'supermarkt'],
    'Essen gehen': ['restaurant', 'pizzeria', 'cafe', 'mcdonald', 'mcdonalds', 'burger king', 'kfc', 'subway', 'lieferando', 'takeaway', 'wolt', 'uber eats', 'starbucks', 'imbiss', 'gasthaus', 'vapiano', 'nordsee', 'kantine', 'dominos', 'five guys', 'dean david', 'backwerk', 'eiscafe', 'doener', 'kebap', 'kebab', 'sushi', 'ristorante', 'mensa', 'bistro'],
    Tanken: ['tanken', 'getankt', 'tankstelle', 'benzin', 'diesel', 'aral', 'shell', 'esso', 'jet', 'jet tankstelle', 'totalenergies', 'total', 'agip', 'eni', 'hem', 'avia', 'q1', 'star tankstelle', 'orlen', 'ionity'],
    Mobilität: ['db vertrieb', 'deutsche bahn', 'bahn', 'deutschlandticket', 'bvg', 'mvg', 'hvv', 'vbb', 'rmv', 'vrr', 'kvb', 'uber', 'bolt', 'flixbus', 'sixt', 'share now', 'miles', 'adac', 'parken', 'parkhaus', 'kfz', 'kfz steuer', 'bundeskasse', 'nextbike', 'enbw mobility', 'vvs', 'ssb', 'tier mobility', 'lime', 'voi', 'taxi', 'freenow', 'free now', 'easypark', 'apcoa', 'contipark'],
    Gesundheit: ['apotheke', 'arzt', 'zahnarzt', 'praxis', 'klinik', 'optiker', 'fielmann', 'apollo', 'shop apotheke', 'physiotherapie'],
    'Sport & Freizeit': ['fitness', 'mcfit', 'fitx', 'fit x', 'urban sports', 'clever fit', 'kino', 'cinemaxx', 'cinestar', 'eventim', 'steam', 'verein', 'schwimmbad', 'museum', 'theater'],
    Shopping: ['amazon', 'amzn', 'zalando', 'otto', 'ebay', 'kleinanzeigen', 'ikea', 'mediamarkt', 'saturn', 'media markt', 'h m', 'c a', 'zara', 'decathlon', 'about you', 'obi', 'bauhaus', 'hornbach', 'toom', 'tchibo', 'thalia', 'primark', 'klarna', 'vinted', 'galeria', 'action', 'temu', 'shein', 'kik', 'tk maxx', 'woolworth', 'tedi', 'deichmann', 'new yorker', 'smyths', 'apple store', 'uniqlo', 'asos'],
    Drogerie: ['dm', 'dm drogerie', 'rossmann', 'mueller drogerie', 'douglas', 'friseur'],
    Reisen: ['booking com', 'airbnb', 'lufthansa', 'ryanair', 'easyjet', 'eurowings', 'hotel', 'expedia', 'check24 reise', 'tui', 'condor'],
    'Sparen & Anlage': ['trade republic', 'scalable', 'sparplan', 'etf', 'wertpapier', 'depot', 'bausparen', 'bausparkasse', 'flatex', 'tagesgeld'],
    'Kredit & Raten': ['kredit', 'darlehen', 'ratenzahlung', 'ratenkredit', 'easycredit', 'targobank', 'tilgung', 'santander consumer'],
    Bargeld: ['bargeld', 'bargeldauszahlung', 'geldautomat', 'atm', 'barauszahlung', 'auszahlung ga'],
    'Gebühren & Steuern': ['kontofuehrung', 'kontofuehrungsentgelt', 'entgelt', 'entgeltabschluss', 'finanzamt', 'gebuehr', 'gebuehren', 'zinsen', 'abschluss'],
    Umbuchung: ['umbuchung', 'kreditkartenabrechnung', 'uebertrag eigenes konto'],
    Kapitalerträge: ['dividende', 'zinsgutschrift', 'habenzinsen'],
    Sonstiges: []
  };
  const hits = (hay, words) => { let best = 0; for (const w of words) if (w.length > best && (' ' + hay + ' ').includes(' ' + w + ' ')) best = w.length; return best; };
  // Alle Kategorien in einem Durchgang: Stichwörter nach ihrem ersten Wort sortiert, statt jedes einzeln zu suchen
  const INDEX = new Map(); for (const c in CATS) for (const w of CATS[c]) { const k = w.split(' ')[0]; INDEX.has(k) ? INDEX.get(k).push([w, c]) : INDEX.set(k, [[w, c]]); }
  function hitsAll(hay) { const out = {}, h = ' ' + hay + ' '; for (const k of new Set(hay.split(' '))) for (const [w, c] of INDEX.get(k) || []) if (w.length > (out[c] || 0) && (w === k || h.includes(' ' + w + ' '))) out[c] = w.length; return out; }
  // Eigener Name (vom Menschen bestätigt, nie geraten): alle Namensteile müssen passen, die Reihenfolge ist egal
  const LEAD = /^(?:(?:incoming|outgoing|instant|eingehende|ausgehende) )*(?:transfer|payment|(?:echtzeit)?(?:ueberweisung|überweisung)|zahlung) (?:from|to|von|an) /i, TITLE = new Set(['herr', 'herrn', 'frau', 'dr']);
  const personName = payee => String(payee || '').trim().replace(LEAD, '');
  const party = payee => norm(personName(payee)).split(' ').filter(w => w && !TITLE.has(w)).sort().join(' ');
  const isPerson = payee => { const p = party(payee), n = p.split(' ').length; return n >= 2 && n <= 5 && !/\d|\b(gmbh|ag|kg|ug|se|ev|europe|bank|paypal|revolut|trade republic|republic trade)\b/.test(p); };
  const selfSet = state => new Set((state.self || []).map(party).filter(n => n.includes(' ')));
  // Vorschlag für die Frage "Bist du das?": gleicher Name auf beiden Seiten oder schon von Hand als Umbuchung eingeordnet
  function selfHint(state, cats) {
    const known = selfSet(state), no = new Set((state.notSelf || []).map(party));
    for (const t of state.txs) {
      const p = party(t.payee); if (!isPerson(t.payee) || known.has(p) || no.has(p)) continue;
      if (cats.maybe && cats.maybe.has(t.id) || LEAD.test(t.payee) && cats.get(t.id) === 'Umbuchung') return personName(t.payee);
    }
    return '';
  }
  // ---------- Ähnliches selbst einordnen ----------
  // Zahlungen an Privatpersonen: hier wird nie nach ähnlichem Namen geraten, "Max A" ist nicht "Max B"
  const personal = t => LEAD.test(t.payee) || /ueberweisung|gutschrift|transfer|dauerauftrag/.test(norm(t.type)) && isPerson(t.payee);
  const DULL = new Set('sumup zettle izettle paypal visa mastercard maestro debit kartenzahlung karte card payment zahlung einkauf kauf ihr eine einen europe sarl gmbh shop store online markt haus restaurant cafe hotel city deutschland germany berlin hamburg muenchen koeln frankfurt stuttgart sankt neue alte grosse kleine the and und fuer von bei zum zur der die das den dem mit auf sachen rechnung bestellung danke sagt vielen dank kunde kundennummer nummer datum betrag euro ausgabe einnahme lastschrift'.split(' '));
  const wordsOf = s => norm(s).split(' ').filter(w => w.length >= 4 && !/\d/.test(w) && !DULL.has(w));
  // Kennwort des Händlers: das erste aussagekräftige Wort, bei PayPal das aus dem Verwendungszweck
  const brand = t => (/^paypal/.test(norm(t.payee)) ? wordsOf((norm(t.purpose).match(/ bei (.*)/) || [])[1]) : wordsOf(t.payee))[0] || '';
  const text = t => norm([t.payee, t.purpose, t.note].filter(Boolean).join(' '));

  // Themen, die eine eigene Kategorie verdienen, sobald sie öfter vorkommen
  const CARDS = ['cardmarket', 'sammelkarten', 'sammelkarte', 'trading cards', 'tcg', 'booster', 'yugioh', 'yu gi oh', 'magic the gathering', 'panini', 'psa grading'];
  const THEMES = [['Pokémon-Karten', ['pokemon', 'pokemonkarten', 'pokemon center', ...CARDS], ['pokemon', 'pokemonkarten']], ['Sammelkarten', CARDS],
    ['Gaming', ['steam', 'steampowered', 'steamgames', 'playstation', 'playstation network', 'xbox', 'nintendo', 'epic games', 'riot games', 'blizzard', 'gamestop', 'roblox', 'twitch', 'instant gaming', 'videospiel', 'videospiele']],
    ['Haustier', ['fressnapf', 'zooplus', 'tierarzt', 'tierklinik', 'tierfutter', 'hundefutter', 'katzenfutter', 'futterhaus', 'zoo royal']], ['Bücher', ['thalia', 'hugendubel', 'buchhandlung', 'osiander', 'buecher', 'kindle', 'weltbild']],
    ['Kinder', ['kita', 'kindergarten', 'spielwaren', 'babymarkt', 'babyone', 'windeln', 'smyths']], ['Geschenke', ['geschenk', 'geschenke', 'blumen', 'florist', 'fleurop']], ['Garten', ['dehner', 'gartencenter', 'pflanzen koelle', 'gaertnerei']],
    ['Spenden', ['spende', 'spenden', 'betterplace', 'unicef', 'rotes kreuz', 'gofundme']], ['Lotto & Wetten', ['lotto', 'lottoland', 'tipp24', 'tipico', 'bwin', 'toto lotto']], ['Rauchen', ['tabak', 'tabakwaren', 'zigaretten', 'vape', 'shisha']],
    ['Fahrrad', ['fahrrad', 'fahrradladen', 'bike24', 'rose bikes', 'canyon', 'fahrrad xxl']], ['Werkstatt', ['werkstatt', 'atu', 'autohaus', 'reifen', 'tuev', 'dekra', 'autoteile', 'waschanlage']], ['Musik', ['thomann', 'konzert', 'musikschule', 'schallplatten']]];
  // Aus diesen Sammelkategorien darf ein Thema herausgelöst werden
  const BROAD = new Set(['Sonstiges', 'Shopping', 'Sport & Freizeit', 'Abos & Streaming', 'Mobilität']), MANY = 3, OFTEN = 5;
  const themeFor = (tx, themes) => { if (tx.cents >= 0 || !themes || !themes.length) return null; const h = text(tx); let best = null, n = 0; for (const c of themes) { const k = hits(h, c.words); if (k > n) { best = c; n = k; } } return best; };
  // Sucht Themen, die oft genug vorkommen. ready: genug Buchungen ohne eigene Wahl des Menschen, darf von selbst entstehen. Sonst nur ein Vorschlag.
  function newThemes(state, cats) {
    const no = new Set((state.noCats || []).map(norm)), have = new Set([...Object.keys(CATS), ...(state.customCats || []).map(c => c.name)].map(norm)), out = [], taken = new Set();
    const open = state.txs.filter(t => t.cents < 0 && BROAD.has(cats.get(t.id))), newest = state.txs.reduce((a, t) => t.date > a ? t.date : a, ''), recent = t => toDay(newest) - toDay(t.date) <= 180, // oft heißt: im letzten halben Jahr
      chosen = t => !!t.cat || state.rules.some(r => r.match === groupKey(t).slice(1) && (!r.sign || r.sign < 0));
    const add = (name, words, txs, min, free) => {
      if (no.has(norm(name)) || have.has(norm(name)) || txs.filter(recent).length < min || new Set(txs.map(t => t.date)).size < 2) return;
      const count = {}; for (const t of txs) { taken.add(t.id); const c = cats.get(t.id); count[c] = (count[c] || 0) + 1; }
      out.push({ name, words, free: !!free, ids: txs.map(t => t.id), cents: txs.reduce((a, t) => a - t.cents, 0), from: Object.keys(count).sort((a, b) => count[b] - count[a])[0], ready: txs.filter(t => !chosen(t)).length >= min });
    };
    for (const [name, words, must] of THEMES) { const l = open.filter(t => !taken.has(t.id) && hits(text(t), words)); if (!must || l.some(t => hits(text(t), must))) add(name, words, l, MANY); }
    // Alles andere, was oft vorkommt und bisher nirgends hingehört: Händler oder diktierter Gegenstand
    const by = new Map(), label = new Map();
    for (const t of open) if (cats.get(t.id) === 'Sonstiges' && !taken.has(t.id) && !personal(t) && !chosen(t)) for (const w of new Set([brand(t), ...(t.fmt === 'hand' ? wordsOf(t.purpose) : [])].filter(Boolean))) {
      by.has(w) ? by.get(w).push(t) : by.set(w, [t]); if (!label.has(w)) label.set(w, [t.purpose, t.payee].join(' ').split(/[^\p{L}\p{N}]+/u).find(x => norm(x) === w) || w);
    }
    for (const [w, l] of [...by].sort((a, b) => b[1].length - a[1].length)) { const raw = label.get(w), name = raw[0].toUpperCase() + (raw === raw.toUpperCase() ? raw.slice(1).toLowerCase() : raw.slice(1)); add(name, [w], l.filter(t => !taken.has(t.id)), OFTEN, true); }
    return out;
  }
  // confirmed: vom Menschen bestätigt, gilt dann auch für Buchungen, die er vorher in eine Sammelkategorie gelegt hat
  function addTheme(state, th, confirmed) {
    state.customCats.push({ name: th.name, words: th.words, free: th.free, auto: true, isNew: !confirmed, ...(confirmed ? { strong: true } : {}) });
    if (confirmed) for (const t of state.txs) if (th.ids.includes(t.id)) delete t.cat;
    const pot = (state.pots || []).find(p => p.cats.includes(th.from)); if (pot) pot.cats.push(th.name); // bleibt im selben Topf wie vorher
  }
  function renameCat(state, from, to) {
    const c = state.customCats.find(x => x.name === from); if (!c) return; c.name = to; if (c.auto) state.noCats.push(from);
    for (const x of [...state.txs, ...state.rules]) if (x.cat === from) x.cat = to;
    for (const x of [...state.txs.flatMap(t => t.split || []), ...state.planned || []]) if (x.cat === from) x.cat = to;
    for (const p of state.pots || []) p.cats = p.cats.map(x => x === from ? to : x);
    if (from in state.budgets) { state.budgets[to] = state.budgets[from]; delete state.budgets[from]; }
  }
  function removeCat(state, name) { // Buchungen werden neu eingeordnet, die Kategorie entsteht nicht noch einmal von selbst
    state.customCats = state.customCats.filter(c => c.name !== name); state.noCats.push(name); state.rules = state.rules.filter(r => r.cat !== name);
    for (const t of state.txs) { if (t.cat === name) delete t.cat; if (t.split) { t.split = t.split.filter(x => x.cat !== name); if (!t.split.length) delete t.split; } }
    for (const p of state.planned || []) if (p.cat === name) p.cat = p.cents > 0 ? 'Einkommen' : 'Sonstiges';
    for (const p of state.pots || []) p.cats = p.cats.filter(x => x !== name); delete state.budgets[name];
  }
  // Was der Mensch schon zugeordnet hat, gilt auch für Händler mit gleichem Kennwort, solange es eindeutig ist
  function learnt(state) {
    const by = new Map(), rule = new Map(state.rules.map(r => [r.match + '|' + (r.sign || -1), r.cat]));
    for (const t of state.txs) if (t.cents < 0 && !personal(t)) { const c = t.cat || rule.get(groupKey(t).slice(1) + '|-1'), b = c && c !== 'Umbuchung' && c !== 'Sonstiges' && brand(t); if (b) by.has(b) ? by.get(b).add(c) : by.set(b, new Set([c])); }
    return by;
  }
  const context = state => ({ rules: state.rules, self: selfSet(state), own: new Set(state.accounts.map(a => a.iban).filter(Boolean)), themes: (state.customCats || []).filter(c => c.words && c.words.length), learnt: learnt(state) });
  // Bei Abzügen gilt "Einkommen" nie, bei Gutschriften sonst nur bei eindeutigem Treffer.
  function autoCategory(tx, ctx) {
    const p = norm(tx.payee), all = p + ' | ' + norm(tx.purpose) + ' | ' + norm(tx.type);
    const key = groupKey(tx).slice(1);
    const theme = themeFor(tx, ctx.themes);
    for (const r of ctx.rules) if (r.match === key && (!r.sign || r.sign === Math.sign(tx.cents))) return theme && theme.strong && BROAD.has(r.cat) ? theme.name : r.cat;
    if (tx.iban && ctx.own.has(tx.iban)) return 'Umbuchung';
    if (ctx.self && ctx.self.has(party(tx.payee))) return 'Umbuchung';
    if (tx.hint) return tx.hint;
    // Gehalt erkennt man am Zweck, auch wenn der Arbeitgeber ein Restaurant oder Stadtwerk ist
    if (tx.cents > 0 && /\b(lohn|gehalt|arbeitsentgelt|bezuege|salary)\b|(^|\| )entgelt\b(?!.*abschluss)/.test(norm(tx.purpose) + ' | ' + norm(tx.type))) return 'Einkommen';
    if (theme && !(theme.free && personal(tx))) return theme.name;
    let best = null, score = 0; const inName = hitsAll(p), inAll = hitsAll(all);
    for (const c in CATS) {
      if ((c === 'Einkommen' || c === 'Kapitalerträge') && tx.cents < 0) continue;
      const s = Math.max((inName[c] || 0) * 3, inAll[c] || 0); // Name des Empfängers zählt mehr als der Verwendungszweck
      if (s > score) { best = c; score = s; }
    }
    best = best || mccCat(tx.mcc);
    if (best === 'Umbuchung' && /\bkreditkartenabrechnung\b/.test(all) && ctx.unsure) ctx.unsure.add(tx.id); // ohne die Umsätze der Karte wären das echte Ausgaben
    if (best) return best;
    if (ctx.learnt && !personal(tx)) { const l = ctx.learnt.get(brand(tx)); if (l && l.size === 1) return [...l][0]; } // Ausgabe wie gelernt, Gutschrift vom selben Händler als Erstattung
    if (ctx.unsure) ctx.unsure.add(tx.id);
    return tx.cents > 0 ? 'Einkommen' : 'Sonstiges';
  }
  function categorize(state) {
    const ctx = { ...context(state), unsure: new Set() };
    const out = new Map(); for (const t of state.txs) out.set(t.id, t.cat || autoCategory(t, ctx));
    const fixed = new Set(state.txs.filter(t => t.cat).map(t => t.id));
    out.toSaving = new Map(); // Abgänge vom Alltagskonto auf ein eigenes Sparkonto
    const kind = new Map(state.accounts.map(a => [a.id, a.kind])), accOf = new Map(state.txs.map(t => [t.id, t.acc]));
    const pairs = transferPairs(state); out.maybe = pairs.maybe;
    for (const [id, other] of pairs) if (!fixed.has(id)) {
      if (kind.get(accOf.get(id)) !== 'spar' && kind.get(accOf.get(other)) === 'spar') out.toSaving.set(id, accOf.get(other));
      out.set(id, 'Umbuchung'); ctx.unsure.delete(id); }
    out.unsure = ctx.unsure; // nur geraten: soll der Mensch zuordnen
    return out;
  }
  // Geld zwischen eigenen Konten: gleicher Betrag mit umgekehrtem Vorzeichen, wenige Tage Abstand, und ein Beleg dafür:
  // eine Seite nennt den Anbieter der anderen, trägt den bestätigten eigenen Namen oder die eigene IBAN. Nur gleiche Namen reichen für einen Vorschlag (maybe).
  // So zählt ein PayPal-Kauf nur einmal, obwohl er bei PayPal und als Lastschrift bei der Bank steht.
  const PROVIDER = { paypal: /\bpaypal\b/, revolut: /\brevolut\b/, traderepublic: /\btrade republic\b/ };
  function transferPairs(state) {
    const src = new Map(state.accounts.map(a => [a.id, a.source || ''])), byAmount = new Map(), out = new Map();
    for (const t of state.txs) { const k = Math.abs(t.cents); byAmount.has(k) ? byAmount.get(k).push(t) : byAmount.set(k, [t]); }
    const self = selfSet(state), own = new Set(state.accounts.map(a => a.iban).filter(Boolean)), card = t => /\bcard\b|karte/i.test(String(t.type || '').replace(/_/g, ' ')) || !!t.mcc;
    const sure = t => self.has(party(t.payee)) || !!t.iban && own.has(t.iban), neutral = t => sure(t) || t.hint === 'Umbuchung';
    const names = (t, other) => { const p = PROVIDER[src.get(other.acc)]; return !!p && (p.test(norm(t.payee)) || neutral(other) && p.test(norm(t.purpose))); }; // "Sent from Revolut" im Zweck allein beweist nichts
    const same = (a, b) => !!party(a.payee) && party(a.payee) === party(b.payee);
    const proof = (a, b) => names(a, b) || names(b, a) || sure(a) && (neutral(b) || same(a, b)) || sure(b) && (neutral(a) || same(a, b)) || !!src.get(a.acc) && src.get(a.acc) === src.get(b.acc) && same(a, b) && (a.hint === 'Umbuchung' || b.hint === 'Umbuchung');
    out.maybe = new Map();
    for (const list of byAmount.values()) {
      const pairs = [];
      for (const a of list) if (a.cents < 0) for (const b of list) if (b.cents > 0 && a.acc !== b.acc) {
        const gap = toDay(a.date) - toDay(b.date), pp = src.get(b.acc) === 'paypal'; // PayPal bucht sofort gut, die Bank zieht Tage später ab
        if (!(gap >= -5 && gap <= (pp ? 12 : 3)) ) continue;
        if (card(a) && !names(a, b)) continue;
        if (!proof(a, b)) { if (same(a, b) && !card(b)) { out.maybe.set(a.id, b.id); out.maybe.set(b.id, a.id); } continue; }
        if (pp && b.hint !== 'Umbuchung') continue;
        pairs.push([Math.abs(gap), a.id, b.id]);
      }
      for (const [, a, b] of pairs.sort((x, y) => x[0] - y[0])) if (!out.has(a) && !out.has(b)) { out.set(a, b); out.set(b, a); }
    }
    return out;
  }

  // ---------- Import ohne Doppelte ----------
  const extras = t => ({ ...(t.split ? { split: t.split } : {}), ...(t.tag ? { tag: t.tag } : {}) }); // eigene Angaben, die an der echten Buchung weiterleben
  const fullKey = t => [t.date, t.cents, norm(t.payee), norm(t.purpose)].join('|');
  const coarse = t => t.date + '|' + t.cents;
  const words = t => new Set(norm(t.payee + ' ' + (t.purpose || '')).split(' ').filter(w => w.length > 2)), shares = (a, b) => { const w = words(b); return [...words(a)].some(x => w.has(x)); };
  const deletedKey = t => t.ref ? t.ref + '|' + t.cents : fullKey(t);
  // gone: von Hand gelöschte Buchungen, die ein überlappender Export nicht zurückbringen soll.
  // ask: Paare, die vermutlich dieselbe Zahlung sind (Diktat in anderem Konto, geänderter Text). Entscheiden muss der Mensch.
  function mergeTxs(existing, incoming, accId, fmt, newId, gone = []) {
    const dead = new Map(); for (const g of gone) if (g.acc === accId) dead.set(g.k, (dead.get(g.k) || 0) + 1); let deleted = 0;
    const refs = new Set(existing.filter(t => t.acc === accId && t.ref).map(t => t.ref + '|' + t.cents));
    const mine = existing.filter(t => t.acc === accId), same = new Map(), other = new Map(), inc = (m, k) => m.set(k, (m.get(k) || 0) + 1);
    for (const t of mine) if (!t.ref || !incoming.some(x => x.ref)) if (t.fmt === 'hand') continue; else t.fmt === fmt ? inc(same, fullKey(t)) : inc(other, coarse(t));
    const added = [], replaced = []; let dup = 0;
    const hand = mine.filter(t => t.fmt === 'hand'); // selbst eingetragen oder diktiert: die echte Buchung ersetzt den Eintrag und übernimmt dessen Angaben
    const near = (t, h) => h.cents === t.cents && toDay(t.date) - toDay(h.date) >= -1 && toDay(t.date) - toDay(h.date) <= 5;
    for (const t of incoming) {
      if (dead.get(deletedKey(t)) > 0) { dead.set(deletedKey(t), dead.get(deletedKey(t)) - 1); deleted++; continue; }
      if (t.ref) { const k = t.ref + '|' + t.cents; if (refs.has(k)) { dup++; continue; } refs.add(k); }
      const f = fullKey(t), c = coarse(t);
      if (same.get(f) > 0) { same.set(f, same.get(f) - 1); dup++; continue; }
      if (other.get(c) > 0) { other.set(c, other.get(c) - 1); dup++; continue; } // gleiche Buchung aus anderem Dateiformat
      const twin = hand.filter(h => near(t, h) && !replaced.includes(h.id) && (shares(t, h) || !incoming.some(x => x !== t && near(x, h) && shares(x, h))))
        .sort((x, y) => shares(t, y) - shares(t, x) || Math.abs(toDay(t.date) - toDay(x.date)) - Math.abs(toDay(t.date) - toDay(y.date)))[0];
      const keep = twin ? { id: twin.id, ...(twin.cat ? { cat: twin.cat } : {}), ...extras(twin), note: [twin.payee, twin.purpose, twin.note].filter(Boolean).join(' · ') } : { id: newId() };
      if (twin) replaced.push(twin.id);
      added.push({ ...t, ...keep, acc: accId, fmt });
    }
    const ask = [], used = new Set(), left = mine.filter(t => t.fmt === fmt && !t.ref && same.get(fullKey(t)) > 0), others = existing.filter(t => t.acc !== accId && t.fmt === 'hand');
    for (const t of added) if (!replaced.includes(t.id)) {
      const o = (!t.ref && left.find(x => !used.has(x.id) && coarse(x) === coarse(t))) || others.find(x => !used.has(x.id) && near(t, x) && shares(t, x));
      if (o) { used.add(o.id); ask.push({ old: o.id, id: t.id, hand: o.fmt === 'hand' }); }
    }
    return { added, dup, replaced, deleted, ask };
  }
  // Beide sind dieselbe Zahlung: die Bankbuchung bleibt und übernimmt Kennung, Kategorie und Notiz der alten
  function joinTxs(txs, oldId, id) {
    const o = txs.find(t => t.id === oldId), t = txs.find(x => x.id === id); if (!o || !t) return txs;
    const note = (o.fmt === 'hand' ? [o.payee, o.purpose, o.note] : [o.note]).filter(Boolean).join(' · ');
    return txs.filter(x => x !== o).map(x => x === t ? { ...t, id: o.id, ...(o.cat ? { cat: o.cat } : {}), ...extras(o), ...(note ? { note } : {}) } : x);
  }

  // ---------- Diktierte Einträge ----------
  const NUM = (() => { // deutsche Zahlwörter bis 9999
    const u = { ein: 1, eins: 1, eine: 1, einen: 1, zwei: 2, zwo: 2, drei: 3, vier: 4, fuenf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwoelf: 12, dreizehn: 13, vierzehn: 14, fuenfzehn: 15, sechzehn: 16, siebzehn: 17, achtzehn: 18, neunzehn: 19 };
    const z = { zwanzig: 20, dreissig: 30, vierzig: 40, fuenfzig: 50, sechzig: 60, siebzig: 70, achtzig: 80, neunzig: 90 };
    const small = w => { if (!w) return 0; if (u[w]) return u[w]; if (z[w]) return z[w]; const m = w.match(/^(.+?)und(.+)$/); return m && u[m[1]] < 10 && z[m[2]] ? u[m[1]] + z[m[2]] : NaN; };
    return w => {
      w = norm(w).replace(/ /g, ''); if (!w) return NaN; let n = 0, m;
      if ((m = w.match(/^(.*?)tausend(.*)$/))) { n += (m[1] ? small(m[1]) : 1) * 1000; w = m[2]; }
      if ((m = w.match(/^(.*?)hundert(?:und)?(.*)$/))) { n += (m[1] ? small(m[1]) : 1) * 100; w = m[2]; }
      return n + small(w);
    };
  })();
  const MONTHS = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];
  function parseSpoken(input, today, accounts = []) {
    let s = ' ' + String(input).replace(/\s+/g, ' ').trim().replace(/[.!?]+$/, '') + ' ', cents = null; s = s.replace(/(\d)\s+komma\s+(\d{1,2})(?!\d)/gi, '$1,$2');
    const D = '\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?', W = '[a-zäöüß]+', cut = m => { s = s.slice(0, m.index) + ' , ' + s.slice(m.index + m[0].length); };
    const val = x => /\d/.test(x) ? parseAmount(x) : Number.isNaN(NUM(x)) ? null : NUM(x) * 100;
    const kind = /\b(einnahmen?|zurückbekommen|zurückerhalten|rückerstattung|hat mir\b.*(?:überwiesen|gegeben|geschickt|gezahlt)|eingenommen|bekommen|erhalten|verdient|gehalt|gutschrift|erstattet|erstattung)\b/i.test(s) ? 1 : -1;
    // Datum zuerst, damit "am 3.12." nicht als Betrag gilt
    let date = today, m;
    if ((m = s.match(/\b(?:am |vom )?(\d{1,2})\.\s?(\d{1,2})\.(\d{4}|\d{2})?(?=\s)/i))) {
      const y = +today.slice(0, 4), d = parseDate(`${m[1]}.${m[2]}.${m[3] || y}`);
      if (d) { date = !m[3] && d > today ? parseDate(`${m[1]}.${m[2]}.${y - 1}`) || d : d; cut(m); }
    } else if ((m = s.match(new RegExp('\\b(?:am |vom )?(\\d{1,2})\\.?\\s?(' + MONTHS.join('|') + ')(?:\\s(\\d{4}))?(?=[\\s,])', 'i')))) {
      const mo = MONTHS.indexOf(m[2].toLowerCase()) + 1, y = +today.slice(0, 4), d = parseDate(`${m[1]}.${mo}.${m[3] || y}`);
      if (d) { date = !m[3] && d > today ? parseDate(`${m[1]}.${mo}.${y - 1}`) || d : d; cut(m); }
    } else if ((m = s.match(/\bvor (\d{1,2}|[a-zäöüß]+) tag(?:en)?\b/i)) && (/^\d|^eine[mn]$/i.test(m[1]) || NUM(m[1]) > 0)) { date = addDays(today, -(/^\d/.test(m[1]) ? +m[1] : /^eine[mn]$/i.test(m[1]) ? 1 : NUM(m[1]))); cut(m);
    } else if ((m = s.match(/\b(vorgestern|gestern|heute)\b/i))) { date = addDays(today, { vorgestern: -2, gestern: -1, heute: 0 }[m[1].toLowerCase()]); cut(m); }
    else if ((m = s.match(/\b(?:am |letzten )?(sonntag|montag|dienstag|mittwoch|donnerstag|freitag|samstag)\b/i))) {
      const w = ['sonntag', 'montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag'].indexOf(m[1].toLowerCase()), now = (toDay(today) + 4) % 7; date = addDays(today, -(((now - w) + 7) % 7 || 7)); cut(m);
    }
    for (const re of [`(${D}|${W})\\s*(?:€|euro)\\s*(?:und\\s+)?(\\d{1,2}|${W})?(?:\\s*cent)?(?=\\s)`, `(${D})\\s*cent\\b`, `betrag\\s+(?:von\\s+)?(${D}|${W})`, `(?:€)\\s*(${D})`, `(\\d+,\\d{2})(?!\\d)`, `(${D})`]) {
      m = s.match(new RegExp('(?:\\b(?:für|fuer|betrag|von|über)\\s+)?' + re, 'i')); if (!m) continue;
      let c = val(m[1]); if (c == null) continue;
      if (/cent/.test(re) && !/euro/.test(re)) c = Math.round(c / 100);
      else if (/euro/.test(re) && m[2]) { const x = val(m[2]); const said = /cent\s*$/i.test(m[0]), rest = s.slice(m.index + m[0].length); // "40 Euro zwei Lampen" sind keine 40,02
        if (x != null && x < 10000 && c % 100 === 0 && (said || x >= 1000 && /^\s*(?:$|[,;]|(?:gekauft|eingekauft|bezahlt|gezahlt|ausgegeben|bekommen|erhalten|sachen|etwas|was|bei|beim|im|in|für|mit|per|von|vom|am|an|und|gestern|heute)\b)/i.test(rest))) c += x / 100; else m[0] = m[0].slice(0, m[0].toLowerCase().lastIndexOf(m[2].toLowerCase())); }
      cents = c; cut(m); break;
    }
    if (cents == null) for (const w of s.matchAll(/[a-zäöüß]+/gi)) if (NUM(w[0]) >= 10) { const c = s.slice(w.index + w[0].length).match(/^ ([a-zäöüß]+)/i), x = c ? NUM(c[1]) : 0; cents = NUM(w[0]) * 100 + (x >= 10 && x < 100 ? x : 0); if (x >= 10 && x < 100) w[0] += c[0]; cut(w); break; } // "Rewe zwanzig", "zwölf fünfzig"
    let acc = null;
    for (const a of [...accounts].sort((x, y) => y.name.length - x.name.length)) {
      const words = [a.name, ({ paypal: 'PayPal', revolut: 'Revolut', traderepublic: 'Trade Republic' })[a.source], /bw.?bank/i.test(a.name) ? 'BW Bank' : ''].filter(Boolean).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ -]/g, '[ -]?'));
      m = s.match(new RegExp('(?:\\b(?:mit|per|über|von|vom|aufs?|konto)\\s+)(?:meinem |meiner |dem |der |konto )?(?:' + words.join('|') + ')(?=[\\s,])', 'i')); if (m) { acc = a.id; cut(m); break; }
    }
    if (!acc && (m = s.match(/\b(?:in )?bar(?:geld)?(?: bezahlt)?\b/i))) { const a = accounts.find(x => x.source === 'bar'); if (a) { acc = a.id; cut(m); } }
    const tidy = x => (x || '').replace(/\b(ich|ausgaben|einnahmen|zurückbekommen|zurückerhalten|hat|überwiesen|gegeben|geschickt|habe|hab|hatte|gerade|grade|eben|gekauft|eingekauft|bezahlt|gezahlt|ausgegeben|ausgabe|einnahme|bekommen|erhalten|eingenommen|betrag|sachen|etwas|was|war|waren|für|fuer|und|euro|cent|mir|einen?|noch|an)\b/gi, ' ').replace(/[,;:]/g, ' ').replace(/\s+/g, ' ').trim();
    let payee = '', purpose = '';
    if ((m = s.match(/\b(?:bei der|bei dem|bei|beim|im|vom|von|in der)\s+(.+?)(?=\s+(?:für|fuer|habe|hab|gekauft|eingekauft|bezahlt|gezahlt|ausgegeben|bekommen|erhalten|betrag)\b|[,;]|\s*$)/i))) { payee = tidy(m[1]); cut(m); purpose = tidy(s); }
    else payee = tidy(s);
    if (payee) payee = payee[0].toUpperCase() + payee.slice(1);
    return { cents: cents ? kind * cents : null, date, payee, purpose, acc };
  }

  // ---------- Kontostand ----------
  function balanceAt(state, acc, date) {
    if (!acc.anchor) return null;
    let b = acc.anchor.cents;
    for (const t of state.txs) if (t.acc === acc.id) {
      // Ein nach dem Stichtag erfasster eigener Eintrag war im Kontostand noch nicht enthalten
      const after = t.date > acc.anchor.date || t.fmt === 'hand' && (t.at || 0) > (acc.anchor.at || Infinity);
      if (after && t.date <= date) b += t.cents;
      else if (!after && t.date > date) b -= t.cents;
    }
    return b;
  }

  // ---------- Verträge ----------
  const INTERVALS = [[1, 26, 35, 'monatlich'], [2, 55, 66, 'alle 2 Monate'], [3, 83, 98, 'vierteljährlich'], [6, 173, 192, 'halbjährlich'], [12, 350, 380, 'jährlich']];
  const intervalName = n => (INTERVALS.find(i => i[0] === n) || [])[3] || '';
  const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const CASUAL = new Set(['Lebensmittel', 'Essen gehen', 'Bargeld', 'Shopping', 'Drogerie', 'Mobilität', 'Tanken', 'Reisen', 'Sonstiges', 'Gesundheit']);
  const groupKey = t => {
    const p = norm(t.payee).replace(/\b\w*\d\w*\b/g, ' ').replace(/\s+/g, ' ').trim() || norm(t.payee);
    return (t.cents < 0 ? '-' : '+') + (/^paypal/.test(p) ? p + '|' + norm(t.purpose).replace(/\d+/g, '').trim() : p);
  };
  function rhythm(txs) { // passt der Abstand zu einem festen Turnus?
    if (txs.length < 2) return null;
    const gaps = txs.slice(1).map((t, i) => toDay(t.date) - toDay(txs[i].date)), med = median(gaps);
    const iv = INTERVALS.find(i => med >= i[1] && med <= i[2]); if (!iv) return null;
    const ok = gaps.filter(g => g >= iv[1] - 3 && g <= iv[2] + 3).length;
    return ok / gaps.length >= 0.75 ? iv[0] : null;
  }
  function clusters(txs, tol) {
    const out = [], s = [...txs].sort((a, b) => Math.abs(a.cents) - Math.abs(b.cents));
    for (const t of s) { const c = out[out.length - 1], l = c && c[c.length - 1]; if (l && Math.abs(t.cents) <= Math.abs(l.cents) * (1 + tol)) c.push(t); else out.push([t]); }
    return out.map(c => c.sort((a, b) => a.date < b.date ? -1 : 1));
  }
  function detectContracts(state, cats, asOf) {
    const groups = new Map(), out = [], used = new Set(), seen = new Map();
    // Ob ein Vertrag noch läuft, zeigt nur das eigene Konto: ein Diktat oder ein neuerer Export eines anderen Kontos sagt darüber nichts
    for (const t of state.txs) if (t.fmt !== 'hand' && t.date <= asOf && t.date > (seen.get(t.acc) || '')) seen.set(t.acc, t.date);
    const upTo = id => { const a = state.accounts.find(x => x.id === id), d = seen.get(id) || asOf; return a && a.anchor && !a.anchor.manual && a.anchor.date > d && a.anchor.date <= asOf ? a.anchor.date : d; };
    const build = (txs, months, manual) => {
      const last = txs[txs.length - 1], prev = txs[txs.length - 2], dom = Math.round(median(txs.slice(-6).map(t => +t.date.slice(8))));
      const aim = toDay(last.date) + months * 30.44, next = [-1, 0, 1].map(i => addMonths(last.date, months + i, dom)).sort((x, y) => Math.abs(toDay(x) - aim) - Math.abs(toDay(y) - aim))[0]; // der übliche Tag, der dem Turnus am nächsten liegt
      const active = toDay(next) + Math.max(10, months * 3) >= toDay(upTo(last.acc));
      txs.forEach(t => used.add(t.id));
      out.push({ key: txs[0].id, ids: txs.map(t => t.id), payee: last.payee, cat: cats.get(last.id), months, cents: last.cents, first: txs[0].date, last: last.date, next, active, manual: !!manual, transfer: cats.get(last.id) === 'Umbuchung', change: prev && prev.cents !== last.cents ? last.cents - prev.cents : 0, perMonth: Math.round(last.cents / months), acc: last.acc });
    };
    const sorted = [...state.txs].filter(t => t.cents && (cats.get(t.id) !== 'Umbuchung' || t.cents < 0 && cats.toSaving && cats.toSaving.has(t.id))).sort((a, b) => a.date < b.date ? -1 : 1);
    for (const m of state.contracts) if (m.manual) {
      const t = sorted.find(x => x.id === m.tx); if (!t || used.has(t.id)) continue;
      build(sorted.filter(x => !used.has(x.id) && groupKey(x) === groupKey(t) && Math.abs(x.cents - t.cents) <= Math.abs(t.cents) * 0.35), m.manual, true);
    }
    for (const t of sorted) if (!used.has(t.id)) { const k = groupKey(t); groups.has(k) ? groups.get(k).push(t) : groups.set(k, [t]); }
    const accept = txs => {
      const months = rhythm(txs); if (!months) return false;
      const a = txs.map(t => Math.abs(t.cents)), spread = Math.max(...a) / Math.min(...a), last = txs[txs.length - 1];
      const casual = CASUAL.has(cats.get(last.id)), debit = /lastschrift|dauerauftrag|direct debit|abbuchung/i.test(last.type + ' ' + last.purpose) || !!last.creditor;
      if (casual && spread > 1.02) return false;
      if (last.cents > 0 && spread > 2.5) return false;
      if (last.cents < 0 && spread > 2) return false;
      const need = months >= 6 ? 2 : 3;
      if (txs.length < need) return false;
      if (txs.length === 2 && (casual && !debit || spread > 1.3)) return false;
      build(txs, months); return true;
    };
    for (const g of groups.values()) {
      if (accept(g)) continue;
      for (const c of clusters(g, 0.12)) if (!accept(c)) for (const d of clusters(c, 0.001)) if (d.length < c.length) accept(d);
    }
    for (const c of out) { // eigene Angaben hängen an einer Buchung des Vertrags und überstehen so neue Importe
      const meta = state.contracts.find(m => c.ids.includes(m.tx)); if (meta) Object.assign(c, { meta, hidden: !!meta.hidden, name: meta.name || '', deadline: meta.deadline || '', note: meta.note || '', until: meta.until || '' });
      c.title = c.name || c.payee;
    }
    return out.sort((a, b) => a.perMonth - b.perMonth);
  }
  const ended = c => !!c.until && c.next > c.until; // gekündigt oder letzte Rate gezahlt
  function upcoming(contracts, from, to) {
    const out = [];
    for (const c of contracts) if (c.active && !c.hidden) {
      let d = c.next, i = 0; const dom = +c.next.slice(8); if (ended(c)) continue;
      if (d <= from) { out.push({ date: addDays(from, 1), cents: c.cents, c, late: true }); d = addMonths(c.next, c.months, dom); i = 1; }
      if (!c.months) { if (d > from) out.push({ date: d, cents: c.cents, c }); continue; } // einmalig
      while (d <= to && (!c.until || d <= c.until) && i++ < 60) { if (d > from) out.push({ date: d, cents: c.cents, c }); d = addMonths(d, c.months, dom); }
    }
    return out.filter(x => x.date <= to).sort((a, b) => a.date < b.date ? -1 : 1);
  }
  // Geplante Zahlungen verhalten sich wie Verträge ohne Buchungen. months 0 heißt einmalig.
  // Ein Termin gilt als erledigt, wenn eine passende Buchung da ist, der Mensch ihn abhakt oder er mehr als 10 Tage zurückliegt.
  function plannedItems(state, detected, asOf) {
    const used = new Set(), inContract = new Set(detected.flatMap(c => c.ids));
    return [...state.planned || []].sort((a, b) => a.date < b.date ? -1 : 1).map(p => {
      const me = { payee: p.name }, near = (t, share) => Math.sign(t.cents) === Math.sign(p.cents) && Math.abs(t.cents - p.cents) <= Math.abs(p.cents) * share;
      const paid = d => { const t = state.txs.find(t => !used.has(t.id) && t.date >= addDays(d, -5) && t.date <= addDays(d, 10) && t.date >= (p.created || '') && (t.cents === p.cents && !inContract.has(t.id) || near(t, .3) && shares(t, me))); if (t) used.add(t.id); return !!t; };
      const settled = d => d < addDays(asOf, -10) || (p.done || []).includes(d) || paid(d), dom = +p.date.slice(8);
      let d = p.date, i = 0, over = false;
      while (!over && settled(d)) { if (!p.months || ++i > 1200) over = true; else { d = addMonths(p.date, i * p.months, dom); if (p.until && d > p.until) over = true; } }
      const twin = p.months && detected.find(c => c.active && !c.hidden && c.months === p.months && near(c, .1) && shares(c, me)); // die App erkennt die Zahlung inzwischen selbst
      let left = null; if (p.until && !over) { left = 0; for (let k = i, x = d; x <= p.until && left < 1200; x = addMonths(p.date, ++k * p.months, dom)) left++; }
      return { key: 'plan:' + p.id, planned: p, ids: [], payee: p.name, title: p.name, cat: p.cat, months: p.months, cents: p.cents, first: '9999-12-31', last: '', next: d, until: p.until || '', left, over, twin: twin ? twin.title : '', active: !over && !twin, transfer: false, change: 0, perMonth: p.months ? Math.round(p.cents / p.months) : 0, acc: p.acc };
    });
  }
  // Frei verfügbar = Kontostand minus erwartete Abbuchungen bis zum nächsten Gehalt (sonst Monatsende)
  function available(state, contracts, asOf) {
    const accs = state.accounts.filter(a => a.kind !== 'spar'), ids = new Set(accs.map(a => a.id));
    const known = accs.filter(a => a.anchor), monthEnd = asOf.slice(0, 7) + '-' + lastOfMonth(asOf.slice(0, 7));
    const salary = contracts.filter(c => c.cents > 0 && c.active && !c.hidden && !ended(c) && c.months === 1 && c.cat !== 'Kapitalerträge' && isIncome(state, c.cat) && ids.has(c.acc)).sort((a, b) => b.cents - a.cents)[0];
    const pay = salary && upcoming([salary], asOf, addMonths(asOf, 2)).find(x => !x.late); // verspätetes Gehalt: vorsichtig bis zum nächsten rechnen
    const until = pay ? pay.date : addDays(monthEnd, 1);
    const due = upcoming(contracts.filter(c => ids.has(c.acc) && c.cents < 0), asOf, addDays(until, -1));
    const balance = known.reduce((s, a) => s + balanceAt(state, a, asOf), 0), fixed = due.reduce((s, x) => s + x.cents, 0);
    const days = Math.max(1, toDay(until) - toDay(asOf));
    return { known: known.length, missing: accs.filter(a => !a.anchor && a.kind !== 'bar'), balance, fixed, free: balance + fixed, until, salary, due, days };
  }

  // ---------- Aufgeteilte Buchungen ----------
  // t.split nennt Teile mit eigener Kategorie, der Rest behält die Kategorie der Buchung. Für Auswertungen werden daraus einzelne Buchungen.
  // Kontostände, Verträge und Import rechnen weiter mit der ganzen Buchung.
  function spread(state, cats) {
    if (!state.txs.some(t => t.split)) return { state, cats };
    const txs = [], out = new Map(cats); out.toSaving = cats.toSaving; out.maybe = cats.maybe; out.unsure = cats.unsure;
    for (const t of state.txs) {
      if (!t.split) { txs.push(t); continue; }
      const { split, ...own } = t, rest = split.reduce((n, x) => n - x.cents, t.cents);
      if (rest) txs.push({ ...own, cents: rest });
      split.forEach((x, i) => { const id = t.id + '#' + i; out.set(id, x.cat); txs.push({ ...own, id, cents: x.cents, part: true }); });
    }
    return { state: { ...state, txs }, cats: out };
  }
  const validSplit = (cents, split) => split.every(x => x.cents && Math.sign(x.cents) === Math.sign(cents)) && split.reduce((n, x) => n + Math.abs(x.cents), 0) <= Math.abs(cents);

  // ---------- Auswertung ----------
  // Einnahmen, Konsumausgaben und Sparen/Anlegen getrennt. Umbuchungen zählen nirgends.
  const INCOME = new Set(['Einkommen', 'Kapitalerträge']), SAVE = 'Sparen & Anlage';
  const isIncome = (state, c) => INCOME.has(c) || (state.customCats || []).some(x => x.income && x.name === c);
  function monthStats(state, cats, ym) {
    const r = { income: 0, expense: 0, saved: 0, byCat: {}, inCat: {}, count: 0 }, cash = new Set(state.accounts.filter(a => a.kind === 'bar').map(a => a.id)); let cashSpent = 0;
    for (const t of state.txs) if (t.date.startsWith(ym)) {
      const c = cats.get(t.id); if (c === 'Umbuchung') continue;
      r.count++;
      if (isIncome(state, c)) { r.income += t.cents; r.inCat[c] = (r.inCat[c] || 0) + t.cents; }
      else if (c === SAVE) r.saved -= t.cents;
      else { r.byCat[c] = (r.byCat[c] || 0) - t.cents; r.expense -= t.cents; if (cash.has(t.acc) && c !== 'Bargeld') cashSpent -= t.cents; } // Erstattungen mindern die Kategorie
    }
    // Einzeln erfasste Barausgaben stecken schon in der Abhebung: nur der Rest zählt noch als "Bargeld"
    const cut = Math.max(0, Math.min(r.byCat.Bargeld || 0, cashSpent)); r.cashCut = cut; if (cut) { r.byCat.Bargeld -= cut; r.expense -= cut; if (!r.byCat.Bargeld) delete r.byCat.Bargeld; }
    r.net = r.income - r.expense; // bleibt übrig, inklusive dessen, was angelegt wurde
    return r;
  }
  function periodStats(state, cats, period) { // Monat JJJJ-MM oder Jahr JJJJ
    if (period.length > 4) return monthStats(state, cats, period);
    const r = { income: 0, expense: 0, saved: 0, byCat: {}, inCat: {}, count: 0, net: 0 };
    for (let i = 1; i <= 12; i++) { const m = monthStats(state, cats, period + '-' + pad(i)); for (const k of ['income', 'expense', 'saved', 'count', 'net']) r[k] += m[k]; for (const k of ['byCat', 'inCat']) for (const c in m[k]) r[k][c] = (r[k][c] || 0) + m[k][c]; }
    return r;
  }
  const shiftMonth = (ym, n) => addMonths(ym + '-01', n).slice(0, 7);
  const months = state => { const s = [...new Set(state.txs.map(t => t.date.slice(0, 7)))].sort(); if (!s.length) return []; const out = []; for (let m = s[0]; m <= s[s.length - 1]; m = shiftMonth(m, 1)) out.push(m); return out; };

  // Verlauf einer Kategorie über die letzten n Monate bis ym, dazu die Händler mit den höchsten Beträgen
  function catTrend(state, cats, cat, ym, n = 12) {
    const list = months(state).filter(m => m <= ym).slice(-n), key = isIncome(state, cat) ? 'inCat' : 'byCat', rows = list.map(m => { const s = monthStats(state, cats, m); return { m, v: cat === SAVE ? s.saved : s[key][cat] || 0 }; });
    const sign = key === 'inCat' ? 1 : -1, by = new Map();
    for (const t of state.txs) { const m = t.date.slice(0, 7); if (cats.get(t.id) !== cat || m < list[0] || m > ym) continue; const k = groupKey(t).slice(1), s = by.get(k) || { name: t.payee, n: 0, cents: 0 }; if (Math.sign(t.cents) === sign) s.n++; s.cents += sign * t.cents; by.set(k, s); }
    return { rows, shops: [...by.values()].filter(s => s.cents > 0).sort((a, b) => b.cents - a.cents) };
  }
  // Sammlungen (z. B. ein Urlaub) fassen Buchungen über Kategorien und Monate hinweg zusammen
  function tagStats(state, cats) {
    const by = new Map();
    for (const t of state.txs) if (t.tag) {
      const s = by.get(t.tag) || { tag: t.tag, n: 0, cents: 0, from: t.date, to: t.date, byCat: {} }, c = cats.get(t.id); by.set(t.tag, s);
      if (!t.part) s.n++; if (t.date < s.from) s.from = t.date; if (t.date > s.to) s.to = t.date;
      if (c !== 'Umbuchung' && !isIncome(state, c)) { s.cents -= t.cents; s.byCat[c] = (s.byCat[c] || 0) - t.cents; }
    }
    return [...by.values()].sort((a, b) => a.to < b.to ? 1 : -1);
  }

  // Durchschnitt der letzten vollen Monate mit Daten (höchstens n) vor ym
  function average(state, cats, ym, n = 3) {
    const have = new Set(months(state)), first = state.txs.reduce((a, t) => t.date < a ? t.date : a, '9999'), list = [];
    for (let i = 1; i <= n; i++) { const m = shiftMonth(ym, -i); if (have.has(m) && (m > first.slice(0, 7) || first.slice(8) <= '05')) list.push(m); }
    const byCat = {}; for (const m of list) { const s = periodStats(state, cats, m); for (const c in s.byCat) byCat[c] = (byCat[c] || 0) + s.byCat[c]; }
    for (const c in byCat) byCat[c] = Math.round(byCat[c] / list.length);
    return { months: list, byCat };
  }

  // Verglichen wird nur Gleiches: ein laufender Monat mit denselben Tagen des Vormonats, ein Jahr nur über Monate, die beide Jahre haben.
  function recap(state, cats, contracts, period, asOf = '9999-12-31') {
    const prev = period.length === 4 ? String(+period - 1) : shiftMonth(period, -1), a = periodStats(state, cats, period), year = period.length === 4, running = asOf.startsWith(period);
    const day = asOf.slice(8), last = !year && running && +day >= lastOfMonth(period) ? '31' : day, have = new Set(state.txs.map(t => t.date.slice(0, 7))), both = m => have.has(period + '-' + m) && have.has(prev + '-' + m);
    const keep = t => { const mine = t.date.startsWith(period); if (!mine && !t.date.startsWith(prev)) return false; if (!year) return mine || !running || t.date.slice(8) <= last; const m = t.date.slice(5, 7); return both(m) && (!running || t.date.slice(5) <= asOf.slice(5)); };
    const cut = { ...state, txs: state.txs.filter(keep) }, b = periodStats(cut, cats, prev), ca = year ? periodStats(cut, cats, period) : a, n = year ? new Set(cut.txs.map(t => t.date.slice(5, 7))).size : 0, partial = year ? running || n < 12 : running && last !== '31';
    const spend = state.txs.filter(t => t.date.startsWith(period) && t.cents < 0 && !isIncome(state, cats.get(t.id)) && cats.get(t.id) !== SAVE && cats.get(t.id) !== 'Umbuchung');
    const shops = {}; for (const t of spend) { const k = groupKey(t).slice(1).split('|')[0], s = shops[k] = shops[k] || { name: t.payee, n: 0, cents: 0 }; if (!t.part) s.n++; s.cents -= t.cents; }
    const list = Object.values(shops), changes = [...new Set([...Object.keys(ca.byCat), ...Object.keys(b.byCat)])].map(c => ({ cat: c, diff: (ca.byCat[c] || 0) - (b.byCat[c] || 0) })).sort((x, y) => Math.abs(y.diff) - Math.abs(x.diff));
    const inCon = new Set(contracts.filter(c => !c.hidden).flatMap(c => c.ids)), once = spend.filter(t => !inCon.has(t.id)), first = new Map(); for (const t of state.txs) if (!first.has(t.acc) || t.date < first.get(t.acc)) first.set(t.acc, t.date);
    return { period, prev, a, b: b.count ? b : null, diff: ca.expense - b.expense, partial, months: n, rate: a.income > 0 ? a.net / a.income : null, biggest: [...(once.length ? once : spend)].sort((x, y) => x.cents - y.cents)[0] || null,
      frequent: [...list].sort((x, y) => y.n - x.n || y.cents - x.cents)[0] || null, top: Object.entries(a.byCat).filter(x => x[1] > 0).sort((x, y) => y[1] - x[1]), changes,
      newContracts: contracts.filter(c => !c.hidden && !c.transfer && c.first.startsWith(period) && toDay(c.first) - toDay(first.get(c.acc)) > c.months * 31 + 5), // sonst beginnt nur der Import, nicht der Vertrag
      fixed: spend.filter(t => contracts.some(c => !c.hidden && c.ids.includes(t.id))).reduce((s, t) => s - t.cents, 0) };
  }

  // Prognose: bekannte Verträge und Gehälter an ihrem Termin, übrige Ausgaben als Tagesdurchschnitt der letzten vollen Monate
  function forecast(state, cats, contracts, asOf, nMonths) {
    const accs = state.accounts.filter(a => a.kind !== 'spar' && a.anchor), ids = new Set(state.accounts.filter(a => a.kind !== 'spar' && a.kind !== 'bar').map(a => a.id)); if (!accs.length) return null;
    // Auch Konten ohne Kontostand geben Geld aus (PayPal zieht es später von der Bank ein). Bar zählt nur ohne Abhebungen, sonst doppelt.
    if (![...cats.values()].includes('Bargeld')) for (const a of accs) ids.add(a.id);
    const inContract = new Set(contracts.filter(c => !c.hidden).flatMap(c => c.ids)), avg = average(state, cats, asOf.slice(0, 7));
    let sum = 0, days = 0;
    for (const m of avg.months) { days += lastOfMonth(m); for (const t of state.txs) if (t.date.startsWith(m) && ids.has(t.acc) && !inContract.has(t.id)) { const c = cats.get(t.id); if (c !== 'Umbuchung' && !isIncome(state, c)) sum += t.cents; } }
    const perDay = days ? Math.min(0, sum / days) : 0, end = addMonths(asOf, nMonths), ev = upcoming(contracts.filter(c => ids.has(c.acc)), asOf, end);
    const start = accs.reduce((s, a) => s + balanceAt(state, a, asOf), 0), points = [{ date: asOf, cents: start }]; let fix = start, i = 0;
    for (let d = addDays(asOf, 1), k = 1; d <= end; d = addDays(d, 1), k++) { while (i < ev.length && ev[i].date <= d) fix += ev[i++].cents; points.push({ date: d, cents: Math.round(fix + perDay * k) }); }
    return { points, perDay: Math.round(perDay), events: ev, basis: avg.months, low: points.reduce((a, p) => p.cents < a.cents ? p : a) };
  }

  // Monatsplan: erwartete Einnahmen, Verträge und Budgets. In jeder Kategorie zählt der höhere Wert aus Budget und Verträgen, damit nichts doppelt abgezogen wird.
  function plan(state, contracts) {
    const live = contracts.filter(c => c.active && !c.hidden && !c.transfer && !ended(c)), income = live.filter(c => c.cents > 0).reduce((s, c) => s + c.perMonth, 0), fixed = {};
    for (const c of live) if (c.cents < 0) fixed[c.cat] = (fixed[c.cat] || 0) - c.perMonth;
    const fix = Object.values(fixed).reduce((a, b) => a + b, 0), extra = Object.entries(state.budgets).reduce((s, [c, b]) => s + Math.max(0, b - (fixed[c] || 0)), 0);
    return { income, fixed: fix, byCat: fixed, budgets: extra, rest: income - fix - extra };
  }

  // Töpfe teilen das Monatsgeld auf. mode: 'auto' = gebucht plus noch erwartet, 'fix' = eigener Betrag, 'avg' = Durchschnitt der letzten vollen Monate, 'rest' = was übrig bleibt (genau ein Topf).
  // Jede Ausgabe landet in genau einem Topf: erst Verträge, dann nach Kategorie, sonst im Rest-Topf.
  const defaultPots = () => [
    { id: 'fix', name: 'Fixkosten', mode: 'auto', cents: 0, contracts: true, cats: ['Wohnen', 'Strom & Heizung', 'Internet & Handy', 'Versicherung', 'Kredit & Raten'] },
    { id: 'essen', name: 'Essen', mode: 'avg', cents: 0, cats: ['Lebensmittel', 'Essen gehen'] },
    { id: 'tank', name: 'Tanken', mode: 'avg', cents: 0, cats: ['Tanken'] },
    { id: 'spar', name: 'Sparen', mode: 'auto', cents: 0, cats: [SAVE] },
    { id: 'frei', name: 'Freies Geld', mode: 'rest', cents: 0, cats: [] }];
  // Mit Übertrag nimmt ein Topf mit eigenem Betrag Übriges und zu viel Ausgegebenes in den nächsten Monat mit, gerechnet ab carryFrom.
  function potStats(state, cats, contracts, ym, asOf, bare) {
    const pots = state.pots.map(p => ({ ...p, spent: 0, due: 0, planned: 0, over: 0 })), rest = pots.find(p => p.mode === 'rest'), forCat = c => pots.find(p => p.cats.includes(c)) || rest;
    const byContract = pots.find(p => p.contracts), kind = new Map(state.accounts.map(a => [a.id, a.kind])), stats = monthStats(state, cats, ym), live = contracts.filter(c => !c.hidden);
    const inContract = new Set(live.filter(c => !c.transfer).flatMap(c => c.ids)), potOf = (c, contract) => contract && byContract && c !== SAVE ? byContract : forCat(c);
    const into = {}, bought = {}, add = (o, k, v) => o[k] = (o[k] || 0) + v;
    for (const t of state.txs) if (t.date.startsWith(ym)) {
      const c = cats.get(t.id), target = cats.toSaving && cats.toSaving.get(t.id);
      if (target) add(into, target, -t.cents);
      else if (c === 'Umbuchung' || isIncome(state, c)) continue;
      else if (c === SAVE && kind.get(t.acc) === 'spar') add(bought, t.acc, -t.cents);
      else potOf(c, inContract.has(t.id)).spent -= t.cents;
    }
    // Geld fürs Depot nur einmal zählen: Überweisung aufs Sparkonto oder Kauf dort, je nachdem was höher ist
    for (const a of new Set([...Object.keys(into), ...Object.keys(bought)])) forCat(SAVE).spent += Math.max(into[a] || 0, bought[a] || 0);
    if (stats.cashCut) forCat('Bargeld').spent -= stats.cashCut;
    const current = ym === asOf.slice(0, 7);
    if (current) {
      const fed = new Set([...(cats.toSaving || new Map()).values()]);
      for (const x of upcoming(live.filter(c => c.cents < 0), asOf, ym + '-' + pad(lastOfMonth(ym)))) { if (x.c.cat === SAVE && kind.get(x.c.acc) === 'spar' && fed.has(x.c.acc)) continue; const pot = x.c.transfer ? forCat(SAVE) : potOf(x.c.cat, !x.c.planned); pot.due -= x.cents; if (x.c.planned && pot.mode !== 'auto') pot.planned -= x.cents; }
    }
    if (bare) return { pots };
    const first = state.txs.reduce((a, t) => t.date < a ? t.date : a, '9999').slice(0, 7), roll = pots.filter(p => p.carry && p.mode === 'fix' && p.carryFrom < ym);
    if (roll.length) for (let i = 1; i <= 24; i++) { const m = shiftMonth(ym, -i), on = roll.filter(p => m >= p.carryFrom && m >= first); if (!on.length) break; const past = potStats(state, cats, contracts, m, asOf, true).pots; for (const p of on) p.over += p.cents - past.find(x => x.id === p.id).spent; }
    const income = state.potIncome || (current ? Math.max(stats.income + upcoming(live.filter(c => c.cents > 0 && isIncome(state, c.cat)), asOf, ym + '-' + pad(lastOfMonth(ym))).reduce((s, x) => s + x.cents, 0), plan(state, contracts).income) : stats.income); const avg = average(state, cats, ym); let used = 0;
    for (const p of pots) if (p !== rest) { const typical = p.mode === 'avg' && avg.months.length >= 2 ? Math.round(p.cats.reduce((s, c) => s + (avg.byCat[c] || 0), 0) / 1000) * 1000 : 0; p.basis = typical > 0; p.budget = p.mode === 'fix' ? p.cents + p.over : typical > 0 ? typical : Math.max(0, p.spent + p.due); p.share = Math.max(p.budget - p.over, p.spent + p.planned - Math.max(0, p.over)); used += p.share; } // was ein Topf überzieht, fehlt beim freien Geld
    rest.budget = income - used; rest.share = Math.max(0, rest.budget, rest.spent); for (const p of pots) p.left = p.budget - p.spent - p.planned;
    return { income, pots, rest, days: current ? lastOfMonth(ym) - +asOf.slice(8) + 1 : 0 };
  }

  // Vermögen am Stichtag: Konten plus selbst gepflegte Werte (Depot, Bargeld, Kredite als Minus)
  const assetAt = (a, date) => { let v = null; for (const x of a.values) if (x.date <= date && (!v || x.date >= v.date)) v = x; return v ? v.cents : 0; };
  function netWorth(state, date) {
    const accounts = state.accounts.filter(a => a.anchor).reduce((s, a) => s + balanceAt(state, a, date), 0), assets = (state.assets || []).reduce((s, a) => s + assetAt(a, date), 0);
    return { accounts, assets, total: accounts + assets };
  }

  // Wie viele Monate das Geld auf den Konten bei durchschnittlichen Ausgaben reicht. Das Depot zählt nicht mit, weil es schwankt.
  function runway(state, cats, asOf) {
    const avg = average(state, cats, asOf.slice(0, 7)), perMonth = Object.values(avg.byCat).reduce((a, b) => a + b, 0), cash = netWorth(state, asOf).accounts;
    return avg.months.length && perMonth > 0 && cash > 0 ? { months: cash / perMonth, perMonth, cash } : null;
  }
  // Sparziel: Stand aus eigenen Einzahlungen oder aus einem verknüpften Konto oder Wert
  function goalStats(state, g, asOf) {
    const a = g.link && state.accounts.find(x => x.id === g.link), v = g.link && (state.assets || []).find(x => x.id === g.link), saved = a ? balanceAt(state, a, asOf) || 0 : v ? assetAt(v, asOf) : (g.entries || []).reduce((n, e) => n + e.cents, 0);
    const left = Math.max(0, g.target - saved), months = g.date ? Math.max(1, Math.ceil((toDay(g.date) - toDay(asOf)) / 30.44)) : 0, need = g.date && left ? Math.ceil(left / months / 100) * 100 : 0;
    return { saved, left, need, months, late: !!g.date && !!left && g.date <= asOf, done: saved >= g.target, eta: left && g.rate > 0 ? addMonths(asOf, Math.ceil(left / g.rate)) : '', enough: !g.rate || !need ? null : g.rate >= need };
  }
  // Tabelle für Excel und Numbers. Texte, die wie Formeln beginnen, werden entschärft.
  function toCsv(state, cats) {
    const name = new Map(state.accounts.map(a => [a.id, a.name])), v = spread(state, cats), cell = x => { x = String(x ?? '').replace(/\s+/g, ' ').trim(); if (/^[=+\-@]/.test(x)) x = "'" + x; return '"' + x.replace(/"/g, '""') + '"'; };
    return '\uFEFF' + [['Datum', 'Betrag', 'Name', 'Verwendungszweck', 'Kategorie', 'Konto', 'Notiz', 'Sammlung'].join(';'), ...[...v.state.txs].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0).map(t => [t.date.split('-').reverse().join('.'), (t.cents / 100).toFixed(2).replace('.', ','), ...[t.payee, t.purpose, v.cats.get(t.id), name.get(t.acc), t.note, t.tag].map(cell)].join(';'))].join('\r\n') + '\r\n';
  }

  // Bringt gespeicherte Daten früherer Versionen auf den heutigen Stand. Ändert nur, was sicher ist, und darf beliebig oft laufen.
  function migrate(state) {
    for (const k of ['assets', 'customCats', 'contracts', 'rules', 'self', 'notSelf', 'gone', 'noCats', 'planned', 'goals']) state[k] = state[k] || [];
    state.budgets = state.budgets || {}; if (!state.pots) state.pots = defaultPots();
    for (const a of state.accounts) if (a.source === 'revolut' && MAIN.test(a.product || '')) a.product = 'Current';
    for (const t of state.txs) if (t.fmt === 'revolut' && t.hint === 'Umbuchung' && FROM.test(t.payee)) t.hint = '';
    return state;
  }

  return { spread, validSplit, plannedItems, catTrend, tagStats, runway, goalStats, toCsv, migrate, newThemes, addTheme, renameCat, removeCat, context, party, isPerson, personName, selfHint, joinTxs, deletedKey, toDay, fromDay, addDays, addMonths, lastOfMonth, parseDate, parseAmount, guessDecimal, norm, cleanIban, decode, parseCsv, parseCamt, parseMt940, parseFile, CATS, autoCategory, categorize, mergeTxs, parseSpoken, balanceAt, detectContracts, intervalName, INTERVALS, upcoming, ended, available, monthStats, periodStats, shiftMonth, months, average, recap, forecast, plan, defaultPots, potStats, netWorth, assetAt, transferPairs, groupKey, isIncome, SAVE };
})();
if (typeof module !== 'undefined') module.exports = Core;
