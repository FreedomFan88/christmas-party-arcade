const puppeteer = require('puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms));
const base = process.argv[2] || 'http://127.0.0.1:8765/', mode = process.argv[3] || 'touch', VP = (process.argv[4] || '1280x800').split('x').map(Number);
const UA = 'Mozilla/5.0 (Linux; Android 14; SM-X210 Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.0.0 Safari/537.36';
(async () => { const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=document-user-activation-required'] });
  const p = await br.newPage(); if (mode === 'touch') { await p.setUserAgent(UA); await p.setViewport({ width: VP[0], height: VP[1], isMobile: true, hasTouch: true }); } else await p.setViewport({ width: 960, height: 540 });
  const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 200))); p.on('requestfailed', r => errs.push('fail ' + r.url())); p.on('response', r => { if (r.status() >= 400) errs.push(r.status() + ' ' + r.url()); });
  await p.goto(base + 'saytheword.html'); await sleep(2500);
  if (mode === 'touch') { const r = await p.evaluate(() => { const q = document.getElementById('btn-play').getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; }); await p.touchscreen.tap(r[0], r[1]); }
  else await p.keyboard.press('Enter');
  for (let i = 0; i < 24; i++) { await sleep(500); const s = await p.evaluate(() => { const A = STWOB.AudioEngine, G = STWOB.Game; return [document.querySelector('.screen.active,[id^=scr-].active')?.id, A.ctx && A.ctx.state, A.ctx && +A.ctx.currentTime.toFixed(2), G.running, document.querySelectorAll('.tile.lit').length, document.querySelectorAll('.tile').length, (document.querySelector('audio') || {}).paused].join(' '); }); console.log((i / 2 + .5) + 's', s); }
  console.log('isTV', await p.evaluate(() => window.__IS_TV), 'errs', errs); await br.close(); })();
