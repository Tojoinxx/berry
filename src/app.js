(() => {
  'use strict';
  const NAME = '__NAME__', C = Core, $ = s => document.querySelector(s);
  const now = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  let S = null, demo = false, D = null, view = 'home', month = '', planTab = 'budget', repTab = 'recap', repPeriod = '', repYear = '', horizon = 3, hide = false, q = '', fCat = '', fAcc = '', limit = 150;
  const uid = () => [...crypto.getRandomValues(new Uint8Array(9))].map(x => x.toString(36).padStart(2, '0')).join('');

  // ---------- DOM: Text wird nie als HTML eingesetzt ----------
  const put = (e, kids) => { for (const k of kids.flat(9)) if (k != null && k !== false && k !== '') e.append(k); return e; };
  function h(tag, p, ...kids) {
    const [t, ...cls] = tag.split('.'), e = document.createElement(t || 'div'); if (cls.length) e.className = cls.join(' ');
    if (t === 'button') e.type = 'button';
    for (const k in p || {}) { const v = p[k]; if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') Object.assign(e.style, v); else if (k in e && !k.includes('-') && k !== 'list') e[k] = v; else e.setAttribute(k, v); }
    return put(e, kids);
  }
  const sv = (t, a, ...kids) => { const e = document.createElementNS('http://www.w3.org/2000/svg', t); for (const k in a) e.setAttribute(k, a[k]); return put(e, kids); };
  const icon = d => sv('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, d.split('|').map(x => sv('path', { d: x })));
  const eur2 = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }), eur0 = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
  const eur = c => hide ? '••• €' : eur2.format(c / 100), eurR = c => hide ? '••• €' : eur0.format(Math.round(c / 100) || 0), signed = c => (c > 0 && !hide ? '+' : '') + eur(c);
  const dt = (iso, o = { day: 'numeric', month: 'short' }) => new Date(iso + 'T12:00').toLocaleDateString('de-DE', o), full = iso => dt(iso, { day: '2-digit', month: '2-digit', year: 'numeric' });
  const mon = (ym, o = { month: 'long', year: 'numeric' }) => dt(ym + '-01', o), pct = x => hide ? '••' : Math.round(x * 100) + ' %';
  const glyph = c => sv('svg', { class: 'gl', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, (ICONS[c] || ICONS._).map(([t, a]) => sv(t, a)));
  const ic = c => h('span.ico', { 'aria-hidden': 'true' }, glyph(c)), lab = c => h('span.lab', {}, glyph(c), c);
  const cats = () => [...Object.keys(C.CATS), ...S.customCats.map(c => c.name)];
  const accName = id => (S.accounts.find(a => a.id === id) || {}).name || '';
  const plural = (n, a, b) => n + ' ' + (n === 1 ? a : b);
  function toast(t) { document.querySelectorAll('.toast').forEach(x => x.remove()); const e = h('div.toast', { role: 'status' }, t); (document.querySelector('dialog[open]') || document.body).append(e); setTimeout(() => e.remove(), 3800); }

  // ---------- Hell und dunkel (einzige Angabe, die unverschlüsselt liegt) ----------
  const dark = matchMedia('(prefers-color-scheme:dark)'), themePref = () => { try { return localStorage.getItem('berry-theme') || 'auto'; } catch { return 'auto'; } };
  function theme(v) { if (v) try { localStorage.setItem('berry-theme', v); } catch { } const p = themePref(), t = p === 'auto' ? (dark.matches ? 'dark' : 'light') : p; document.documentElement.dataset.theme = t; $('meta[name=theme-color]').content = t === 'dark' ? '#0f1014' : '#ffffff'; }
  dark.addEventListener('change', () => theme()); theme();

  // ---------- Bewegung ----------
  // Bei "Bewegung reduzieren" steht alles sofort im Endzustand.
  const calm = matchMedia('(prefers-reduced-motion:reduce)'), shown = new Map();
  function count(e, key, to, fmt = eurR) { // zählt vom zuletzt gezeigten Wert zum neuen
    const from = shown.get(key) || 0; shown.set(key, to); e.textContent = fmt(to); if (calm.matches || hide || from === to) return e;
    const t0 = performance.now(), step = t => { const p = Math.min(1, Math.max(0, (t - t0) / 800)); e.textContent = fmt(p < 1 ? from + (to - from) * (1 - (1 - p) ** 4) : to); if (p < 1 && (e.isConnected || t - t0 < 100)) requestAnimationFrame(step); }; requestAnimationFrame(step); return e;
  }
  // ---------- Kopfbereich ----------
  const bar = title => h('div.top', {}, h('h1', {}, title), h('div', {}, h('button.icon', { 'aria-label': hide ? 'Beträge zeigen' : 'Beträge verbergen', 'aria-pressed': String(hide), onclick: () => { hide = !hide; render(); } }, icon(hide ? 'M3 3l18 18|M10 5.200A10 10 0 0 1 22 12a14 14 0 0 1-3 3.700|M6.500 6.800A14 14 0 0 0 2 12s4 7 10 7a10 10 0 0 0 4.500-1.100' : 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z|M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z')), h('button.icon', { 'aria-label': 'Einstellungen', onclick: settings }, icon('M4 7h10|M18 7h2|M4 17h2|M10 17h10|M16 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4z|M8 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4z'))));
  function hero() {
    if (!S.txs.length) return h('section.hero', {}, h('div.in', {}, h('p.big', {}, 'Noch keine Umsätze'), h('p.mut', {}, 'Importiere die Umsätze deiner Konten oder trage deine erste Ausgabe ein.'), h('div.btns', {}, h('button.btn', { onclick: openImport }, 'Umsätze importieren'), h('button.btn.sec', { onclick: () => openEntry() }, 'Selbst eintragen'))));
    const a = D.av, miss = a.missing.length > 0 && h('div.btns', {}, a.missing.map(x => h('button.btn.sec', { onclick: () => editAccount(x) }, `Kontostand ${x.name} eintragen`)));
    if (!a.known) return h('section.hero', {}, h('div.in', {}, h('p.big', {}, 'Fast fertig'), h('p.mut', {}, 'Für dein frei verfügbares Geld fehlt noch ein Kontostand.'), miss));
    // Verlauf der letzten 30 Tage und Prognose bis zum Gehalt in einer Linie
    const accs = S.accounts.filter(x => x.kind !== 'spar' && x.anchor), first = S.txs.reduce((m, t) => t.date < m ? t.date : m, D.asOf), pts = [];
    for (let i = 30; i >= 0; i--) { const d = C.addDays(D.asOf, -i); if (d >= first || !i) pts.push({ date: d, cents: accs.reduce((n, x) => n + C.balanceAt(S, x, d), 0) }); }
    const split = pts.length - 1, f = C.forecast(S, D.cats, D.contracts, D.asOf, 2); if (f) pts.push(...f.points.slice(1).filter(x => x.date <= a.until));
    const fig = (t, v) => h('div', {}, h('span.mut.sm', {}, t), h('b.num', {}, v));
    return h('section.hero', {}, h('div.in', {}, h('p.mut', {}, 'Frei verfügbar bis ' + (a.salary ? 'zum Gehalt' : 'Monatsende')), count(h('p.big'), 'free', a.free, eur), h('p', {}, a.free > 0 ? `${eurR(a.free / a.days)} pro Tag, noch ${plural(a.days, 'Tag', 'Tage')}` : '⚠ Die erwarteten Abbuchungen sind höher als dein Kontostand.'),
      pts.length > 2 && lineChart(pts, 'Kontostand', { split, W: Math.max(320, Math.min(innerWidth, 1080) - 32), H: 190 }), h('div.figs', {}, fig('Kontostand', eurR(a.balance)), fig('Noch fällig', eurR(a.fixed)), a.salary ? fig('Gehalt ' + dt(a.until, { day: 'numeric', month: 'numeric' }), signed(Math.round(a.salary.cents / 100) * 100).replace(',00', '')) : fig('Zeitraum bis', dt(C.addDays(a.until, -1)))), miss));
  }

  // ---------- Zustand ----------
  function derive() {
    const today = now(), last = [...S.txs.map(t => t.date), ...S.accounts.filter(a => a.anchor).map(a => a.anchor.date)].reduce((a, b) => b > a ? b : a, ''), asOf = last && last < today ? last : today;
    const k = C.categorize(S), contracts = C.detectContracts(S, k, asOf);
    D = { today, asOf, cats: k, contracts, av: C.available(S, contracts, asOf), months: C.months(S), unsure: S.txs.filter(t => k.unsure.has(t.id)) };
    if (!month || !D.months.includes(month)) month = D.months.at(-1) || today.slice(0, 7);
  }
  async function commit(msg) { derive(); render(); if (msg) toast(msg); if (demo) return; try { await Store.save(S); } catch (e) { toast('Nicht gespeichert: ' + e.message); } }
  const fresh = () => ({ v: 1, accounts: [{ id: uid(), name: 'Bargeld', kind: 'bar', source: 'bar', iban: '' }], txs: [], rules: [], budgets: {}, contracts: [], assets: [], customCats: [], pots: C.defaultPots(), backup: '' });

  // ---------- Dialoge ----------
  function sheet(title, build) {
    return new Promise(res => {
      let out; const d = h('dialog', { 'aria-label': title, onclose: () => { d.remove(); res(out); } }), close = v => { out = v; d.close(); };
      d.append(h('div.top', {}, h('h2', {}, title), h('button.icon', { 'aria-label': 'Schließen', onclick: () => close() }, '✕'))); put(d, [build(close)]);
      d.addEventListener('click', e => { if (e.target === d) close(); }); document.body.append(d); d.showModal();
    });
  }
  const field = (label, input) => h('label.field', {}, h('span', {}, label), input);
  const select = (opts, val, p = {}) => { const s = h('select', p, opts.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return h('option', { value: v }, t); })); s.value = val; return s; };
  const ask = (title, text, yes, danger) => sheet(title, close => [h('p', {}, text), h('div.btns', {}, h('button.btn.sec', { onclick: () => close(false) }, 'Abbrechen'), h('button.btn' + (danger ? '.danger' : ''), { onclick: () => close(true) }, yes))]);
  const amountInput = (cents, p = {}) => h('input', { inputMode: 'decimal', value: cents == null ? '' : (cents / 100).toFixed(2).replace('.', ','), placeholder: '0,00', ...p });
  function catPicker(val, onpick) {
    const box = h('div.chips'), draw = () => { box.replaceChildren(...cats().map(c => h('button', { 'aria-pressed': String(c === val), onclick: () => { val = c; onpick(c); draw(); } }, lab(c))), h('button', { onclick: async () => { const n = await newCat(); if (n) { val = n; onpick(n); draw(); } } }, '＋ Neue Kategorie')); }; draw(); return box;
  }
  const newCat = () => sheet('Neue Kategorie', close => { const n = h('input', { maxLength: 30, placeholder: 'z. B. Haustier' }), i = h('input', { type: 'checkbox' }); return [field('Name', n), h('label.check', {}, i, 'Das ist eine Einnahme'), h('div.btns', {}, h('button.btn', { onclick: () => { const v = n.value.trim(); if (!v) return; if (!cats().includes(v)) S.customCats.push({ name: v, income: i.checked }); close(v); } }, 'Anlegen'))]; });

  function setCategory(t, cat, all) {
    t.cat = cat;
    if (all) { const match = C.groupKey(t).slice(1), sign = Math.sign(t.cents); S.rules = S.rules.filter(r => !(r.match === match && r.sign === sign)); S.rules.push({ match, sign, cat }); }
  }
  const sameParty = t => S.txs.filter(x => C.groupKey(x) === C.groupKey(t)).length;
  function openTx(t) {
    return sheet(t.payee || 'Buchung', close => {
      let cat = D.cats.get(t.id); const n = sameParty(t), all = h('input', { type: 'checkbox', checked: n > 1 }), note = h('input', { value: t.note || '', placeholder: 'Notiz' }), con = D.contracts.find(c => c.ids.includes(t.id));
      const iv = select([['', 'Kein Vertrag'], ...C.INTERVALS.map(i => [String(i[0]), i[3]])], '');
      return [h('p.big.num', {}, eur(t.cents)), h('p.mut.sm', {}, full(t.date) + ' · ' + accName(t.acc)), t.purpose && h('p.sm', {}, t.purpose),
        h('div.field', {}, h('span', {}, 'Kategorie')), catPicker(cat, c => cat = c), h('label.check', {}, all, `Auch für alle Buchungen von „${t.payee}“ (${n})`), field('Notiz', note),
        con ? h('p.mut.sm', {}, `Gehört zum Vertrag „${con.title}“ (${C.intervalName(con.months)}).`) : field('Als wiederkehrend führen', iv),
        h('div.btns', {}, h('button.btn.danger', { onclick: async () => { if (await ask('Buchung löschen?', 'Die Buchung verschwindet aus allen Auswertungen. Ein erneuter Import derselben Datei holt sie zurück.', 'Löschen', true)) { S.txs = S.txs.filter(x => x !== t); close(); commit('Gelöscht'); } } }, 'Löschen'),
          h('button.btn', { onclick: () => { if (cat !== D.cats.get(t.id) || D.unsure.includes(t) || all.checked && n > 1 && t.cat) setCategory(t, cat, all.checked); t.note = note.value.trim(); if (iv.value) S.contracts.push({ tx: t.id, manual: +iv.value }); close(); commit('Gespeichert'); } }, 'Speichern'))];
    });
  }

  // ---------- Eintrag per Diktat oder Tippen ----------
  function openEntry(given) {
    const e = { cents: null, date: now(), payee: '', purpose: '', acc: S.lastAcc && S.accounts.some(a => a.id === S.lastAcc) ? S.lastAcc : (S.accounts.find(a => a.source === 'bar') || S.accounts[0]).id, ...given };
    return sheet('Eintragen', close => {
      let income = false, cat = '', touched = false;
      const say = h('textarea', { placeholder: 'z. B. „Ich habe gerade bei Rewe für 23 Euro 50 eingekauft“', 'aria-label': 'Diktieren oder tippen', autocapitalize: 'sentences' });
      const amt = amountInput(null), who = h('input', { placeholder: 'Wo oder von wem?' }), what = h('input', { placeholder: 'optional' }), day = h('input', { type: 'date', value: e.date, max: now() }), acc = select(S.accounts.map(a => [a.id, a.name]), e.acc), pick = h('div'), err = h('p.bad.sm', { role: 'alert' });
      const seg = h('div.seg'), drawSeg = () => seg.replaceChildren(...[['Ausgabe', false], ['Einnahme', true]].map(([t, v]) => h('button', { 'aria-pressed': String(income === v), onclick: () => { income = v; drawSeg(); guess(); } }, t)));
      const build = () => ({ id: uid(), acc: acc.value, date: day.value, cents: (income ? 1 : -1) * Math.abs(C.parseAmount(amt.value) || 0), payee: who.value.trim() || what.value.trim() || (income ? 'Einnahme' : 'Ausgabe'), purpose: what.value.trim(), type: '', iban: '', creditor: '', fmt: 'hand', at: Date.now() });
      const guess = () => { if (!touched) { cat = C.autoCategory({ ...build(), cents: income ? 1 : -1 }, { rules: S.rules, own: new Set() }); pick.replaceChildren(catPicker(cat, c => { cat = c; touched = true; })); } };
      say.addEventListener('input', () => { const p = C.parseSpoken(say.value, now(), S.accounts); if (p.cents != null) { amt.value = (Math.abs(p.cents) / 100).toFixed(2).replace('.', ','); income = p.cents > 0; } who.value = p.payee; what.value = p.purpose; day.value = p.date; if (p.acc) acc.value = p.acc; drawSeg(); guess(); });
      who.addEventListener('input', guess); what.addEventListener('input', guess); drawSeg(); guess();
      return [!S.voiceOk && h('div.note', {}, h('b', {}, 'Vor dem ersten Diktat prüfen'), h('p', {}, 'Tippe unten ins Feld und nutze das Mikrofon der iPhone-Tastatur. Die App selbst bekommt nur den fertigen Text. Ob Apple das Gesprochene nur auf dem Gerät verarbeitet, steht unter Einstellungen → Allgemein → Tastatur. Steht dort nichts davon, gehen deine Worte an Apple. Dann lieber tippen.'), h('button.link', { onclick: ev => { S.voiceOk = true; ev.target.closest('.note').remove(); if (!demo) Store.save(S).catch(x => toast(x.message)); } }, 'Verstanden')),
        field('Diktieren oder tippen', say), h('div.field'), seg, h('div.two', {}, field('Betrag in €', amt), field('Datum', day)), field(income ? 'Von wem' : 'Bei wem', who), field('Was', what), field('Konto', acc), h('div.field', {}, h('span', {}, 'Kategorie')), pick, err,
        h('div.btns', {}, h('button.btn', { onclick: () => { const t = build(); if (!t.cents) { err.textContent = 'Bitte einen Betrag angeben.'; amt.focus(); return; } if (!t.date || t.date > now()) { err.textContent = 'Bitte ein Datum bis heute angeben.'; return; } t.cat = cat; S.txs.push(t); S.lastAcc = t.acc; close(); commit(`${eur(t.cents)} · ${t.payee} eingetragen`); } }, 'Eintragen'))];
    });
  }

  // ---------- Import ----------
  const HELP = [['BW-Bank', 'Im Browser im Online-Banking anmelden (nicht in der App), Umsätze öffnen, Export „Excel (CSV-CAMT V8)“ wählen.'], ['Trade Republic', 'In der App: Profil → Kontoauszüge → Transaktionsexport → Teilen, Zeitraum wählen, Erstellen, „In Dateien sichern“.'], ['Revolut', 'Kontoauszug für das Euro-Konto erstellen und als Format Excel/CSV wählen, dann „In Dateien sichern“.'], ['PayPal', 'Auf paypal.com im Browser: Aktivitäten → Download-Symbol → Benutzerdefiniert, Format CSV, höchstens 12 Monate je Datei.']];
  function chooseAccount(st, file) {
    const src = st.source || '', key = st.product || '', hit = S.accounts.find(a => st.iban && a.iban === st.iban) || S.accounts.find(a => src && a.source === src && (a.product || '') === key);
    if (hit) return Promise.resolve(hit);
    return sheet('Zu welchem Konto gehört das?', close => {
      const free = S.accounts.filter(a => a.kind !== 'bar' && !(a.iban && st.iban) && (!src || !a.source)), name = h('input', { value: st.label || (/^DE..60050101/.test(st.iban) || !st.iban ? 'BW-Bank' : 'Konto …' + st.iban.slice(-4)), maxLength: 40 }), kind = select([['giro', 'Alltag: Girokonto, Karte, PayPal'], ['spar', 'Sparen: Tagesgeld, Verrechnungskonto']], st.kind || (src === 'traderepublic' ? 'spar' : 'giro'));
      return [h('p.mut', {}, `${file}: ${plural(st.txs.length, 'Buchung', 'Buchungen')}${st.iban ? ', ' + st.iban : ''}`), free.map(a => h('button.row', { onclick: () => { if (st.iban) a.iban = st.iban; if (src) { a.source = src; a.product = key; } close(a); } }, h('span.mid', {}, h('b', {}, a.name), h('span.mut.sm', {}, 'Vorhandenes Konto verwenden')))),
        field('Neues Konto', name), field('Art', kind), h('div.btns', {}, h('button.btn', { onclick: () => { const a = { id: uid(), name: name.value.trim() || 'Konto', kind: kind.value, source: src, product: key, iban: st.iban || '' }; S.accounts.push(a); close(a); } }, 'Konto anlegen'))];
    });
  }
  const mapping = r => sheet('Spalten zuordnen', close => {
    const o = [['', 'nicht vorhanden'], ...r.header.map((x, i) => [String(i), `${x || 'Spalte ' + (i + 1)} (${(r.sample[0] || [])[i] || 'leer'})`])], f = { date: select(o, ''), amount: select(o, ''), payee: select(o, ''), purpose: select(o, '') };
    return [h('p.mut', {}, 'Dieses Format kennt die App noch nicht. Welche Spalte ist was?'), field('Datum', f.date), field('Betrag', f.amount), field('Empfänger oder Absender', f.payee), field('Verwendungszweck', f.purpose), h('div.btns', {}, h('button.btn', { onclick: () => { if (!f.date.value || !f.amount.value) return toast('Datum und Betrag werden gebraucht.'); const m = {}; for (const k in f) if (f[k].value) m[k] = +f[k].value; close(m); } }, 'Weiter'))];
  });
  async function importFiles(files) {
    const lines = [];
    for (const f of files) try {
      const buf = await f.arrayBuffer(); let r = C.parseFile(buf, f.name, { Parser: DOMParser });
      if (r.needMapping) { const m = await mapping(r); if (!m) { lines.push([f.name, 'übersprungen']); continue; } r = C.parseFile(buf, f.name, { mapping: m }); }
      for (const st of r.stmts) {
        if (!st.txs.length && !st.anchor) { lines.push([f.name, 'keine Euro-Buchungen gefunden']); continue; }
        const a = await chooseAccount(st, f.name); if (!a) { lines.push([f.name, 'übersprungen']); continue; }
        const m = C.mergeTxs(S.txs, st.txs, a.id, r.fmt, uid), gone = new Set(m.replaced); S.txs = S.txs.filter(t => !gone.has(t.id)).concat(m.added);
        if (st.anchor && (!a.anchor || st.anchor.date >= a.anchor.date)) a.anchor = { ...st.anchor, at: Date.now() };
        lines.push([a.name, [plural(m.added.length, 'Buchung', 'Buchungen') + ' übernommen', m.dup && `${m.dup} schon vorhanden`, m.replaced.length && `${m.replaced.length} ersetzen eigene Einträge`].filter(Boolean).join(', ')]);
      }
      const rest = [r.pending && `${r.pending} noch nicht gebucht`, r.foreign && `${r.foreign} in Fremdwährung`, r.skipped && `${r.skipped} nicht lesbar`].filter(Boolean); if (rest.length) lines.push([f.name, 'Ausgelassen: ' + rest.join(', ')]);
    } catch (e) { lines.push([f.name, e.message]); }
    month = ''; await commit(); if (D) month = D.months.at(-1) || month;
    await sheet('Import fertig', close => { const miss = S.accounts.filter(a => !a.anchor && a.kind !== 'bar'); return [lines.map(l => h('p.field', {}, h('b', {}, l[0]), l[1])), miss.length > 0 && h('div.note.field', {}, 'Für „frei verfügbar“ und Prognosen fehlt noch der Kontostand:', miss.map(a => h('button.link', { onclick: () => { close(); editAccount(a); } }, a.name + ' eintragen'))), h('div.btns', {}, D.unsure.length > 0 && h('button.btn.sec', { onclick: () => { close(); sortOut(); } }, `${D.unsure.length} zuordnen`), h('button.btn', { onclick: () => close() }, 'Fertig'))]; });
  }
  const pickFiles = (cb, accept) => { const i = h('input', { type: 'file', multiple: !accept, accept: accept || '', hidden: true, onchange: () => { const f = [...i.files]; i.remove(); if (f.length) cb(f); } }); document.body.append(i); i.click(); };
  const openImport = () => sheet('Umsätze importieren', close => [h('p', {}, 'Die Dateien werden nur auf diesem Gerät gelesen. Doppelte Buchungen erkennt die App.'), HELP.map(([n, t]) => h('div.field', {}, h('b', {}, n), h('p.sm.mut', {}, t))), h('div.btns', {}, h('button.btn', { onclick: () => { pickFiles(f => { close(); importFiles(f); }); } }, 'Dateien wählen'))]);

  // Unsichere Buchungen gruppenweise zuordnen
  function sortOut() {
    const g = new Map(); for (const t of D.unsure) { const k = C.groupKey(t); g.has(k) ? g.get(k).push(t) : g.set(k, [t]); }
    const list = [...g.values()].sort((a, b) => b.length - a.length || a[0].cents - b[0].cents), first = list[0]; if (!first) return toast('Alles zugeordnet');
    const t = first.at(-1); return sheet(`Zuordnen, noch ${list.length}`, close => [h('p.big', { style: { fontSize: '1.5rem' } }, t.payee), h('p.mut', {}, `${plural(first.length, 'Buchung', 'Buchungen')}, zusammen ${eur(first.reduce((s, x) => s + x.cents, 0))}`), t.purpose && h('p.sm.mut', {}, t.purpose), catPicker('', c => { setCategory(t, c, true); close(); commit().then(() => D.unsure.length ? sortOut() : toast('Alles zugeordnet')); }), h('p.sm.mut.field', {}, 'Die Wahl gilt auch für künftige Buchungen von hier.')]);
  }

  // ---------- Diagramme ----------
  function nice(max) { const p = 10 ** Math.floor(Math.log10(max || 1)); return [1, 2, 2.5, 5, 10].map(x => x * p).find(x => x >= max) || max; }
  const kE = c => hide ? '••' : Math.abs(c) >= 1e6 ? (c / 1e5).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' T€' : Math.round(c / 100) + ' €';
  function tipOn(box, svg, W, n, xOf, text, mark) {
    const tip = h('div.tip', { hidden: true }), show = ev => { const r = svg.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * W; let b = 0; for (let i = 1; i < n; i++) if (Math.abs(xOf(i) - x) < Math.abs(xOf(b) - x)) b = i; tip.textContent = text(b); tip.hidden = false; const half = tip.offsetWidth / 2; tip.style.left = Math.max(half, Math.min(r.width - half, xOf(b) / W * r.width)) + 'px'; if (mark) mark(b); };
    svg.addEventListener('pointermove', show); svg.addEventListener('pointerdown', show); svg.addEventListener('pointerleave', () => { tip.hidden = true; if (mark) mark(-1); }); box.append(tip);
  }
  function barChart(rows) { // je Monat Einnahmen und Ausgaben
    const W = 340, H = 170, L = 44, B = 22, T = 34, top = nice(Math.max(1, ...rows.flatMap(r => [r.a, r.b]))), y = v => H - B - Math.max(0, v) / top * (H - B - T), step = (W - L) / rows.length, bw = Math.min(16, step / 2 - 4), cx = i => L + step * (i + .5);
    const bar = (x, v, c) => { const t = y(v), hh = H - B - t, r = Math.min(4, hh); return hh > 0 && sv('path', { class: 'grow', d: `M${x} ${H - B}V${t + r}Q${x} ${t} ${x + r} ${t}H${x + bw - r}Q${x + bw} ${t} ${x + bw} ${t + r}V${H - B}Z`, fill: c }); };
    const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Einnahmen und Ausgaben je Monat, Werte stehen unter Berichte in der Bilanz' }, [0, .5, 1].map(f => [sv('line', { x1: L, x2: W, y1: y(top * f), y2: y(top * f), stroke: 'var(--line)' }), sv('text', { x: L - 6, y: y(top * f) + 4, 'text-anchor': 'end' }, kE(top * f))]), rows.map((r, i) => [bar(cx(i) - bw - 1, r.a, 'var(--s1)'), bar(cx(i) + 1, r.b, 'var(--s2)'), sv('text', { x: cx(i), y: H - 6, 'text-anchor': 'middle' }, mon(r.m, { month: 'short' }))]));
    const box = h('div.chart', {}, svg); tipOn(box, svg, W, rows.length, cx, i => `${mon(rows[i].m)}\nEinnahmen ${eurR(rows[i].a)}\nAusgaben ${eurR(rows[i].b)}`);
    return [h('div.legend', {}, h('span', {}, h('i', { style: { background: 'var(--s1)' } }), 'Einnahmen'), h('span', {}, h('i', { style: { background: 'var(--s2)' } }), 'Ausgaben')), box];
  }
  function lineChart(pts, label, { split = pts.length - 1, W = 340, H = 180 } = {}) {
    const L = 50, R = 8, B = 22, T = 34, vs = pts.map(p => p.cents); const min = Math.min(0, ...vs), max = Math.max(100, ...vs), st = nice((max - min) / 3), lo = Math.floor(min / st) * st, hi = Math.ceil(max / st) * st, ticks = []; for (let v = lo; v <= hi; v += st) ticks.push(v);
    const d0 = C.toDay(pts[0].date), span = Math.max(1, C.toDay(pts.at(-1).date) - d0), x = i => L + (C.toDay(pts[i].date) - d0) / span * (W - L - R), y = v => T + (hi - v) / (hi - lo) * (H - B - T), trace = (from, to) => pts.slice(from, to + 1).map((p, i) => (i ? 'L' : 'M') + x(from + i).toFixed(1) + ' ' + y(p.cents).toFixed(1)).join(''), path = trace(0, split), fc = split < pts.length - 1;
    const dot = sv('circle', { r: 4.5, fill: 'var(--s1)', stroke: 'var(--card)', 'stroke-width': 2 }), at = i => { const k = i < 0 ? split : i; dot.setAttribute('cx', x(k)); dot.setAttribute('cy', y(pts[k].cents)); }; at(-1);
    const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${label}: von ${eur(vs[0])} auf ${eur(vs.at(-1))}` }, ticks.map(v => [sv('line', { x1: L, x2: W, y1: y(v), y2: y(v), stroke: 'var(--line)' }), sv('text', { x: L - 6, y: y(v) + 4, 'text-anchor': 'end' }, kE(v))]), sv('path', { d: `${path}L${x(split)} ${y(0)}L${x(0)} ${y(0)}Z`, fill: 'var(--s1)', opacity: .1, class: 'fadein' }), sv('path', { d: path, pathLength: 1, class: 'draw', fill: 'none', stroke: 'var(--s1)', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }), fc && [sv('line', { x1: x(split), x2: x(split), y1: T, y2: H - B, stroke: 'var(--mut)', 'stroke-width': 1 }), sv('path', { d: trace(split, pts.length - 1), class: 'fadein', fill: 'none', stroke: 'var(--s1)', 'stroke-width': 2, 'stroke-dasharray': '2 5', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }), x(split) - L > 90 && sv('text', { x: x(split), y: H - 6, 'text-anchor': 'middle' }, 'heute')], dot, (!fc || W - R - x(split) > 120 ? [0, pts.length - 1] : [0]).map((i, k) => sv('text', { x: k ? W - R : L, y: H - 6, 'text-anchor': k ? 'end' : 'start' }, dt(pts[i].date, { day: 'numeric', month: 'short', year: '2-digit' }))));
    const box = h('div.chart', {}, svg); tipOn(box, svg, W, pts.length, x, i => `${full(pts[i].date)}${i > split ? ', erwartet' : ''}\n${eur(pts[i].cents)}`, at); return box;
  }
  const catBars = (entries, period) => { const max = Math.max(1, ...entries.map(e => e[1])); return entries.map(([c, v]) => h('button.cat', { onclick: () => { fCat = c; fAcc = ''; q = ''; month = period.length === 7 ? period : 'all'; go('tx'); } }, h('span', {}, lab(c)), h('span.num.b', {}, eurR(v)), h('span.bar.sweep', { style: { width: v / max * 100 + '%' } }))); };

  // ---------- Bausteine ----------
  const line = (a, b, cls = '') => h('div.line' + cls, {}, h('span', {}, a), h('span.num', {}, b));
  const card = (title, ...k) => h('section.card', {}, title && h('h2', {}, title), k);
  const segs = (list, val, set) => h('div.seg', {}, list.map(([v, t]) => h('button', { 'aria-pressed': String(v === val), onclick: () => { set(v); render(true); } }, t)));
  const txRow = t => h('button.row', { onclick: () => openTx(t) }, ic(D.cats.get(t.id)), h('span.mid', {}, h('b', {}, t.payee || 'Ohne Namen'), h('span.mut.sm', {}, D.cats.get(t.id) + ' · ' + accName(t.acc) + (t.note ? ' · ' + t.note : ''))), h('span.num.b' + (t.cents > 0 ? '.pos' : ''), {}, signed(t.cents)));
  const budgetRows = ym => { const s = C.monthStats(S, D.cats, ym); return Object.entries(S.budgets).map(([c, b]) => { const v = Math.max(0, s.byCat[c] || 0), left = b - v; return h('button.bud', { onclick: () => editBudget(c) }, h('div.line', {}, h('b', {}, lab(c)), h('span.num', {}, `${eurR(v)} von ${eurR(b)}`)), h('div.meter' + (left < 0 ? '.over' : ''), {}, h('i.sweep', { style: { width: Math.min(100, v / b * 100) + '%' } })), h('span.sm.' + (left < 0 ? 'bad' : 'mut'), {}, left < 0 ? `⚠ ${eurR(-left)} über der Grenze` : `${eurR(left)} übrig`)); }); };

  // Ring: Anteil jedes Topfs am verplanten Geld. Antippen zeigt den Topf in der Mitte.
  function donut(parts, total) {
    const sum = parts.reduce((s, p) => s + p.size, 0), R = 62, U = 2 * Math.PI * R, shownParts = parts.filter(p => p.size > 0), gap = shownParts.length > 1 ? 2.5 : 0; let at = 0, sel = null;
    const val = h('b.num'), cap = h('span.mut.sm'), svg = sv('svg', { viewBox: '0 0 160 160', role: 'img', 'aria-label': 'Aufteilung: ' + parts.map(p => `${p.name} ${pct(p.size / sum)}`).join(', ') }), arcs = new Map(), keys = new Map();
    const show = p => { sel = p; val.textContent = eurR(p ? p.size : total); cap.textContent = p ? p.name : 'im Monat'; for (const [q, a] of arcs) a.style.opacity = !p || p === q ? 1 : .3; for (const [q, k] of keys) k.setAttribute('aria-pressed', String(p === q)); }, pick = p => show(sel === p ? null : p);
    for (const p of shownParts) { const len = p.size / sum * U, a = sv('circle', { cx: 80, cy: 80, r: R, fill: 'none', stroke: p.color, 'stroke-width': 26, 'stroke-dasharray': `${Math.max(1.5, len - gap)} ${U}`, transform: `rotate(${at / U * 360 - 90} 80 80)` }); at += len; a.addEventListener('click', () => pick(p)); arcs.set(p, a); svg.append(a); }
    if (!calm.matches && document.documentElement.classList.contains('enter') && svg.animate) { const m = sv('circle', { cx: 80, cy: 80, r: R, fill: 'none', stroke: '#fff', 'stroke-width': 30, 'stroke-dasharray': U, transform: 'rotate(-90 80 80)' }); svg.prepend(sv('mask', { id: 'ring' }, m)); const g = sv('g', { mask: 'url(#ring)' }, [...arcs.values()]); svg.append(g); m.animate([{ strokeDashoffset: U }, { strokeDashoffset: 0 }], { duration: 900, delay: 100, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'backwards' }).onfinish = () => g.removeAttribute('mask'); }
    const legend = h('div.keys', {}, parts.map(p => { const k = h('button', { onclick: () => pick(p) }, h('i.dot', { style: { background: p.color } }), h('span', {}, p.name), h('span.num.mut', {}, pct(p.size / sum))); keys.set(p, k); return k; })); show(null);
    return h('div.donut', {}, h('div.ringbox', {}, svg, h('div.mid0', {}, val, cap)), legend);
  }
  const potCard = title => {
    const ym = D.asOf.slice(0, 7), r = C.potStats(S, D.cats, D.contracts, ym, D.asOf), size = p => Math.max(0, p.budget, p.spent), col = p => `var(--c${p.color || 0})`;
    return h('section.card.full', {}, h('div.head', {}, h('h2', {}, title), h('button.link', { onclick: editIncome, 'aria-label': 'Monatsgeld ändern' }, eurR(r.income) + ' im Monat')), r.pots.some(size) && donut(r.pots.map(p => ({ name: p.name, size: size(p), color: col(p) })), r.income),
      r.pots.map(p => {
        const over = p.left < 0, open = p.mode === 'avg' && !p.basis, done = p.mode === 'auto' && !p.due && !over, val = over ? -p.left : open ? p.spent : p.left;
        const word = over ? '⚠ zu viel' : open ? 'ausgegeben' : done ? 'gebucht' : p.mode === 'auto' ? 'noch offen' : 'übrig', sub = open ? 'Betrag festlegen' : done ? 'für diesen Monat erledigt' : `${eurR(p.spent)} von ${eurR(p.budget)}` + (p.mode === 'rest' && r.days > 0 && !over ? `, ${eurR(p.left / r.days)} pro Tag` : '');
        return h('button.pot', { onclick: () => editPot(p.id) }, h('i.dot', { style: { background: col(p) } }), h('span.mid', {}, h('b', {}, p.name), h('span.mut.sm', {}, sub)), h('span.amt', {}, count(h('b.num'), 'val' + p.id, done ? p.spent : val), h('span.sm' + (over ? '.bad' : '.mut'), {}, word)), h('span.meter' + (over ? '.over' : ''), {}, h('i.sweep', { style: { width: Math.max(0, Math.min(100, p.budget > 0 ? p.spent / p.budget * 100 : p.spent > 0 ? 100 : 0)) + '%', background: over ? null : col(p) } })));
      }), h('button.link', { onclick: () => editPot() }, 'Topf anlegen'), !r.income && h('p.mut.sm', {}, 'Tippe auf den Monatsbetrag und trage ein, was dir im Monat zur Verfügung steht.'));
  };
  const editIncome = () => sheet('Monatsgeld', close => { const v = amountInput(S.potIncome || null); return [h('p.mut', {}, 'Wie viel willst du im Monat auf deine Töpfe verteilen? Leer lassen, dann nimmt die App deine erwarteten Einnahmen.'), field('Betrag in €', v), h('div.btns', {}, h('button.btn', { onclick: () => { const c = v.value.trim() ? C.parseAmount(v.value) : 0; if (c == null || c < 0) return toast('Den Betrag verstehe ich nicht.'); S.potIncome = c; close(); commit('Gespeichert'); } }, 'Speichern'))]; });
  function editPot(id) {
    const p = S.pots.find(x => x.id === id), auto = p && (p.id === 'fix' || p.id === 'spar'), rest = p && p.mode === 'rest';
    return sheet(p ? p.name : 'Neuer Topf', close => {
      const name = h('input', { value: p ? p.name : '', placeholder: 'z. B. Urlaub', maxLength: 30 }), amt = amountInput(p && p.mode === 'fix' ? p.cents : null, { placeholder: 'automatisch' }), mine = new Set(p ? p.cats : []), box = h('div.chips'), all = cats().filter(c => !['Einkommen', 'Kapitalerträge', 'Umbuchung'].includes(c) && !S.customCats.some(k => k.name === c && k.income));
      const con = h('input', { type: 'checkbox', checked: !!(p && p.contracts) });
      const draw = () => box.replaceChildren(...all.map(c => { const o = S.pots.find(x => x !== p && x.cats.includes(c)); return h('button', { 'aria-pressed': String(mine.has(c)), onclick: () => { mine.has(c) ? mine.delete(c) : mine.add(c); draw(); } }, lab(c), o && !mine.has(c) && h('span.mut.sm', {}, ' · ' + o.name)); })); draw();
      return [field('Name', name), rest ? h('p.mut.field', {}, 'Dieser Topf bekommt, was nach allen anderen übrig bleibt. Hier landen alle Ausgaben, die zu keinem anderen Topf gehören.') : [field('Betrag pro Monat in €', amt), h('p.mut.sm.field', {}, auto ? 'Leer lassen: Dann rechnet die App mit dem, was diesen Monat gebucht ist und noch erwartet wird.' : 'Leer lassen: Dann nimmt die App deinen Durchschnitt der letzten drei vollen Monate. Dafür braucht sie mindestens zwei.'),
        h('label.check', {}, con, 'Alle erkannten Verträge zählen hierher'), h('div.field', {}, h('span', {}, 'Kategorien in diesem Topf')), box],
        h('div.btns', {}, p && !rest && h('button.btn.danger', { onclick: async () => { if (await ask(`Topf ${p.name} löschen?`, 'Seine Ausgaben zählen dann zum Topf mit dem übrigen Geld. Buchungen bleiben erhalten.', 'Löschen', true)) { S.pots = S.pots.filter(x => x !== p); close(); commit('Topf gelöscht'); } } }, 'Löschen'),
          h('button.btn', { onclick: () => { const v = amt.value.trim() ? C.parseAmount(amt.value) : null; if (!name.value.trim()) return toast('Bitte einen Namen angeben.'); if (!rest && amt.value.trim() && (v == null || v < 0)) return toast('Den Betrag verstehe ich nicht.');
            const t = p || { id: uid(), cents: 0, cats: [] }; t.name = name.value.trim(); if (!p) t.color = [1, 2, 3, 4, 5, 6, 7, 8].find(n => !S.pots.some(x => x.color === n)) || 0; if (!p) S.pots.splice(S.pots.findIndex(x => x.mode === 'rest'), 0, t);
            if (!rest) { t.mode = v != null ? 'fix' : auto ? 'auto' : 'avg'; t.cents = v || 0; t.cats = [...mine]; t.contracts = con.checked; for (const x of S.pots) if (x !== t) { x.cats = x.cats.filter(c => !mine.has(c)); if (con.checked) x.contracts = false; } } close(); commit('Topf gespeichert'); } }, 'Speichern'))];
    });
  }

  // ---------- Übersicht ----------
  const accountsCard = () => card('Konten', S.accounts.map(x => h('button.row', { onclick: () => editAccount(x) }, h('span.mid', {}, h('b', {}, x.name), x.anchor && h('span.mut.sm', {}, 'Stand ' + dt(D.asOf))), h('span.num.b', {}, x.anchor ? eur(C.balanceAt(S, x, D.asOf)) : h('span.mut', {}, 'ohne Stand')))));
  function home() {
    if (!S.txs.length) return [potCard('Deine Töpfe'), accountsCard()];
    const up = C.upcoming(D.contracts, D.asOf, C.addDays(D.asOf, 21)).slice(0, 5), old = C.toDay(D.today) - C.toDay(D.asOf), ym = D.asOf.slice(0, 7), st = C.monthStats(S, D.cats, ym);
    const soon = D.contracts.filter(c => c.deadline && !c.hidden && c.deadline >= D.today && C.toDay(c.deadline) - C.toDay(D.today) <= 60), rises = D.contracts.filter(c => c.active && !c.hidden && c.cents < 0 && c.change < 0 && C.toDay(D.asOf) - C.toDay(c.last) < 45);
    const bk = S.backup ? C.toDay(D.today) - C.toDay(S.backup) : 999;
    const past = []; for (let i = 5; i >= 0; i--) { const m = C.shiftMonth(ym, -i); if (m >= D.months[0]) { const s = C.monthStats(S, D.cats, m); past.push({ m, a: s.income, b: s.expense }); } }
    return [
      old > 5 && h('div.note', {}, `Deine Daten reichen bis ${full(D.asOf)}. Alle Zahlen gelten für diesen Tag.`, h('button.link', { onclick: openImport }, 'Neue Umsätze importieren')),
      D.unsure.length > 0 && h('div.note', {}, h('b', {}, `${plural(D.unsure.length, 'Buchung', 'Buchungen')} ohne sichere Kategorie`), h('p', {}, 'Ordne sie zu, damit dein Recap stimmt.'), h('button.link', { onclick: sortOut }, 'Jetzt zuordnen')),
      soon.map(c => h('div.note', {}, h('b', {}, `${c.title}: kündbar bis ${full(c.deadline)}`))), rises.map(c => h('div.note', {}, h('b', {}, `${c.title} ist teurer geworden`), h('p', {}, `${eur(-c.cents)} statt ${eur(-(c.cents - c.change))}, ${C.intervalName(c.months)}`))),
      potCard('Deine Töpfe'),
      card(mon(ym), line('Einnahmen', eur(st.income)), line('Ausgaben', eur(st.expense)), st.saved !== 0 && line('Angelegt', eur(st.saved)), h('div.field'), barChart(past)),
      up.length > 0 && card('Demnächst', up.map(x => h('button.row', { onclick: () => editContract(x.c) }, ic(x.c.cat), h('span.mid', {}, h('b', {}, x.c.title), h('span.mut.sm', {}, x.late ? 'überfällig oder bald' : dt(x.date))), h('span.num.b' + (x.cents > 0 ? '.pos' : ''), {}, signed(x.cents))))),
      Object.keys(S.budgets).length > 0 && card('Grenzen je Kategorie', budgetRows(ym)),
      accountsCard(),
      !demo && bk > 30 && h('div.note', {}, h('b', {}, S.backup ? `Letzte Sicherung vor ${bk} Tagen` : 'Noch keine Sicherung'), h('p', {}, 'Deine Daten liegen nur auf diesem Gerät. Ohne Sicherung sind sie bei Verlust weg.'), h('button.link', { onclick: backup }, 'Verschlüsselt sichern'))
    ];
  }

  // ---------- Umsätze ----------
  function txView() {
    const out = h('div.card'), fill = () => {
      const n = C.norm(q), list = S.txs.filter(t => (month === 'all' || t.date.startsWith(month)) && (!fCat || D.cats.get(t.id) === fCat) && (!fAcc || t.acc === fAcc) && (!n || C.norm([t.payee, t.purpose, t.note, D.cats.get(t.id)].join(' ')).includes(n) || eur2.format(Math.abs(t.cents) / 100).includes(q.trim()))).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
      out.replaceChildren(); if (!list.length) return put(out, [h('p.mut', {}, 'Keine Umsätze für diese Auswahl.')]);
      put(out, [line(plural(list.length, 'Umsatz', 'Umsätze'), signed(list.reduce((s, t) => s + t.cents, 0)))]); let d = '';
      for (const t of list.slice(0, limit)) { if (t.date !== d) { d = t.date; out.append(h('p.day', {}, dt(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))); } out.append(txRow(t)); }
      if (list.length > limit) out.append(h('button.link', { onclick: () => { limit += 300; fill(); } }, 'Mehr anzeigen'));
    }; fill();
    return [h('div.filters', {}, h('input.wide', { type: 'search', value: q, placeholder: 'Suchen', 'aria-label': 'Suchen', oninput: e => { q = e.target.value; fill(); } }), select([['all', 'Gesamter Zeitraum'], ...[...D.months].reverse().map(m => [m, mon(m)])], month, { 'aria-label': 'Monat', onchange: e => { month = e.target.value; fill(); } }), select([['', 'Alle Kategorien'], ...cats()], fCat, { 'aria-label': 'Kategorie', onchange: e => { fCat = e.target.value; fill(); } }), S.accounts.length > 1 && select([['', 'Alle Konten'], ...S.accounts.map(a => [a.id, a.name])], fAcc, { className: 'wide', 'aria-label': 'Konto', onchange: e => { fAcc = e.target.value; fill(); } })), out, h('div.btns', {}, h('button.btn.sec', { onclick: openImport }, 'Umsätze importieren'))];
  }

  // ---------- Planung ----------
  function editBudget(c) {
    return sheet(c || 'Neue Grenze', close => {
      const avg = C.average(S, D.cats, D.asOf.slice(0, 7)), free = cats().filter(x => (C.CATS[x] || S.customCats.some(k => k.name === x && !k.income)) && !['Einkommen', 'Kapitalerträge', 'Umbuchung', C.SAVE].includes(x) && !(x in S.budgets)), sel = c ? null : select(free, free[0]), amt = amountInput(c ? S.budgets[c] : null), hint = h('p.mut.sm.field'), show = () => { const v = avg.byCat[c || sel.value]; hint.textContent = avg.months.length ? `Durchschnitt der letzten ${plural(avg.months.length, 'vollen Monats', 'vollen Monate')}: ${eur(v || 0)}` : 'Noch kein voller Monat zum Vergleichen.'; }; show(); if (sel) sel.addEventListener('change', show);
      return [sel && field('Kategorie', sel), field('Höchstens pro Monat in €', amt), hint, h('div.btns', {}, c && h('button.btn.danger', { onclick: () => { delete S.budgets[c]; close(); commit('Grenze entfernt'); } }, 'Entfernen'), h('button.btn', { onclick: () => { const v = C.parseAmount(amt.value); if (!(v > 0)) return toast('Bitte einen Betrag über 0 angeben.'); S.budgets[c || sel.value] = v; close(); commit('Grenze gespeichert'); } }, 'Speichern'))];
    });
  }
  function editContract(c) {
    return sheet(c.title, close => {
      const name = h('input', { value: c.name || '', placeholder: c.payee }), dl = h('input', { type: 'date', value: c.deadline || '' }), note = h('input', { value: c.note || '', placeholder: 'z. B. Kundennummer' }), txs = S.txs.filter(t => c.ids.includes(t.id)).sort((a, b) => a.date < b.date ? 1 : -1);
      const meta = x => { let m = S.contracts.find(m => c.ids.includes(m.tx)); if (!m) S.contracts.push(m = { tx: c.key }); Object.assign(m, x); close(); commit('Gespeichert'); };
      return [h('p.big.num', {}, eur(c.cents)), h('p.mut', {}, `${C.intervalName(c.months)} · ${eur(c.perMonth * 12)} im Jahr`), h('p.mut.sm', {}, c.active ? `Nächste Buchung etwa am ${full(c.next)}` : `Vermutlich beendet, letzte Buchung am ${full(c.last)}`), field('Eigener Name', name), field('Kündigen bis', dl), field('Notiz', note), h('div.field', {}, h('span', {}, 'Letzte Buchungen'), txs.slice(0, 5).map(t => line(full(t.date), eur(t.cents)))),
        h('div.btns', {}, h('button.btn.danger', { onclick: () => meta({ hidden: !c.hidden }) }, c.hidden ? 'Wieder anzeigen' : 'Kein Vertrag'), h('button.btn', { onclick: () => meta({ name: name.value.trim(), deadline: dl.value, note: note.value.trim() }) }, 'Speichern'))];
    });
  }
  function planView() {
    const tabs = segs([['budget', 'Budgets'], ['contracts', 'Verträge'], ['forecast', 'Prognose']], planTab, v => planTab = v);
    if (planTab === 'budget') {
      const n = Object.keys(S.budgets).length, pots = potCard('Töpfe im ' + mon(D.asOf.slice(0, 7), { month: 'long' }));
      return [tabs, pots, card('Grenzen je Kategorie', n ? budgetRows(D.asOf.slice(0, 7)) : h('p.mut', {}, 'Zusätzlich zu den Töpfen kannst du einzelne Kategorien begrenzen, zum Beispiel Essen gehen.'), h('div.btns', {}, h('button.btn.sec', { onclick: () => editBudget() }, 'Grenze anlegen')))];
    }
    if (planTab === 'contracts') {
      const out = D.contracts.filter(c => c.active && !c.hidden && !c.transfer && c.cents < 0), sav = D.contracts.filter(c => c.active && !c.hidden && c.transfer), inc = D.contracts.filter(c => c.active && !c.hidden && c.cents > 0), end = D.contracts.filter(c => !c.active && !c.hidden), hid = D.contracts.filter(c => c.hidden), sum = out.reduce((s, c) => s - c.perMonth, 0);
      const row = c => h('button.row', { onclick: () => editContract(c) }, ic(c.cat), h('span.mid', {}, h('b', {}, c.title), h('span.mut.sm', {}, C.intervalName(c.months) + (c.active ? ' · nächste ' + dt(c.next) : ' · zuletzt ' + full(c.last)))), h('span.num.b' + (c.cents > 0 ? '.pos' : ''), {}, signed(c.cents)));
      return [tabs, h('div.stats', {}, h('div.card', {}, h('span.mut.sm', {}, 'Pro Monat'), h('strong', {}, eur(sum))), h('div.card', {}, h('span.mut.sm', {}, 'Pro Jahr'), h('strong', {}, eur(sum * 12)))), out.length ? card('Laufend', out.map(row)) : card('', h('p.mut', {}, 'Verträge erkennt die App an regelmäßigen Buchungen. Monatliche brauchen drei, jährliche zwei Buchungen in deinen Daten.')), inc.length > 0 && card('Regelmäßige Einnahmen', inc.map(row)), sav.length > 0 && card('Regelmäßig auf Sparkonten', sav.map(row)), end.length > 0 && card('Vermutlich beendet', end.map(row)), hid.length > 0 && card('Ausgeblendet', hid.map(row))];
    }
    const f = C.forecast(S, D.cats, D.contracts, D.asOf, horizon); if (!f) return [tabs, card('', h('p', {}, 'Für die Prognose braucht die App mindestens einen Kontostand.'), h('div.btns', {}, S.accounts.filter(a => a.kind !== 'spar').map(a => h('button.btn.sec', { onclick: () => editAccount(a) }, a.name))))];
    return [tabs, segs([[1, '1 Monat'], [3, '3 Monate'], [6, '6 Monate'], [12, '1 Jahr']], horizon, v => horizon = v), card('Voraussichtlicher Kontostand', count(h('p.big'), 'fc', f.points.at(-1).cents), h('p.mut.sm.field', {}, `am ${full(f.points.at(-1).date)}, heute ${eurR(f.points[0].cents)}`), lineChart(f.points, 'Voraussichtlicher Kontostand'), line('Tiefster Stand', `${eurR(f.low.cents)} am ${dt(f.low.date)}`, '.field'), f.low.cents < 0 && h('p.bad.sm', {}, '⚠ Das Konto könnte ins Minus rutschen.')),
      card('So wird gerechnet', line('Regelmäßige Einnahmen', eurR(f.events.filter(e => e.cents > 0).reduce((s, e) => s + e.cents, 0))), line('Verträge', eurR(f.events.filter(e => e.cents < 0).reduce((s, e) => s + e.cents, 0))), line('Übrige Ausgaben pro Tag', eurR(f.perDay)), h('p.mut.sm.field', {}, (f.basis.length ? `Übrige Ausgaben sind der Durchschnitt aus ${f.basis.map(m => mon(m, { month: 'long' })).join(', ')}. ` : 'Für die übrigen Ausgaben fehlt noch ein voller Monat. ') + 'Unregelmäßige Einnahmen und Kursgewinne sind nicht enthalten.'))];
  }

  // ---------- Berichte ----------
  function reports() {
    const tabs = segs([['recap', 'Recap'], ['balance', 'Bilanz'], ['worth', 'Vermögen']], repTab, v => repTab = v), years = [...new Set(D.months.map(m => m.slice(0, 4)))].reverse(); if (!D.months.length && repTab !== 'worth') return [tabs, card('', h('p.mut', {}, 'Noch keine Umsätze.'))];
    if (repTab === 'recap') {
      if (!D.months.includes(repPeriod) && !years.includes(repPeriod)) repPeriod = D.months.at(-1);
      const r = C.recap(S, D.cats, D.contracts, repPeriod), yr = repPeriod.length === 4, name = yr ? repPeriod : mon(repPeriod), prev = yr ? r.prev : mon(r.prev, { month: 'long' }), un = D.unsure.filter(t => t.date.startsWith(repPeriod)).length, diff = r.b ? r.a.expense - r.b.expense : 0;
      return [tabs, h('div.filters', {}, select([...[...D.months].reverse().map(m => [m, mon(m)]), ...years.map(y => [y, 'Jahr ' + y])], repPeriod, { className: 'wide', 'aria-label': 'Zeitraum', onchange: e => { repPeriod = e.target.value; render(true); } })),
        h('section.card.dark', {}, h('p.mut', {}, `Dein Recap ${name}`), count(h('p.big'), 'net', r.a.net, x => eur(Math.round(x))), h('p', {}, r.a.net >= 0 ? 'mehr eingenommen als ausgegeben' + (r.rate != null ? `, das sind ${pct(r.rate)} deiner Einnahmen` : '') : 'mehr ausgegeben als eingenommen'), repPeriod === (yr ? D.asOf.slice(0, 4) : D.asOf.slice(0, 7)) && h('p.mut.sm', {}, `Zwischenstand bis ${dt(D.asOf)}`)),
        un > 0 && h('div.note', {}, `${plural(un, 'Buchung ist', 'Buchungen sind')} noch nicht sicher zugeordnet.`, h('button.link', { onclick: sortOut }, 'Jetzt zuordnen')),
        h('div.stats', {}, [['Eingenommen', r.a.income], ['Ausgegeben', r.a.expense], ['Davon Verträge', r.fixed], ['Angelegt', r.a.saved]].map(([l, v]) => h('div.card', {}, h('span.mut.sm', {}, l), count(h('strong'), l, v)))),
        card('Wohin das Geld ging', catBars(r.top, repPeriod)), Object.keys(r.a.inCat).length > 0 && card('Woher es kam', Object.entries(r.a.inCat).sort((a, b) => b[1] - a[1]).map(([c, v]) => line(lab(c), eurR(v)))),
        card('Auffällig', r.b && line(`Ausgaben gegenüber ${prev}`, (diff > 0 ? '+' : '') + eurR(diff)), r.b && r.changes.filter(x => Math.abs(x.diff) >= 2000).slice(0, 3).map(x => line(lab(x.cat), (x.diff > 0 ? '+' : '') + eurR(x.diff))), r.biggest && line(`Größte Ausgabe: ${r.biggest.payee}`, eurR(-r.biggest.cents)), r.frequent && line(`Am häufigsten: ${r.frequent.name}, ${r.frequent.n}-mal`, eurR(r.frequent.cents)), !yr && r.b && r.newContracts.map(c => line(`Neu regelmäßig: ${c.title}`, eur(c.cents))))];
    }
    if (repTab === 'balance') {
      if (!years.includes(repYear)) repYear = years[0]; const ms = D.months.filter(m => m.startsWith(repYear)), y = C.periodStats(S, D.cats, repYear), th = t => h('th', { scope: 'col' }, t);
      return [tabs, h('div.filters', {}, select(years.map(v => [v, 'Jahr ' + v]), repYear, { className: 'wide', 'aria-label': 'Jahr', onchange: e => { repYear = e.target.value; render(true); } })), card('Monat für Monat', h('div.scroll', {}, h('table', {}, h('thead', {}, h('tr', {}, th('Monat'), th('Ein'), th('Aus'), th('Übrig'), th('Anlage'))), h('tbody', {}, ms.map(m => { const s = C.monthStats(S, D.cats, m); return h('tr', {}, h('td', {}, mon(m, { month: 'short' })), h('td', {}, eurR(s.income)), h('td', {}, eurR(s.expense)), h('td' + (s.net < 0 ? '.bad' : ''), {}, eurR(s.net)), h('td', {}, eurR(s.saved))); })), h('tfoot', {}, h('tr', {}, h('td', {}, 'Summe'), h('td', {}, eurR(y.income)), h('td', {}, eurR(y.expense)), h('td', {}, eurR(y.net)), h('td', {}, eurR(y.saved)))))), h('p.mut.sm.field', {}, '„Übrig“ enthält, was du angelegt hast. Umbuchungen zwischen deinen Konten zählen nicht mit.')),
        card('Ausgaben nach Kategorie', h('div.scroll', {}, h('table', {}, h('thead', {}, h('tr', {}, th('Kategorie'), th('Jahr'), th('Ø Monat'))), h('tbody', {}, Object.entries(y.byCat).sort((a, b) => b[1] - a[1]).map(([c, v]) => h('tr', {}, h('td', {}, c), h('td', {}, eurR(v)), h('td', {}, eurR(v / ms.length))))))))];
    }
    const w = C.netWorth(S, D.asOf), pts = D.months.slice(-13).map(m => { const e = m + '-' + C.lastOfMonth(m), date = e > D.asOf ? D.asOf : e; return { date, cents: C.netWorth(S, date).total }; });
    return [tabs, card('Vermögen', count(h('p.big'), 'worth', w.total), h('p.mut.sm.field', {}, 'Konten plus eigene Werte, Stand ' + full(D.asOf)), pts.length > 1 && lineChart(pts, 'Vermögen'), h('p.mut.sm.field', {}, 'Ältere Monate sind nur so vollständig wie die importierten Umsätze.')), card('Konten', S.accounts.filter(a => a.anchor).map(a => line(a.name, eur(C.balanceAt(S, a, D.asOf)))), line('Summe', eur(w.accounts), '.total')), card('Depot, Kredite und andere Werte', S.assets.map(a => h('button.row', { onclick: () => editAsset(a) }, h('span.mid', {}, h('b', {}, a.name), h('span.mut.sm', {}, a.values.length ? 'Stand ' + full(a.values.reduce((x, v) => v.date > x ? v.date : x, '')) : '')), h('span.num.b', {}, eur(C.assetAt(a, D.asOf))))), h('p.mut.sm.field', {}, 'Den Depotwert trägst du selbst ein. Kurse abzurufen hieße, eine Verbindung nach außen aufzubauen.'), h('div.btns', {}, h('button.btn.sec', { onclick: () => editAsset() }, 'Wert hinzufügen')))];
  }
  const editAsset = a => sheet(a ? a.name : 'Wert hinzufügen', close => { const n = h('input', { value: a ? a.name : '', placeholder: 'z. B. Depot' }), v = amountInput(a ? C.assetAt(a, D.today) : null), d = h('input', { type: 'date', value: D.today, max: D.today }); return [field('Name', n), field('Wert in €, Schulden mit Minus', v), field('Stand vom', d), h('div.btns', {}, a && h('button.btn.danger', { onclick: () => { S.assets = S.assets.filter(x => x !== a); close(); commit('Entfernt'); } }, 'Entfernen'), h('button.btn', { onclick: () => { const c = C.parseAmount(v.value); if (c == null || !n.value.trim() || !d.value) return toast('Bitte Name, Wert und Datum angeben.'); if (!a) S.assets.push(a = { id: uid(), values: [] }); a.name = n.value.trim(); a.values = a.values.filter(x => x.date !== d.value).concat({ date: d.value, cents: c }); close(); commit('Gespeichert'); } }, 'Speichern'))]; });
  const editAccount = a => sheet(a ? a.name : 'Konto anlegen', close => {
    const n = h('input', { value: a ? a.name : '', placeholder: 'z. B. BW-Bank', maxLength: 40 }), cur = a && a.anchor ? C.balanceAt(S, a, D.today) : null, b = amountInput(cur), k = a && a.kind === 'bar' ? null : select([['giro', 'Alltag: Girokonto, Karte, PayPal'], ['spar', 'Sparen: Tagesgeld, Verrechnungskonto']], a ? a.kind : 'giro');
    return [field('Name', n), k && field('Art', k), field('Kontostand heute in €', b), h('p.mut.sm.field', {}, 'Sparkonten zählen zum Vermögen, aber nicht zum frei verfügbaren Geld.'), h('div.btns', {}, a && a.kind !== 'bar' && h('button.btn.danger', { onclick: async () => { if (await ask(`${a.name} löschen?`, `Das Konto und seine ${S.txs.filter(t => t.acc === a.id).length} Buchungen werden entfernt.`, 'Löschen', true)) { S.txs = S.txs.filter(t => t.acc !== a.id); S.accounts = S.accounts.filter(x => x !== a); close(); commit('Konto gelöscht'); } } }, 'Löschen'), h('button.btn', { onclick: () => { const c = C.parseAmount(b.value); if (b.value.trim() && c == null) return toast('Den Betrag verstehe ich nicht.'); if (!a) S.accounts.push(a = { id: uid(), source: '', iban: '' }); a.name = n.value.trim() || 'Konto'; if (k) a.kind = k.value; if (c != null && c !== cur) a.anchor = { date: now(), cents: c, at: Date.now() }; close(); commit('Gespeichert'); } }, 'Speichern'))];
  });

  // ---------- Einstellungen, Sicherung ----------
  async function backup() {
    const box = await Store.read(), name = `${NAME.toLowerCase()}-sicherung-${now()}.json`, file = new File([JSON.stringify(box)], name, { type: 'application/json' });
    try { if (matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file] }); else { const a = h('a', { href: URL.createObjectURL(file), download: name }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 60000); } } catch (e) { if (e.name !== 'AbortError') toast('Sicherung fehlgeschlagen: ' + e.message); return; }
    S.backup = now(); commit('Sicherung erstellt. Sie öffnet sich nur mit deinem Passwort.');
  }
  // Ziffernfeld, auch per Tastatur bedienbar. full(pin) läuft nach der sechsten Ziffer; ein Fehler daraus wird angezeigt.
  function pinPad(text, full) {
    let v = '', busy = false; const dots = h('div.dots', { role: 'img' }), msg = h('p.bad.sm', { role: 'alert' }), head = h('p.pinhead', { role: 'status' }, text);
    const draw = () => { dots.replaceChildren(...Array.from({ length: 6 }, (_, i) => h('i' + (i < v.length ? '.on' : '')))); dots.setAttribute('aria-label', v.length + ' von 6 Ziffern eingegeben'); };
    const press = async d => { if (busy) return; msg.textContent = ''; box.classList.remove('shake'); v = d === '<' ? v.slice(0, -1) : v + d; draw(); if (v.length < 6) return; busy = true; box.classList.add('busy'); const pin = v; await new Promise(r => setTimeout(r, 60)); try { const next = await full(pin); if (next) head.textContent = next; } catch (e) { msg.textContent = e.message; box.classList.add('shake'); } v = ''; busy = false; box.classList.remove('busy'); draw(); };
    const key = (d, label) => h('button', { 'aria-label': label, onclick: () => press(d) }, d === '<' ? icon('M9 5h12v14H9l-7-7z|M12 9l6 6|M18 9l-6 6') : d), box = h('div.pin', {}, head, dots, msg, h('div.pad', {}, [...'123456789'].map(d => key(d)), h('span'), key('0'), key('<', 'Letzte Ziffer löschen')));
    const type = e => { if (!box.isConnected) return document.removeEventListener('keydown', type); if (e.ctrlKey || e.metaKey || e.altKey) return; if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('<'); }; setTimeout(() => document.addEventListener('keydown', type));
    draw(); return box;
  }
  const weakPin = p => /^(\d)\1+$/.test(p) || '01234567890'.includes(p) || '09876543210'.includes(p);
  // Das Passwort wird gebraucht, um den Datenschlüssel für die PIN zu verpacken. Direkt nach der Eingabe ist es schon bekannt.
  const setupPin = known => sheet('PIN festlegen', close => {
    const body = h('div'), pad = pw => { let first = ''; body.replaceChildren(pinPad('Wähle eine sechsstellige PIN', async pin => {
      if (!first) { if (weakPin(pin)) throw new Error('Diese PIN ist zu leicht zu erraten.'); first = pin; return 'PIN wiederholen'; }
      if (pin !== first) { first = ''; body.querySelector('.pinhead').textContent = 'Wähle eine sechsstellige PIN'; throw new Error('Die PINs sind verschieden. Bitte noch einmal von vorn.'); }
      await Store.setPin(pw, pin); close(true); if (S.noPin) { S.noPin = false; commit(); } toast('PIN aktiv. Dein Passwort brauchst du weiter für Sicherungen.');
    }), h('p.sm.mut.field', {}, 'Die PIN gilt nur auf diesem Gerät. Nach 5 falschen Eingaben hilft nur dein Passwort, und auch Sicherungen öffnet nur das Passwort. Merk es dir also weiterhin.')); };
    if (known) pad(known); else { const p = h('input', { type: 'password', autocomplete: 'current-password' }), err = h('p.bad.sm', { role: 'alert' }), b = h('button.btn', {}, 'Weiter'); b.type = 'submit'; body.append(h('form', { onsubmit: async ev => { ev.preventDefault(); b.disabled = true; err.textContent = ''; try { await Store.check(p.value); pad(p.value); } catch (e) { err.textContent = e.message; b.disabled = false; } } }, field('Dein Passwort', p), err, h('div.btns', {}, b))); }
    return [body];
  });
  // Nach dem Entsperren per Passwort einmal anbieten; wer ablehnt, findet die PIN in den Einstellungen
  const offerPin = async pw => { if (!S || demo || S.noPin || Store.pinSet) return; if (!await setupPin(pw) && S && !Store.pinSet) { S.noPin = true; commit('Du kannst die PIN jederzeit in den Einstellungen festlegen.'); } };
  const restore = () => pickFiles(async ([f]) => { let box; try { box = JSON.parse(await f.text()); } catch { } if (!Store.valid(box)) return toast('Das ist keine Sicherung dieser App.');
    sheet('Sicherung laden', close => { const p = h('input', { type: 'password', autocomplete: 'current-password' }), err = h('p.bad.sm', { role: 'alert' }), b = h('button.btn', { onclick: async () => { b.disabled = true; try { const s = await Store.restore(box, p.value); month = ''; close(); start(s, false); toast('Sicherung geladen'); await Store.hasPin(); offerPin(p.value); } catch (e) { err.textContent = e.message; b.disabled = false; } } }, 'Laden und ersetzen'); return [h('p', {}, 'Der Inhalt der Sicherung ersetzt alles, was jetzt auf diesem Gerät in der App liegt.'), field('Passwort der Sicherung', p), err, h('div.btns', {}, b)]; }); }, '.json,application/json');
  const changePw = () => sheet('Passwort ändern', close => { const a = h('input', { type: 'password', autocomplete: 'new-password' }), b = h('input', { type: 'password', autocomplete: 'new-password' }), go = h('button.btn', { onclick: async () => { if (a.value.length < 10) return toast('Mindestens 10 Zeichen.'); if (a.value !== b.value) return toast('Die Passwörter sind verschieden.'); go.disabled = true; try { const had = Store.pinSet; await Store.changePassword(a.value, S); close(); toast('Geändert. Ältere Sicherungen behalten das alte Passwort.'); if (had) setupPin(a.value); } catch (e) { go.disabled = false; toast(e.message); } } }, 'Ändern'); return [field('Neues Passwort', a), field('Wiederholen', b), h('div.btns', {}, go)]; });
  const settings = () => sheet('Einstellungen', close => { const looks = h('div.seg'), drawLooks = () => looks.replaceChildren(...[['auto', 'Automatisch'], ['light', 'Hell'], ['dark', 'Dunkel']].map(([v, t]) => h('button', { 'aria-pressed': String(themePref() === v), onclick: () => { const swap = () => { theme(v); drawLooks(); }; document.startViewTransition && !calm.matches ? document.startViewTransition(swap) : swap(); } }, t))); drawLooks(); const row = (t, s, f) => h('button.row', { onclick: () => { close(); f(); } }, h('span.mid', {}, h('b', {}, t), s && h('span.mut.sm', {}, s))); return [h('div.field', {}, h('span', {}, 'Aussehen'), looks), row('Umsätze importieren', 'BW-Bank, Trade Republic, Revolut, PayPal', openImport), row('Konto anlegen', '', () => editAccount()), !demo && [row('Verschlüsselt sichern', 'Auch für den Wechsel zwischen iPhone und Computer', backup), row('Sicherung laden', 'Ersetzt die Daten auf diesem Gerät', restore), row(Store.pinSet ? 'PIN ändern' : 'PIN festlegen', 'Zum schnellen Entsperren auf diesem Gerät', () => setupPin()), Store.pinSet && row('PIN entfernen', 'Danach entsperrt wieder das Passwort', async () => { try { await Store.dropPin(); S.noPin = true; commit('PIN entfernt'); } catch (e) { toast(e.message); } }), row('Passwort ändern', 'Schützt deine Daten und Sicherungen', changePw), row('Sperren', '', lock), row('Alles löschen', 'Entfernt alle Daten von diesem Gerät', async () => { if (await ask('Wirklich alles löschen?', 'Alle Daten auf diesem Gerät werden entfernt. Nur eine Sicherung bringt sie zurück.', 'Alles löschen', true)) { await Store.wipe(); location.reload(); } })],
    h('div.note.field', {}, h('b', {}, 'Privatsphäre'), h('p', {}, 'Es gibt kein Benutzerkonto, keine Werbung und keine Auswertung deiner Nutzung. Der Browser blockiert für diese App jeden Datenabruf nach außen. Gespeichert wird nur verschlüsselt.'))]; });
  const lock = () => location.reload();

  // ---------- Rahmen ----------
  const NAV = [['home', 'Übersicht', 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z'], ['tx', 'Umsätze', 'M8 6h13|M8 12h13|M8 18h13|M3 6h.01|M3 12h.01|M3 18h.01'], ['+'], ['plan', 'Planung', 'M12 3a9 9 0 1 0 9 9h-9z|M16 3.5A9 9 0 0 1 20.500 8H16z'], ['reports', 'Berichte', 'M4 20V10|M10 20V4|M16 20v-7|M21 20H3']];
  const TITLE = { home: 'Übersicht', tx: 'Umsätze', plan: 'Planung', reports: 'Berichte' };
  function go(v) { view = v; limit = 150; render(true); scrollTo(0, 0); }
  function render(enter) {
    document.documentElement.classList.toggle('enter', !!enter);
    const y = scrollY, isHome = view === 'home';
    $('#app').replaceChildren(put(h('div'), [h('header.head0', {}, h('div.in', {}, bar(TITLE[view]))), isHome && hero(), h('div.wrap' + (isHome ? '.wide' : ''), {}, demo && h('div.banner', {}, 'Beispieldaten, nichts wird gespeichert', h('button', { onclick: lock }, 'Beenden')), h('main.stack', {}, { home, tx: txView, plan: planView, reports }[view]()))]));
    $('nav').hidden = false; $('nav').replaceChildren(...NAV.map(([v, t, d]) => v === '+' ? h('button.plus', { 'aria-label': 'Eintragen', onclick: () => openEntry() }, h('span', {}, icon('M12 5v14|M5 12h14'))) : h('button', { 'aria-current': view === v ? 'page' : null, onclick: () => { if (v === 'tx') { fCat = ''; q = ''; } go(v); } }, icon(d), t))); scrollTo(0, y);
  }
  function start(state, isDemo) { S = state; demo = isDemo; for (const k of ['assets', 'customCats', 'contracts', 'rules']) S[k] = S[k] || []; if (!S.pots) S.pots = C.defaultPots(); S.pots.forEach((x, i) => { if (x.color == null) x.color = i < 8 ? i + 1 : 0; }); shown.clear(); derive(); view = 'home'; render(true); scrollTo(0, 0); }

  async function gate(usePw, note) {
    const app = $('#app'); $('nav').hidden = true;
    if (!globalThis.crypto || !crypto.subtle || !globalThis.indexedDB) { app.replaceChildren(h('div.gate', {}, h('h1', {}, NAME), h('p', {}, 'Dieser Browser kann die Daten hier nicht verschlüsseln. Öffne die App über ihre https-Adresse oder in einem aktuellen Browser.'))); return; }
    let box, pin; try { box = await Store.read(); pin = await Store.hasPin(); } catch (e) { app.replaceChildren(h('div.gate', {}, h('h1', {}, NAME), h('p', {}, 'Der Speicher dieses Browsers ist gesperrt. Im privaten Modus funktioniert die App nicht.'))); return; }
    if (pin && !usePw) return app.replaceChildren(h('div.gate', {}, h('h1', {}, NAME), pinPad('PIN eingeben', async v => { try { start(await Store.unlockPin(v), false); } catch (e) { if (!e.gone) throw e; await gate(true, e.message); } }), h('div.btns', {}, h('button.btn.sec', { onclick: () => gate(true) }, 'Mit Passwort entsperren'))));
    const pw = h('input', { type: 'password', autocomplete: box ? 'current-password' : 'new-password', name: 'password' }), pw2 = h('input', { type: 'password', autocomplete: 'new-password' }), err = h('p.bad.sm.field', { role: 'alert' }, note), btn = h('button.btn', {}, box ? 'Entsperren' : 'Einrichten'); btn.type = 'submit';
    const submit = async ev => { ev.preventDefault(); err.textContent = ''; if (!box && pw.value.length < 10) return err.textContent = 'Bitte mindestens 10 Zeichen, zum Beispiel vier zufällige Wörter.'; if (!box && pw.value !== pw2.value) return err.textContent = 'Die Passwörter sind verschieden.'; btn.disabled = true; try { let s; if (box) s = await Store.unlock(pw.value); else { s = fresh(); await Store.create(pw.value, s); if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } start(s, false); offerPin(pw.value); } catch (e) { err.textContent = e.message; btn.disabled = false; pw.select(); } };
    const ios = /iPhone|iPad/.test(navigator.userAgent), web = ios && !navigator.standalone;
    app.replaceChildren(put(h('div'), [h('div.gate', {}, h('h1', {}, NAME), h('p.mut', {}, box ? 'Deine Daten sind verschlüsselt.' : 'Dein Geld im Blick. Alles bleibt verschlüsselt auf diesem Gerät.'), web && !box && h('div.note.field', {}, h('b', {}, 'Zuerst auf den Home-Bildschirm'), h('p', {}, 'Tippe in Safari auf Teilen und dann auf „Zum Home-Bildschirm“. Öffne die App von dort und richte sie dort ein. Safari und Home-Bildschirm haben getrennte Speicher.')),
      h('form', { onsubmit: submit }, field(box ? 'Passwort' : 'Neues Passwort', pw), !box && field('Passwort wiederholen', pw2), !box && h('p.sm.mut.field', {}, 'Ohne dieses Passwort kommt niemand an die Daten, auch du nicht. Es lässt sich nicht zurücksetzen. Zum täglichen Entsperren legst du danach eine PIN fest.'), err, h('div.btns', {}, btn)), pin && h('div.btns', {}, h('button.btn.sec', { onclick: () => gate() }, 'Mit PIN entsperren')), h('div.btns', {}, h('button.btn.sec', { onclick: () => start(demoState(now()), true) }, 'Mit Beispieldaten ansehen'), !box && h('button.btn.sec', { onclick: restore }, 'Sicherung laden')))]));
  }

  // Sperre nach 5 Minuten im Hintergrund, außerdem Inhalt für die App-Vorschau abdecken
  let away = 0; document.addEventListener('visibilitychange', () => { document.documentElement.classList.toggle('away', document.hidden); if (document.hidden) away = Date.now(); else if (S && !demo && away && Date.now() - away > 3e5) lock(); });
  let idle = Date.now(); for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => idle = Date.now(), { passive: true }); setInterval(() => { if (S && !demo && Date.now() - idle > 9e5) lock(); }, 3e4);
  if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === 'localhost') navigator.serviceWorker.register('sw.js').catch(() => {});
  let wide = innerWidth; addEventListener('resize', () => { if (S && view === 'home' && innerWidth !== wide && !document.querySelector('dialog[open]')) { wide = innerWidth; render(); } });
  gate();
})();
