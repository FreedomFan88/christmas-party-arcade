// D-pad-only TV harness (the user 10:22): Android WebView UA, 960x540 @2x, native AndroidNet bridge (DevNet mock), arrows
// as keydown, OK = App.activateFocused() and Back = App.onBack() exactly like MainActivity (false -> the app would exit).
const puppeteer = require('puppeteer-core'); const fs = require('fs'); const sleep = ms => new Promise(r => setTimeout(r, ms));
const BASE = process.argv[2] || 'http://127.0.0.1:8765/', TAG = process.argv[3] || 'after', W = +(process.argv[4] || 960), H = +(process.argv[5] || 540);
const MOCK = fs.readFileSync(__dirname + '/devnet/mock_an.js', 'utf8'); const SH = __dirname + '/../shots/p3/dpad/'; fs.mkdirSync(SH, { recursive: true });
const UA = 'Mozilla/5.0 (Linux; Android 11; BRAVIA 4K UR3 Build/RTT1.220119.002; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.6099.230 Mobile Safari/537.36';
const LOG = []; const log = (...a) => { const s = a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '); LOG.push(s); console.log(s); };
async function mk(br, dev, name) {
  const p = await (await br.createBrowserContext()).newPage(); await p.setUserAgent(UA); await p.setViewport({ width: W, height: H, deviceScaleFactor: 2 });
  p._e = []; p.on('pageerror', e => p._e.push(String(e).slice(0, 160))); p.on('console', m => { if (m.type() === 'error') p._e.push('console: ' + m.text().slice(0, 140)); });
  await p.evaluateOnNewDocument((M, d, n) => { window.__DEV = d; window.__DEVNAME = n; try { localStorage.setItem('xmas_net_mode', 'auto'); } catch (e) {} (0, eval)(M); }, MOCK, dev, name);
  return p;
}
const foc = p => p.evaluate(() => { const f = document.querySelector('.f-item.focused'); if (!f) return null; const r = f.getBoundingClientRect(); return { id: f.id || f.getAttribute('data-k') || f.textContent.trim().slice(0, 22), inProfiles: !!f.closest('#p2p-profiles-modal'), inLobby: !!f.closest('#p2p-host-prompt'), onScreen: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth }; });
const key = async (p, k) => { await p.keyboard.press(k); await sleep(120); return foc(p); };
const ok = async p => { await p.evaluate(() => window.App && App.activateFocused()); await sleep(350); return foc(p); };
const back = async p => { const r = await p.evaluate(() => { const v = window.App && App.onBack(); return !!v; }); await sleep(300); return r; };
async function navTo(p, test, keys, max = 14) { const tr = []; for (let i = 0; i < max; i++) { const f = await foc(p); tr.push(f && f.id); if (f && test(f)) return f; await key(p, keys[i % keys.length]); } log('  nav trace', tr.join(' > ')); return foc(p); }
// geometric D-pad walk toward a target element (only arrow keys are pressed)
async function navT(p, sel, max = 24) {
  const tr = [];
  for (let i = 0; i < max; i++) {
    const d = await p.evaluate(sel => { const t = document.querySelector(sel), f = document.querySelector('.f-item.focused'); if (!t) return { miss: 1 }; if (f === t) return { done: 1 };
      const a = (f || document.body).getBoundingClientRect(), b = t.getBoundingClientRect(); const dx = (b.left + b.right - a.left - a.right) / 2, dy = (b.top + b.bottom - a.top - a.bottom) / 2;
      return { k: Math.abs(dy) > Math.max(8, Math.min(a.height, b.height) / 2) ? (dy > 0 ? 'ArrowDown' : 'ArrowUp') : (dx > 0 ? 'ArrowRight' : 'ArrowLeft'), id: f && (f.id || f.getAttribute('data-k')) }; }, sel);
    if (d.done) return foc(p); if (d.miss) break; tr.push(d.id + ':' + d.k.slice(5)); await key(p, d.k);
  }
  log('  nav trace', tr.join(' > ')); return foc(p);
}
const st = p => p.evaluate(() => (!window.XLobby || !XLobby.state) ? { lobby: !!document.getElementById('p2p-host-prompt'), profiles: !!document.getElementById('p2p-profiles-modal') } : ({ lobby: !!document.getElementById('p2p-host-prompt'), profiles: !!document.getElementById('p2p-profiles-modal'), role: window.XLobby && XLobby.state().role, code: window.XLobby && XLobby.state().code, view: window.XLobby && XLobby.state().view, guests: window.XLobby && XLobby.state().guests.length, err: window.XLobby && XLobby.state().err, badge: (document.getElementById('p2p-room-badge') || {}).textContent }));
const inView = (p, sel) => p.evaluate(sel => { const e = document.querySelector(sel); if (!e) return null; const c = e.firstElementChild || e; const r = c.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight, fits: r.top >= 0 && r.bottom <= innerHeight }; }, sel);
(async () => {
  await fetch('http://127.0.0.1:9600/reset').catch(() => {});
  const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const R = { viewport: W + 'x' + H }; let fails = 0; const check = (name, cond, info) => { R[name] = { pass: !!cond, info }; if (!cond) fails++; log((cond ? 'PASS ' : 'FAIL ') + name, info === undefined ? '' : info); };
  const A = await mk(br, 'A', 'Living Room TV'); await A.goto(BASE + 'index.html'); await sleep(1500);
  R.lobbyReadyMs = await (async () => { const t = Date.now(); while (Date.now() - t < 10000) { if (await A.evaluate(() => !!(window.XLobby && XLobby.state))) return Date.now() - t + 1500; await sleep(50); } return -1; })();
  check('hub start focus', await foc(A), await foc(A));
  check('badge text not stale', /^\s*Multiplayer\s*$/.test((await st(A)).badge || ''), (await st(A)).badge);
  // 1) top-right Multiplayer button: reach it with the D-pad, OK opens the lobby once
  const fb = await navTo(A, f => f.id === 'p2p-room-badge', ['ArrowUp', 'ArrowRight']);
  check('D-pad reaches Multiplayer', fb && fb.id === 'p2p-room-badge', fb);
  await ok(A); let s = await st(A);
  check('OK opens lobby menu', s.lobby && s.view === 'menu', s);
  const opened = await A.evaluate(() => document.querySelectorAll('#p2p-host-prompt').length); check('no double lobby', opened === 1, opened);
  check('lobby fits screen', (await inView(A, '#p2p-host-prompt')).fits, await inView(A, '#p2p-host-prompt'));
  await A.screenshot({ path: SH + TAG + '-lobby-menu.png' });
  const fh = await navTo(A, f => f.id === 'host', ['ArrowUp', 'ArrowLeft']); check('focus Host', fh && fh.id === 'host', fh);
  await ok(A); await sleep(900); s = await st(A);
  check('Host starts (native bridge)', s.role === 'host' && /^\d{4}$/.test(s.code || ''), s);
  await A.screenshot({ path: SH + TAG + '-lobby-host.png' });
  // 2) Players & Photos inside the lobby
  const fp = await navT(A, '#p2p-host-prompt [data-k="prof"]'); check('focus lobby Players & Photos', fp && fp.id === 'prof', fp);
  await ok(A); s = await st(A); let f = await foc(A);
  check('Players & Photos opens with focus inside', s.profiles && f && f.inProfiles, { s, f });
  const path = []; for (const k of ['ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowRight', 'ArrowDown']) { const x = await key(A, k); path.push(x && x.id); }
  f = await foc(A); check('arrows move inside Players & Photos', f && f.inProfiles && new Set(path).size >= 4, path);
  const before = await A.evaluate(() => document.querySelector('#p2p-profiles-modal').innerHTML.length);
  const av = await navTo(A, f => /^[^\w\s]/.test(f.id) || /Elf|Santa|Reindeer|Snow|Ginger|Penguin|Gift|Bear/i.test(f.id), ['ArrowDown', 'ArrowRight'], 10);
  const pv0 = await A.evaluate(() => { const b = document.querySelector('#p2p-profiles-modal [style*="76px"]'); return b ? b.innerHTML : ''; });
  await ok(A); const pv1 = await A.evaluate(() => { const b = document.querySelector('#p2p-profiles-modal [style*="76px"]'); return b ? b.innerHTML : ''; });
  check('OK activates a control (avatar picked)', pv0 !== pv1 && (await st(A)).profiles, { av, changed: pv0 !== pv1 });
  await A.screenshot({ path: SH + TAG + '-lobby-profiles.png' });
  let bk = await back(A); s = await st(A); f = await foc(A);
  check('Back closes only Players & Photos', bk === true && !s.profiles && s.lobby && s.role === 'host', { consumed: bk, s });
  check('focus back on lobby Players & Photos', f && f.id === 'prof' && f.inLobby, f);
  // 3) Escape key (browser) behaves the same
  await ok(A); await sleep(200); await A.keyboard.press('Escape'); await sleep(300); s = await st(A); f = await foc(A);
  check('Escape closes only Players & Photos', !s.profiles && s.lobby && f && f.id === 'prof', { s, f });
  // 4) back out of the lobby, then the root
  bk = await back(A); s = await st(A); f = await foc(A); check('Back closes lobby, room kept', bk && !s.lobby && s.role === 'host', { bk, s, f });
  check('focus returns to Multiplayer', f && f.id === 'p2p-room-badge', f);
  bk = await back(A); f = await foc(A); check('Back on badge -> games (not exit)', bk === true, { bk, f });
  bk = await back(A); check('Back at hub root lets the app exit', bk === false, bk);
  // 5) top-left Players & Photos
  await A.reload(); await sleep(2200);
  const ft = await navTo(A, f => f.id === 'p2p-profiles-btn', ['ArrowUp', 'ArrowLeft']); check('D-pad reaches top-left Players & Photos', ft && ft.id === 'p2p-profiles-btn', ft);
  await ok(A); f = await foc(A); check('top-left opens, focus inside', (await st(A)).profiles && f && f.inProfiles, f);
  await key(A, 'ArrowRight'); f = await foc(A); check('top-left arrows work', f && f.inProfiles, f);
  bk = await back(A); f = await foc(A); check('top-left Back closes, focus returns', bk && !(await st(A)).profiles && f && f.id === 'p2p-profiles-btn', { bk, f });
  // 6) a second TV joins with the D-pad only
  const B = await mk(br, 'B', 'Bedroom TV'); await B.goto(BASE + 'index.html'); await sleep(2200);
  await A.evaluate(() => { XLobby.open('menu'); }); await sleep(200); await navTo(A, f => f.id === 'host', ['ArrowUp', 'ArrowLeft']); await ok(A); await sleep(800);
  const code = (await st(A)).code;
  await navTo(B, f => f.id === 'p2p-room-badge', ['ArrowUp', 'ArrowRight']); await ok(B);
  await navTo(B, f => f.id === 'join', ['ArrowUp', 'ArrowRight']); await ok(B);
  for (const d of code) { await navT(B, '#p2p-host-prompt [data-k="pad' + d + '"]'); await ok(B); }
  f = await foc(B); check('after 4 digits focus on Connect', f && f.id === 'padok', f);
  await ok(B); await sleep(2500); s = await st(B);
  check('second TV joined (LAN, D-pad only)', s.role === 'guest', s);
  check('host sees guest', (await st(A)).guests === 1, await st(A));
  await B.screenshot({ path: SH + TAG + '-guest-connected.png' });
  // 7) Color Cards: menu fits, Players & Photos from the Color Cards menu
  const U = await mk(br, 'U', 'Color Cards TV'); await U.goto(BASE + 'uno.html'); await sleep(2500);
  await navT(U, '#btn-menu, #hud-menu, [onclick*="openMenu"]'); await ok(U); await sleep(400);
  R.unoMenuOpenedByDpad = await U.evaluate(() => document.getElementById('modal').classList.contains('show'));
  check('Color Cards menu fits ' + W + 'x' + H, (await inView(U, '#modal')).fits !== false && await U.evaluate(() => { const b = document.querySelector('#modal .modal-box').getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; }), await U.evaluate(() => { const b = document.querySelector('#modal .modal-box').getBoundingClientRect(); return [Math.round(b.top), Math.round(b.bottom), innerHeight]; }));
  await U.screenshot({ path: SH + TAG + '-uno-menu.png' });
  const fu = await navT(U, '#m-profiles'); check('Color Cards reach Players & Photos', fu && fu.id === 'm-profiles', fu);
  await ok(U); f = await foc(U); check('Color Cards Players & Photos focus inside', (await st(U)).profiles && f && f.inProfiles, f);
  await key(U, 'ArrowRight'); await key(U, 'ArrowDown'); f = await foc(U); check('Color Cards profiles arrows', f && f.inProfiles, f);
  bk = await back(U); f = await foc(U); check('Color Cards Back closes profiles, menu stays', bk && !(await st(U)).profiles && await U.evaluate(() => document.getElementById('modal').classList.contains('show')) && f && f.id === 'm-profiles', { bk, f });
  R.errors = { A: A._e, B: B._e, U: U._e }; R.fails = fails;
  fs.writeFileSync(__dirname + '/../results/dpad_tv-' + TAG + '-' + W + 'x' + H + '.json', JSON.stringify(R, null, 1));
  log('FAILS', fails, JSON.stringify(R.errors).slice(0, 600)); await br.close();
})();
