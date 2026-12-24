// Verschlüsselter Speicher: AES-GCM 256, Schlüssel per PBKDF2 aus dem Passwort. Gespeichert wird nur der verschlüsselte Block.
// PIN: öffnet nur auf diesem Gerät. Der Datenschlüssel liegt dafür doppelt verschlüsselt im Eintrag 'pin', einmal mit der PIN und einmal mit einem
// Geräteschlüssel, den der Browser nicht herausgibt. Nach 5 Fehlversuchen wird der Eintrag gelöscht, dann hilft nur das Passwort. Sicherungen enthalten ihn nie.
const Store = (() => {
  'use strict';
  const ITER = 600000, TRIES = 5, te = new TextEncoder(), td = new TextDecoder();
  let key = null, salt = null, rev = 0, pinSet = false, chain = Promise.resolve();
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  const un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const db = () => new Promise((ok, no) => { const r = indexedDB.open('berry-tresor', 1); r.onupgradeneeded = () => r.result.createObjectStore('s'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  async function read() { const d = await db(); try { return await new Promise((ok, no) => { const r = d.transaction('s').objectStore('s').get('box'); r.onsuccess = () => ok(r.result || null); r.onerror = () => no(r.error); }); } finally { d.close(); } }
  // Schreibt nur, wenn kein anderes Fenster dazwischen gespeichert hat
  async function write(box, expected) {
    const d = await db();
    try {
      await new Promise((ok, no) => {
        const t = d.transaction('s', 'readwrite'), o = t.objectStore('s'), r = o.get('box'); let clash = false;
        r.onsuccess = () => { if (expected != null && (r.result ? r.result.rev : 0) !== expected) { clash = true; t.abort(); } else o.put(box, 'box'); };
        t.oncomplete = () => ok(); t.onabort = t.onerror = () => no(clash ? new Error('Die App ist in einem anderen Fenster offen und hat dort gespeichert. Bitte hier neu laden.') : t.error || new Error('Speichern fehlgeschlagen'));
      });
    } finally { d.close(); }
  }
  // Ein Eintrag lesen und ändern in einem Zug: f bekommt den alten Wert und gibt den neuen zurück (null löscht)
  async function change(name, f) {
    const d = await db();
    try { return await new Promise((ok, no) => { const t = d.transaction('s', 'readwrite'), o = t.objectStore('s'), r = o.get(name); let v; r.onsuccess = () => { v = f(r.result || null); if (v) o.put(v, name); else o.delete(name); }; t.oncomplete = () => ok(v); t.onabort = t.onerror = () => no(t.error || new Error('Speichern fehlgeschlagen')); }); } finally { d.close(); }
  }
  const rnd = n => crypto.getRandomValues(new Uint8Array(n)), aes = (k, iv, d) => crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, d), unaes = (k, iv, d) => crypto.subtle.decrypt({ name: 'AES-GCM', iv }, k, d);
  async function derive(pw, s, iter, extractable = false) {
    const k = await crypto.subtle.importKey('raw', te.encode(pw.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: s, iterations: iter }, k, { name: 'AES-GCM', length: 256 }, extractable, ['encrypt', 'decrypt']);
  }
  // Schlüssel und Salz gehören zusammen und werden deshalb immer als Paar übergeben
  async function seal(state, r, key, salt) { const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(JSON.stringify(state)))); return { app: 'finanzen', v: 1, rev: r, iter: ITER, salt: b64(salt), iv: b64(iv), ct: b64(ct) }; }
  async function open(box, pw, extractable) {
    const s = un64(box.salt), k = await derive(pw, s, box.iter, extractable); let plain;
    try { plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(box.iv) }, k, un64(box.ct)); } catch { throw new Error('Das Passwort stimmt nicht.'); }
    return { state: JSON.parse(td.decode(plain)), k, s };
  }
  // Alle Schreibvorgänge laufen nacheinander, auch Passwortwechsel und Wiederherstellung
  const queue = f => chain = chain.catch(() => {}).then(f);
  const valid = b => b && b.app === 'finanzen' && b.v === 1 && [b.salt, b.iv, b.ct].every(x => typeof x === 'string') && b.iter >= 100000 && b.iter <= 5000000;
  return {
    read, valid,
    // Gilt nur, solange der Datenschlüssel derselbe ist: nach neuem Passwort oder fremder Sicherung passt das Salz nicht mehr
    async hasPin() { const box = await read(); let ok = false; if (box) await change('pin', p => { ok = !!p && p.salt === box.salt && p.fails < TRIES; return ok ? p : null; }); return pinSet = ok; },
    get pinSet() { return pinSet; },
    async setPin(pw, pin) {
      const box = await read(), raw = await crypto.subtle.exportKey('raw', (await open(box, pw, true)).k), dev = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']), ps = rnd(16), iv = rnd(12), iv2 = rnd(12);
      const ct = await aes(dev, iv2, await aes(await derive(pin, ps, ITER), iv, raw)); await change('pin', () => ({ salt: box.salt, ps, iv, iv2, iter: ITER, dev, ct, fails: 0 })); pinSet = true;
    },
    async check(pw) { await open(await read(), pw); },
    async dropPin() { await change('pin', () => null); pinSet = false; },
    async unlockPin(pin) {
      const p = await change('pin', x => x && x.fails < TRIES ? { ...x, fails: x.fails + 1 } : null), gone = () => { pinSet = false; return Object.assign(new Error('Zu viele Fehlversuche. Entsperre die App mit deinem Passwort.'), { gone: true }); }; // zählt vor dem Prüfen, damit Neuladen nichts bringt
      if (!p) throw gone(); let raw;
      try { raw = await unaes(await derive(pin, p.ps, p.iter), p.iv, await unaes(p.dev, p.iv2, p.ct)); } catch { const left = TRIES - p.fails; if (left > 0) throw new Error(`Falsche PIN. Noch ${left} ${left === 1 ? 'Versuch' : 'Versuche'}.`); await change('pin', () => null); throw gone(); }
      const box = await read(), k = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']); let plain;
      try { plain = await unaes(k, un64(box.iv), un64(box.ct)); } catch { await change('pin', () => null); throw Object.assign(gone(), { message: 'Die PIN passt nicht mehr zu diesen Daten. Entsperre die App mit deinem Passwort.' }); }
      await change('pin', x => x && { ...x, fails: 0 }); key = k; salt = un64(box.salt); rev = box.rev; pinSet = true; return JSON.parse(td.decode(plain));
    },
    async create(pw, state) { salt = crypto.getRandomValues(new Uint8Array(16)); key = await derive(pw, salt, ITER); rev = 1; await write(await seal(state, 1, key, salt), 0); },
    async unlock(pw) { const box = await read(), o = await open(box, pw); key = o.k; salt = o.s; rev = box.rev; return o.state; },
    save(state) { const snap = JSON.parse(JSON.stringify(state)); return queue(async () => { const box = await seal(snap, rev + 1, key, salt); await write(box, rev); rev++; }); },
    flush: () => chain.catch(() => {}),
    // Sicherung übernehmen: erst entschlüsseln, dann ersetzen
    restore(box, pw) { return queue(async () => { if (!valid(box)) throw new Error('Das ist keine Sicherung dieser App.'); const o = await open(box, pw), cur = await read(); box = { ...box, rev: (cur ? cur.rev : 0) + 1 }; await write(box, cur ? cur.rev : 0); key = o.k; salt = o.s; rev = box.rev; return o.state; }); },
    // Der neue Schlüssel gilt erst, wenn der neu verschlüsselte Block sicher gespeichert ist. state() liefert den dann aktuellen Stand.
    async changePassword(old, pw, state) {
      await this.check(old); const s = rnd(16), k = await derive(pw, s, ITER);
      await queue(async () => { await write(await seal(state(), rev + 1, k, s), rev); key = k; salt = s; rev++; }); await this.dropPin().catch(() => {});
    },
    async wipe() { const d = await db(); await new Promise((ok, no) => { const t = d.transaction('s', 'readwrite'); t.objectStore('s').clear(); t.oncomplete = ok; t.onerror = () => no(t.error); }); d.close(); key = null; pinSet = false; }
  };
})();
