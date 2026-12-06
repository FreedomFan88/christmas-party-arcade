const puppeteer = require('puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms));
const URL = process.argv[2] || 'http://127.0.0.1:8765/uno.html', CFG = JSON.parse(process.argv[3] || '{}'), GAMES = +(process.argv[4] || 1);
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await p.setViewport({ width: 1280, height: 720 });
  await p.evaluateOnNewDocument(c => { localStorage.setItem('uno_steam_cfg', JSON.stringify(Object.assign({ mode: 'standard' }, c))); }, CFG);
  await p.goto(URL); await sleep(2000);
  for (let g = 0; g < GAMES; g++) {
    if (g) { await p.evaluate(() => { closeWinModal && closeWinModal(); scores = [0,0,0,0]; startNewGame(); }); await sleep(1500); }
    let steps = 0, desync = 0, WS = 0, WSt = '';
    for (; steps < 1500; steps++) {
      const st = await p.evaluate(() => {
        if (gameOver) return 'over';
        const ch = document.querySelector('#challenge-modal.show'); if (ch) { resolveChallenge(Math.random() < 0.5); return 'chal'; }
        const sw = document.querySelector('#swap-modal.show .f-item'); if (sw) { sw.click(); return 'swap'; }
        if (waitingWild && wildPlayer === activeHuman) { pickWild(COLORS[Math.floor(Math.random()*4)]); return 'wild'; }
        if (document.querySelector('#pass-modal.show')) { confirmPassTurn(); return 'pass'; }
        if (turn !== activeHuman || animating || waitingModal) return 'wait';
        // DOM must mirror hand
        const dom = [...document.querySelectorAll('#hand .hand-card')].map(e => e._card);
        const ok = dom.length === hands[activeHuman].length && dom.every((c, i) => c === hands[activeHuman][i]);
        if (hands[activeHuman].length === 2 && !unoCalled[activeHuman]) pressUno();
        const i = hands[activeHuman].findIndex(c => canPlay(c));
        if (i >= 0) document.querySelectorAll('#hand .hand-card')[i].click(); else humanDraw();
        return ok ? 'act' : 'desync';
      });
      if (st === 'over') break;
      if (st === 'wait') { if (!WS) { WS = Date.now(); WSt = await p.evaluate(() => JSON.stringify({turn, animating, waitingModal, pendingDraw, lp: Math.round(performance.now() - (typeof _lastProg==='number'?_lastProg:0)), hands: hands.map(h=>h.length)})); } } else { if (WS && Date.now() - WS > 4500) console.log('STALL', Date.now() - WS, 'ms', WSt); WS = 0; } if (st === 'desync') desync++;
      await sleep(st === 'wait' ? 120 : 260);
    }
    const w = await p.evaluate(() => ({ over: gameOver, hands: hands.map(h => h.length), win: !!document.querySelector('#win-modal.show') }));
    console.log('game', g, 'steps', steps, 'desync', desync, JSON.stringify(w));
  }
  console.log('errors', errs.length, errs.slice(0, 5).join(' | '));
  await p.screenshot({ path: '../shots/smoke-end.png' });
  await b.close();
})();
