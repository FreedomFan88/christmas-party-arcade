// the user's original hub flow over PeerJS cloud: host page + join page, measure join time and game-pick -> joiner-in-game latency.
const puppeteer = require('puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms));
const base = process.argv[2] || 'http://127.0.0.1:8766/', game = process.argv[3] || 'btn-title-uno';
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-features=WebRtcHideLocalIpsWithMdns', '--allow-loopback-in-peer-connection'] });
  const cA = await b.createBrowserContext(), cB = await b.createBrowserContext();
  const A = await cA.newPage(), B = await cB.newPage(); for (const p of [A, B]) await p.setViewport({ width: 1280, height: 720 });
  const FP = require('fs').readFileSync(__dirname + '/fakepeer.js', 'utf8');
  for (const p of [A, B]) await p.evaluateOnNewDocument(FP + ';window.Peer = window.__FakePeer;');
  const errs = []; A.on('pageerror', e => errs.push('A ' + e)); B.on('pageerror', e => errs.push('B ' + e));
  await A.goto(base + 'index.html'); await B.goto(base + 'index.html'); await sleep(2500);
  await A.click('#p2p-room-badge'); await sleep(300);
  await A.evaluate(() => [...document.querySelectorAll('#p2p-host-prompt button')].find(x => /Host/.test(x.textContent)).click());
  let code = null; const th = Date.now();
  for (let i = 0; i < 80 && !code; i++) { await sleep(250); code = await A.evaluate(() => { const m = (document.getElementById('p2p-room-badge') || {}).textContent.match(/Room: (\d{4})/); return m && m[1]; }); }
  console.log('host room', code, 'after', Date.now() - th, 'ms');
  await B.click('#p2p-room-badge'); await sleep(300);
  await B.evaluate(() => [...document.querySelectorAll('#p2p-host-prompt button')].find(x => /Join/.test(x.textContent)).click());
  await B.evaluate(c => { const d = [...document.querySelectorAll('#p2p-host-prompt button')].filter(x => /^\d$/.test(x.textContent)); for (let i = 0; i < 4; i++) for (let k = 0; k < +c[i]; k++) d[i].click(); }, code);
  const tj = Date.now();
  await B.evaluate(() => [...document.querySelectorAll('#p2p-host-prompt button')].find(x => /Connect/.test(x.textContent)).click());
  let joined = false; for (let i = 0; i < 120 && !joined; i++) { await sleep(100); joined = await B.evaluate(() => /Joined/.test((document.getElementById('p2p-room-badge') || {}).textContent || '')); }
  console.log('join', joined, Date.now() - tj, 'ms', await B.evaluate(() => document.getElementById('p2p-room-badge').textContent + ' / ' + (document.querySelector('#p2p-host-prompt') || {}).textContent));
  await A.evaluate(() => { const x = document.getElementById('p2p-lobby-close'); if (x) x.click(); });
  await sleep(500);
  const tp = Date.now();
  const nav = B.waitForNavigation({ timeout: 30000 }).catch(() => null);
  await A.evaluate(g => document.getElementById(g).click(), game);
  await nav; const tNav = Date.now() - tp;
  // joiner in game: Color Cards -> hand rendered from host state
  let ok = false; for (let i = 0; i < 300 && !ok; i++) { await sleep(100); ok = await B.evaluate(() => { try { return typeof wifiMode !== 'undefined' && wifiMode === 'guest' && document.querySelectorAll('#hand .hand-card').length > 0; } catch (e) { return false; } }); }
  console.log(JSON.stringify({ game, joinerNavMs: tNav, joinerInGameMs: ok ? Date.now() - tp : null, errs }));
  await b.close();
})();
