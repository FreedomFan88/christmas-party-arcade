const puppeteer = require('puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms));
const [,, url, selsArg, VPs, out] = process.argv; const VP = (VPs || '1280x800').split('x').map(Number);
const UA = 'Mozilla/5.0 (Linux; Android 14; SM-X210 Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.0.0 Safari/537.36';
(async () => { const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const p = await br.newPage(); await p.setUserAgent(UA); await p.setViewport({ width: VP[0], height: VP[1], isMobile: true, hasTouch: true });
  const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await p.evaluateOnNewDocument(() => { window.__ev = []; ['touchstart', 'touchend', 'pointerdown', 'pointerup', 'click'].forEach(t => document.addEventListener(t, e => window.__ev.push(t + (e.defaultPrevented ? '(prevented)' : '') + ':' + (e.target.id || e.target.tagName)), false)); });
  await p.goto('http://127.0.0.1:8765/' + url); await sleep(2500); let i = 0;
  for (const sel of selsArg.split('||')) { if (sel.startsWith('wait')) { await sleep(+sel.slice(4)); continue; }
    const r = await p.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const q = e.getBoundingClientRect(); const x = q.left + q.width / 2, y = q.top + q.height / 2, h = document.elementFromPoint(x, y); return [x, y, h ? (h.id || h.tagName) + (e.contains(h) ? '' : ' COVERS') : '-']; }, sel);
    if (!r) { console.log(sel, 'MISSING'); continue; } await p.touchscreen.tap(r[0], r[1]); await sleep(1000);
    console.log(sel, 'hit', r[2], 'events', (await p.evaluate(() => window.__ev.splice(0))).join(' '));
    await p.screenshot({ path: (out || '/tmp/t') + '-' + (i++) + '.jpg', quality: 60 }); }
  console.log('errs', errs); await br.close(); })();
