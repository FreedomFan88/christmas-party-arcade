// MID-GAME JOIN E2E (the user 8:21): host A + B start a game from the hub; C (then D, then E) join with the code from the hub
// into the RUNNING match; B drops (reload) and re-joins its seat. node midjoin.js <uno|trouble> <online|lan>
const puppeteer = require('puppeteer-core'); const fs = require('fs'); const sleep = ms => new Promise(r => setTimeout(r, ms));
const GAME = process.argv[2] || 'uno', NET = process.argv[3] || 'online', BASE = 'http://127.0.0.1:8765/';
const BTN = GAME === 'uno' ? 'btn-title-uno' : 'btn-title-play', URL = GAME === 'uno' ? 'uno.html' : 'index.html?game=trouble', PRE = GAME === 'uno' ? 'uno-room-' : 'trouble-room-';
const FAKE = fs.readFileSync(__dirname + '/fakepeer.js', 'utf8'), MOCK = fs.readFileSync(__dirname + '/devnet/mock_an.js', 'utf8');
const waitFor = async (p, fn, ms, arg) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await p.evaluate(fn, arg)) return Date.now() - t; } catch (e) {} await sleep(40); } return -1; };
async function mk(br, dev, name) {
  const p = await (await br.createBrowserContext()).newPage(); await p.setViewport({ width: 1280, height: 720 });
  p._errs = []; p.on('pageerror', e => p._errs.push(String(e).slice(0, 160)));
  await p.evaluateOnNewDocument((NET, FAKE, MOCK, dev, name) => { window.__DEV = dev; window.__DEVNAME = name; try { localStorage.setItem('xmas_net_mode', NET === 'lan' ? 'lan' : 'online'); localStorage.setItem('xmas_player_profiles', JSON.stringify([{ name: name, avatar: 'elf', photo: '' }, {}, {}, {}])); } catch (e) {} if (NET === 'lan') (0, eval)(MOCK); else (0, eval)(FAKE); }, NET, FAKE, MOCK, dev, name);
  await p.goto(BASE + 'index.html'); await sleep(1200); return p;
}
async function join(p, code) {
  await p.evaluate(() => XLobby.open('join'));
  await sleep(150);
  for (const d of code) { await p.evaluate(d => document.querySelector('#p2p-host-prompt [data-k="pad' + d + '"]').click(), d); await sleep(60); }
  await p.evaluate(() => document.querySelector('#p2p-host-prompt [data-k="padok"]').click());
}
const inGame = (p, seat) => waitFor(p, ([PRE, GAME]) => window.XNet && XNet.conns().some(c => c.peer.indexOf(PRE) === 0 && c.open) && (GAME !== 'uno' || (wifiMode === 'guest' && document.querySelectorAll('#hand .hand-card').length > 0)), 20000, [PRE, GAME]);
const hostState = p => p.evaluate(GAME => GAME === 'uno' ? { humanCount, turn, discard: discard.length, hands: hands.map(h => h.length), names: NAMES, dropped: Object.keys(window.__unoDropped || {}).filter(k => k[0] !== '_'), log: window.__mjLog, gameOver } : (s => ({ G: !!s.G, players: s.setup.players, turn: s.G && s.G.turn, screen: s.screen, guests: Net.guests.length, gkeys: s.G ? Object.keys(s.G).join(',') : '' }))(window.__test.state()), GAME);
(async () => {
  if (NET === 'lan') await fetch('http://127.0.0.1:9600/reset');
  const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const R = { GAME, NET };
  const A = await mk(br, 'A', 'Living Room'); let B = await mk(br, 'B', 'Bedroom');
  await A.evaluate(() => { XLobby.open('menu'); document.querySelector('#p2p-host-prompt [data-k="host"]').click(); });
  await waitFor(A, () => XLobby.state().role === 'host' && XLobby.state().code, 8000);
  const code = await A.evaluate(() => XLobby.state().code); R.code = code;
  await join(B, code); await waitFor(A, () => XLobby.state().guests.length === 1, 15000);
  await A.evaluate(() => App.onBack()); await sleep(200);
  await A.evaluate(btn => document.getElementById(btn).click(), BTN);
  R.bInGame = await inGame(B);
  if (GAME === 'trouble') { await sleep(1500); await waitFor(A, () => window.__test && document.getElementById('btn-start'), 10000); await sleep(800); R.startClick = await A.evaluate(() => { const b = document.getElementById('btn-start'); if (!b) return 'nobtn'; b.click(); return window.__test.state().screen; }); await sleep(800); R.screenA = await A.evaluate(() => window.__test.state().screen); }
  await sleep(4000);
  R.hostBefore = await hostState(A);
  // C joins mid-game from the hub
  const C = await mk(br, 'C', 'Kitchen'); const t0 = Date.now();
  await join(C, code);
  const nav = await waitFor(C, URL => location.href.indexOf(URL) >= 0, 15000, URL);
  R.cPageMs = nav < 0 ? -1 : Date.now() - t0;
  const ig = await inGame(C); R.cInGameMs = ig < 0 ? -1 : Date.now() - t0;
  await sleep(1500);
  R.hostAfterC = await hostState(A);
  R.cView = await C.evaluate(GAME => GAME === 'uno' ? { wifiSeat, turn, humanCount, myHand: hands[wifiSeat] && hands[wifiSeat].length, counts: hands.map(h => h.length) } : { role: Net.role, G: !!(window.__test.state().G), screen: window.__test.state().screen, seat: sessionStorage.getItem('xmas_p2p_seat') }, GAME);
  R.toastA = await A.evaluate(() => { const t = document.getElementById('toast') || document.getElementById('p2p-toast'); return t ? t.textContent : ''; });
  await C.screenshot({ path: __dirname + '/../shots/p3/midjoin-' + GAME + '-' + NET + '-C.png' }); await A.screenshot({ path: __dirname + '/../shots/p3/midjoin-' + GAME + '-' + NET + '-host.png' });
  // B drops (reload = same tab/session) and comes back into its seat
  const tb = Date.now(); await B.reload(); R.bBackMs = (await inGame(B)) < 0 ? -1 : Date.now() - tb;
  await sleep(1200);
  R.bSeatAfter = await B.evaluate(GAME => GAME === 'uno' ? wifiSeat : sessionStorage.getItem('xmas_p2p_seat'), GAME);
  R.hostAfterB = await hostState(A);
  // B really drops (TV switched off): host keeps B's seat, the AI moves for it; B comes back from the hub with the code
  if (GAME === 'uno') {
    const ctxB = B.browserContext(); await B.close(); const td = Date.now();
    R.dropSeenMs = await waitFor(A, () => Object.keys(window.__unoDropped || {}).indexOf('1') >= 0, 40000);
    await A.evaluate(() => { window.__mjLog = []; const o = window.playCard; window.playCard = function (p, i) { window.__mjLog.push('play p' + p + ' ' + JSON.stringify(hands[p][i]) + ' t' + turn); return o.apply(this, arguments); }; const g = window.giveDrawTo; window.giveDrawTo = function (p, n) { window.__mjLog.push('draw p' + p + ' +' + n); return g.apply(this, arguments); }; });
    const h0 = await hostState(A);
    if (h0.turn === 0) await A.evaluate(() => turnTimeout(0));
    R.aiMovedForB = await waitFor(A, () => turn !== 1 && turn !== 0 || discard.length > 2, 15000);
    R.hostWhileDropped = await hostState(A);
    const B2 = await ctxB.newPage(); B2._errs = []; B2.on('pageerror', e => B2._errs.push(String(e).slice(0, 160)));
    await B2.evaluateOnNewDocument((NET, FAKE, MOCK) => { window.__DEV = 'B'; if (NET === 'lan') (0, eval)(MOCK); else (0, eval)(FAKE); }, NET, FAKE, MOCK);
    await B2.goto(BASE + 'index.html'); await sleep(1200); await join(B2, code); R.b2InGame = await inGame(B2);
    await sleep(800); R.b2Seat = await B2.evaluate(() => wifiSeat); R.hostAfterB2 = await hostState(A);
    B = B2;
  }
  // D takes the last seat, E gets "room full"
  const D = await mk(br, 'D', 'Den'); await join(D, code); R.dInGame = await inGame(D);
  const E = await mk(br, 'E', 'Porch'); await join(E, code);
  await waitFor(E, () => /full/i.test(XLobby.state().err || ''), 15000);
  R.eErr = await E.evaluate(() => XLobby.state().err);
  R.hostEnd = await hostState(A);
  R.errs = [A, B, C, D, E].map(p => p._errs.slice(0, 3));
  console.log(JSON.stringify(R)); fs.writeFileSync(__dirname + '/../results/midjoin-' + GAME + '-' + NET + '.json', JSON.stringify(R, null, 1));
  await br.close();
})();
