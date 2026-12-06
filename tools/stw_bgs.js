const puppeteer = require('puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms));
const T = ['xmas_gingerbread','xmas_sleigh','xmas_snowman','xmas_ornaments','xmas_wonderland','xmas_evergreen','xmas_candyland','xmas_hearth','xmas_aurora','xmas_workshop'];
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 160)));
  await p.setViewport({ width: 1280, height: 720 });
  await p.goto('http://127.0.0.1:8765/saytheword.html'); await sleep(2500);
  await p.evaluate(() => { try { STWOB.Game.start(1); } catch (e) { window.__e = String(e); } }); await sleep(2500);
  for (const t of T) {
    await p.evaluate(t => document.documentElement.setAttribute('data-theme', t), t); await sleep(700);
    await p.screenshot({ path: '../shots/p3/stw-' + t + '.jpg', type: 'jpeg', quality: 70 });
    const vis = await p.evaluate(() => getComputedStyle(document.querySelector('.fx-snow')).display);
    console.log(t, 'snow:', vis);
  }
  // perf check on a snowy theme at 4x
  const c = await p.target().createCDPSession(); await c.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await p.evaluate(t => document.documentElement.setAttribute('data-theme', 'xmas_snowman'));
  const r = await p.evaluate(() => new Promise(res => { let n = 0, worst = 0, last = performance.now(); const t0 = last; function f(t) { n++; worst = Math.max(worst, t - last); last = t; if (t - t0 < 5000) requestAnimationFrame(f); else res({ fps: n / 5, worstMs: Math.round(worst) }); } requestAnimationFrame(f); }));
  console.log('snowman@4x', JSON.stringify(r), 'err', await p.evaluate(() => window.__e), errs);
  await b.close();
})();
