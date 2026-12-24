// Verschlüsselter Speicher: AES-GCM 256, Schlüssel per PBKDF2 aus dem Passwort. Gespeichert wird nur der verschlüsselte Block.
const Store = (() => {
  'use strict';
  const ITER = 600000, te = new TextEncoder(), td = new TextDecoder();
  let key = null, salt = null, rev = 0, chain = Promise.resolve();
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
  async function derive(pw, s, iter) {
    const k = await crypto.subtle.importKey('raw', te.encode(pw.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: s, iterations: iter }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function seal(state, r) { const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(JSON.stringify(state)))); return { app: 'finanzen', v: 1, rev: r, iter: ITER, salt: b64(salt), iv: b64(iv), ct: b64(ct) }; }
  async function open(box, pw) {
    const s = un64(box.salt), k = await derive(pw, s, box.iter); let plain;
    try { plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(box.iv) }, k, un64(box.ct)); } catch { throw new Error('Das Passwort stimmt nicht.'); }
    return { state: JSON.parse(td.decode(plain)), k, s };
  }
  const valid = b => b && b.app === 'finanzen' && b.v === 1 && [b.salt, b.iv, b.ct].every(x => typeof x === 'string') && b.iter >= 100000 && b.iter <= 5000000;
  return {
    read, valid,
    async create(pw, state) { salt = crypto.getRandomValues(new Uint8Array(16)); key = await derive(pw, salt, ITER); rev = 1; await write(await seal(state, 1), 0); },
    async unlock(pw) { const box = await read(), o = await open(box, pw); key = o.k; salt = o.s; rev = box.rev; return o.state; },
    save(state) { const snap = JSON.parse(JSON.stringify(state)); return chain = chain.catch(() => {}).then(async () => { const box = await seal(snap, rev + 1); await write(box, rev); rev++; }); },
    // Sicherung übernehmen: erst entschlüsseln, dann ersetzen
    async restore(box, pw) { if (!valid(box)) throw new Error('Das ist keine Sicherung dieser App.'); const o = await open(box, pw), cur = await read(); box = { ...box, rev: (cur ? cur.rev : 0) + 1 }; await write(box, cur ? cur.rev : 0); key = o.k; salt = o.s; rev = box.rev; return o.state; },
    async changePassword(pw, state) { const o = [key, salt]; try { salt = crypto.getRandomValues(new Uint8Array(16)); key = await derive(pw, salt, ITER); await this.save(state); } catch (e) { [key, salt] = o; throw e; } },
    async wipe() { const d = await db(); await new Promise((ok, no) => { const t = d.transaction('s', 'readwrite'); t.objectStore('s').clear(); t.oncomplete = ok; t.onerror = () => no(t.error); }); d.close(); key = null; }
  };
})();
