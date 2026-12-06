const puppeteer = require('puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms));
const U = 'http://127.0.0.1:8765/uno.html';
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
  const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await p.setViewport({ width: 1280, height: 720 });
  await p.evaluateOnNewDocument(() => localStorage.setItem('uno_steam_cfg', JSON.stringify({ mode: 'standard', turnSecs: 15, noBluffing: false })));
  await p.goto(U); await sleep(2500);
  // 1. hand: give a varied hand
  await p.evaluate(() => { hands[0] = [makeCard('red','7'),makeCard('blue','skip'),makeCard('green','rev'),makeCard('yellow','+2'),makeCard('wild','wild'),makeCard('wild','+4'),makeCard('red','9'),makeCard('green','6')].map(c=>c); turn = 0; renderAll(); });
  await sleep(1500); await p.screenshot({ path: '../shots/p2-hand.png' });
  // 2. wild pick
  await p.evaluate(() => { [...document.querySelectorAll('#hand .hand-card')].find(e => e._card.value === 'wild').click(); });
  await sleep(1200); await p.screenshot({ path: '../shots/p2-wild.png' });
  console.log('wild modal', await p.evaluate(() => waitingWild));
  await p.evaluate(() => pickWild('blue')); await sleep(800);
  // 3. timer: wait for our turn, idle, ensure time-out passes turn
  for (let i = 0; i < 80 && await p.evaluate(() => turn !== 0 || animating); i++) await sleep(250);
  const t0 = Date.now(); const h0 = await p.evaluate(() => hands[0].length);
  await sleep(1500); await p.screenshot({ path: '../shots/p2-timer.png' });
  for (let i = 0; i < 100 && await p.evaluate(() => turn === 0); i++) await sleep(250);
  console.log('timer passed turn after', ((Date.now() - t0) / 1000).toFixed(1), 's; hand', h0, '->', await p.evaluate(() => hands[0].length));
  // 4. Color Cards call: two cards, playable
  for (let i = 0; i < 80 && await p.evaluate(() => turn !== 0 || animating); i++) await sleep(250);
  await p.evaluate(() => { const top = discard[discard.length-1]; hands[0] = [makeCard(activeColor, '5'), makeCard('green','3')]; unoCalled[0] = false; renderAll(); });
  await sleep(500); console.log('uno ready', await p.evaluate(() => document.getElementById('uno-btn').classList.contains('ready')));
  await p.evaluate(() => pressUno()); await sleep(300); await p.screenshot({ path: '../shots/p2-uno.png' });
  // 5. forgot Color Cards -> caught
  await p.evaluate(() => { [...document.querySelectorAll('#hand .hand-card')].find(e => canPlay(e._card)).click(); }); await sleep(3500);
  console.log('after play w/ Color Cards called, hand', await p.evaluate(() => hands[0].length));
  // 5b. forget Color Cards -> caught after grace
  for (let i = 0; i < 120 && await p.evaluate(() => turn !== 0 || animating || waitingModal); i++) await sleep(250);
  await p.evaluate(() => { hands[0] = [makeCard(activeColor, '4'), makeCard(activeColor === 'green' ? 'blue' : 'green','3')]; unoCalled[0] = false; pendingDraw = 0; renderAll(); [...document.querySelectorAll('#hand .hand-card')].find(e => canPlay(e._card)).click(); });
  await sleep(600); const hb = await p.evaluate(() => hands[0].length); await sleep(2600);
  console.log('forgot Color Cards: hand', hb, '->', await p.evaluate(() => hands[0].length), '(expect +2)');
  // 6. win screen
  await p.evaluate(() => { hands[1].push(makeCard('wild','+4')); declareWinner(0); }); await sleep(3500);
  await p.screenshot({ path: '../shots/p2-win.png' });
  console.log('table rows', await p.evaluate(() => document.querySelectorAll('#win-table .wt-row').length));
  // 7. card face gallery
  await p.evaluate(() => { closeWinModal && closeWinModal(); startNewGame(); });
  await sleep(1500);
  await p.evaluate(() => { const vs = ['0','1','6','9','skip','rev','+2']; const h = []; ['red','yellow','green','blue'].forEach((c,k)=>h.push(makeCard(c, vs[(k*2)%7]), makeCard(c, vs[(k*2+1)%7]))); h.push(makeCard('wild','wild'), makeCard('wild','+4'), makeCard('red','skip'), makeCard('blue','rev')); hands[0]=h; renderAll(); });
  await sleep(1200); await p.screenshot({ path: '../shots/p2-faces.png' });
  console.log('errors', errs.length, errs.join(' | '));
  await b.close();
})();
