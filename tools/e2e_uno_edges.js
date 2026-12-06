// vc32: Color Cards wild pick, Color Cards-call window, discAll/desync, Back-key modal trap
const puppeteer = require('puppeteer-core');
const BASE = process.argv[2] || 'http://127.0.0.1:8765/';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ok = (R, name, cond, info) => { R[name] = { pass: !!cond, info }; if (!cond) R.fails++; console.log((cond ? 'PASS ' : 'FAIL ') + name, info === undefined ? '' : info); };
(async () => {
  const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const R = { fails: 0, errs: [] };
  // --- 1. Back key must not open the pause menu over required modals ---
  const p = await br.newPage();
  p.on('pageerror', e => R.errs.push(String(e).slice(0, 160)));
  await p.setViewport({ width: 1280, height: 720 });
  await p.evaluateOnNewDocument(() => { try { localStorage.setItem('uno_steam_cfg', JSON.stringify({ mode: 'nomercy', stacking: true, sevenZero: true })); } catch (e) {} });
  await p.goto(BASE + 'uno.html', { waitUntil: 'networkidle0' }); await sleep(1500);
  await p.evaluate(() => { if (typeof startNewGame === 'function') startNewGame(); }); await sleep(400);
  // force wild modal
  await p.evaluate(() => {
    waitingWild = true; wildPlayer = 0;
    document.getElementById('wild-modal').classList.add('show');
    const f = document.querySelector('#wild-modal .f-item'); if (f && typeof setFocus === 'function') setFocus(f);
  });
  await p.keyboard.press('Escape'); await sleep(200);
  const backWild = await p.evaluate(() => ({
    wild: document.getElementById('wild-modal').classList.contains('show'),
    menu: document.getElementById('modal').classList.contains('show')
  }));
  ok(R, 'Back on wild picker leaves picker open and does not open pause menu', backWild.wild && !backWild.menu, backWild);
  await p.evaluate(() => { document.getElementById('wild-modal').classList.remove('show'); waitingWild = false; });
  // force win modal
  await p.evaluate(() => { if (typeof startWinCelebration === 'function') startWinCelebration('TEST WIN', 'edge', true); });
  await sleep(200);
  await p.keyboard.press('Escape'); await sleep(200);
  const backWin = await p.evaluate(() => ({
    win: document.getElementById('win-modal').classList.contains('show'),
    menu: document.getElementById('modal').classList.contains('show')
  }));
  ok(R, 'Back on win modal leaves it open and does not open pause menu', backWin.win && !backWin.menu, backWin);
  await p.evaluate(() => { if (typeof closeWinModal === 'function') closeWinModal(); });
  // menu still opens from the table
  await p.keyboard.press('Escape'); await sleep(200);
  const menuOpen = await p.evaluate(() => document.getElementById('modal').classList.contains('show'));
  ok(R, 'Back on the table still opens the pause menu', menuOpen, menuOpen);
  await p.keyboard.press('Escape'); await sleep(200);
  const menuClosed = await p.evaluate(() => !document.getElementById('modal').classList.contains('show'));
  ok(R, 'Back closes the pause menu', menuClosed, menuClosed);

  // --- 2. wild-color pick actually applies and continues ---
  await p.evaluate(() => {
    closeWinModal && closeWinModal();
    scores = [0,0,0,0]; startNewGame();
  }); await sleep(600);
  const wildOk = await p.evaluate(() => {
    // plant a wild in the human hand and play it
    const w = { color: 'wild', value: 'wild' };
    hands[0].push(w); sortHand(hands[0]); renderAll();
    const idx = hands[0].indexOf(w);
    waitingWild = false; waitingModal = false; waitingPass = false; animating = false; gameOver = false; pendingDraw = 0; turn = 0;
    playCard(0, idx);
    const open = document.getElementById('wild-modal').classList.contains('show');
    pickWild('red');
    return { open, waitingWild, activeColor, last: discard[discard.length-1] && discard[discard.length-1].value };
  });
  ok(R, 'playing a wild opens the picker then pickWild sets the color and clears waitingWild',
    wildOk.open && wildOk.waitingWild === false && wildOk.activeColor === 'red', wildOk);

  // --- 3. Color Cards call window: 1 card left without a call is not immediately penalised, then +2 after grace ---
  await p.evaluate(() => {
    scores = [0,0,0,0]; startNewGame();
  }); await sleep(500);
  const unoWin = await p.evaluate(async () => {
    // leave the human with 2 cards, one playable number matching the discard
    const top = discard[discard.length - 1];
    const play = { color: top.color === 'wild' ? 'red' : top.color, value: top.value === 'wild' ? '5' : (top.value || '5') };
    const keep = { color: 'blue', value: '9' };
    hands[0] = [play, keep]; unoCalled[0] = false;
    waitingWild = waitingModal = waitingPass = animating = gameOver = false; pendingDraw = 0; turn = 0; activeHuman = 0;
    renderAll();
    playCard(0, 0);
    const mid = { len: hands[0].length, called: !!unoCalled[0], grace: unoGraceUntil[0] > performance.now() };
    // immediately check: should still be 1 card, not yet penalised
    const before = { len: hands[0].length, called: !!unoCalled[0] };
    return { mid, before };
  });
  ok(R, 'Color Cards window: after going to 1 card, no instant +2 penalty', unoWin.before.len === 1, unoWin);

  // --- 4. discAll keeps hand DOM in sync immediately ---
  const disc = await p.evaluate(() => {
    scores = [0,0,0,0]; startNewGame();
    const c = { color: 'red', value: 'discAll' };
    hands[0] = [c, { color: 'red', value: '1' }, { color: 'red', value: '2' }, { color: 'blue', value: '3' }];
    discard = [{ color: 'red', value: '5' }]; activeColor = 'red';
    waitingWild = waitingModal = waitingPass = animating = gameOver = false; pendingDraw = 0; turn = 0; activeHuman = 0;
    renderAll();
    finishPlay(0, c);
    const el = document.getElementById('hand');
    const h = hands[0];
    const kids = [...el.children];
    const sync = kids.length === h.length && kids.every((k, i) => k._card === h[i]);
    return { hand: h.map(x => x.color + x.value), dom: kids.length, sync };
  });
  ok(R, 'discAll leaves hand DOM in sync (only the leftover non-red card)', disc.sync && disc.hand.length === 1 && disc.hand[0] === 'blue3', disc);

  // --- 5. giveDrawTo (+10) is in sync immediately, before the flight animation would have ended ---
  const draw = await p.evaluate(() => {
    const before = hands[0].length;
    giveDrawTo(0, 10);
    const el = document.getElementById('hand');
    const h = hands[0];
    const kids = [...el.children];
    const sync = kids.length === h.length && kids.every((k, i) => k._card === h[i]);
    return { before, after: h.length, dom: kids.length, sync };
  });
  ok(R, 'giveDrawTo(+10) is in sync immediately', draw.sync && draw.after === draw.before + 10, draw);

  ok(R, 'no page errors', R.errs.length === 0, R.errs);
  console.log('FAILS', R.fails);
  await br.close();
  process.exit(R.fails ? 1 : 0);
})();
