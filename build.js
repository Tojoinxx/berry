// Baut aus src/ die fertige App nach docs/. Der Name steht nur hier.
const NAME = 'Berry';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), src = f => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8'), out = (f, s) => fs.writeFileSync(path.join(__dirname, 'docs', f), s);
const named = s => s.split('__NAME__').join(NAME), sha = s => `'sha256-${crypto.createHash('sha256').update(s).digest('base64')}'`;
const css = src('style.css').replace('__FONT__', fs.readFileSync(path.join(__dirname, 'src/font/hanken.woff2')).toString('base64')), js = named([src('core.js'), src('store.js'), src('demo.js'), src('icons.js'), src('app.js')].join('\n')); if (/<\/script/i.test(js)) throw new Error('</script im Code');
const csp = `default-src 'none'; script-src ${sha(js)}; style-src ${sha(css)}; img-src 'self'; font-src data:; manifest-src 'self'; worker-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'`;
const html = `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="referrer" content="no-referrer"><meta name="robots" content="noindex">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="${NAME}"><meta name="theme-color" content="#ffffff">
<title>${NAME}</title><link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="symbol-180.png"><link rel="icon" href="symbol-180.png"><style>${css}</style></head>
<body><div id="app"></div><nav aria-label="Bereiche" hidden></nav><noscript>Bitte JavaScript einschalten.</noscript><script>${js}</script></body></html>
`;
fs.mkdirSync(path.join(__dirname, 'docs'), { recursive: true });
out('index.html', html); out('.nojekyll', ''); out('sw.js', named(src('sw.js')).replace('__HASH__', crypto.createHash('sha256').update(html).digest('hex').slice(0, 12)));
out('manifest.webmanifest', JSON.stringify({ name: NAME, short_name: NAME, lang: 'de', start_url: './', scope: './', display: 'standalone', background_color: '#f4f4f6', theme_color: '#a8184a', icons: [{ src: 'symbol-180.png', sizes: '180x180', type: 'image/png' }, { src: 'symbol-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }] }, null, 1));
console.log('docs/ gebaut', html.length);
