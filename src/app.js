(() => {
  'use strict';
  const NAME = '__NAME__', C = Core, $ = s => document.querySelector(s);
  const now = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  let S = null, demo = false, D = null, view = 'home', month = '', planTab = 'budget', repTab = 'recap', repPeriod = '', repYear = '', horizon = 3, hide = false, q = '', fCat = '', fAcc = '', fTag = '', calMonth = '', calDay = '', limit = 150, unsaved = '', openDraft = null, locking = false;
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
  function toast(t, ms = 3800) { document.querySelectorAll('.toast').forEach(x => x.remove()); const e = h('div.toast', { role: 'status' }); (document.querySelector('dialog[open]') || document.body).append(e); e.textContent = t; setTimeout(() => e.remove(), ms); }

  // ---------- Hell und dunkel (einzige Angabe, die unverschlüsselt liegt) ----------
  const dark = matchMedia('(prefers-color-scheme:dark)'), themePref = () => { try { return localStorage.getItem('berry-theme') || 'auto'; } catch { return 'auto'; } };
  function theme(v) { if (v) try { localStorage.setItem('berry-theme', v); } catch { } const p = themePref(), t = p === 'auto' ? (dark.matches ? 'dark' : 'light') : p; document.documentElement.dataset.theme = t; $('meta[name=theme-color]').content = t === 'dark' ? '#0f1014' : '#ffffff'; }
  dark.addEventListener('change', () => theme()); theme();

  // ---------- Bewegung ----------
  // Bei "Bewegung reduzieren" steht alles sofort im Endzustand.
  const calm = matchMedia('(prefers-reduced-motion:reduce)'), shown = new Map();
  function count(e, key, to, fmt = eurR) { // zählt vom zuletzt gezeigten Wert zum neuen
    const from = shown.get(key) || 0; shown.set(key, to); e.textContent = fmt(to); if (calm.matches || hide || from === to) return e;
    const t0 = performance.now(), step = t => { const p = Math.min(1, Math.max(0, (t - t0) / 450)); e.textContent = fmt(p < 1 ? from + (to - from) * (1 - (1 - p) ** 4) : to); if (p < 1 && (e.isConnected || t - t0 < 100)) requestAnimationFrame(step); }; requestAnimationFrame(step); return e;
  }
  // ---------- Kopfbereich ----------
  const bar = title => h('div.top', {}, h('h1', {}, title), h('div', {}, h('button.icon', { 'aria-label': hide ? 'Beträge zeigen' : 'Beträge verbergen', onclick: () => { hide = !hide; render(); } }, icon(hide ? 'M3 3l18 18|M10 5.200A10 10 0 0 1 22 12a14 14 0 0 1-3 3.700|M6.500 6.800A14 14 0 0 0 2 12s4 7 10 7a10 10 0 0 0 4.500-1.100' : 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z|M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z')), h('button.icon', { 'aria-label': 'Einstellungen', onclick: settings }, icon('M4 7h10|M18 7h2|M4 17h2|M10 17h10|M16 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4z|M8 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4z'))));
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
    const today = now(), last = [...S.txs.map(t => t.date), ...S.accounts.filter(a => a.anchor).map(a => a.anchor.date)].reduce((a, b) => b > a ? b : a, ''), asOf = last && last < today ? last : today, latest = new Map();
    for (const t of S.txs) if (t.fmt !== 'hand' && t.date > (latest.get(t.acc) || '')) latest.set(t.acc, t.date);
    const newest = [...latest.values()].sort().at(-1); // ruhige Konten gelten als aktuell, wenn sie kürzlich importiert wurden
    const stale = S.accounts.filter(a => latest.has(a.id) && C.toDay(today) - C.toDay([a.imported || newest, latest.get(a.id)].sort()[1]) > 14).map(a => `${a.name} bis ${full(latest.get(a.id))}`);
    // Oft vorkommende Themen bekommen von selbst eine Kategorie, der Hinweis auf der Übersicht macht es rückgängig
    let k = C.categorize(S), ideas = C.newThemes(S, k); const ready = ideas.filter(x => x.ready); if (ready.length) { for (const x of ready) C.addTheme(S, x); k = C.categorize(S); ideas = ideas.filter(x => !x.ready); }
    const found = C.detectContracts(S, k, asOf), planned = C.plannedItems(S, found, asOf), contracts = [...found, ...planned], v = C.spread(S, k); // S, C: aufgeteilte Buchungen als einzelne, nur für Auswertungen
    D = { today, asOf, stale, ideas, cats: k, S: v.state, C: v.cats, planned, contracts, av: C.available(S, contracts, asOf), months: C.months(S), unsure: S.txs.filter(t => k.unsure.has(t.id)) };
    if (!month || month !== 'all' && !D.months.includes(month)) month = D.months.at(-1) || today.slice(0, 7);
  }
  // Erfolg wird erst gemeldet, wenn wirklich gespeichert ist. Ein Fehler bleibt sichtbar, bis es klappt.
  async function commit(msg) { derive(); render(); if (demo || await persist()) { if (msg) toast(msg); return true; } return false; }
  async function persist() { try { await Store.save(S); if (unsaved) { unsaved = ''; render(); } return true; } catch (e) { unsaved = e.message; render(); toast('Nicht gespeichert: ' + e.message, 9000); return false; } }
  const fresh = () => ({ v: 1, accounts: [{ id: uid(), name: 'Bargeld', kind: 'bar', source: 'bar', iban: '' }], txs: [], rules: [], budgets: {}, contracts: [], assets: [], customCats: [], pots: C.defaultPots(), backup: '', planned: [], goals: [] });

  // ---------- Dialoge ----------
  function sheet(title, build) {
    return new Promise(res => {
      let out; const d = h('dialog', { 'aria-label': title, onclose: () => { d.remove(); res(out); } }), close = v => { out = v; d.close(); };
      d.append(h('div.top', {}, h('h2', {}, title), h('button.icon', { 'aria-label': 'Schließen', onclick: () => close() }, '✕'))); put(d, [build(close)]);
      // Schließt nur beim Tippen außerhalb, nicht in den Lücken zwischen den Feldern
      d.addEventListener('click', e => { if (e.target !== d) return; const r = d.getBoundingClientRect(); if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) close(); }); document.body.append(d); d.showModal();
    });
  }
  const field = (label, input) => h('label.field', {}, h('span', {}, label), input);
  const select = (opts, val, p = {}) => { const s = h('select', p, opts.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return h('option', { value: v }, t); })); s.value = val; return s; };
  const ask = (title, text, yes, danger) => sheet(title, close => [h('p', {}, text), h('div.btns', {}, h('button.btn.sec', { onclick: () => close(false) }, 'Abbrechen'), h('button.btn' + (danger ? '.danger' : ''), { onclick: () => close(true) }, yes))]);
  const amountInput = (cents, p = {}) => h('input', { inputMode: 'decimal', value: cents == null ? '' : (cents / 100).toFixed(2).replace('.', ','), placeholder: '0,00', ...p });
  // Zeigt zuerst die Auswahl und die häufigsten Kategorien, der Rest liegt hinter "Alle Kategorien"
  function catPicker(val, onpick, open) {
    const n = {}; for (const c of D.cats.values()) n[c] = (n[c] || 0) + 1;
    const top = [...new Set([...Object.keys(n).sort((a, b) => n[b] - n[a]).slice(0, 4), 'Lebensmittel', 'Essen gehen', 'Shopping', 'Tanken', 'Drogerie'])].slice(0, 6), box = h('div.chips', { role: 'group', 'aria-label': 'Kategorie' });
    const pick = c => { val = c; onpick(c); for (const b of box.children) if (b.dataset.c) b.setAttribute('aria-pressed', String(b.dataset.c === c)); };
    const draw = () => box.replaceChildren(...(open ? cats() : [...new Set([val, ...top].filter(Boolean))]).map(c => { const b = h('button', { 'aria-pressed': String(c === val), onclick: () => pick(c) }, lab(c)); b.dataset.c = c; return b; }),
      open ? h('button', { onclick: async () => { const c = await newCat(); if (c) { val = c; onpick(c); draw(); } } }, '＋ Neue Kategorie') : h('button', { 'aria-expanded': 'false', onclick: () => { open = true; draw(); box.children[0].focus(); } }, 'Alle Kategorien'));
    draw(); return box;
  }
  const newCat = () => sheet('Neue Kategorie', close => { const n = h('input', { maxLength: 30, placeholder: 'z. B. Haustier' }), i = h('input', { type: 'checkbox' }); return [field('Name', n), h('label.check', {}, i, 'Das ist eine Einnahme'), h('div.btns', {}, h('button.btn', { onclick: () => { const v = n.value.trim(); if (!v) return; if (!cats().includes(v)) S.customCats.push({ name: v, income: i.checked }); close(v); } }, 'Anlegen'))]; });

  function setCategory(t, cat, all) {
    if (all) { const key = C.groupKey(t), match = key.slice(1), sign = Math.sign(t.cents); for (const x of S.txs) if (C.groupKey(x) === key) delete x.cat; S.rules = S.rules.filter(r => !(r.match === match && r.sign === sign)); S.rules.push({ match, sign, cat }); }
    t.cat = cat;
  }
  const editCat = name => sheet(name, close => {
    const n = h('input', { value: name, maxLength: 30 }), c = S.customCats.find(x => x.name === name), used = S.txs.filter(t => D.cats.get(t.id) === name).length;
    return [field('Name', n), h('p.sm.mut.field', {}, `${plural(used, 'Buchung', 'Buchungen')} in dieser Kategorie.${c && c.auto ? ' Neue Buchungen dieser Art kommen von selbst dazu.' : ''}`), h('div.btns', {}, h('button.btn.danger', { onclick: () => { C.removeCat(S, name); close(); commit('Kategorie entfernt, Buchungen neu eingeordnet'); } }, 'Entfernen'),
      h('button.btn', { onclick: () => { const v = n.value.trim(); if (!v) return toast('Bitte einen Namen angeben.'); if (v !== name && cats().includes(v)) return toast('Diese Kategorie gibt es schon.'); if (v !== name) C.renameCat(S, name, v); if (c) c.isNew = false; close(); commit('Gespeichert'); } }, 'Speichern'))];
  });
  const sameParty = t => S.txs.filter(x => C.groupKey(x) === C.groupKey(t)).length;
  function openTx(t) {
    const hand = t.fmt === 'hand';
    return sheet(t.payee || 'Buchung', close => {
      let cat = D.cats.get(t.id), allSet = false; const n = sameParty(t), all = h('input', { type: 'checkbox', checked: n > 1, onchange: () => allSet = true }), note = h('input', { value: t.note || '', placeholder: 'Notiz' }), tag = tagInput(t.tag), con = D.contracts.find(c => c.ids.includes(t.id));
      const iv = select([['', 'Kein Vertrag'], ...C.INTERVALS.map(i => [String(i[0]), i[3]])], '');
      return [h('p.big.num', {}, eur(t.cents)), h('p.mut.sm', {}, full(t.date) + ' · ' + accName(t.acc)), t.purpose && h('p.sm', {}, t.purpose), hand && h('button.link', { onclick: () => { close(); openEntry(t); } }, 'Betrag, Datum, Name oder Konto ändern'),
        h('div.field', {}, h('span', {}, 'Kategorie')), catPicker(cat, c => cat = c), h('label.check', {}, all, `Auch für alle Buchungen von „${t.payee}“ (${n})`),
        t.split && h('div.field', {}, h('span', {}, 'Aufgeteilt'), t.split.map(x => line(lab(x.cat), eur(x.cents))), line(lab(cat), eur(t.split.reduce((s, x) => s - x.cents, t.cents)))), h('button.link', { onclick: () => { close(); splitTx(t); } }, t.split ? 'Aufteilung ändern' : 'Auf mehrere Kategorien aufteilen'), field('Notiz', note), field('Sammlung', tag), h('datalist', { id: 'tags' }, tagNames().map(n => h('option', { value: n }))),
        con ? h('p.mut.sm.field', {}, `Gehört zum Vertrag „${con.title}“ (${C.intervalName(con.months)}).`) : field('Als wiederkehrend führen', iv),
        h('div.btns', {}, h('button.btn.danger', { onclick: async () => { if (await ask('Buchung löschen?', hand ? 'Dein Eintrag verschwindet aus allen Auswertungen.' : 'Die Buchung verschwindet aus allen Auswertungen und bleibt auch bei weiteren Importen gelöscht.', 'Löschen', true)) { S.txs = S.txs.filter(x => x !== t); if (!hand) S.gone.push({ acc: t.acc, k: C.deletedKey(t) }); close(); commit('Gelöscht'); } } }, 'Löschen'),
          h('button.btn', { onclick: () => { if (cat !== D.cats.get(t.id) || D.unsure.includes(t) || allSet && all.checked) setCategory(t, cat, all.checked); t.note = note.value.trim(); setTag(t, tag.value); if (iv.value) S.contracts.push({ tx: t.id, manual: +iv.value }); close(); commit('Gespeichert'); } }, 'Speichern'))];
    });
  }

  // ---------- Aufteilen und Sammlungen ----------
  const tagNames = () => [...new Set(S.txs.map(t => t.tag).filter(Boolean))], setTag = (t, v) => { v = v.trim(); if (v) t.tag = tagNames().find(x => C.norm(x) === C.norm(v)) || v; else delete t.tag; };
  // Vorschläge bisheriger Sammlungen; die Liste muss neben dem Feld im Dokument stehen
  const tagInput = v => h('input', { value: v || '', placeholder: 'z. B. Urlaub Italien', maxLength: 40, list: 'tags', autocomplete: 'off' });
  const spendCats = () => cats().filter(c => !C.isIncome(S, c) && c !== 'Umbuchung');
  const splitTx = t => sheet('Buchung aufteilen', close => {
    const sign = Math.sign(t.cents), own = D.cats.get(t.id), list = sign < 0 ? spendCats() : cats(), free = used => ['Drogerie', 'Shopping', 'Lebensmittel', ...list].find(c => list.includes(c) && c !== own && !used.some(x => x.cat === c)) || own, parts = (t.split || [{ cat: free([]), cents: 0 }]).map(x => ({ ...x })), box = h('div'), rest = h('div.field'), err = h('p.bad.sm', { role: 'alert' });
    const sum = () => parts.reduce((n, x) => n + (x.bad ? 0 : x.cents), 0), show = () => { err.textContent = ''; rest.replaceChildren(line(lab(own), eur(t.cents - sum()), '.total'), h('p.mut.sm', {}, 'Der Rest bleibt in der bisherigen Kategorie.')); };
    const draw = () => { box.replaceChildren(...parts.map((x, i) => { const a = amountInput(x.cents ? Math.abs(x.cents) : null, { oninput: () => { const c = a.value.trim() ? C.parseAmount(a.value) : 0; x.bad = c == null; x.cents = sign * Math.abs(c || 0); show(); } }), k = select(list, x.cat, { onchange: () => x.cat = k.value }); return h('div.part', {}, field(`Teil ${i + 1} in €`, a), field('Kategorie', k), h('button.icon', { 'aria-label': `Teil ${i + 1} entfernen`, onclick: () => { parts.splice(i, 1); draw(); } }, '✕')); })); show(); }; draw();
    return [h('p.big.num', {}, eur(t.cents)), h('p.mut', {}, t.payee), box, h('button.link', { onclick: () => { parts.push({ cat: free(parts), cents: 0 }); draw(); } }, '＋ Weiterer Teil'), rest, err,
      h('div.btns', {}, h('button.btn', { onclick: () => { if (parts.some(x => x.bad)) return err.textContent = 'Einen der Beträge verstehe ich nicht.'; const use = parts.filter(x => x.cents).map(x => ({ cat: x.cat, cents: x.cents })); if (!C.validSplit(t.cents, use)) return err.textContent = 'Die Teile sind zusammen größer als die Buchung.'; if (use.length) t.split = use; else delete t.split; close(); commit(use.length ? 'Aufgeteilt' : 'Nicht mehr aufgeteilt'); } }, 'Speichern'))];
  });
  const newTag = () => sheet('Neue Sammlung', close => {
    const n = h('input', { placeholder: 'z. B. Urlaub Italien', maxLength: 40 }), a = h('input', { type: 'date', max: D.today }), b = h('input', { type: 'date', value: D.today, max: D.today }), hint = h('p.mut.sm.field', { role: 'status' }), con = new Set(D.contracts.flatMap(c => c.ids));
    const hit = () => a.value && b.value ? S.txs.filter(t => t.date >= a.value && t.date <= b.value && t.cents < 0 && !t.tag && !con.has(t.id) && !['Umbuchung', C.SAVE].includes(D.cats.get(t.id))) : [], show = () => hint.textContent = a.value ? `${plural(hit().length, 'Ausgabe', 'Ausgaben')} in diesem Zeitraum, zusammen ${eur(-hit().reduce((x, t) => x + t.cents, 0))}. Verträge und Umbuchungen bleiben draußen.` : 'Alle Ausgaben im Zeitraum kommen hinein. Einzelne nimmst du danach in der Buchung wieder heraus.'; show(); for (const e of [a, b]) e.addEventListener('input', show);
    return [h('p.mut', {}, 'Fasst Ausgaben über Kategorien hinweg zusammen, zum Beispiel für einen Urlaub oder Umzug.'), field('Name', n), h('div.two', {}, field('Von', a), field('Bis', b)), hint, h('div.btns', {}, h('button.btn', { onclick: () => { const l = hit(); if (!n.value.trim()) return toast('Bitte einen Namen angeben.'); if (!l.length) return toast('In diesem Zeitraum gibt es keine passenden Ausgaben.'); for (const t of l) setTag(t, n.value); close(); commit(`${plural(l.length, 'Ausgabe', 'Ausgaben')} gesammelt`); } }, 'Anlegen'))];
  });
  const openTag = g => sheet(g.tag, close => { const days = C.toDay(g.to) - C.toDay(g.from) + 1; return [h('p.big.num', {}, eur(g.cents)), h('p.mut', {}, `${plural(g.n, 'Buchung', 'Buchungen')}, ${g.from === g.to ? full(g.from) : `${dt(g.from)} bis ${full(g.to)}, ${eurR(g.cents / days)} pro Tag`}`), h('div.field', {}, Object.entries(g.byCat).sort((a, b) => b[1] - a[1]).map(([c, v]) => line(lab(c), eur(v)))),
    h('div.btns', {}, h('button.btn.danger', { onclick: async () => { if (await ask(`${g.tag} auflösen?`, 'Die Buchungen bleiben erhalten, nur die Sammlung verschwindet.', 'Auflösen', true)) { for (const t of S.txs) if (t.tag === g.tag) delete t.tag; if (fTag === g.tag) fTag = ''; close(); commit('Sammlung aufgelöst'); } } }, 'Auflösen'), h('button.btn', { onclick: () => { close(); q = fCat = fAcc = ''; fTag = g.tag; month = 'all'; go('tx'); } }, 'Umsätze zeigen'))]; });

  // ---------- Eintrag per Diktat oder Tippen ----------
  // Unfertiges bleibt als Entwurf erhalten, auch wenn die App sich zwischendurch sperrt. Mit old wird ein eigener Eintrag bearbeitet.
  function openEntry(old) {
    const has = id => S.accounts.some(a => a.id === id), first = (S.accounts.find(a => a.kind === 'giro') || S.accounts[0]).id, money = c => (Math.abs(c) / 100).toFixed(2).replace('.', ',');
    const o = old ? { amt: money(old.cents), date: old.date, who: old.payee, what: old.purpose, acc: old.acc, income: old.cents > 0, cat: D.cats.get(old.id), own: ['cat'] } : S.draft || {};
    let saved = false; const shown0 = sheet(old ? 'Eintrag ändern' : 'Eintragen', close => {
      let income = !!o.income, cat = o.cat || ''; const own = new Set(o.own || []), ctx = C.context(S); // own: vom Menschen gesetzt, das Diktat überschreibt es nicht mehr
      const say = h('textarea', { value: o.say || '', rows: 2, placeholder: 'z. B. „Ich habe gerade bei Rewe für 23 Euro 50 eingekauft“', 'aria-label': 'Diktieren oder tippen', autocapitalize: 'sentences' });
      const amt = amountInput(null), who = h('input', { value: o.who || '', placeholder: 'Wo oder von wem?' }), what = h('input', { value: o.what || '', placeholder: 'optional' }), day = h('input', { type: 'date', value: o.date || now(), max: now() }), acc = select(S.accounts.map(a => [a.id, a.name]), has(o.acc) ? o.acc : has(S.entryAcc) ? S.entryAcc : first), pick = h('div'), err = h('p.bad.sm', { role: 'alert' }), whoField = field('Bei wem', who); amt.value = o.amt || '';
      const seg = h('div.seg.gap', { role: 'group', 'aria-label': 'Art' }, [['Ausgabe', false], ['Einnahme', true]].map(([t, v]) => h('button', { onclick: () => { income = v; own.add('income'); drawSeg(); guess(); } }, t))), drawSeg = () => { [...seg.children].forEach((b, i) => b.setAttribute('aria-pressed', String(income === !!i))); whoField.firstChild.textContent = income ? 'Von wem' : 'Bei wem'; };
      const build = () => ({ id: uid(), acc: acc.value, date: day.value, cents: (income ? 1 : -1) * Math.abs(C.parseAmount(amt.value) || 0), payee: who.value.trim() || what.value.trim() || (income ? 'Einnahme' : 'Ausgabe'), purpose: what.value.trim(), type: '', iban: '', creditor: '', fmt: 'hand', at: Date.now() });
      const drawCat = () => pick.replaceChildren(catPicker(cat, c => { cat = c; own.add('cat'); })), guess = () => { if (own.has('cat')) return; const c = C.autoCategory({ ...build(), cents: income ? 1 : -1 }, ctx); if (c !== cat || !pick.firstChild) { cat = c; drawCat(); } };
      say.addEventListener('input', () => { const p = C.parseSpoken(say.value, now(), S.accounts); if (p.cents != null) { if (!own.has('amt')) amt.value = money(p.cents); if (!own.has('income')) income = p.cents > 0; } if (!own.has('who')) who.value = p.payee; if (!own.has('what')) what.value = p.purpose; if (!own.has('day')) day.value = p.date; if (p.acc && !own.has('acc')) acc.value = p.acc; drawSeg(); guess(); });
      for (const [k, e] of Object.entries({ amt, who, what, day, acc })) e.addEventListener('input', () => { own.add(k); guess(); });
      drawSeg(); drawCat(); guess();
      if (!old) openDraft = () => saved || ![say, amt, who, what].some(e => e.value.trim()) ? null : { say: say.value, amt: amt.value, who: who.value, what: what.value, date: day.value, acc: acc.value, income, cat, own: [...own] };
      return [!old && S.draft && h('div.note', {}, 'Dein angefangener Eintrag ist noch da.', h('button.link', { onclick: () => { saved = true; S.draft = null; close(); openEntry(); } }, 'Verwerfen')),
        !old && [field('Diktieren oder tippen', say), !S.voiceOk && h('details.sm.mut', {}, h('summary', {}, 'Mikrofon der Tastatur: Was hört Apple mit?'), h('p', {}, 'Die App selbst bekommt nur den fertigen Text. Ob Apple das Gesprochene nur auf dem Gerät verarbeitet, steht unter Einstellungen → Allgemein → Tastatur. Steht dort nichts davon, gehen deine Worte an Apple. Dann lieber tippen.'), h('button.link', { onclick: ev => { S.voiceOk = true; ev.target.closest('details').remove(); if (!demo) persist(); } }, 'Verstanden, nicht mehr zeigen'))],
        seg, h('div.two', {}, field('Betrag in €', amt), field('Datum', day)), h('div.two', {}, whoField, field('Konto', acc)), h('div.field', {}, h('span', {}, 'Kategorie')), pick, field('Was', what), err,
        h('div.btns', {}, h('button.btn', { onclick: () => { const t = build(); if (!t.cents) { err.textContent = 'Bitte einen Betrag angeben.'; amt.focus(); return; } if (!t.date || t.date > now()) { err.textContent = 'Bitte ein Datum bis heute angeben.'; day.focus(); return; } if (own.has('cat')) t.cat = cat; // eine Vermutung bleibt offen für Regeln und die echte Buchung
          if (old) S.txs = S.txs.map(x => x === old ? { ...t, id: old.id, at: old.at, note: old.note, ...(old.tag ? { tag: old.tag } : {}), ...(old.split && C.validSplit(t.cents, old.split) ? { split: old.split } : {}) } : x); else { S.txs.push(t); S.entryAcc = t.acc; S.draft = null; } saved = true; close(); commit(old ? 'Geändert' : `${eur(t.cents)} · ${t.payee} eingetragen`); } }, old ? 'Speichern' : 'Eintragen'))];
    });
    if (!old) { const mine = openDraft; shown0.then(() => { if (!saved) S.draft = mine(); if (openDraft === mine) openDraft = null; }); } return shown0;
  }

  // ---------- Import ----------
  const HELP = [['BW-Bank', 'Im Browser im Online-Banking anmelden (nicht in der App), Umsätze öffnen, Export „Excel (CSV-CAMT V8)“ wählen.'], ['Trade Republic', 'In der App: Profil → Kontoauszüge → Transaktionsexport → Teilen, Zeitraum wählen, Erstellen, „In Dateien sichern“.'], ['Revolut', 'Kontoauszug für das Euro-Konto erstellen und als Format Excel/CSV wählen, dann „In Dateien sichern“.'], ['PayPal', 'Auf paypal.com im Browser: Aktivitäten → Download-Symbol → Benutzerdefiniert, Format CSV, höchstens 12 Monate je Datei.']];
  function chooseAccount(st, file) {
    const src = st.source || '', key = st.product || '', hit = S.accounts.find(a => st.iban && a.iban === st.iban) || S.accounts.find(a => src && a.source === src && (a.product || '') === key);
    if (hit) return Promise.resolve(hit);
    return sheet('Welches Konto ist das?', close => {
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
    const lines = [], asks = []; let got = 0;
    for (const f of files) try {
      const buf = await f.arrayBuffer(); let r = C.parseFile(buf, f.name, { Parser: DOMParser });
      if (r.needMapping) { const m = await mapping(r); if (!m) { lines.push([f.name, 'übersprungen']); continue; } r = C.parseFile(buf, f.name, { mapping: m }); }
      for (const st of r.stmts) {
        if (!st.txs.length && !st.anchor) { lines.push([f.name, 'keine Euro-Buchungen gefunden']); continue; }
        const a = await chooseAccount(st, f.name); if (!a) { lines.push([f.name, 'übersprungen']); continue; }
        const m = C.mergeTxs(S.txs, st.txs, a.id, r.fmt, uid, S.gone), gone = new Set(m.replaced); S.txs = S.txs.filter(t => !gone.has(t.id)).concat(m.added); asks.push(...m.ask); got += m.added.length + m.dup; a.imported = now();
        if (st.anchor && (!a.anchor || st.anchor.date >= a.anchor.date)) a.anchor = { ...st.anchor, at: Date.now() };
        lines.push([a.name, [plural(m.added.length, 'Buchung', 'Buchungen') + ' übernommen', m.dup && `${m.dup} schon vorhanden`, m.deleted && `${m.deleted} von dir gelöscht`, m.replaced.length && `${m.replaced.length} ersetzen eigene Einträge`].filter(Boolean).join(', ')]);
      }
      const rest = [r.pending && `${r.pending} noch nicht gebucht`, r.foreign && `${r.foreign} in Fremdwährung`, r.skipped && `${r.skipped} nicht lesbar`].filter(Boolean); if (rest.length) lines.push([f.name, 'Ausgelassen: ' + rest.join(', ')]);
    } catch (e) { lines.push([f.name, e.message]); }
    month = ''; await commit(); if (D) month = D.months.at(-1) || month;
    await sameSheet(asks);
    await sheet(got ? 'Import fertig' : 'Nichts importiert', close => { const miss = S.accounts.filter(a => !a.anchor && a.kind !== 'bar'); return [lines.map(l => h('p.field', {}, h('b', {}, l[0]), l[1])), miss.length > 0 && h('div.note.field', {}, 'Für „frei verfügbar“ und Prognosen fehlt noch der Kontostand:', miss.map(a => h('button.link', { onclick: () => { close(); editAccount(a); } }, a.name + ' eintragen'))), h('div.btns', {}, D.unsure.length > 0 && h('button.btn.sec', { onclick: () => { close(); sortOut(); } }, `${D.unsure.length} zuordnen`), h('button.btn', { onclick: () => close() }, 'Fertig'))]; });
  }
  // Vermutlich doppelt: nachfragen statt still zusammenlegen
  async function sameSheet(asks) {
    const list = asks.map(a => ({ ...a, o: S.txs.find(t => t.id === a.old), t: S.txs.find(t => t.id === a.id), on: true })).filter(x => x.o && x.t); if (!list.length) return;
    const yes = await sheet('Ist das dieselbe Zahlung?', close => [h('p.mut', {}, 'Diese Buchungen sehen doppelt aus. Angehakte zählen danach nur noch einmal.'), list.map(x => h('label.check', {}, h('input', { type: 'checkbox', checked: true, onchange: e => x.on = e.target.checked }), h('span', {}, h('b', {}, `${eur(x.t.cents)} · ${x.t.payee}`), h('span.mut.sm.blk', {}, `${full(x.t.date)}, ${accName(x.t.acc)}. ${x.hand ? 'Dein Eintrag' : 'Schon vorhanden'}: „${x.o.payee}“, ${full(x.o.date)}, ${accName(x.o.acc)}`)))), h('div.btns', {}, h('button.btn.sec', { onclick: () => close(false) }, 'Alle behalten'), h('button.btn', { onclick: () => close(true) }, 'Zusammenlegen'))]);
    if (yes) { for (const x of list) if (x.on) S.txs = C.joinTxs(S.txs, x.old, x.id); await commit(); }
  }
  const pasteSheet = () => sheet('Kopierten Text einfügen', close => {
    const box = h('textarea', { rows: 5, placeholder: 'Hier lange tippen, dann „Einsetzen“' }), err = h('p.bad.sm', { role: 'alert' }), run = f => { close(); importFiles(f); };
    box.addEventListener('paste', e => { const f = [...(e.clipboardData ? e.clipboardData.files : [])]; if (f.length) { e.preventDefault(); run(f); } });
    return [field('Umsätze als Text', box), err, h('p.sm.mut.field', {}, 'Es passiert nichts beim Einsetzen? Dann hast du eine Datei kopiert. Öffne die App „Dateien“, tippe lange auf eine freie Stelle, wähle „Einsetzen“ und nimm danach hier „Datei wählen“.'), h('div.btns', {}, h('button.btn', { onclick: () => { if (!box.value.trim()) { err.textContent = 'Das Feld ist noch leer.'; return; } run([new File([box.value], 'Eingefügter Text')]); } }, 'Importieren'))];
  });
  const pickFiles = (cb, accept) => { const i = h('input', { type: 'file', multiple: !accept, accept: accept || '', hidden: true, onchange: () => { const f = [...i.files]; i.remove(); if (f.length) cb(f); } }); document.body.append(i); i.click(); };
  const openImport = () => sheet('Umsätze importieren', close => [h('p', {}, 'Die Dateien werden nur auf diesem Gerät gelesen. Doppelte Buchungen erkennt die App.'), h('p.sm.field', {}, h('b', {}, 'Datei gesichert?'), ' Dann „Datei wählen“. ', h('b', {}, 'Nur kopiert?'), ' Dann „Einfügen“.'), HELP.map(([n, t]) => h('div.field', {}, h('b', {}, n), h('p.sm.mut', {}, t))), h('div.btns', {}, h('button.btn.sec', { onclick: () => { close(); pasteSheet(); } }, 'Einfügen'), h('button.btn', { onclick: () => { pickFiles(f => { close(); importFiles(f); }); } }, 'Datei wählen'))]);

  // Eigener Name: Überweisungen darunter zählen als Umbuchung. Firmen und Anbieter bekommen stattdessen eine normale Regel.
  function markSelf(t) { if (C.isPerson(t.payee)) S.self.push(C.personName(t.payee)); else setCategory(t, 'Umbuchung', true); }
  // Unsichere Buchungen gruppenweise zuordnen. undo merkt sich die Schritte dieser Runde.
  function sortOut(skip = new Set(), undo = []) {
    const g = new Map(); for (const t of D.unsure) { const k = C.groupKey(t); if (!skip.has(k)) g.has(k) ? g.get(k).push(t) : g.set(k, [t]); }
    const list = [...g.values()].sort((a, b) => b.length - a.length || a[0].cents - b[0].cents), group = list[0]; if (!group) return toast(D.unsure.length ? 'Fertig, Übersprungenes bleibt offen' : 'Alles zugeordnet');
    const t = group.at(-1), key = C.groupKey(t); return sheet(`Kategorie wählen, noch ${list.length}`, close => {
      const next = () => sortOut(skip, undo), act = f => { const rules = [...S.rules], self = [...S.self], had = group.map(x => [x, x.cat]); undo.push(() => { S.rules = rules; S.self = self; for (const [x, c] of had) if (c) x.cat = c; else delete x.cat; }); f(); close(); commit().then(next); };
      return [h('p.big', { style: { fontSize: '1.5rem' } }, t.payee), h('p.mut', {}, `${plural(group.length, 'Buchung', 'Buchungen')}, zusammen ${eur(group.reduce((s, x) => s + x.cents, 0))}`), t.purpose && h('p.sm.mut', {}, t.purpose),
        h('button.btn.sec.self', { onclick: () => act(() => markSelf(t)) }, h('b', {}, 'Das bin ich selbst'), h('span.sm.blk', {}, 'Überweisung zwischen meinen Konten, zählt nicht')),
        catPicker('', c => act(() => setCategory(t, c, true)), true), h('p.sm.mut.field', {}, 'Die Wahl gilt auch für künftige Buchungen von hier. Ändern kannst du sie in den Einstellungen.'),
        h('div.btns', {}, undo.length > 0 && h('button.btn.sec', { onclick: () => { undo.pop()(); close(); commit().then(next); } }, 'Zurück'), h('button.btn.sec', { onclick: () => { skip.add(key); undo.push(() => skip.delete(key)); close(); next(); } }, 'Überspringen'))];
    });
  }
  const learned = () => sheet('Gemerkte Zuordnungen', close => {
    const name = h('input', { placeholder: 'Vor- und Nachname', autocomplete: 'off' }), redo = m => { close(); commit(m).then(learned); }, row = (a, b, f) => h('div.row', {}, h('span.mid', {}, h('b', {}, a), h('span.mut.sm', {}, b)), h('button.link', { 'aria-label': a + ' entfernen', onclick: f }, 'Entfernen'));
    return [field('Dein Name, wie er in Überweisungen steht', name), h('p.sm.mut.field', {}, 'Überweisungen unter diesem Namen zählen als Umbuchung zwischen deinen Konten.'), h('button.link', { onclick: () => { if (!C.isPerson(name.value)) return toast('Bitte Vor- und Nachnamen angeben.'); S.self.push(name.value.trim()); redo('Gespeichert'); } }, 'Name hinzufügen'),
      S.customCats.map(c => h('button.row', { onclick: () => { close(); editCat(c.name); } }, ic(c.name), h('span.mid', {}, h('b', {}, c.name), h('span.mut.sm', {}, c.auto ? 'Eigene Kategorie, von Berry angelegt' : 'Eigene Kategorie')))),
      S.self.map((n, i) => row(n, 'Das bist du', () => { S.self.splice(i, 1); redo('Entfernt'); })), S.rules.map(r => row(r.match, (r.sign > 0 ? 'Eingang' : r.sign < 0 ? 'Ausgang' : 'Beides') + ' → ' + r.cat, () => { S.rules = S.rules.filter(x => x !== r); for (const x of S.txs) if (C.groupKey(x) === (r.sign > 0 ? '+' : '-') + r.match) delete x.cat; redo('Entfernt'); })),
      S.gone.length > 0 && row(plural(S.gone.length, 'gelöschte Buchung', 'gelöschte Buchungen'), 'Kommen bei Importen nicht zurück. Entfernen lässt sie wieder zu.', () => { S.gone = []; redo('Gelöschte Buchungen sind beim nächsten Import wieder dabei'); })];
  });

  // ---------- Diagramme ----------
  const cw = () => { const w = Math.min(innerWidth, 1080) - 64; return Math.max(230, Math.round(innerWidth >= 900 ? w / 2 - 22 : Math.min(w, 656))); }; // Breite einer Karte, damit Schrift in Diagrammen überall gleich groß ist
  function nice(max) { const p = 10 ** Math.floor(Math.log10(max || 1)); return [1, 2, 2.5, 5, 10].map(x => x * p).find(x => x >= max) || max; }
  const kE = c => hide ? '••' : Math.abs(c) >= 1e6 ? (c / 1e5).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' T€' : Math.round(c / 100).toLocaleString('de-DE', { useGrouping: 'always' }) + ' €';
  function tipOn(box, svg, W, n, xOf, text, mark) {
    const tip = h('div.tip', { hidden: true }), show = ev => { const r = svg.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * W; let b = 0; for (let i = 1; i < n; i++) if (Math.abs(xOf(i) - x) < Math.abs(xOf(b) - x)) b = i; tip.textContent = text(b); tip.hidden = false; const half = tip.offsetWidth / 2; tip.style.left = Math.max(half, Math.min(r.width - half, xOf(b) / W * r.width)) + 'px'; if (mark) mark(b); };
    svg.addEventListener('pointermove', show); svg.addEventListener('pointerdown', show); svg.addEventListener('pointerleave', () => { tip.hidden = true; if (mark) mark(-1); }); box.append(tip);
  }
  function barChart(rows) { // je Monat Einnahmen und Ausgaben
    const W = cw(), H = 180, L = 52, B = 22, T = 34, top = nice(Math.max(1, ...rows.flatMap(r => [r.a, r.b]))), y = v => H - B - Math.max(0, v) / top * (H - B - T), step = (W - L) / rows.length, bw = Math.min(22, step / 2 - 4), cx = i => L + step * (i + .5);
    const bar = (x, v, c) => { const t = y(v), hh = H - B - t, r = Math.min(4, hh); return hh > 0 && sv('path', { class: 'grow', d: `M${x} ${H - B}V${t + r}Q${x} ${t} ${x + r} ${t}H${x + bw - r}Q${x + bw} ${t} ${x + bw} ${t + r}V${H - B}Z`, fill: c }); };
    const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Einnahmen und Ausgaben je Monat. ' + rows.map(r => `${mon(r.m)}: ${eurR(r.a)} ein, ${eurR(r.b)} aus`).join('. ') }, [0, .5, 1].map(f => [sv('line', { x1: L, x2: W, y1: y(top * f), y2: y(top * f), stroke: 'var(--line)' }), sv('text', { x: L - 6, y: y(top * f) + 4, 'text-anchor': 'end' }, kE(top * f))]), rows.map((r, i) => [bar(cx(i) - bw - 1, r.a, 'var(--s1)'), bar(cx(i) + 1, r.b, 'var(--s2)'), sv('text', { x: cx(i), y: H - 6, 'text-anchor': 'middle' }, mon(r.m, { month: 'short' }))]));
    const box = h('div.chart', {}, svg); tipOn(box, svg, W, rows.length, cx, i => `${mon(rows[i].m)}\nEinnahmen ${eurR(rows[i].a)}\nAusgaben ${eurR(rows[i].b)}`);
    return [h('div.legend', {}, h('span', {}, h('i', { style: { background: 'var(--s1)' } }), 'Einnahmen'), h('span', {}, h('i', { style: { background: 'var(--s2)' } }), 'Ausgaben')), box];
  }
  function monthBars(rows, avg, label) { // eine Reihe je Monat mit Durchschnittslinie
    const W = Math.min(innerWidth, 560) - 36, H = 170, L = 52, B = 22, T = 34, top = nice(Math.max(1, avg, ...rows.map(r => r.v))), y = v => H - B - Math.max(0, v) / top * (H - B - T), step = (W - L) / rows.length, bw = Math.min(28, step - 6), cx = i => L + step * (i + .5);
    const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${label} je Monat. ` + rows.map(r => `${mon(r.m)}: ${eurR(r.v)}`).join('. ') }, [0, .5, 1].map(f => [sv('line', { x1: L, x2: W, y1: y(top * f), y2: y(top * f), stroke: 'var(--line)' }), sv('text', { x: L - 6, y: y(top * f) + 4, 'text-anchor': 'end' }, kE(top * f))]), rows.map((r, i) => [r.v > 0 && sv('rect', { x: cx(i) - bw / 2, y: y(r.v), width: bw, height: H - B - y(r.v), rx: Math.min(4, bw / 3), fill: 'var(--s1)' }), (rows.length < 8 || (rows.length - 1 - i) % 2 === 0) && sv('text', { x: cx(i), y: H - 6, 'text-anchor': 'middle' }, mon(r.m, { month: 'short' }))]), avg > 0 && sv('line', { x1: L, x2: W, y1: y(avg), y2: y(avg), stroke: 'var(--ink)', 'stroke-width': 1.5, 'stroke-dasharray': '4 4' }));
    const box = h('div.chart', {}, svg); tipOn(box, svg, W, rows.length, cx, i => `${mon(rows[i].m)}\n${eurR(rows[i].v)}`); return box;
  }
  function lineChart(pts, label, { split = pts.length - 1, W = cw(), H = 190 } = {}) {
    const L = 54, R = 8, B = 22, T = 34, vs = pts.map(p => p.cents); const min = Math.min(0, ...vs), max = Math.max(100, ...vs), st = nice((max - min) / 3), lo = Math.floor(min / st) * st, hi = Math.ceil(max / st) * st, ticks = []; for (let v = lo; v <= hi; v += st) ticks.push(v);
    const d0 = C.toDay(pts[0].date), span = Math.max(1, C.toDay(pts.at(-1).date) - d0), x = i => L + (C.toDay(pts[i].date) - d0) / span * (W - L - R), y = v => T + (hi - v) / (hi - lo) * (H - B - T), trace = (from, to) => pts.slice(from, to + 1).map((p, i) => (i ? 'L' : 'M') + x(from + i).toFixed(1) + ' ' + y(p.cents).toFixed(1)).join(''), path = trace(0, split), fc = split < pts.length - 1;
    const dot = sv('circle', { r: 4.5, fill: 'var(--s1)', stroke: 'var(--card)', 'stroke-width': 2 }), at = i => { const k = i < 0 ? split : i; dot.setAttribute('cx', x(k)); dot.setAttribute('cy', y(pts[k].cents)); }; at(-1);
    const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${label}: am ${full(pts[0].date)} ${eur(vs[0])}, ` + (fc ? `heute ${eur(vs[split])}, ` : '') + `am ${full(pts.at(-1).date)}${fc ? ' erwartet' : ''} ${eur(vs.at(-1))}` }, ticks.map(v => [sv('line', { x1: L, x2: W, y1: y(v), y2: y(v), stroke: 'var(--line)' }), sv('text', { x: L - 6, y: y(v) + 4, 'text-anchor': 'end' }, kE(v))]), sv('path', { d: `${path}L${x(split)} ${y(0)}L${x(0)} ${y(0)}Z`, fill: 'var(--s1)', opacity: .1, class: 'fadein' }), sv('path', { d: path, pathLength: 1, class: 'draw', fill: 'none', stroke: 'var(--s1)', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }), fc && [sv('line', { x1: x(split), x2: x(split), y1: T, y2: H - B, stroke: 'var(--mut)', 'stroke-width': 1 }), sv('path', { d: trace(split, pts.length - 1), class: 'fadein', fill: 'none', stroke: 'var(--s1)', 'stroke-width': 2, 'stroke-dasharray': '2 5', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }), x(split) - L > 90 && sv('text', { x: x(split), y: H - 6, 'text-anchor': 'middle' }, 'heute')], dot, (!fc || W - R - x(split) > 120 ? [0, pts.length - 1] : [0]).map((i, k) => sv('text', { x: k ? W - R : L, y: H - 6, 'text-anchor': k ? 'end' : 'start' }, dt(pts[i].date, { day: 'numeric', month: 'short', year: '2-digit' }))));
    const box = h('div.chart', {}, svg); tipOn(box, svg, W, pts.length, x, i => `${full(pts[i].date)}${i > split ? ', erwartet' : ''}\n${eur(pts[i].cents)}`, at); return box;
  }
  const catBars = (entries, period) => { const max = Math.max(1, ...entries.map(e => e[1])); return entries.map(([c, v]) => h('button.cat', { onclick: () => openCat(c, period) }, h('span', {}, lab(c)), h('span.num.b', {}, eurR(v)), h('span.bar.sweep', { style: { width: v / max * 100 + '%' } }))); };

  const openCat = (c, period) => sheet(c, close => {
    const cur = D.asOf.slice(0, 7), t = C.catTrend(D.S, D.C, c, period.length === 7 ? period : period + '-12' < cur ? period + '-12' : cur), whole = t.rows.filter(r => r.m !== cur), avg = whole.length ? whole.reduce((n, r) => n + r.v, 0) / whole.length : 0, now0 = t.rows.at(-1);
    return [h('p.mut', {}, `${mon(now0.m)}${now0.m === cur ? ' bis heute' : ''}`), h('p.big.num', {}, eurR(now0.v)), whole.length > 0 && h('p.mut.sm', {}, `Durchschnitt aus ${plural(whole.length, 'vollem Monat', 'vollen Monaten')}: ${eurR(avg)}`), t.rows.length > 1 && h('div.field', {}, monthBars(t.rows, avg, c)),
      t.shops.length > 0 && h('div.field', {}, h('span', {}, C.isIncome(S, c) ? 'Von wem' : 'Wo das Geld hinging'), t.shops.slice(0, 6).map(x => line(`${x.name}, ${x.n}-mal`, eurR(x.cents)))),
      h('div.btns', {}, h('button.btn', { onclick: () => { close(); fCat = c; fAcc = q = fTag = ''; month = period.length === 7 ? period : 'all'; go('tx'); } }, 'Umsätze zeigen'))];
  });

  // ---------- Bausteine ----------
  const line = (a, b, cls = '') => h('div.line' + cls, {}, h('span', {}, a), h('span.num', {}, b));
  const card = (title, ...k) => h('section.card', {}, title && h('h2', {}, title), k);
  const segs = (list, val, set, name = 'Ansicht') => h('div.seg', { role: 'group', 'aria-label': name }, list.map(([v, t]) => h('button', { 'aria-pressed': String(v === val), onclick: () => { set(v); render(); } }, t)));
  const txRow = t => h('button.row', { onclick: () => openTx(t) }, ic(D.cats.get(t.id)), h('span.mid', {}, h('b', {}, t.payee || 'Ohne Namen'), h('span.mut.sm', {}, D.cats.get(t.id) + (t.split ? ' + ' + t.split.map(x => x.cat).join(', ') : '') + ' · ' + accName(t.acc) + [t.tag, t.note].filter(Boolean).map(x => ' · ' + x).join(''))), h('span.num.b' + (t.cents > 0 ? '.pos' : ''), {}, signed(t.cents)));
  const budgetRows = ym => { const s = C.monthStats(D.S, D.C, ym); return Object.entries(S.budgets).map(([c, b]) => { const v = Math.max(0, s.byCat[c] || 0), left = b - v; return h('button.bud', { onclick: () => editBudget(c) }, h('div.line', {}, h('b', {}, lab(c)), h('span.num', {}, `${eurR(v)} von ${eurR(b)}`)), h('div.meter' + (left < 0 ? '.over' : ''), {}, h('i.sweep', { style: { width: Math.min(100, v / b * 100) + '%' } })), h('span.sm.' + (left < 0 ? 'bad' : 'mut'), {}, left < 0 ? `⚠ ${eurR(-left)} über der Grenze` : `${eurR(left)} übrig`)); }); };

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
    const ym = D.asOf.slice(0, 7), r = C.potStats(D.S, D.C, D.contracts, ym, D.asOf), size = p => Math.max(0, p.share), col = p => `var(--c${p.color || 0})`;
    return h('section.card.full', {}, h('div.head', {}, h('h2', {}, title), h('button.link', { onclick: editIncome, 'aria-label': 'Monatsgeld ändern' }, eurR(r.income) + ' im Monat')), r.pots.some(size) && donut(r.pots.map(p => ({ name: p.name, size: size(p), color: col(p) })), r.income),
      r.pots.map(p => {
        const over = p.left < 0, open = p.mode === 'avg' && !p.basis, done = p.mode === 'auto' && !p.due && !over, val = over ? -p.left : open ? p.spent : p.left;
        const none = !S.txs.length, minus = p.mode === 'rest' && p.budget < 0, word = none ? '' : over ? '⚠ zu viel' : open ? 'ausgegeben' : done ? 'gebucht' : p.mode === 'auto' ? 'noch offen' : 'übrig', sub = none ? 'Noch keine Buchungen' : minus ? 'Mehr verplant oder ausgegeben als eingenommen' : open ? 'Betrag festlegen' : done ? 'für diesen Monat erledigt' : `${eurR(p.spent)} von ${eurR(p.budget)}` + (p.planned > 0 ? `, ${eurR(p.planned)} geplant` : '') + (p.over ? `, Übertrag ${signed(Math.round(p.over / 100) * 100).replace(',00', '')}` : '') + (p.mode === 'rest' && r.days > 0 && !over ? `, ${eurR(p.left / r.days)} pro Tag` : '');
        return h('button.pot', { onclick: () => editPot(p.id) }, h('i.dot', { style: { background: col(p) } }), h('span.mid', {}, h('b', {}, p.name), h('span.mut.sm', {}, sub)), h('span.amt', {}, count(h('b.num'), 'val' + p.id, done ? p.spent : val), h('span.sm' + (over ? '.bad' : '.mut'), {}, word)), h('span.meter' + (over ? '.over' : ''), {}, h('i.sweep', { style: { width: Math.max(0, Math.min(100, p.budget > 0 ? p.spent / p.budget * 100 : p.spent > 0 ? 100 : 0)) + '%', background: over ? null : col(p) } })));
      }), h('button.link', { onclick: () => editPot() }, 'Topf anlegen'), !r.income && h('p.mut.sm', {}, 'Tippe auf den Monatsbetrag und trage ein, was dir im Monat zur Verfügung steht.'));
  };
  const editIncome = () => sheet('Monatsgeld', close => { const v = amountInput(S.potIncome || null); return [h('p.mut', {}, 'Wie viel willst du im Monat auf deine Töpfe verteilen? Leer lassen, dann nimmt die App deine erwarteten Einnahmen.'), field('Betrag in €', v), h('div.btns', {}, h('button.btn', { onclick: () => { const c = v.value.trim() ? C.parseAmount(v.value) : 0; if (c == null || c < 0) return toast('Den Betrag verstehe ich nicht.'); S.potIncome = c; close(); commit('Gespeichert'); } }, 'Speichern'))]; });
  function editPot(id) {
    const p = S.pots.find(x => x.id === id), auto = p && (p.id === 'fix' || p.id === 'spar'), rest = p && p.mode === 'rest';
    return sheet(p ? p.name : 'Neuer Topf', close => {
      const name = h('input', { value: p ? p.name : '', placeholder: 'z. B. Urlaub', maxLength: 30 }), amt = amountInput(p && p.mode === 'fix' ? p.cents : null, { placeholder: 'automatisch' }), mine = new Set(p ? p.cats : []), box = h('div.chips'), all = cats().filter(c => !['Einkommen', 'Kapitalerträge', 'Umbuchung'].includes(c) && !S.customCats.some(k => k.name === c && k.income));
      const con = h('input', { type: 'checkbox', checked: !!(p && p.contracts) }), carry = h('input', { type: 'checkbox', checked: !!(p && p.carry) });
      const draw = () => box.replaceChildren(...all.map(c => { const o = S.pots.find(x => x !== p && x.cats.includes(c)); return h('button', { 'aria-pressed': String(mine.has(c)), onclick: () => { mine.has(c) ? mine.delete(c) : mine.add(c); draw(); } }, lab(c), o && !mine.has(c) && h('span.mut.sm', {}, ' · ' + o.name)); })); draw();
      return [field('Name', name), rest ? h('p.mut.field', {}, 'Dieser Topf bekommt, was nach allen anderen übrig bleibt. Hier landen alle Ausgaben, die zu keinem anderen Topf gehören.') : [field('Betrag pro Monat in €', amt), h('p.mut.sm.field', {}, auto ? 'Leer lassen: Dann rechnet die App mit dem, was diesen Monat gebucht ist und noch erwartet wird.' : 'Leer lassen: Dann nimmt die App deinen Durchschnitt der letzten drei vollen Monate. Dafür braucht sie mindestens zwei.'),
        h('label.check', {}, carry, h('span', {}, 'Übrig Gebliebenes in den nächsten Monat mitnehmen', h('span.mut.sm.blk', {}, 'Auch zu viel Ausgegebenes wird mitgenommen. Braucht einen festen Betrag.'))),
        h('label.check', {}, con, 'Alle erkannten Verträge zählen hierher'), h('div.field', {}, h('span', {}, 'Kategorien in diesem Topf')), box],
        h('div.btns', {}, p && !rest && h('button.btn.danger', { onclick: async () => { if (await ask(`Topf ${p.name} löschen?`, 'Seine Ausgaben zählen dann zum Topf mit dem übrigen Geld. Buchungen bleiben erhalten.', 'Löschen', true)) { S.pots = S.pots.filter(x => x !== p); close(); commit('Topf gelöscht'); } } }, 'Löschen'),
          h('button.btn', { onclick: () => { const v = amt.value.trim() ? C.parseAmount(amt.value) : null; if (!name.value.trim()) return toast('Bitte einen Namen angeben.'); if (!rest && amt.value.trim() && (v == null || v < 0)) return toast('Den Betrag verstehe ich nicht.');
            if (!rest && carry.checked && v == null) return toast('Für den Übertrag braucht der Topf einen festen Betrag.');
            const t = p || { id: uid(), cents: 0, cats: [] }; t.name = name.value.trim(); if (!p) t.color = [1, 2, 3, 4, 5, 6, 7, 8].find(n => !S.pots.some(x => x.color === n)) || 0; if (!p) S.pots.splice(S.pots.findIndex(x => x.mode === 'rest'), 0, t);
            if (!rest) { if (carry.checked && !t.carry) t.carryFrom = D.asOf.slice(0, 7); t.carry = carry.checked; t.mode = v != null ? 'fix' : auto ? 'auto' : 'avg'; t.cents = v || 0; t.cats = [...mine]; t.contracts = con.checked; for (const x of S.pots) if (x !== t) { x.cats = x.cats.filter(c => !mine.has(c)); if (con.checked) x.contracts = false; } } close(); commit('Topf gespeichert'); } }, 'Speichern'))];
    });
  }

  // ---------- Übersicht ----------
  const accountsCard = () => card('Konten', S.accounts.map(x => h('button.row', { onclick: () => editAccount(x) }, h('span.mid', {}, h('b', {}, x.name), x.anchor && h('span.mut.sm', {}, 'Stand ' + dt(D.asOf))), h('span.num.b', {}, x.anchor ? eur(C.balanceAt(S, x, D.asOf)) : h('span.mut', {}, 'ohne Stand')))));
  function home() {
    if (!S.txs.length) return [potCard('Deine Töpfe'), accountsCard()];
    const nm = C.selfHint(S, D.cats), up = C.upcoming(D.contracts, D.asOf, C.addDays(D.asOf, 21)).slice(0, 5), old = C.toDay(D.today) - C.toDay(D.asOf), ym = D.asOf.slice(0, 7), st = C.monthStats(D.S, D.C, ym);
    const soon = D.contracts.filter(c => c.deadline && !c.hidden && c.deadline >= D.today && C.toDay(c.deadline) - C.toDay(D.today) <= 60), rises = D.contracts.filter(c => c.active && !c.hidden && c.cents < 0 && c.change < 0 && C.toDay(D.asOf) - C.toDay(c.last) < 45);
    const bk = S.backup ? C.toDay(D.today) - C.toDay(S.backup) : 999;
    const past = []; for (let i = 5; i >= 0; i--) { const m = C.shiftMonth(ym, -i); if (m >= D.months[0]) { const s = C.monthStats(D.S, D.C, m); past.push({ m, a: s.income, b: s.expense }); } }
    return [
      D.stale.length > 0 && h('div.note', {}, h('b', {}, 'Neue Umsätze fehlen'), h('p', {}, D.stale.join(', ') + (old > 5 ? `. Alle Zahlen gelten für den ${full(D.asOf)}.` : '')), h('button.link', { onclick: openImport }, 'Neue Umsätze importieren')),
      nm && h('div.note', {}, h('b', {}, `Ist „${nm}“ dein eigener Name?`), h('p', {}, 'Dann zählen Überweisungen unter diesem Namen als Umbuchung zwischen deinen Konten und nicht als Einnahme oder Ausgabe.'), h('div.two', {}, h('button.btn.sec', { onclick: () => { S.self.push(nm); commit('Eigene Überweisungen zählen nicht mehr mit'); } }, 'Ja, das bin ich'), h('button.btn.sec', { onclick: () => { S.notSelf.push(nm); commit(); } }, 'Nein'))),
      S.customCats.filter(c => c.isNew).slice(0, 2).map(c => { const l = S.txs.filter(t => D.cats.get(t.id) === c.name); return h('div.note', {}, h('b', {}, `Neue Kategorie: ${c.name}`), h('p', {}, `${plural(l.length, 'Buchung', 'Buchungen')}, zusammen ${eurR(-l.reduce((s, t) => s + t.cents, 0))}. Berry hat sie angelegt, weil das bei dir öfter vorkommt.`), h('div.two', {}, h('button.btn.sec', { onclick: () => { c.isNew = false; commit(); } }, 'Passt'), h('button.btn.sec', { onclick: () => editCat(c.name) }, 'Ändern'))); }),
      D.ideas.slice(0, 2).map(x => h('div.note', {}, h('b', {}, `Eigene Kategorie für ${x.name}?`), h('p', {}, `${plural(x.ids.length, 'Buchung passt', 'Buchungen passen')} dazu, zusammen ${eurR(x.cents)}. Du hattest sie schon anders eingeordnet.`), h('div.two', {}, h('button.btn.sec', { onclick: () => { C.addTheme(S, x, true); commit(`${x.name} angelegt`); } }, 'Anlegen'), h('button.btn.sec', { onclick: () => { S.noCats.push(x.name); commit(); } }, 'Nein')))),
      D.unsure.length > 0 && h('div.note', {}, h('b', {}, `${plural(D.unsure.length, 'Buchung', 'Buchungen')} ohne sichere Kategorie`), h('p', {}, 'Ordne sie zu, damit dein Recap stimmt.'), h('button.link', { onclick: () => sortOut() }, 'Jetzt zuordnen')),
      soon.map(c => h('div.note', {}, h('b', {}, `${c.title}: kündbar bis ${full(c.deadline)}`))), rises.map(c => h('div.note', {}, h('b', {}, `${c.title} ist teurer geworden`), h('p', {}, `${eur(-c.cents)} statt ${eur(-(c.cents - c.change))}, ${C.intervalName(c.months)}`))),
      D.contracts.filter(c => !c.planned && !c.hidden && c.until && c.last > c.until).map(c => h('div.note', {}, h('b', {}, `${c.title} bucht trotz Kündigung weiter ab`), h('p', {}, `Gekündigt zum ${full(c.until)}, letzte Buchung am ${full(c.last)}.`), h('button.link', { onclick: () => editContract(c) }, 'Ansehen'))),
      potCard('Deine Töpfe'), S.goals.length > 0 && goalsCard(),
      card(mon(ym), line('Einnahmen', eur(st.income)), line('Ausgaben', eur(st.expense)), st.saved !== 0 && line('Angelegt', eur(st.saved)), h('div.field'), barChart(past)),
      up.length > 0 && card('Demnächst', up.map(x => h('button.row', { onclick: () => openDue(x.c) }, ic(x.c.cat), h('span.mid', {}, h('b', {}, x.c.title), h('span.mut.sm', {}, x.late ? 'überfällig oder bald' : dt(x.date))), h('span.num.b' + (x.cents > 0 ? '.pos' : ''), {}, signed(x.cents)))), h('button.link', { onclick: () => { planTab = 'cal'; calMonth = calDay = ''; go('plan'); } }, 'Kalender öffnen')),
      Object.keys(S.budgets).length > 0 && card('Grenzen je Kategorie', budgetRows(ym)),
      accountsCard(),
      !demo && bk > 30 && h('div.note', {}, h('b', {}, S.backup ? `Letzte Sicherung vor ${bk} Tagen` : 'Noch keine Sicherung'), h('p', {}, 'Deine Daten liegen nur auf diesem Gerät. Ohne Sicherung sind sie bei Verlust weg.'), h('button.link', { onclick: backup }, 'Verschlüsselt sichern'))
    ];
  }

  // ---------- Umsätze ----------
  function txView() {
    // Bei gewählter Kategorie zählt von einer aufgeteilten Buchung nur der passende Teil
    const inCat = t => !fCat || !t.split ? t.cents : t.split.reduce((n, x) => n + (x.cat === fCat ? x.cents : 0), D.cats.get(t.id) === fCat ? t.split.reduce((n, x) => n - x.cents, t.cents) : 0);
    const out = h('div.card'), fill = () => {
      const n = C.norm(q), list = S.txs.filter(t => (month === 'all' || t.date.startsWith(month)) && (!fCat || D.cats.get(t.id) === fCat || (t.split || []).some(x => x.cat === fCat)) && (!fTag || t.tag === fTag) && (!fAcc || t.acc === fAcc) && (!n || C.norm([t.payee, t.purpose, t.note, t.tag, D.cats.get(t.id)].join(' ')).includes(n) || eur2.format(Math.abs(t.cents) / 100).includes(q.trim()))).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
      out.replaceChildren(); if (!list.length) return put(out, [h('p.mut', {}, 'Keine Umsätze für diese Auswahl.'), h('button.link', { onclick: () => { q = fCat = fAcc = fTag = ''; month = 'all'; render(); } }, 'Filter zurücksetzen')]);
      put(out, [line(plural(list.length, 'Umsatz', 'Umsätze'), signed(list.reduce((s, t) => s + inCat(t), 0)))]); let d = '';
      for (const t of list.slice(0, limit)) { if (t.date !== d) { d = t.date; out.append(h('p.day', {}, dt(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))); } out.append(txRow(t)); }
      if (list.length > limit) out.append(h('button.link', { onclick: () => { limit += 300; fill(); } }, 'Mehr anzeigen'));
    }; fill();
    return [h('div.filters', {}, h('input.wide', { type: 'search', value: q, placeholder: 'Suchen', 'aria-label': 'Suchen', oninput: e => { q = e.target.value; fill(); } }), select([['all', 'Gesamter Zeitraum'], ...[...D.months].reverse().map(m => [m, mon(m)])], month, { 'aria-label': 'Monat', onchange: e => { month = e.target.value; fill(); } }), select([['', 'Alle Kategorien'], ...cats()], fCat, { 'aria-label': 'Kategorie', onchange: e => { fCat = e.target.value; fill(); } }), S.accounts.length > 1 && select([['', 'Alle Konten'], ...S.accounts.map(a => [a.id, a.name])], fAcc, { className: 'wide', 'aria-label': 'Konto', onchange: e => { fAcc = e.target.value; fill(); } }), tagNames().length > 0 && select([['', 'Alle Sammlungen'], ...tagNames()], fTag, { className: 'wide', 'aria-label': 'Sammlung', onchange: e => { fTag = e.target.value; fill(); } })), out, h('div.btns', {}, h('button.btn.sec', { onclick: openImport }, 'Umsätze importieren'))];
  }

  // ---------- Planung ----------
  function editBudget(c) {
    return sheet(c || 'Neue Grenze', close => {
      const avg = C.average(D.S, D.C, D.asOf.slice(0, 7)), free = cats().filter(x => (C.CATS[x] || S.customCats.some(k => k.name === x && !k.income)) && !['Einkommen', 'Kapitalerträge', 'Umbuchung', C.SAVE].includes(x) && !(x in S.budgets)), sel = c ? null : select(free, free[0]), amt = amountInput(c ? S.budgets[c] : null), hint = h('p.mut.sm.field'), show = () => { const v = avg.byCat[c || sel.value]; hint.textContent = avg.months.length ? `Durchschnitt der letzten ${plural(avg.months.length, 'vollen Monats', 'vollen Monate')}: ${eur(v || 0)}` : 'Noch kein voller Monat zum Vergleichen.'; }; show(); if (sel) sel.addEventListener('change', show);
      return [sel && field('Kategorie', sel), field('Höchstens pro Monat in €', amt), hint, h('div.btns', {}, c && h('button.btn.danger', { onclick: () => { delete S.budgets[c]; close(); commit('Grenze entfernt'); } }, 'Entfernen'), h('button.btn', { onclick: () => { const v = C.parseAmount(amt.value); if (!(v > 0)) return toast('Bitte einen Betrag über 0 angeben.'); S.budgets[c || sel.value] = v; close(); commit('Grenze gespeichert'); } }, 'Speichern'))];
    });
  }
  const openDue = c => c.planned ? editPlanned(c.planned) : editContract(c);
  const NOTICE = [['', 'Nicht angegeben'], ['14d', '14 Tage'], ['1', '1 Monat'], ['2', '2 Monate'], ['3', '3 Monate'], ['6', '6 Monate']];
  function editContract(c) {
    return sheet(c.title, close => {
      const m0 = c.meta || {}, date = v => h('input', { type: 'date', value: v || '' }), name = h('input', { value: c.name || '', placeholder: c.payee }), dl = date(c.deadline), end = date(m0.end), notice = select(NOTICE, m0.notice || ''), until = date(c.until), note = h('input', { value: c.note || '', placeholder: 'z. B. Kundennummer' }), txs = S.txs.filter(t => c.ids.includes(t.id)).sort((a, b) => a.date < b.date ? 1 : -1);
      const meta = (x, msg = 'Gespeichert') => { let m = S.contracts.find(m => c.ids.includes(m.tx)); if (!m) S.contracts.push(m = { tx: c.key }); Object.assign(m, x); close(); return commit(msg); }, all = () => ({ name: name.value.trim(), deadline: dl.value, end: end.value, notice: notice.value, until: until.value, note: note.value.trim() });
      const calc = () => { if (end.value && notice.value) dl.value = notice.value === '14d' ? C.addDays(end.value, -14) : C.addMonths(end.value, -notice.value); }; end.addEventListener('change', calc); notice.addEventListener('change', calc);
      const steps = txs.filter((t, i) => i === txs.length - 1 || t.cents !== txs[i + 1].cents), out = c.cents < 0 && !c.transfer;
      return [h('p.big.num', {}, eur(c.cents)), h('p.mut', {}, `${C.intervalName(c.months)} · ${eur(c.perMonth * 12)} im Jahr`), h('p.mut.sm', {}, C.ended(c) ? `Gekündigt zum ${full(c.until)}` : c.active ? `Nächste Buchung etwa am ${full(c.next)}` : `Vermutlich beendet, letzte Buchung am ${full(c.last)}`),
        h('div.field', {}, h('span', {}, 'Bisher'), line(`${plural(txs.length, 'Buchung', 'Buchungen')} seit ${full(c.first)}`, eur(txs.reduce((n, t) => n + t.cents, 0))), steps.length > 1 && steps.length < 7 && steps.map(t => line('Betrag ab ' + full(t.date), eur(t.cents)))),
        out && h('button.btn.sec.self', { onclick: () => { meta(all(), '').then(() => { const n = D.contracts.find(x => x.ids.includes(c.key)); if (n) cancelLetter(n); }); } }, h('b', {}, 'Kündigung schreiben'), h('span.sm.blk', {}, 'Fertiger Text zum Kopieren oder Teilen')),
        field('Eigener Name', name), out && [h('div.two', {}, field('Läuft bis', end), field('Kündigungsfrist', notice)), h('div.two', {}, field('Kündigen bis', dl), field('Gekündigt zum', until)), h('p.mut.sm.field', {}, 'Vor „Kündigen bis“ erinnert dich die Übersicht 60 Tage lang. Nach „Gekündigt zum“ rechnet die Prognose nicht mehr mit dem Vertrag.')], field('Notiz', note), h('div.field', {}, h('span', {}, 'Letzte Buchungen'), txs.slice(0, 5).map(t => line(full(t.date), eur(t.cents)))),
        h('div.btns', {}, h('button.btn.danger', { onclick: () => meta({ hidden: !c.hidden }) }, c.hidden ? 'Wieder anzeigen' : 'Kein Vertrag'), h('button.btn', { onclick: () => meta(all()) }, 'Speichern'))];
    });
  }
  const copy = async (area, msg) => { try { await navigator.clipboard.writeText(area.value); toast(msg); } catch { area.focus(); area.select(); toast('Der Text ist markiert. Tippe auf „Kopieren“.'); } };
  const cancelLetter = c => sheet('Kündigung schreiben', close => {
    const me = S.sender || {}, m = c.meta || {}, name = h('input', { value: me.name || '', autocomplete: 'off' }), addr = h('textarea', { value: me.addr || '', rows: 2, placeholder: 'Straße, PLZ und Ort' }), to = h('input', { value: c.title }), no = h('input', { value: c.note || '', placeholder: 'Kunden- oder Vertragsnummer' }), day = h('input', { type: 'date', value: m.end || '' }), out = h('textarea.letter', { rows: 14, 'aria-label': 'Text der Kündigung' });
    const draw = () => out.value = [[name.value.trim(), addr.value.trim()].filter(Boolean).join('\n'), to.value.trim(), full(D.today), 'Kündigung' + (no.value.trim() ? `, ${no.value.trim()}` : ''), 'Sehr geehrte Damen und Herren,', `hiermit kündige ich meinen Vertrag bei Ihnen ${day.value ? `zum ${full(day.value)}, hilfsweise ` : ''}zum nächstmöglichen Zeitpunkt.`, 'Bitte bestätigen Sie mir die Kündigung und den Tag, an dem der Vertrag endet, schriftlich. Eine erteilte Einzugsermächtigung widerrufe ich zum Ende des Vertrags.', 'Mit freundlichen Grüßen', name.value.trim()].filter(Boolean).join('\n\n'); draw(); for (const e of [name, addr, to, no, day]) e.addEventListener('input', draw);
    const keep = () => { S.sender = { name: name.value.trim(), addr: addr.value.trim() }; if (!demo) persist(); };
    return [h('div.two', {}, field('Dein Name', name), field('Anbieter', to)), field('Deine Anschrift', addr), h('div.two', {}, field('Nummer', no), field('Zum Datum', day)), h('p.mut.sm.field', {}, 'Ohne Datum gilt der nächstmögliche Zeitpunkt. Name und Anschrift bleiben verschlüsselt auf diesem Gerät.'), field('Dein Text', out),
      h('div.btns', {}, navigator.share && h('button.btn.sec', { onclick: async () => { keep(); try { await navigator.share({ text: out.value }); } catch (e) { if (e.name !== 'AbortError') copy(out, 'Text kopiert'); } } }, 'Teilen'), h('button.btn', { onclick: () => { keep(); copy(out, 'Text kopiert'); } }, 'Text kopieren'))];
  });
  function editPlanned(p) {
    const item = p && D.planned.find(x => x.planned === p);
    return sheet(p ? p.name : 'Zahlung planen', close => {
      let income = !!p && p.cents > 0, cat = p ? p.cat : '', own = !!p; const ctx = C.context(S), name = h('input', { value: p ? p.name : '', placeholder: 'z. B. Zahnarzt', maxLength: 40 }), amt = amountInput(p ? Math.abs(p.cents) : null), day = h('input', { type: 'date', value: item && !item.over ? item.next : p ? p.date : '' }), was = day.value, rep = select([['0', 'Einmalig'], ...C.INTERVALS.map(i => [String(i[0]), i[3]])], String(p ? p.months : 0)), until = h('input', { type: 'date', value: p && p.until || '' }), uf = field('Letzte Zahlung', until), acc = select(S.accounts.map(a => [a.id, a.name]), p && accName(p.acc) ? p.acc : (S.accounts.find(a => a.kind === 'giro') || S.accounts[0]).id), pick = h('div'), err = h('p.bad.sm', { role: 'alert' });
      const guess = () => { if (!own) { const c = name.value.trim() ? C.autoCategory({ payee: name.value, purpose: '', type: '', iban: '', cents: income ? 1 : -1 }, ctx) : income ? 'Einkommen' : 'Sonstiges'; if (c !== cat || !pick.firstChild) { cat = c; pick.replaceChildren(catPicker(cat, x => { cat = x; own = true; })); } } }, seg = h('div.seg.gap', { role: 'group', 'aria-label': 'Art' }, [['Ausgabe', false], ['Einnahme', true]].map(([t, v]) => h('button', { onclick: () => { income = v; drawSeg(); guess(); } }, t))), drawSeg = () => [...seg.children].forEach((b, i) => b.setAttribute('aria-pressed', String(income === !!i))), drawRep = () => uf.hidden = rep.value === '0';
      drawSeg(); drawRep(); if (own) pick.append(catPicker(cat, x => cat = x)); else guess(); name.addEventListener('input', guess); rep.addEventListener('change', drawRep);
      return [item && item.twin && h('div.note.field', {}, `Berry erkennt diese Zahlung inzwischen selbst als Vertrag „${item.twin}“. Du kannst sie hier löschen.`), item && !item.over && item.left && h('p.mut', {}, `Noch ${plural(item.left, 'Zahlung', 'Zahlungen')}, zusammen ${eur(item.left * p.cents)}`), seg, field('Wofür', name), h('div.two', {}, field('Betrag in €', amt), field(p && p.months ? 'Nächste Zahlung' : 'Datum', day)), h('div.two', {}, field('Wie oft', rep), uf), field('Konto', acc), h('div.field', {}, h('span', {}, 'Kategorie')), pick,
        h('p.mut.sm.field', {}, 'Zählt bei „frei verfügbar“, in Töpfen, im Kalender und in der Prognose mit. Sobald die passende Buchung importiert ist, hakt Berry sie ab.'), err,
        h('div.btns', {}, p && h('button.btn.danger', { onclick: () => { S.planned = S.planned.filter(x => x !== p); close(); commit('Geplante Zahlung gelöscht'); } }, 'Löschen'), item && !item.over && !item.twin && h('button.btn.sec', { onclick: () => { p.done = [...p.done || [], item.next]; close(); commit('Abgehakt'); } }, 'Erledigt'),
          h('button.btn', { onclick: () => { const c = C.parseAmount(amt.value), m = +rep.value; if (!name.value.trim()) return err.textContent = 'Bitte einen Namen angeben.'; if (!c) return err.textContent = 'Bitte einen Betrag angeben.'; if (!day.value) return err.textContent = 'Bitte ein Datum angeben.'; if (m && until.value && until.value < day.value) return err.textContent = 'Die letzte Zahlung liegt vor der nächsten.';
            const t = p || { id: uid(), created: now() }; if (!p || day.value !== was) { t.date = day.value; t.done = []; } Object.assign(t, { name: name.value.trim(), cents: (income ? 1 : -1) * Math.abs(c), months: m, until: m ? until.value : '', acc: acc.value, cat }); if (!p) S.planned.push(t); close(); commit('Gespeichert'); } }, 'Speichern'))];
    });
  }

  // ---------- Sparziele ----------
  const goalText = (g, s) => s.done ? 'Geschafft' : s.late ? `Noch ${eurR(s.left)}, der Termin ist vorbei` : g.date ? `${eurR(s.need)} im Monat bis ${mon(g.date.slice(0, 7), { month: 'short', year: 'numeric' })}` : s.eta ? `Bei ${eurR(g.rate)} im Monat geschafft im ${mon(s.eta.slice(0, 7))}` : `Noch ${eurR(s.left)}`;
  const goalsCard = () => card('Sparziele', S.goals.map(g => { const s = C.goalStats(S, g, D.asOf); return h('button.bud', { onclick: () => openGoal(g) }, h('div.line', {}, h('b', {}, g.name), h('span.num', {}, `${eurR(s.saved)} von ${eurR(g.target)}`)), h('div.meter', {}, h('i.sweep', { style: { width: Math.max(0, Math.min(100, s.saved / g.target * 100)) + '%', background: s.done ? 'var(--good)' : null } })), h('span.sm.mut', {}, goalText(g, s))); }), !S.goals.length && h('p.mut', {}, 'Lege fest, worauf du sparst. Berry rechnet aus, wie viel du dafür im Monat brauchst.'), h('div.btns', {}, h('button.btn.sec', { onclick: () => editGoal() }, 'Sparziel anlegen')));
  const openGoal = g => sheet(g.name, close => {
    const s = C.goalStats(S, g, D.asOf), v = amountInput(null), linked = g.link && (accName(g.link) || (S.assets.find(a => a.id === g.link) || {}).name), book = sign => { const c = C.parseAmount(v.value); if (!(c > 0)) return toast('Bitte einen Betrag über 0 angeben.'); if (sign < 0 && c > s.saved) return toast('So viel ist noch nicht gespart.'); g.entries = [...g.entries || [], { date: now(), cents: sign * c }]; close(); commit(sign > 0 ? `${eur(c)} für ${g.name} zurückgelegt` : `${eur(c)} entnommen`); };
    return [h('p.big.num', {}, eurR(s.saved)), h('p.mut', {}, `von ${eurR(g.target)}, das sind ${pct(s.saved / g.target)}`), h('div.meter', {}, h('i', { style: { width: Math.max(0, Math.min(100, s.saved / g.target * 100)) + '%' } })), h('p', {}, goalText(g, s)), s.enough === false && h('p.warn.sm', {}, `Mit ${eurR(g.rate)} im Monat dauert es bis ${mon(s.eta.slice(0, 7))}.`), s.enough && h('p.mut.sm', {}, `Deine ${eurR(g.rate)} im Monat reichen dafür.`),
      linked ? h('p.mut.sm.field', {}, `Der Stand kommt von „${linked}“.`) : [field('Betrag in €', v), h('p.mut.sm.field', {}, 'Berry merkt sich nur die Zahl. Geld überweisen musst du selbst.'), (g.entries || []).length > 0 && h('div.field', {}, h('span', {}, 'Zuletzt'), g.entries.slice(-4).reverse().map(e => line(full(e.date), signed(e.cents))))],
      h('button.link', { onclick: () => { close(); editGoal(g); } }, 'Ziel ändern'), !linked && h('div.btns', {}, h('button.btn.sec', { onclick: () => book(-1) }, 'Entnehmen'), h('button.btn', { onclick: () => book(1) }, 'Zurücklegen'))];
  });
  const editGoal = (g, preset = {}) => sheet(g ? g.name : 'Neues Sparziel', close => {
    const o = g || preset, name = h('input', { value: o.name || '', placeholder: 'z. B. Urlaub', maxLength: 40 }), target = amountInput(o.target || null), day = h('input', { type: 'date', value: o.date || '' }), rate = amountInput(o.rate || null, { placeholder: 'optional' }), taken = new Set(S.goals.filter(x => x !== g).map(x => x.link)), link = select([['', 'Ich trage es selbst ein'], ...[...S.accounts.filter(a => a.anchor), ...S.assets].filter(a => !taken.has(a.id)).map(a => [a.id, 'Stand von ' + a.name])], o.link || ''), start = amountInput(null), sf = field('Schon gespart in €', start), show = () => sf.hidden = !!g || !!link.value; show(); link.addEventListener('change', show);
    return [field('Wofür', name), h('div.two', {}, field('Ziel in €', target), field('Bis wann', day)), field('Sparrate pro Monat in €', rate), field('Woher kommt der Stand', link), sf, h('div.btns', {}, g && h('button.btn.danger', { onclick: async () => { if (await ask(`${g.name} löschen?`, 'Das Ziel und seine Einträge verschwinden. Deine Konten bleiben unverändert.', 'Löschen', true)) { S.goals = S.goals.filter(x => x !== g); close(); commit('Sparziel gelöscht'); } } }, 'Löschen'),
      h('button.btn', { onclick: () => { const c = C.parseAmount(target.value), num = e => e.value.trim() ? C.parseAmount(e.value) : 0, r = num(rate), b = num(start); if (!name.value.trim()) return toast('Bitte einen Namen angeben.'); if (!(c > 0)) return toast('Bitte einen Zielbetrag über 0 angeben.'); if (r == null || r < 0 || b == null || b < 0) return toast('Den Betrag verstehe ich nicht.'); const t = g || { id: uid(), entries: b && !link.value ? [{ date: now(), cents: b }] : [] }; Object.assign(t, { name: name.value.trim(), target: c, date: day.value, rate: r, link: link.value }); if (!g) S.goals.push(t); close(); commit('Sparziel gespeichert'); } }, 'Speichern'))];
  });

  // ---------- Kalender ----------
  function calendar() {
    const cur = D.asOf.slice(0, 7), first = D.months[0] < cur ? D.months[0] : cur, last = C.shiftMonth(cur, 12); if (!calMonth || calMonth < first || calMonth > last) { calMonth = cur; calDay = ''; }
    const ym = calMonth, n = C.lastOfMonth(ym), end = ym + '-' + n, lead = (C.toDay(ym + '-01') + 3) % 7, days = new Map(), at = d => days.get(d) || days.set(d, { txs: [], due: [] }).get(d);
    for (const t of S.txs) if (t.date.startsWith(ym) && (D.cats.get(t.id) !== 'Umbuchung' || D.cats.toSaving.has(t.id))) at(t.date).txs.push(t);
    const due = end > D.asOf ? C.upcoming(D.contracts, D.asOf, end).filter(x => x.date.startsWith(ym)) : []; for (const x of due) at(x.date).due.push(x);
    const sum = l => l.reduce((s, x) => s + x.cents, 0), small = c => hide ? '••' : (c > 0 ? '+' : '−') + Math.round(Math.abs(c) / 100).toLocaleString('de-DE', { useGrouping: 'always' }), move = k => { calMonth = C.shiftMonth(ym, k); calDay = ''; render(); };
    const cell = d => { const x = days.get(d), c = x ? sum(x.txs) + sum(x.due) : 0, open = x && x.due.length > 0; return h('button.day0' + (d === D.today ? '.today' : '') + (open ? '.open' : ''), { 'aria-pressed': String(d === calDay), 'aria-label': dt(d, { day: 'numeric', month: 'long' }) + (x ? `, ${eurR(c)}${open ? ' erwartet' : ''}` : ''), onclick: () => { calDay = calDay === d ? '' : d; render(); } }, h('span', {}, String(+d.slice(8))), x && h('span.num.c' + (c > 0 ? '.pos' : ''), {}, small(c))); };
    const sel = calDay && days.get(calDay), rowDue = x => h('button.row', { onclick: () => openDue(x.c) }, ic(x.c.cat), h('span.mid', {}, h('b', {}, x.c.title), h('span.mut.sm', {}, (x.late ? 'überfällig oder bald' : dt(x.date)) + (x.c.planned ? ' · geplant' : ' · erwartet'))), h('span.num.b' + (x.cents > 0 ? '.pos' : ''), {}, signed(x.cents)));
    return [card('', h('div.calhead', {}, h('button.icon', { 'aria-label': 'Voriger Monat', disabled: ym <= first, onclick: () => move(-1) }, icon('M15 5l-7 7 7 7')), h('h2', {}, mon(ym)), h('button.icon', { 'aria-label': 'Nächster Monat', disabled: ym >= last, onclick: () => move(1) }, icon('M9 5l7 7-7 7'))),
      h('div.cal', {}, ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(x => h('span.mut.sm', { 'aria-hidden': 'true' }, x)), Array.from({ length: lead }, () => h('span')), Array.from({ length: n }, (_, i) => cell(ym + '-' + String(i + 1).padStart(2, '0')))), h('p.mut.sm.field', {}, 'Umrandete Tage sind erwartet, die anderen gebucht.')),
      calDay ? card(dt(calDay, { weekday: 'long', day: 'numeric', month: 'long' }), sel ? [sel.due.map(rowDue), sel.txs.map(txRow)] : h('p.mut', {}, 'Nichts gebucht oder erwartet.')) : card('Noch erwartet', due.length ? [line('Ausgaben', eur(sum(due.filter(x => x.cents < 0)))), due.some(x => x.cents > 0) && line('Einnahmen', eur(sum(due.filter(x => x.cents > 0)))), h('div.field'), due.map(rowDue)] : h('p.mut', {}, end <= D.asOf ? 'Dieser Monat ist abgeschlossen. Tippe auf einen Tag, um seine Buchungen zu sehen.' : 'Für diesen Monat ist nichts mehr zu erwarten.')),
      h('div.btns', {}, h('button.btn.sec', { onclick: () => editPlanned() }, 'Zahlung planen'))];
  }
  const due = c => c.next.slice(0, 4) === D.today.slice(0, 4) || c.months && c.months < 6 ? dt(c.next) : full(c.next);
  function planView() {
    const tabs = segs([['budget', 'Budgets'], ['contracts', 'Verträge'], ['cal', 'Kalender'], ['forecast', 'Prognose']], planTab, v => planTab = v);
    if (planTab === 'budget') {
      const n = Object.keys(S.budgets).length, pots = potCard('Töpfe im ' + mon(D.asOf.slice(0, 7), { month: 'long' }));
      return [tabs, pots, goalsCard(), card('Grenzen je Kategorie', n ? budgetRows(D.asOf.slice(0, 7)) : h('p.mut', {}, 'Zusätzlich zu den Töpfen kannst du einzelne Kategorien begrenzen, zum Beispiel Essen gehen.'), h('div.btns', {}, h('button.btn.sec', { onclick: () => editBudget() }, 'Grenze anlegen')))];
    }
    if (planTab === 'cal') return [tabs, calendar()];
    if (planTab === 'contracts') {
      const real = D.contracts.filter(c => !c.planned), out = real.filter(c => c.active && !c.hidden && !c.transfer && c.cat !== C.SAVE && c.cents < 0), sav = real.filter(c => c.active && !c.hidden && c.cents < 0 && (c.transfer || c.cat === C.SAVE)), rare = out.filter(c => c.months > 1 && !C.ended(c)).sort((a, b) => a.next < b.next ? -1 : 1), inc = real.filter(c => c.active && !c.hidden && c.cents > 0), end = real.filter(c => !c.active && !c.hidden), hid = real.filter(c => c.hidden), sum = out.reduce((s, c) => s - c.perMonth, 0);
      const row = c => h('button.row', { onclick: () => editContract(c) }, ic(c.cat), h('span.mid', {}, h('b', {}, c.title), h('span.mut.sm', {}, (C.ended(c) ? 'gekündigt zum ' + full(c.until) : c.active ? due(c) : 'zuletzt ' + full(c.last)) + ' · ' + C.intervalName(c.months))), h('span.num.b' + (c.cents > 0 ? '.pos' : ''), {}, signed(c.cents)));
      return [tabs, h('div.stats', {}, h('div.card', {}, h('span.mut.sm', {}, 'Pro Monat'), h('strong', {}, eur(sum))), h('div.card', {}, h('span.mut.sm', {}, 'Pro Jahr'), h('strong', {}, eur(sum * 12)))), out.length ? card('Laufend', out.map(row)) : card('', h('p.mut', {}, 'Verträge erkennt die App an regelmäßigen Buchungen. Monatliche brauchen drei, jährliche zwei Buchungen in deinen Daten.')),
        card('Geplante Zahlungen', D.planned.length ? D.planned.map(c => h('button.row', { onclick: () => editPlanned(c.planned) }, ic(c.cat), h('span.mid', {}, h('b', {}, c.title), h('span.mut.sm', {}, c.twin ? 'wird jetzt automatisch erkannt' : c.over ? 'erledigt' : due(c) + ' · ' + (C.intervalName(c.months) || 'einmalig') + (c.left ? `, noch ${c.left}-mal` : ''))), h('span.num.b' + (c.cents > 0 ? '.pos' : ''), {}, signed(c.cents)))) : h('p.mut', {}, 'Trag ein, was demnächst kommt, zum Beispiel eine Rechnung, eine Urlaubsanzahlung oder Raten.'), h('div.btns', {}, h('button.btn.sec', { onclick: () => editPlanned() }, 'Zahlung planen'))),
        rare.length > 0 && card('Seltene Zahlungen', line('Dafür monatlich zurücklegen', eur(rare.reduce((s, c) => s - c.perMonth, 0))), rare.slice(0, 3).map(c => line(`${c.title}, ${due(c)}`, eur(-c.cents)))), inc.length > 0 && card('Regelmäßige Einnahmen', inc.map(row)), sav.length > 0 && card('Regelmäßig gespart und angelegt', sav.map(row)), end.length > 0 && card('Vermutlich beendet', end.map(row)), hid.length > 0 && card('Ausgeblendet', hid.map(row))];
    }
    const f = C.forecast(S, D.cats, D.contracts, D.asOf, horizon); if (!f) return [tabs, card('', h('p', {}, 'Für die Prognose braucht die App mindestens einen Kontostand.'), h('div.btns', {}, S.accounts.filter(a => a.kind !== 'spar').map(a => h('button.btn.sec', { onclick: () => editAccount(a) }, a.name))))];
    return [tabs, segs([[1, '1 Monat'], [3, '3 Monate'], [6, '6 Monate'], [12, '1 Jahr']], horizon, v => horizon = v, 'Zeitraum'), card('Voraussichtlicher Kontostand', count(h('p.big'), 'fc', f.points.at(-1).cents), h('p.mut.sm.field', {}, `am ${full(f.points.at(-1).date)}, heute ${eurR(f.points[0].cents)}`), lineChart(f.points, 'Voraussichtlicher Kontostand'), line('Tiefster Stand', `${eurR(f.low.cents)} am ${dt(f.low.date)}`, '.field'), f.low.cents < 0 && h('p.bad.sm', {}, '⚠ Das Konto könnte ins Minus rutschen.')),
      card('So wird gerechnet', line('Regelmäßige Einnahmen', eurR(f.events.filter(e => e.cents > 0).reduce((s, e) => s + e.cents, 0))), line('Verträge und Geplantes', eurR(f.events.filter(e => e.cents < 0).reduce((s, e) => s + e.cents, 0))), line('Übrige Ausgaben pro Tag', eurR(f.perDay)), h('p.mut.sm.field', {}, (f.basis.length ? `Übrige Ausgaben sind der Durchschnitt aus ${f.basis.map(m => mon(m, { month: 'long' })).join(', ')}. ` : 'Für die übrigen Ausgaben fehlt noch ein voller Monat. ') + 'Unregelmäßige Einnahmen und Kursgewinne sind nicht enthalten.'))];
  }

  // ---------- Berichte ----------
  function reports() {
    const tabs = segs([['recap', 'Recap'], ['balance', 'Bilanz'], ['worth', 'Vermögen']], repTab, v => repTab = v), years = [...new Set(D.months.map(m => m.slice(0, 4)))].reverse(); if (!D.months.length && repTab !== 'worth') return [tabs, card('', h('p.mut', {}, 'Noch keine Umsätze.'))];
    if (repTab === 'recap') {
      if (!D.months.includes(repPeriod) && !years.includes(repPeriod)) repPeriod = D.months.at(-1);
      const r = C.recap(D.S, D.C, D.contracts, repPeriod, D.asOf), yr = repPeriod.length === 4, name = yr ? repPeriod : mon(repPeriod), prev = yr ? r.prev : mon(r.prev, { month: 'long' }), un = D.unsure.filter(t => t.date.startsWith(repPeriod)).length, diff = r.diff, same = !r.partial ? '' : yr ? ` (${plural(r.months, 'gleicher Monat', 'gleiche Monate')})` : ' (gleiche Tage)';
      return [tabs, h('div.filters', {}, select([...[...D.months].reverse().map(m => [m, mon(m)]), ...years.map(y => [y, 'Jahr ' + y])], repPeriod, { className: 'wide', 'aria-label': 'Zeitraum', onchange: e => { repPeriod = e.target.value; render(); } })),
        h('section.card.dark', {}, h('p.mut', {}, `Dein Recap ${name}`), count(h('p.big'), 'net', r.a.net, x => eur(Math.round(x))), h('p', {}, r.a.net >= 0 ? 'mehr eingenommen als ausgegeben' + (r.rate != null ? `, das sind ${pct(r.rate)} deiner Einnahmen` : '') : 'mehr ausgegeben als eingenommen'), repPeriod === (yr ? D.asOf.slice(0, 4) : D.asOf.slice(0, 7)) && h('p.mut.sm', {}, `Zwischenstand bis ${dt(D.asOf)}`)),
        un > 0 && h('div.note', {}, `${plural(un, 'Buchung ist', 'Buchungen sind')} noch nicht sicher zugeordnet.`, h('button.link', { onclick: () => sortOut() }, 'Jetzt zuordnen')),
        h('div.stats', {}, [['Eingenommen', r.a.income], ['Ausgegeben', r.a.expense], ['Davon Verträge', r.fixed], ['Angelegt', r.a.saved]].map(([l, v]) => h('div.card', {}, h('span.mut.sm', {}, l), count(h('strong'), l, v)))),
        card('Wohin das Geld ging', catBars(r.top, repPeriod)), Object.keys(r.a.inCat).length > 0 && card('Woher es kam', Object.entries(r.a.inCat).sort((a, b) => b[1] - a[1]).map(([c, v]) => line(lab(c), eurR(v)))),
        card('Auffällig', r.b && line(`Ausgaben gegenüber ${prev}${same}`, (diff > 0 ? '+' : '') + eurR(diff)), r.b && r.changes.filter(x => Math.abs(x.diff) >= 2000).slice(0, 3).map(x => line(lab(x.cat), (x.diff > 0 ? '+' : '') + eurR(x.diff))), r.biggest && line(`Größte einzelne Ausgabe: ${r.biggest.payee}`, eurR(-r.biggest.cents)), r.frequent && line(`Am häufigsten: ${r.frequent.name}, ${r.frequent.n}-mal`, eurR(r.frequent.cents)), !yr && r.b && r.newContracts.map(c => line(`Neu regelmäßig: ${c.title}`, eur(c.cents)))),
        card('Sammlungen', C.tagStats(D.S, D.C).map(g => h('button.row', { onclick: () => openTag(g) }, h('span.mid', {}, h('b', {}, g.tag), h('span.mut.sm', {}, `${plural(g.n, 'Buchung', 'Buchungen')}, ${g.from === g.to ? full(g.from) : dt(g.from) + ' bis ' + full(g.to)}`)), h('span.num.b', {}, eurR(g.cents)))), !tagNames().length && h('p.mut', {}, 'Was hat der Urlaub oder der Umzug wirklich gekostet? Eine Sammlung zählt es über alle Kategorien zusammen.'), h('div.btns', {}, h('button.btn.sec', { onclick: newTag }, 'Sammlung anlegen')))];
    }
    if (repTab === 'balance') {
      if (!years.includes(repYear)) repYear = years[0]; const ms = D.months.filter(m => m.startsWith(repYear)), cur = D.asOf.slice(0, 7), span = ms.reduce((n, m) => n + (m === cur ? +D.asOf.slice(8) / C.lastOfMonth(m) : 1), 0) || 1, y = C.periodStats(D.S, D.C, repYear), th = t => h('th', { scope: 'col' }, t);
      return [tabs, h('div.filters', {}, select(years.map(v => [v, 'Jahr ' + v]), repYear, { className: 'wide', 'aria-label': 'Jahr', onchange: e => { repYear = e.target.value; render(); } })), card('Monat für Monat', h('div.scroll', {}, h('table', {}, h('thead', {}, h('tr', {}, th('Monat'), th('Ein'), th('Aus'), th('Übrig'), th('Anlage'))), h('tbody', {}, ms.map(m => { const s = C.monthStats(D.S, D.C, m); return h('tr', {}, h('td', {}, mon(m, { month: 'short' })), h('td', {}, eurR(s.income)), h('td', {}, eurR(s.expense)), h('td' + (s.net < 0 ? '.bad' : ''), {}, eurR(s.net)), h('td', {}, eurR(s.saved))); })), h('tfoot', {}, h('tr', {}, h('td', {}, 'Summe'), h('td', {}, eurR(y.income)), h('td', {}, eurR(y.expense)), h('td', {}, eurR(y.net)), h('td', {}, eurR(y.saved)))))), h('p.mut.sm.field', {}, '„Übrig“ enthält, was du angelegt hast. Umbuchungen zwischen deinen Konten zählen nicht mit.')),
        card('Ausgaben nach Kategorie', h('div.scroll', {}, h('table', {}, h('thead', {}, h('tr', {}, th('Kategorie'), th('Jahr'), th('Ø Monat'))), h('tbody', {}, Object.entries(y.byCat).sort((a, b) => b[1] - a[1]).map(([c, v]) => h('tr', {}, h('td', {}, c), h('td', {}, eurR(v)), h('td', {}, eurR(v / span))))))))];
    }
    const w = C.netWorth(S, D.asOf), rw = C.runway(D.S, D.C, D.asOf), pts = D.months.slice(-13).map(m => { const e = m + '-' + C.lastOfMonth(m), date = e > D.asOf ? D.asOf : e; return { date, cents: C.netWorth(S, date).total }; });
    return [tabs, card('Vermögen', count(h('p.big'), 'worth', w.total), h('p.mut.sm.field', {}, 'Konten plus eigene Werte, Stand ' + full(D.asOf)), pts.length > 1 && lineChart(pts, 'Vermögen'), h('p.mut.sm.field', {}, 'Ältere Monate sind nur so vollständig wie die importierten Umsätze. Eigene Werte wie das Depot zählen erst ab ihrem ersten Stand, ein Sprung dort ist also kein Gewinn.')), card('Konten', S.accounts.filter(a => a.anchor).map(a => line(a.name, eur(C.balanceAt(S, a, D.asOf)))), line('Summe', eur(w.accounts), '.total')),
      rw && card('Notgroschen', h('p.big.num', {}, hide ? '••' : (rw.months >= 24 ? 'über 24' : rw.months.toLocaleString('de-DE', { maximumFractionDigits: 1 })) + ' Monate'), h('p.mut.sm', {}, `So lange reicht das Geld auf deinen Konten, wenn nichts mehr hereinkommt. Im Schnitt gibst du ${eurR(rw.perMonth)} im Monat aus. Das Depot zählt nicht mit.`), rw.months < 3 && !S.goals.some(g => g.name === 'Notgroschen') && h('div.btns', {}, h('button.btn.sec', { onclick: () => editGoal(null, { name: 'Notgroschen', target: Math.ceil(rw.perMonth * 3 / 10000) * 10000 }) }, 'Drei Monatsausgaben als Sparziel'))), card('Depot, Kredite und andere Werte', S.assets.map(a => h('button.row', { onclick: () => editAsset(a) }, h('span.mid', {}, h('b', {}, a.name), h('span.mut.sm', {}, a.values.length ? 'Stand ' + full(a.values.reduce((x, v) => v.date > x ? v.date : x, '')) : '')), h('span.num.b', {}, eur(C.assetAt(a, D.asOf))))), h('p.mut.sm.field', {}, 'Den Depotwert trägst du selbst ein. Kurse abzurufen hieße, eine Verbindung nach außen aufzubauen.'), h('div.btns', {}, h('button.btn.sec', { onclick: () => editAsset() }, 'Wert hinzufügen')))];
  }
  // Fällt die Quelle eines Sparziels weg, bleibt ihr letzter Stand als eigener Eintrag
  const unlink = id => { for (const g of S.goals) if (g.link === id) { g.entries = [{ date: now(), cents: Math.max(0, C.goalStats(S, g, D.asOf).saved) }]; g.link = ''; } };
  const editAsset = a => sheet(a ? a.name : 'Wert hinzufügen', close => { const n = h('input', { value: a ? a.name : '', placeholder: 'z. B. Depot' }), v = amountInput(a ? C.assetAt(a, D.today) : null), d = h('input', { type: 'date', value: D.today, max: D.today }); return [field('Name', n), field('Wert in €, Schulden mit Minus', v), field('Stand vom', d), h('div.btns', {}, a && h('button.btn.danger', { onclick: () => { unlink(a.id); S.assets = S.assets.filter(x => x !== a); close(); commit('Entfernt'); } }, 'Entfernen'), h('button.btn', { onclick: () => { const c = C.parseAmount(v.value); if (c == null || !n.value.trim() || !d.value) return toast('Bitte Name, Wert und Datum angeben.'); if (!a) S.assets.push(a = { id: uid(), values: [] }); a.name = n.value.trim(); a.values = a.values.filter(x => x.date !== d.value).concat({ date: d.value, cents: c }); close(); commit('Gespeichert'); } }, 'Speichern'))]; });
  const editAccount = a => sheet(a ? a.name : 'Konto anlegen', close => {
    const n = h('input', { value: a ? a.name : '', placeholder: 'z. B. BW-Bank', maxLength: 40 }), cur = a && a.anchor ? C.balanceAt(S, a, D.today) : null, b = amountInput(cur), k = a && a.kind === 'bar' ? null : select([['giro', 'Alltag: Girokonto, Karte, PayPal'], ['spar', 'Sparen: Tagesgeld, Verrechnungskonto']], a ? a.kind : 'giro');
    return [field('Name', n), k && field('Art', k), field('Kontostand heute in €', b), h('p.mut.sm.field', {}, 'Sparkonten zählen zum Vermögen, aber nicht zum frei verfügbaren Geld.'), h('div.btns', {}, a && a.kind !== 'bar' && h('button.btn.danger', { onclick: async () => { if (await ask(`${a.name} löschen?`, `Das Konto und seine ${S.txs.filter(t => t.acc === a.id).length} Buchungen werden entfernt.`, 'Löschen', true)) { unlink(a.id); S.txs = S.txs.filter(t => t.acc !== a.id); S.accounts = S.accounts.filter(x => x !== a); S.gone = S.gone.filter(g => g.acc !== a.id); for (const p of S.planned) if (p.acc === a.id) p.acc = (S.accounts.find(x => x.kind === 'giro') || S.accounts[0]).id; close(); commit('Konto gelöscht'); } } }, 'Löschen'), h('button.btn', { onclick: () => { const c = C.parseAmount(b.value); if (b.value.trim() && c == null) return toast('Den Betrag verstehe ich nicht.'); if (!a) S.accounts.push(a = { id: uid(), source: '', iban: '' }); a.name = n.value.trim() || 'Konto'; if (k) a.kind = k.value; if (c != null && c !== cur) a.anchor = { date: now(), cents: c, at: Date.now(), manual: true }; close(); commit('Gespeichert'); } }, 'Speichern'))];
  });

  // ---------- Einstellungen, Sicherung ----------
  // Auf dem Handy über das Teilen-Menü, sonst als Download. true, wenn die Datei übergeben wurde.
  async function handOut(file, what) {
    try { if (matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file] }); else { const a = h('a', { href: URL.createObjectURL(file), download: file.name }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 60000); } return true; } catch (e) { if (e.name !== 'AbortError') toast(`${what} fehlgeschlagen: ${e.message}`); return false; }
  }
  const exportCsv = () => sheet('Als Tabelle ausgeben', close => [h('p', {}, `Alle ${S.txs.length} Buchungen als CSV-Datei für Excel oder Numbers.`), h('div.note.field', {}, h('b', {}, 'Diese Datei ist nicht verschlüsselt'), h('p', {}, 'Wer sie öffnet, sieht deine Umsätze. In iCloud oder einem Chat liegt sie nicht mehr nur auf deinem Gerät. Zum Sichern und für den Gerätewechsel nimm „Verschlüsselt sichern“.')), h('div.btns', {}, h('button.btn.sec', { onclick: () => close() }, 'Abbrechen'), h('button.btn', { onclick: async () => { const f = new File([C.toCsv(S, D.cats)], `${NAME.toLowerCase()}-umsaetze-${now()}.csv`, { type: 'text/csv' }); if (await handOut(f, 'Ausgabe')) { close(); toast('Tabelle ausgegeben'); } } }, 'Datei erstellen'))]);
  async function backup() {
    if (!await persist()) return; // sonst fehlten die letzten Änderungen in der Datei
    let box; try { box = await Store.read(); } catch (e) { return toast('Sicherung fehlgeschlagen: ' + e.message, 9000); }
    const name = `${NAME.toLowerCase()}-sicherung-${now()}.json`, file = new File([JSON.stringify(box)], name, { type: 'application/json' });
    if (!await handOut(file, 'Sicherung')) return;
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
  const changePw = () => sheet('Passwort ändern', close => { const o = h('input', { type: 'password', autocomplete: 'current-password' }), a = h('input', { type: 'password', autocomplete: 'new-password' }), b = h('input', { type: 'password', autocomplete: 'new-password' }), go = h('button.btn', { onclick: async () => { if (a.value.length < 10) return toast('Mindestens 10 Zeichen.'); if (a.value !== b.value) return toast('Die Passwörter sind verschieden.'); go.disabled = true; try { const had = Store.pinSet; await Store.changePassword(o.value, a.value, () => S); close(); toast('Geändert. Ältere Sicherungen behalten das alte Passwort.'); if (had) setupPin(a.value); } catch (e) { go.disabled = false; toast(e.message); } } }, 'Ändern'); return [field('Bisheriges Passwort', o), field('Neues Passwort', a), field('Wiederholen', b), h('div.btns', {}, go)]; });
  const settings = () => sheet('Einstellungen', close => { const modes = [['auto', 'Automatisch'], ['light', 'Hell'], ['dark', 'Dunkel']], drawLooks = () => [...looks.children].forEach((b, i) => b.setAttribute('aria-pressed', String(themePref() === modes[i][0]))), looks = h('div.seg', { role: 'group', 'aria-label': 'Aussehen' }, modes.map(([v, t]) => h('button', { onclick: () => { const swap = () => { theme(v); drawLooks(); }; document.startViewTransition && !calm.matches ? document.startViewTransition(swap) : swap(); } }, t))); drawLooks(); const row = (t, s, f) => h('button.row', { onclick: () => { close(); f(); } }, h('span.mid', {}, h('b', {}, t), s && h('span.mut.sm', {}, s))); return [h('div.field', {}, h('span', {}, 'Aussehen'), looks), row('Umsätze importieren', 'BW-Bank, Trade Republic, Revolut, PayPal', openImport), row('Konto anlegen', '', () => editAccount()), row('Gemerkte Zuordnungen', 'Dein Name, Kategorien, gelöschte Buchungen', learned), !demo && [row('Verschlüsselt sichern', 'Auch für den Wechsel zwischen iPhone und Computer', backup), row('Als Tabelle ausgeben', 'CSV für Excel oder Numbers, unverschlüsselt', exportCsv), row('Sicherung laden', 'Ersetzt die Daten auf diesem Gerät', restore), row(Store.pinSet ? 'PIN ändern' : 'PIN festlegen', 'Zum schnellen Entsperren auf diesem Gerät', () => setupPin()), Store.pinSet && row('PIN entfernen', 'Danach entsperrt wieder das Passwort', async () => { try { await Store.dropPin(); S.noPin = true; commit('PIN entfernt'); } catch (e) { toast(e.message); } }), row('Passwort ändern', 'Schützt deine Daten und Sicherungen', changePw), row('Sperren', '', lock), row('Alles löschen', 'Entfernt alle Daten von diesem Gerät', async () => { if (await ask('Wirklich alles löschen?', 'Alle Daten auf diesem Gerät werden entfernt. Nur eine Sicherung bringt sie zurück.', 'Alles löschen', true)) { await Store.wipe(); location.reload(); } })],
    h('div.note.field', {}, h('b', {}, 'Privatsphäre'), h('p', {}, 'Es gibt kein Benutzerkonto, keine Werbung und keine Auswertung deiner Nutzung. Der Browser blockiert für diese App jeden Datenabruf nach außen. Gespeichert wird nur verschlüsselt.'))]; });
  // Erst verdecken, dann laufendes Speichern abwarten, dann neu laden: danach steht nichts mehr lesbar im Speicher der Seite
  const keepDraft = () => { if (!openDraft) return false; const d = openDraft(); if (d) S.draft = d; return !!d; };
  async function lock() {
    if (locking) return; locking = true; document.documentElement.classList.add('away');
    if (S && !demo) { if (keepDraft() || unsaved) Store.save(S).catch(() => {}); await Promise.race([Store.flush(), new Promise(r => setTimeout(r, 3000))]); }
    location.reload();
  }

  // ---------- Rahmen ----------
  const NAV = [['home', 'Übersicht', 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z'], ['tx', 'Umsätze', 'M8 6h13|M8 12h13|M8 18h13|M3 6h.01|M3 12h.01|M3 18h.01'], ['+'], ['plan', 'Planung', 'M12 3a9 9 0 1 0 9 9h-9z|M16 3.5A9 9 0 0 1 20.500 8H16z'], ['reports', 'Berichte', 'M4 20V10|M10 20V4|M16 20v-7|M21 20H3']];
  const TITLE = { home: 'Übersicht', tx: 'Umsätze', plan: 'Planung', reports: 'Berichte' };
  function go(v) { view = v; limit = 150; render(true); scrollTo(0, 0); const t = $('#app h1'); t.tabIndex = -1; t.focus({ preventScroll: true }); }
  function render(enter) {
    document.documentElement.classList.toggle('enter', !!enter);
    // Nach dem Neuaufbau bleibt der Fokus auf demselben Bedienelement
    const ctl = () => [...document.querySelectorAll('#app button,#app select')], act = document.activeElement, at = ctl().indexOf(act), y = scrollY, isHome = view === 'home', lost = unsaved && h('div.note.lost', { role: 'alert' }, h('b', {}, 'Deine letzten Änderungen sind nicht gespeichert'), h('p', {}, unsaved), h('button.link', { onclick: async () => { if (await persist()) toast('Gespeichert'); } }, 'Noch einmal versuchen'), h('button.link', { onclick: () => location.reload() }, 'Neu laden und Änderungen verwerfen'));
    $('#app').replaceChildren(put(h('div'), [h('header.head0', {}, h('div.in', {}, bar(TITLE[view]))), h('main', {}, isHome && hero(), h('div.wrap.wide' + (view === 'tx' ? '.one' : ''), {}, lost, demo && h('div.banner', {}, 'Beispieldaten, nichts wird gespeichert', h('button', { onclick: lock }, 'Beenden')), h('div.stack', {}, { home, tx: txView, plan: planView, reports }[view]())))]));
    $('nav').hidden = false; $('nav').replaceChildren(...NAV.map(([v, t, d]) => v === '+' ? h('button.plus', { 'aria-label': 'Eintragen', onclick: () => openEntry() }, h('span', {}, icon('M12 5v14|M5 12h14'))) : h('button', { 'aria-current': view === v ? 'page' : null, onclick: () => { if (v === 'tx') { fCat = ''; q = ''; fAcc = ''; fTag = ''; if (month === 'all') month = ''; derive(); } go(v); } }, icon(d), t))); if (at >= 0) { const e = ctl()[at]; if (e && e.tagName === act.tagName) e.focus({ preventScroll: true }); } scrollTo(0, y);
  }
  function start(state, isDemo) { S = C.migrate(state); demo = isDemo; unsaved = ''; if (!demo && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); S.pots.forEach((x, i) => { if (x.color == null) x.color = i < 8 ? i + 1 : 0; }); shown.clear(); derive(); view = 'home'; render(true); scrollTo(0, 0); }

  async function gate(usePw, note) {
    const app = $('#app'); $('nav').hidden = true;
    if (!globalThis.crypto || !crypto.subtle || !globalThis.indexedDB) { app.replaceChildren(h('div.gate', {}, h('h1', {}, NAME), h('p', {}, 'Dieser Browser kann die Daten hier nicht verschlüsseln. Öffne die App über ihre https-Adresse oder in einem aktuellen Browser.'))); return; }
    let box, pin; try { box = await Store.read(); pin = await Store.hasPin(); } catch (e) { app.replaceChildren(h('div.gate', {}, h('h1', {}, NAME), h('p', {}, 'Der Speicher dieses Browsers ist gesperrt. Im privaten Modus funktioniert die App nicht.'))); return; }
    if (pin && !usePw) return app.replaceChildren(h('div.gate', {}, h('h1', {}, NAME), pinPad('PIN eingeben', async v => { try { start(await Store.unlockPin(v), false); } catch (e) { if (!e.gone) throw e; await gate(true, e.message); } }), h('div.btns', {}, h('button.btn.sec', { onclick: () => gate(true) }, 'Mit Passwort entsperren'))));
    const pw = h('input', { type: 'password', autocomplete: box ? 'current-password' : 'new-password', name: 'password' }), pw2 = h('input', { type: 'password', autocomplete: 'new-password' }), err = h('p.bad.sm.field', { role: 'alert' }, note), btn = h('button.btn', {}, box ? 'Entsperren' : 'Einrichten'); btn.type = 'submit';
    const submit = async ev => { ev.preventDefault(); err.textContent = ''; if (!box && pw.value.length < 10) return err.textContent = 'Bitte mindestens 10 Zeichen, zum Beispiel vier zufällige Wörter.'; if (!box && pw.value !== pw2.value) return err.textContent = 'Die Passwörter sind verschieden.'; btn.disabled = true; try { let s; if (box) s = await Store.unlock(pw.value); else { s = fresh(); await Store.create(pw.value, s); } start(s, false); offerPin(pw.value); } catch (e) { err.textContent = e.message; btn.disabled = false; pw.select(); } };
    const ios = /iPhone|iPad/.test(navigator.userAgent), web = ios && !navigator.standalone;
    app.replaceChildren(put(h('div'), [h('div.gate', {}, h('h1', {}, NAME), h('p.mut', {}, box ? 'Deine Daten sind verschlüsselt.' : 'Dein Geld im Blick. Alles bleibt verschlüsselt auf diesem Gerät.'), web && !box && h('div.note.field', {}, h('b', {}, 'Zuerst auf den Home-Bildschirm'), h('p', {}, 'Tippe in Safari auf Teilen und dann auf „Zum Home-Bildschirm“. Öffne die App von dort und richte sie dort ein. Safari und Home-Bildschirm haben getrennte Speicher.')),
      h('form', { onsubmit: submit }, field(box ? 'Passwort' : 'Neues Passwort', pw), !box && field('Passwort wiederholen', pw2), !box && h('p.sm.mut.field', {}, 'Ohne dieses Passwort kommt niemand an die Daten, auch du nicht. Es lässt sich nicht zurücksetzen. Zum täglichen Entsperren legst du danach eine PIN fest.'), err, h('div.btns', {}, btn)), pin && h('div.btns', {}, h('button.btn.sec', { onclick: () => gate() }, 'Mit PIN entsperren')), h('div.btns', {}, h('button.btn.sec', { onclick: () => start(demoState(now()), true) }, 'Mit Beispieldaten ansehen'), h('button.btn.sec', { onclick: restore }, 'Sicherung laden')), box && h('p.sm.mut.field', {}, 'Passwort vergessen oder Daten beschädigt? Eine Sicherung öffnet sich mit dem Passwort, das bei ihrer Erstellung galt.'))]));
  }

  // Sperre nach 5 Minuten im Hintergrund, außerdem Inhalt für die App-Vorschau abdecken
  let away = 0; document.addEventListener('visibilitychange', () => {
    if (document.hidden) { document.documentElement.classList.add('away'); away = Date.now(); if (S && !demo && keepDraft()) persist(); }
    else if (S && !demo && away && Date.now() - away > 3e5) lock(); else if (!locking) document.documentElement.classList.remove('away');
  });
  addEventListener('pagehide', () => document.documentElement.classList.add('away')); addEventListener('pageshow', () => { if (!locking && !document.hidden) document.documentElement.classList.remove('away'); });
  let idle = Date.now(); for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => idle = Date.now(), { passive: true }); setInterval(() => { if (S && !demo && Date.now() - idle > 9e5) lock(); }, 3e4);
  if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === 'localhost') navigator.serviceWorker.register('sw.js').catch(() => {});
  let wide = innerWidth; addEventListener('resize', () => { if (S && innerWidth !== wide && !document.querySelector('dialog[open]')) { wide = innerWidth; render(); } });
  gate();
})();
