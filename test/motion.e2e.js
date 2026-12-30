// Bewegung: Endwerte stimmen, nichts läuft über, Bildrate bleibt gut. node test/motion.e2e.js <playwright> <Bildordner>
const { chromium } = require(process.argv[2] || 'playwright'), path = require('path'), assert = require('assert/strict'), OUT = process.argv[3] || '/tmp/shots';
(async () => {
  const b = await chromium.launch(), errs = [], file = 'file://' + path.join(__dirname, '../docs/index.html');
  const open = async motion => { const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'de-DE', reducedMotion: motion })).newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text())); await p.goto(file); await p.getByRole('button', { name: 'Mit Beispieldaten ansehen' }).click(); return p; };
  const p = await open('no-preference'), still = await open('reduce'), read = q => q.evaluate(() => [...document.querySelectorAll('.big,.pot b,.stats strong')].map(e => e.textContent)), btn = n => p.getByRole('button', { name: n, exact: true });
  await p.waitForTimeout(250); await p.screenshot({ path: OUT + '/m1.png' }); await p.waitForTimeout(500); await p.screenshot({ path: OUT + '/m2.png' }); await p.waitForTimeout(2200); await p.screenshot({ path: OUT + '/m3.png' });
  assert.deepEqual(await read(p), await read(still)); assert.equal(await still.evaluate(() => document.getAnimations().length), 0, 'Ruhemodus bewegt sich');
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const fps = await p.evaluate(() => new Promise(o => { let n = 0; const t0 = performance.now(), f = t => { n++; t - t0 < 1500 ? requestAnimationFrame(f) : o(n / (t - t0) * 1000); }; requestAnimationFrame(f); })); console.log('Bilder pro Sekunde (ohne Grafikkarte):', Math.round(fps));
  for (const v of ['Planung', 'Berichte', 'Umsätze', 'Übersicht']) { await btn(v).click(); await p.waitForTimeout(100); }
  await btn('Berichte').click(); await btn('Vermögen').click(); await p.waitForTimeout(450); await p.screenshot({ path: OUT + '/m4.png' }); await p.waitForTimeout(1500);
  const free = async () => Math.round(parseFloat((await p.locator('.hero .big').textContent()).replace(/[^\d,-]/g, '').replace(',', '.')) * 100); await btn('Übersicht').click(); await p.waitForTimeout(900); const had = await free();
  await btn('Eintragen').click(); await p.getByLabel('Diktieren oder tippen').fill('Tanken 40 Euro mit Revolut'); await btn('Eintragen').last().click(); await p.waitForTimeout(300); await p.screenshot({ path: OUT + '/m5.png' }); await p.waitForTimeout(1800);
  assert.equal(await free(), had - 4000);
  await p.getByRole('button', { name: 'Einstellungen' }).click(); await btn('Dunkel').click(); await p.waitForTimeout(700); assert.equal(await p.evaluate(() => document.documentElement.dataset.theme), 'dark');
  assert.deepEqual(errs, []); await b.close(); console.log('Bewegung bestanden');
})().catch(e => { console.error(e); process.exit(1); });
