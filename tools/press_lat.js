// Press feel latency: input -> first frame with a visible change (button press or page response) and input -> action (click handler),
// per page, D-pad OK via keydown (browser) and via the native wrapper path (App.activateFocused), at 4x CPU throttle.
// Also: double press on the same button within 150 ms = 1 action; two different buttons within 150 ms = 2 actions.
const puppeteer = require('puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms)); const fs = require('fs');
const tag = process.argv[2] || 'x', base = 'http://127.0.0.1:8765/';
const PROBE = () => {
  const sig = el => { if (!el) return ''; const c = getComputedStyle(el); return c.transform + '|' + c.scale + '|' + c.boxShadow + '|' + c.filter; };
  window.__lat = []; window.__clicks = 0;
  window.__arm = function (el) { const cur = { t0: performance.now(), base: sig(el), vis: null, btnVis: null, act: null, mut: null }; window.__lat.push(cur);
    const mo = new MutationObserver(() => { if (cur.mut == null) cur.mut = performance.now() - cur.t0; }); mo.observe(document.documentElement, { subtree: true, attributes: true, childList: true, characterData: true });
    const loop = () => { const now = performance.now() - cur.t0; if (cur.btnVis == null && sig(el) !== cur.base) cur.btnVis = now; if (cur.vis == null && (cur.btnVis != null || cur.mut != null)) cur.vis = now; if (now < 500) requestAnimationFrame(loop); else mo.disconnect(); }; requestAnimationFrame(loop); window.__curLat = cur; };
  addEventListener('keydown', e => { if (e.key !== 'Enter' || e.repeat) return; const el = document.querySelector('.f-item.focused,.focus') || document.activeElement; window.__arm(el); }, true);
  addEventListener('click', () => { window.__clicks++; const c = window.__curLat; if (c && c.act == null) c.act = performance.now() - c.t0; }, true);
};
const T = [
  { name: 'STW home Settings', url: 'saytheword.html', wait: 2500, sel: '#btn-home-set', undo: "STWOB.App.onBack()", sel2: '#btn-levels' },
  { name: 'STW Settings > Level Speeds', url: 'saytheword.html', wait: 2500, prep: "document.getElementById('btn-home-set').click()", sel: '#btn-set-speeds', undo: "STWOB.App.onBack()" },
  { name: 'Color Cards menu button', url: 'uno.html', wait: 2500, prep: "closeModal&&closeModal()", sel: '#menu-btn,#btn-menu,[onclick*=openMenu]', undo: "closeModal()" },
  { name: 'Color Cards Rules Guide scroll', url: 'uno.html', wait: 2500, prep: "openGuideModal()", sel: '#g-down', sel2: '#g-up' },
  { name: 'Hub top-left Players & Photos', url: 'index.html', wait: 2500, sel: '#p2p-profiles-btn', undo: "App.onBack()" },
  { name: 'Sets and Runs option', url: 'phase10.html', wait: 2000, sel: '#opt-humans', sel2: '#opt-mode' },
  { name: 'Chain option', url: 'sequence.html', wait: 2000, sel: '#opt-hints', sel2: '#opt-winseq' },
];
(async () => {
  const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const out = [];
  for (const t of T) {
    const p = await br.newPage(); await p.setViewport({ width: 960, height: 540 }); await p.evaluateOnNewDocument(PROBE);
    await p.goto(base + t.url); await sleep(t.wait); if (t.prep) { await p.evaluate(t.prep).catch(() => {}); await sleep(500); }
    const cdp = await p.target().createCDPSession(); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const focus = sel => p.evaluate(sel => { const el = [...document.querySelectorAll(sel)].find(x => x.offsetWidth); if (!el) return null;
      if (window.STWOB && STWOB.Focus) STWOB.Focus.set(el); else if (typeof setFocus === 'function') setFocus(el); else { document.querySelectorAll('.f-item.focused').forEach(x => x.classList.remove('focused')); el.classList.add('focused'); try { el.focus({ preventScroll: true }); } catch (e) {} } return el.id || el.textContent.trim().slice(0, 20); }, sel);
    const res = { name: t.name, key: [], native: [] }; res.target = await focus(t.sel); if (!res.target) { console.log('skip', t.name); out.push(res); await p.close(); continue; }
    for (const mode of ['key', 'native']) for (let i = 0; i < 4; i++) {
      await focus(t.sel); await sleep(300);
      if (mode === 'key') await p.keyboard.press('Enter'); else await p.evaluate(() => { const el = document.querySelector('.f-item.focused,.focus') || document.activeElement; window.__arm(el); (window.App || (window.STWOB && STWOB.App)).activateFocused(); });
      await sleep(650); const L = await p.evaluate(() => window.__curLat); res[mode].push(L);
      if (t.undo) { await p.evaluate(t.undo).catch(() => {}); await sleep(400); }
    }
    // double press guard
    await focus(t.sel); await sleep(300); let c0 = await p.evaluate(() => window.__clicks);
    await p.keyboard.press('Enter'); await sleep(150); await p.keyboard.press('Enter'); await sleep(500); res.samePressWithin150 = (await p.evaluate(() => window.__clicks)) - c0;
    if (t.undo) { await p.evaluate(t.undo).catch(() => {}); await sleep(400); }
    if (t.sel2) { await focus(t.sel); await sleep(250); c0 = await p.evaluate(() => window.__clicks); await p.keyboard.press('Enter'); await sleep(60); await focus(t.sel2); await sleep(60); await p.keyboard.press('Enter'); await sleep(500); res.twoButtonsWithin150 = (await p.evaluate(() => window.__clicks)) - c0; }
    const agg = (a, k) => { const v = a.map(x => x && x[k]).filter(x => x != null); return v.length ? { avg: +(v.reduce((s, x) => s + x, 0) / v.length).toFixed(1), max: +Math.max(...v).toFixed(1), n: v.length } : null; };
    for (const m of ['key', 'native']) res[m + 'Sum'] = { visual: agg(res[m], 'vis'), buttonVisual: agg(res[m], 'btnVis'), action: agg(res[m], 'act') };
    console.log(t.name, res.target, 'KEY', JSON.stringify(res.keySum), 'NATIVE', JSON.stringify(res.nativeSum), 'dbl', res.samePressWithin150, 'two', res.twoButtonsWithin150);
    out.push(res); await p.close();
  }
  fs.writeFileSync(__dirname + '/../results/press_lat-' + tag + '.json', JSON.stringify(out, null, 1)); await br.close();
})();
