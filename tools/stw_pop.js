// Say The Word vc23: capture a frame mid-pop on every screen and prove only the pressed button changed.
const puppeteer = require('puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms)); const fs = require('fs'); const { PNG } = require('pngjs');
const OUT = __dirname + '/../shots/p3/stw-pop/'; fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const p = await br.newPage(); await p.setViewport({ width: 1280, height: 720 }); const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 150)));
  await p.goto('http://127.0.0.1:8765/saytheword.html'); await sleep(2500);
  const R = []; let fails = 0;
  async function shot(name, sel, setup) {
    await p.evaluate(setup); await sleep(900);
    const rect = await p.evaluate(sel => { const el = typeof sel === 'string' ? document.querySelector(sel) : null; STWOB.Focus.set(el); return null; }, sel); await sleep(400);
    const freeze = () => p.evaluate(() => { document.getAnimations().forEach(a => { if (a.id !== 'stw-pop' && a.id !== 'xb-press') a.pause(); }); if (!window.__raf) { window.__raf = window.requestAnimationFrame; window.requestAnimationFrame = function () { return 0; }; } const c = document.getElementById('stw-home-fx'); if (c) c.style.visibility = 'hidden'; });
    await freeze(); await sleep(150);
    const A = PNG.sync.read(await p.screenshot());
    const info = await p.evaluate(sel => { const el = document.querySelector(sel); window.__stwPop(el); const a = document.getAnimations().find(x => x.id === 'stw-pop' || x.id === 'xb-press'); if (!a) return null; a.pause(); a.currentTime = 45; const r = el.getBoundingClientRect(); return { r: [r.left, r.top, r.right, r.bottom], popping: el.classList.contains('stw-popping'), scale: getComputedStyle(el).scale }; }, sel);
    await sleep(120); const buf = await p.screenshot(); fs.writeFileSync(OUT + 'midpop-' + name + '.png', buf); const B = PNG.sync.read(buf);
    // pixels that changed outside the button (+ its glow margin)
    let out = 0, inn = 0, ob = [1e9, 1e9, 0, 0]; const [l, t, r, b] = info ? info.r : [0, 0, 0, 0], M = 64;   // the button's own focus glow (26px blur + 6px ring, x1.07 focus scale) belongs to it
    for (let y = 0; y < A.height; y++) for (let x = 0; x < A.width; x++) { const i = (y * A.width + x) * 4; const d = Math.abs(A.data[i] - B.data[i]) + Math.abs(A.data[i + 1] - B.data[i + 1]) + Math.abs(A.data[i + 2] - B.data[i + 2]); if (d > 24) { if (x >= l - M && x <= r + M && y >= t - M && y <= b + M) inn++; else { out++; ob = [Math.min(ob[0], x), Math.min(ob[1], y), Math.max(ob[2], x), Math.max(ob[3], y)]; } } }
    await p.evaluate(() => { document.getAnimations().forEach(a => a.play()); if (window.__raf) { window.requestAnimationFrame = window.__raf; window.__raf = null; } const c = document.getElementById('stw-home-fx'); if (c) c.style.visibility = ''; });
    const ok = !!info && inn > 200 && out < 50; if (!ok) fails++;
    R.push({ name, sel, ok, changedInsideButton: inn, changedOutside: out, outsideBox: out ? ob : null, info }); console.log((ok ? 'PASS ' : 'FAIL ') + name, inn, out, out ? ob : '', JSON.stringify(info));
    // side-by-side crop: before | mid-pop (button area)
    if (info) { const pad = 60, x0 = Math.max(0, Math.floor(l - pad)), y0 = Math.max(0, Math.floor(t - pad)), w = Math.min(A.width - x0, Math.ceil(r - l + 2 * pad)), h = Math.min(A.height - y0, Math.ceil(b - t + 2 * pad));
      const C = new PNG({ width: w * 2 + 6, height: h }); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 4; k++) { C.data[(y * C.width + x) * 4 + k] = A.data[((y0 + y) * A.width + x0 + x) * 4 + k]; C.data[(y * C.width + x + w + 6) * 4 + k] = B.data[((y0 + y) * B.width + x0 + x) * 4 + k]; }
      fs.writeFileSync(OUT + 'cmp-' + name + '.png', PNG.sync.write(C)); }
  }
  await shot('home-play', '#btn-play', () => { STWOB.App.home(); });
  await shot('home-levels', '#btn-levels', () => {});
  await shot('choose-level', '#scr-levels .lvl:nth-child(5)', () => STWOB.App.openLevels());
  await shot('levels-back', '#scr-levels .btn', () => {});
  await shot('settings', '#settings .btn', () => { STWOB.App.home(); document.getElementById('btn-home-set').click(); });
  await p.evaluate(() => { try { STWOB.App.onBack(); } catch (e) {} }); await sleep(500);
  await p.evaluate(() => STWOB.Game.start(1)); const t0 = Date.now(); while (Date.now() - t0 < 15000 && !(await p.evaluate(() => document.querySelector('#scr-grid.active')))) await sleep(150); await sleep(800);
  await shot('grid-hud', '#btn-pause', () => {});
  await shot('pause-menu', '#pause .btn', () => STWOB.Game.pause());
  await shot('great-job', '#btn-again', () => { STWOB.Game.resume(); STWOB.Game.running = false; STWOB.Game.enterDone(); STWOB.AutoAdv.cancel(true); });
  fs.writeFileSync(__dirname + '/../results/stw_pop.json', JSON.stringify({ fails, R, errs }, null, 1)); console.log('FAILS', fails, errs); await br.close();
})();
