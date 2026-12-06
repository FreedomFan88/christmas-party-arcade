// Two-screen hub flow E2E (the user 8:20): Host -> code -> joiner number pad -> Connected + names -> host picks each game ->
// joiner auto-navigates into the same game's session -> host goes back to the hub -> joiner follows. NET=online|lan
const puppeteer = require('puppeteer-core'); const fs = require('fs'); const sleep = ms => new Promise(r => setTimeout(r, ms));
const NET = process.argv[2] || 'online', BASE = process.argv[3] || 'http://127.0.0.1:8765/', OUT = process.argv[4] || '/tmp/hub_flow.json';
const FAKE = fs.readFileSync(__dirname + '/fakepeer.js', 'utf8'), MOCK = fs.readFileSync(__dirname + '/devnet/mock_an.js', 'utf8');
const GAMES = [['btn-title-uno', 'uno.html', 'uno-room-'], ['btn-title-phase10', 'phase10.html', 'p10-room-'], ['btn-title-seq', 'sequence.html', 'seq-room-'], ['btn-title-sayword', 'saytheword.html', 'stw-room-'], ['btn-title-play', 'index.html?game=trouble', 'trouble-room-']];
async function prep(p, dev, name) {
  await p.setViewport({ width: 1280, height: 720 });
  await p.evaluateOnNewDocument((NET, FAKE, MOCK, dev, name) => {
    window.__DEV = dev; window.__DEVNAME = name;
    try { localStorage.setItem('xmas_net_mode', NET === 'lan' ? 'lan' : 'online'); localStorage.setItem('xmas_player_profiles', JSON.stringify([{ name: name, avatar: 'elf', photo: '' }, {}, {}, {}])); } catch (e) {}
    if (NET === 'lan') (0, eval)(MOCK); else (0, eval)(FAKE);
  }, NET, FAKE, MOCK, dev, name);
}
const waitFor = async (p, fn, ms, arg) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await p.evaluate(fn, arg)) return Date.now() - t; } catch (e) {} await sleep(30); } return -1; };
(async () => {
  if (NET === 'lan') await fetch('http://127.0.0.1:9600/reset');
  const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const A = await (await br.createBrowserContext()).newPage(), B = await (await br.createBrowserContext()).newPage();
  const errs = { A: [], B: [] };
  A.on('pageerror', e => errs.A.push(String(e).slice(0, 160))); B.on('pageerror', e => errs.B.push(String(e).slice(0, 160)));
  await prep(A, 'A', 'Living Room'); await prep(B, 'B', 'Bedroom');
  await A.goto(BASE + 'index.html'); await B.goto(BASE + 'index.html'); await sleep(1500);
  const R = { NET, steps: {}, games: {} }; setTimeout(() => { console.log('TIMEOUT', JSON.stringify(R), JSON.stringify(errs).slice(0, 800)); process.exit(2); }, 280000);
  // host: badge -> Host (keyboard: badge is focusable; press Enter on it)
  await A.evaluate(() => { setFocus(document.getElementById('p2p-room-badge')); App.activateFocused(); });
  await sleep(150);
  let t = Date.now();
  await A.evaluate(() => document.querySelector('#p2p-host-prompt [data-k="host"]').click());
  R.steps.hostRoomMs = await waitFor(A, () => XLobby.state().role === 'host' && document.querySelector('#p2p-host-prompt') && /Room code/.test(document.querySelector('#p2p-host-prompt').textContent), 8000);
  const code = await A.evaluate(() => XLobby.state().code); R.code = code;
  // joiner: badge -> Join -> type code with the D-pad on the on-screen pad (focus + OK per digit)
  await B.evaluate(() => { setFocus(document.getElementById('p2p-room-badge')); App.activateFocused(); });
  await sleep(150);
  await B.evaluate(() => { setFocus(document.querySelector('#p2p-host-prompt [data-k="join"]')); App.activateFocused(); });
  await sleep(150);
  for (const d of code) { await B.evaluate(d => { setFocus(document.querySelector('#p2p-host-prompt [data-k="pad' + d + '"]')); App.activateFocused(); }, d); await sleep(140); }
  R.steps.focusAfter4 = await B.evaluate(() => (document.querySelector('#p2p-host-prompt .f-item.focused') || {}).getAttribute && document.querySelector('#p2p-host-prompt .f-item.focused').getAttribute('data-k'));
  t = Date.now();
  await B.evaluate(() => App.activateFocused());   // OK on Connect
  R.steps.joinMs = await waitFor(B, () => XLobby.state().role === 'guest', 15000);
  R.steps.hostSeesMs = await waitFor(A, () => XLobby.state().guests.length === 1, 5000);
  console.log('steps', JSON.stringify(R.steps), code, await B.evaluate(() => JSON.stringify(XLobby.state())));
  await sleep(300);
  R.steps.hostText = await A.evaluate(() => document.querySelector('#p2p-host-prompt').innerText.replace(/\s+/g, ' ').slice(0, 300));
  R.steps.guestText = await B.evaluate(() => document.querySelector('#p2p-host-prompt').innerText.replace(/\s+/g, ' ').slice(0, 300));
  await A.screenshot({ path: __dirname + '/../shots/p3/lobby-host-' + NET + '.png' }); await B.screenshot({ path: __dirname + '/../shots/p3/lobby-guest-' + NET + '.png' });
  // host closes the modal (Back) and picks each game in turn
  for (const [btn, url, pre] of GAMES) {
    const g = {};
    await A.evaluate(() => { if (document.getElementById('p2p-host-prompt')) App.onBack(); });
    await sleep(200);
    g.hubLobbyReady = await waitFor(A, () => XLobby.state().guests.length >= 1, 15000);
    g.guestWaiting = await waitFor(B, () => window.XLobby && XLobby.state && XLobby.state().role === 'guest', 15000);
    const t0 = Date.now();
    await A.evaluate(btn => { const b = document.getElementById(btn); setFocus(b); App.activateFocused(); }, btn);
    const nav = await waitFor(B, url => location.href.indexOf(url) >= 0, 8000, url);
    g.joinerNavMs = nav < 0 ? -1 : Date.now() - t0;
    const inG = await waitFor(B, pre => window.XNet && XNet.conns().some(c => c.peer.indexOf(pre) === 0 && c.open), 15000, pre);
    g.joinerInGameMs = inG < 0 ? -1 : Date.now() - t0;
    g.hostSeesGuest = await waitFor(A, pre => window.XNet && XNet.conns().some(c => c.me.indexOf(pre) === 0 && c.open), 8000, pre);
    await sleep(800);
    await A.screenshot({ path: __dirname + '/../shots/p3/flow-' + url.replace(/\W/g, '_') + '-host-' + NET + '.png' }); await B.screenshot({ path: __dirname + '/../shots/p3/flow-' + url.replace(/\W/g, '_') + '-guest-' + NET + '.png' });
    // host goes back to the hub (navigation, as the in-game menu button does)
    const t1 = Date.now();
    await A.evaluate(() => { if (window.XNet) XNet.leaving('nav'); location.href = 'index.html'; });
    const back = await waitFor(B, () => /index\.html$|\/$/.test(location.pathname) && location.search.indexOf('game=') < 0, 10000);
    g.joinerFollowedHubMs = back < 0 ? -1 : Date.now() - t1;
    g.rejoinedLobbyMs = await waitFor(B, () => window.XLobby && XLobby.state && XLobby.state().role === 'guest', 15000);
    R.games[url] = g; console.log(url, JSON.stringify(g));
    if (g.rejoinedLobbyMs < 0) { console.log('DBG A', await A.evaluate(() => JSON.stringify([location.href, window.XLobby && XLobby.state && XLobby.state(), XNet.conns(), sessionStorage.getItem('xmas_p2p_role')]))); console.log('DBG B', await B.evaluate(() => JSON.stringify([location.href, window.XLobby && XLobby.state && XLobby.state(), XNet.conns(), sessionStorage.getItem('xmas_p2p_role'), sessionStorage.getItem('xmas_p2p_room')]))); process.exit(1); }
  }
  R.errs = errs; fs.writeFileSync(OUT, JSON.stringify(R, null, 1)); console.log(JSON.stringify(R.steps), JSON.stringify(errs).slice(0, 1500));
  await br.close();
})();
