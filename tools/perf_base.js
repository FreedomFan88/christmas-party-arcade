// Measure play-card latency in uno.html at 4x CPU throttle
const puppeteer = require('puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms));
const URL = process.argv[2] || 'http://127.0.0.1:8765/uno.html', SHOT = process.argv[3] || '';
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error' || m.type() === 'log') errs.push(m.type() + ': ' + m.text().slice(0, 150)); });
  await p.setViewport({ width: 1280, height: 720 }); await p.goto(URL); await sleep(2500);
  if (SHOT) await p.screenshot({ path: SHOT + '-0.png' });
  const info = await p.evaluate(() => ({ modals: [...document.querySelectorAll('.show')].map(e => e.id).join(','), turn: typeof turn !== 'undefined' ? turn : null, hand: typeof hands !== 'undefined' ? hands[0].length : null }));
  console.log('state', JSON.stringify(info));
  const cdp = await p.target().createCDPSession(); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  // instrument long tasks
  await p.evaluate(() => { window.__lt = []; new PerformanceObserver(l => l.getEntries().forEach(e => window.__lt.push(e.duration))).observe({ entryTypes: ['longtask'] }); });
  const res = []; if (process.env.TRACE) await p.tracing.start({ path: '/tmp/trace-' + (process.env.TAG || 'x') + '.json', categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline'] });
  for (let k = 0; k < (+process.env.N || 5); k++) {
    // wait until human turn and a playable card exists
    let ready = false;
    for (let i = 0; i < 24 && !ready; i++) { ready = await p.evaluate(() => !gameOver && turn === activeHuman && !animating && !waitingWild && !waitingModal && !document.querySelector('#modal.show,#win-modal.show') && hands[activeHuman].some(c => canPlay(c))); if (!ready) { await p.evaluate(() => { if (document.querySelector('#challenge-modal.show')) resolveChallenge(false); if (waitingWild && wildPlayer === activeHuman) pickWild('red'); }); await sleep(250); } }
    if (!ready) { console.log('notready', await p.evaluate(() => JSON.stringify({turn, activeHuman, animating, waitingWild, waitingModal, waitingPass, gameOver, shows:[...document.querySelectorAll('.show')].map(e=>e.id).join(','), hand: hands[activeHuman].map(c=>c.color+c.value+(canPlay(c)?'*':'')).join(' ')}))); const d = await p.evaluate(() => { if (turn === activeHuman && !hands[activeHuman].some(c => canPlay(c))) { humanDraw(); return 'drew'; } return 'notready'; }); await sleep(800); continue; }
    const r = await p.evaluate(() => new Promise(res => {
      let idx = hands[activeHuman].findIndex(c => canPlay(c) && c.color !== 'wild'); if (idx < 0) idx = hands[activeHuman].findIndex(c => canPlay(c));
      const el = document.querySelectorAll('#hand .hand-card')[idx];
      window.__lt.length = 0;
      const t0 = performance.now(); el.click(); const t1 = performance.now();
      requestAnimationFrame(() => { const t2 = performance.now(); requestAnimationFrame(() => { const t3 = performance.now(); if (waitingWild && wildPlayer === activeHuman) pickWild('red');
        // measure frames during next 700ms
        let frames = 0, worst = 0, last = performance.now(); const end = last + 700;
        (function f() { const n = performance.now(); worst = Math.max(worst, n - last); last = n; frames++; if (n < end) requestAnimationFrame(f); else res({ click: +(t1 - t0).toFixed(1), firstFrame: +(t2 - t0).toFixed(1), painted: +(t3 - t0).toFixed(1), fps: +(frames / 0.7).toFixed(0), worstFrame: +worst.toFixed(0), longTasks: window.__lt.map(x => Math.round(x)) }); })();
      }); });
    }));
    res.push(r); console.log(JSON.stringify(r)); await sleep(1500);
  }
  if (process.env.TRACE) await p.tracing.stop();
  if (SHOT) await p.screenshot({ path: SHOT + '-1.png' });
  const avg = k => (res.reduce((a, r) => a + r[k], 0) / res.length).toFixed(1);
  console.log('AVG click', avg('click'), 'firstFrame', avg('firstFrame'), 'painted', avg('painted'), 'fps', avg('fps'), 'worstFrame', avg('worstFrame'));
  console.log('errs', errs.slice(0, 8).join(' | '));
  await b.close();
})();
