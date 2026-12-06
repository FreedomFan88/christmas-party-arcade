const puppeteer = require('puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms)); const fs = require('fs');
const OUT = __dirname + '/../shots/p3/uno-win/'; fs.mkdirSync(OUT, { recursive: true });
(async () => { const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] }); const R = []; let fails = 0;
  for (const [W, H] of [[960, 540], [1280, 720], [1216, 684]]) for (const tag of ['before', 'after']) {
    const p = await br.newPage(); await p.setViewport({ width: W, height: H, deviceScaleFactor: W === 960 ? 2 : 1 }); const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 120)));
    await p.goto('http://127.0.0.1:8765/uno.html'); await sleep(2500);
    if (tag === 'before') await p.evaluate(() => document.getElementById('uno-winfit').remove());
    await p.evaluate(() => { startNewGame(); }); await sleep(1500);
    await p.evaluate(() => { document.getElementById('modal').classList.remove('show'); declareWinner(0); }); await sleep(2200);
    const m = await p.evaluate(() => { const c = document.querySelector('#win-modal .win-card'), r = c.getBoundingClientRect(); const parts = ['#win-title', '#win-table', '#win-again', '#win-menu', '#win-arcade'].map(s => { const q = document.querySelector(s).getBoundingClientRect(); return [s, Math.round(q.top), Math.round(q.bottom), q.top >= r.top - 1 && q.bottom <= r.bottom + 1 && q.bottom <= innerHeight]; });
      return { card: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], hPct: +(r.height / innerHeight * 100).toFixed(1), wPct: +(r.width / innerWidth * 100).toFixed(1), scroll: c.scrollHeight > c.clientHeight + 1, rows: document.querySelectorAll('#win-table .wt-row').length, parts, focus: (document.querySelector('#win-modal .f-item.focused') || {}).id }; });
    // D-pad: Down x2 reaches Back to Arcade, Up returns
    const seq = []; for (const k of ['ArrowDown', 'ArrowDown', 'ArrowUp']) { await p.keyboard.press(k); await sleep(150); seq.push(await p.evaluate(() => (document.querySelector('#win-modal .f-item.focused') || {}).id)); }
    m.dpad = seq; m.errs = errs;
    const ok = tag === 'before' || (m.hPct <= 80 && !m.scroll && m.parts.every(x => x[3]) && seq.join() === 'win-menu,win-arcade,win-menu'); if (!ok) fails++;
    console.log((ok ? 'PASS ' : 'FAIL ') + tag, W + 'x' + H, JSON.stringify(m)); R.push({ tag, W, H, ok, m });
    await p.screenshot({ path: OUT + tag + '-' + W + 'x' + H + '.png' }); await p.close(); }
  fs.writeFileSync(__dirname + '/../results/uno_win_fit.json', JSON.stringify({ fails, R }, null, 1)); console.log('FAILS', fails); await br.close(); })();
