// Touch-only probe (Galaxy Tab A9+ style WebView): tap real buttons with touchscreen.tap and check that each one does something.
const puppeteer = require('puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms));
const base = process.argv[2] || 'http://127.0.0.1:8765/'; const VP = (process.argv[3] || '1280x800').split('x').map(Number);
const UA = 'Mozilla/5.0 (Linux; Android 14; SM-X210 Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.0.0 Safari/537.36';
async function tap(p, sel) { const r = await p.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const q = e.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2, getComputedStyle(e).display, document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2)?.closest(s) === e]; }, sel);
  if (!r) return 'missing'; await p.touchscreen.tap(r[0], r[1]); return r[3] ? 'tapped' : 'tapped(covered:' + await p.evaluate((x, y) => { const e = document.elementFromPoint(x, y); return e ? e.tagName + '#' + e.id + '.' + e.className : '-'; }, r[0], r[1]) + ')'; }
(async () => { const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const page = async (url) => { const ctx = await br.createBrowserContext(); const p = await ctx.newPage(); await p.setUserAgent(UA);
    await p.setViewport({ width: VP[0], height: VP[1], isMobile: true, hasTouch: true, deviceScaleFactor: 1 }); const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 160)));
    p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 160)); }); p.errs = errs;
    await p.evaluateOnNewDocument(() => { window.__clk = []; document.addEventListener('click', e => window.__clk.push((e.target.id || e.target.className || e.target.tagName) + ''), true); });
    await p.goto(base + url); await sleep(2500); return p; };
  const cur = p => p.evaluate(() => [location.pathname.split('/').pop() + location.search, [...document.querySelectorAll('.screen.active,.scr.active,[id^=scr-].active')].map(e => e.id).join(','), [...document.querySelectorAll('.modal.open,.modal.show,.overlay.open')].map(e => e.id).join(',')].join(' | '));
  const T = async (p, label, sel, wait = 900) => { const a = await cur(p); const r = await tap(p, sel); await sleep(wait); const b = await cur(p).catch(() => 'navigated'); const clk = await p.evaluate(() => window.__clk.splice(0).join(',')).catch(() => '');
    console.log((a === b ? 'NO-CHANGE ' : 'changed   ') + label.padEnd(22) + r.padEnd(12) + ' clicks=[' + clk + ']  ' + a + '  =>  ' + b); };
  // STW
  let p = await page('saytheword.html'); console.log('STW isTV=', await p.evaluate(() => window.__IS_TV));
  await T(p, 'stw START', '#btn-play', 4000);
  const g = await p.evaluate(() => ({ running: STWOB.Game.running, scr: document.querySelector('.active')?.id }));
  const t0 = await p.evaluate(() => { const a = STWOB.AudioEngine; return a && a.ctx ? [a.ctx.state, a.ctx.currentTime] : 'noctx'; }); await sleep(3000);
  const t1 = await p.evaluate(() => { const a = STWOB.AudioEngine; return a && a.ctx ? [a.ctx.state, a.ctx.currentTime] : 'noctx'; });
  const lit = await p.evaluate(() => document.querySelectorAll('.tile.lit').length);
  console.log('STW game', JSON.stringify(g), 'audio', JSON.stringify(t0), '->', JSON.stringify(t1), 'lit tiles now', lit, 'errs', p.errs);
  await p.browserContext().close();
  p = await page('saytheword.html'); await T(p, 'stw Choose Level', '#btn-levels'); await T(p, 'stw level 2', '.lvl:nth-child(2)', 3000); await p.browserContext().close();
  p = await page('saytheword.html'); await T(p, 'stw Settings', '#btn-home-set'); console.log('errs', p.errs); await p.browserContext().close();
  // hub
  p = await page('index.html'); for (const s of ['#btn-title-sayword', '#btn-title-uno']) { } await T(p, 'hub P&P(top-left)', '#btn-title-players, #btn-players, .players-btn');
  await p.browserContext().close(); p = await page('index.html'); await T(p, 'hub Multiplayer', '#p2p-badge, #btn-mp, .mp-badge'); await p.browserContext().close();
  p = await page('index.html'); await T(p, 'hub Color Cards', '#btn-title-uno', 2500); console.log('errs', p.errs); await p.browserContext().close();
  p = await page('index.html'); await T(p, 'hub Trivia', '#btn-title-play', 1500); await p.browserContext().close();
  // Color Cards
  p = await page('uno.html'); await T(p, 'uno Menu', '#btn-menu, #menu-btn, .hud-menu'); console.log('errs', p.errs); await p.browserContext().close();
  p = await page('phase10.html'); await T(p, 'p10 start', '#btn-start, .btn-gold'); console.log('errs', p.errs); await p.browserContext().close();
  p = await page('sequence.html'); await T(p, 'seq start', '#btn-start, .btn-gold'); console.log('errs', p.errs); await p.browserContext().close();
  await br.close(); })();
