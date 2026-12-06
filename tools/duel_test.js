// vc29 Color Cards 2-Player Duel: D-pad mode pick (Modes & Rules -> Game Mode -> Start), deal, pass-and-play, Reverse = Skip,
// Skip, a full game played to the end by both humans, score table, screenshots. node duel_test.js [WxH] [touch]
const puppeteer = require('puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms)); const fs = require('fs');
const VP = (process.argv[2] || '1280x720').split('x').map(Number), TOUCH = process.argv[3] === 'touch', OUT = __dirname + '/../shots/p3/duel/'; fs.mkdirSync(OUT, { recursive: true });
const UA = 'Mozilla/5.0 (Linux; Android 14; SM-X210 Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.0.0 Safari/537.36';
(async () => { const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars'] });
  const p = await br.newPage(); if (TOUCH) await p.setUserAgent(UA); await p.setViewport({ width: VP[0], height: VP[1], isMobile: TOUCH, hasTouch: TOUCH });
  const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 160)));
  await p.evaluateOnNewDocument(() => { try { localStorage.removeItem('uno_steam_cfg'); localStorage.setItem('uno_humans', '1'); } catch (e) {} });
  await p.goto('http://127.0.0.1:8765/uno.html'); await sleep(2500);
  const R = [], ok = (n, c, d) => { R.push((c ? 'PASS ' : 'FAIL ') + n + (d ? ' ' + JSON.stringify(d) : '')); };
  const key = k => p.keyboard.press(k), OK = () => p.evaluate(() => App.activateFocused()), foc = () => p.evaluate(() => { const f = document.querySelector('.f-item.focused'); return f ? (f.id || f.textContent.trim().slice(0, 24)) : null; });
  const tap = async sel => { const r = await p.evaluate(s => { const e = document.querySelector(s); e.scrollIntoView({ block: 'center' }); const q = e.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; }, sel); await p.touchscreen.tap(r[0], r[1]); await sleep(330); };
  if (TOUCH) { await p.evaluate(() => { document.getElementById('modal').classList.remove('show'); openMenu(); }); await sleep(500); await tap('#m-rules'); await sleep(400);
    let l = ''; for (let i = 0; i < 8 && !/Duel/.test(l); i++) { await tap('#r-mode'); l = await p.evaluate(() => document.getElementById('rv-mode').textContent); }
    ok('tap Game Mode cycles to 2-Player Duel', /2-Player Duel/.test(l), l); await p.screenshot({ path: OUT + 'mode-picker-' + VP.join('x') + '.png' }); await tap('#r-apply'); await sleep(1800); }
  else {
  // open the menu and Modes & Rules with the remote only
  await p.evaluate(() => { document.getElementById('modal').classList.remove('show'); });
  await p.evaluate(() => openMenu()); await sleep(500);
  let f = await foc(), guard = 0;
  while (f !== 'm-rules' && guard++ < 25) { await key(guard < 12 ? 'ArrowDown' : 'ArrowRight'); await sleep(90); f = await foc(); if (guard === 12) { for (let i = 0; i < 6; i++) { await key('ArrowUp'); await sleep(60); } f = await foc(); } }
  ok('D-pad reaches Modes & Rules in the menu', f === 'm-rules', f); await OK(); await sleep(600);
  f = await foc(); guard = 0; while (f !== 'r-mode' && guard++ < 10) { await key('ArrowUp'); await sleep(90); f = await foc(); }
  ok('D-pad reaches Game Mode', f === 'r-mode', f);
  let lbl = ''; for (let i = 0; i < 8 && !/Duel/.test(lbl); i++) { await OK(); await sleep(330); lbl = await p.evaluate(() => document.getElementById('rv-mode').textContent); }
  ok('Game Mode cycles to 2-Player Duel with OK', /2-Player Duel/.test(lbl), lbl);
  const desc = await p.evaluate(() => document.getElementById('mode-desc').textContent); ok('mode description', /2 human/.test(desc), desc);
  await p.screenshot({ path: OUT + 'mode-picker-' + VP.join('x') + '.png' });
  f = await foc(); guard = 0; while (f !== 'r-apply' && guard++ < 25) { await key('ArrowDown'); await sleep(80); f = await foc(); }
  ok('D-pad reaches Start With These Rules', f === 'r-apply', f); await OK(); await sleep(1800); }
  let S = await p.evaluate(() => ({ hc: humanCount, hands: hands.map(h => h.length), el: eliminated, pass: document.getElementById('pass-modal').classList.contains('show'), title: document.getElementById('pass-title').textContent, hid: [2, 3].map(i => getComputedStyle(document.getElementById('pod-' + i)).display), deck: deck.length, saved: localStorage.getItem('uno_humans') }));
  ok('duel deal: 2 humans, 7+7 cards, seats 2+3 out and hidden, saved humans untouched', S.hc === 2 && S.hands.join() === '7,7,0,0' && S.el.join() === 'false,false,true,true' && S.hid.join() === 'none,none' && S.saved === '1', S);
  ok('pass-and-play screen before the first turn', S.pass, S.title);
  await p.screenshot({ path: OUT + 'pass-' + VP.join('x') + '.png' });
  if (TOUCH) await tap('#pass-ok'); else await OK(); await sleep(700);
  await p.evaluate(() => { document.querySelectorAll('.toast,#toast').forEach(t => t.classList && t.classList.remove('show')); });
  await p.screenshot({ path: OUT + 'game-' + VP.join('x') + '.png' });
  // rule checks with rigged hands (host-authoritative engine, same code path as a real play)
  const rig = async (top, card) => (await p.waitForFunction(() => !animating && !waitingPass && !waitingModal, { timeout: 8000 }).catch(() => {}), p.evaluate(([top, card]) => { gameOver = false; waitingPass = false; pendingDraw = 0; document.getElementById('pass-modal').classList.remove('show'); turn = 0; activeHuman = 0; dir = 1; discard.push(top); activeColor = top.color; card.__rig = 1; hands[0].unshift(card); hands[0].push({ color: 'blue', value: '9' }, { color: 'green', value: '8' }); renderAll(); return true; }, [top, card]));
  const after = async ms => { await sleep(ms); return p.evaluate(() => ({ turn, dir, pass: document.getElementById('pass-modal').classList.contains('show'), title: document.getElementById('pass-title').textContent })); };
  await rig({ color: 'red', value: '5' }, { color: 'red', value: 'rev' }); R.push('  rev played: ' + await p.evaluate(() => { window.__nt = []; const o = window.nextTurn; window.nextTurn = function (sk) { window.__nt.push('nt skip=' + sk + ' turn=' + turn + ' dir=' + dir + ' ' + (new Error().stack.split('\n')[2] || '').trim().slice(0, 60)); return o.apply(this, arguments); }; const n = hands[0].length; playCard(0, hands[0].findIndex(c => c.__rig)); return n - hands[0].length; }));
  let a = await after(1800); R.push('  trace ' + JSON.stringify(await p.evaluate(() => window.__nt))); ok('Reverse acts as Skip: Player 1 goes again', a.turn === 0, a);
  await p.evaluate(() => { if (document.getElementById('pass-modal').classList.contains('show')) confirmPassTurn(); }); await sleep(900);
  await rig({ color: 'red', value: '5' }, { color: 'red', value: 'skip' }); await p.evaluate(() => playCard(0, hands[0].findIndex(c => c.__rig)));
  a = await after(1800); ok('Skip: Player 1 goes again', a.turn === 0, a);
  await p.evaluate(() => { if (document.getElementById('pass-modal').classList.contains('show')) confirmPassTurn(); }); await sleep(900);
  await rig({ color: 'red', value: '5' }, { color: 'red', value: '3' }); await p.evaluate(() => playCard(0, hands[0].findIndex(c => c.__rig)));
  a = await after(1500); ok('number card passes to Player 2 (pass screen)', a.turn === 1 && a.pass, a);
  // play a whole game: both humans play the first playable card (or draw) until someone wins; seats 2/3 must never get a turn
  const g = await p.evaluate(async () => { const sl = ms => new Promise(r => setTimeout(r, ms)); let n = 0, bad = 0;
    unoCfg.turnSecs = 0;
    while (!gameOver && n < 400) { n++;
      if (document.getElementById('pass-modal').classList.contains('show')) { confirmPassTurn(); await sl(80); continue; }
      if (document.getElementById('wild-modal').classList.contains('show')) { pickWild('red', wildPlayer); await sl(80); continue; }
      ['swap-modal', 'challenge-modal'].forEach(id => { const m = document.getElementById(id); if (m && m.classList.contains('show')) { const b = m.querySelector('.f-item'); if (b) b.click(); } });
      if (turn >= 2) bad++;
      if (!animating && !waitingModal && !waitingWild && turn < 2) { const h = hands[turn], i = h.findIndex(canPlay);
        if (h.length === 2) unoCalled[turn] = true;
        if (i >= 0) { const c = h[i]; playCard(turn, i, c.color === 'wild' ? 'green' : null); } else humanDraw(); }
      await sl(260); }
    const rows = [...document.querySelectorAll('#win-table .wt-row:not(.wt-h)')].map(r => r.textContent);
    return { n, bad, gameOver, rows, hands: hands.map(h => h.length) }; });
  ok('full duel game ends with a winner; seats 2/3 never had a turn; score table has 2 rows', g.gameOver && g.bad === 0 && g.rows.length === 2, g);
  await sleep(1200); await p.evaluate(() => document.getAnimations().forEach(x => { try { x.finish(); } catch (e) {} }));
  await p.screenshot({ path: OUT + 'win-' + VP.join('x') + '.png' });
  // leaving the duel restores the saved count
  const back = await p.evaluate(() => { cycleUnoMode(); closeWinModal && closeWinModal(); startNewGame(); return { mode: unoCfg.mode, hc: humanCount }; }); ok('leaving Duel restores the saved player count', back.mode !== 'duel' && back.hc === 1, back);
  ok('no page errors', errs.length === 0, errs);
  console.log(R.join('\n')); console.log('FAILS', R.filter(x => x.startsWith('FAIL')).length); await br.close(); })();
