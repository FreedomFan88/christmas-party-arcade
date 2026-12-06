// Say The Word vc23: auto-advance default + migration, Great Job status states, Choose Level wrap (D-pad only).
const puppeteer = require('puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms)); const fs = require('fs');
const SH = __dirname + '/../shots/p3/stw-vc23/'; fs.mkdirSync(SH, { recursive: true });
(async () => {
  const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const R = {}; let fails = 0; const check = (n, c, i) => { R[n] = { pass: !!c, info: i }; if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + n, JSON.stringify(i === undefined ? '' : i).slice(0, 300)); };
  const mk = async (pre, W = 1280, H = 720) => { const ctx = await br.createBrowserContext(); const p = await ctx.newPage(); await p.setViewport({ width: W, height: H, deviceScaleFactor: W < 1000 ? 2 : 1 }); p._e = []; p.on('pageerror', e => p._e.push(String(e).slice(0, 160)));
    if (pre) { await p.goto('http://127.0.0.1:8765/xnet.js'); await p.evaluate(pre); } await p.goto('http://127.0.0.1:8765/saytheword.html'); await sleep(2500); return p; };
  const foc = p => p.evaluate(() => { const f = document.querySelector('.focus') || document.activeElement; return f ? (f.id || f.className + ':' + f.textContent.trim().slice(0, 12)) : null; });
  const toDone = async (p, n) => { await p.evaluate(n => STWOB.Game.start(n), n); const t = Date.now(); while (Date.now() - t < 15000) { if (await p.evaluate(() => { const a = document.querySelector('.screen.active'); return a && a.id === 'scr-grid'; })) break; await sleep(100); } await sleep(300); await p.evaluate(() => { STWOB.Game.running = false; STWOB.Game.enterDone(); }); await sleep(500); };
  const status = p => p.evaluate(() => { const e = document.getElementById('done-status'); return e ? { cls: e.className, text: e.querySelector('.ds-text').textContent, visible: e.offsetWidth > 0 && !!e.closest('.screen.active'), p: getComputedStyle(e).getPropertyValue('--p') } : null; });
  // defaults / migration
  let p = await mk(); check('fresh: auto-advance on', await p.evaluate(() => STWOB.AutoAdv.get()) === 1);
  const q = await mk(() => { localStorage.setItem('stwob.original.autoAdv', '0'); });
  check('existing TV with Off migrated to On', await q.evaluate(() => STWOB.AutoAdv.get()) === 1);
  await q.evaluate(() => STWOB.AutoAdv.set(0)); await q.reload(); await sleep(2000);
  check('user choice Off respected after migration', await q.evaluate(() => STWOB.AutoAdv.get()) === 0);
  // Great Job: counting
  for (const [W, H] of [[1280, 720], [960, 540]]) {
    p = await mk(null, W, H);
    await toDone(p, 1); await sleep(700);
    let s = await status(p); check(W + ' counting text', /Next level starts in [1-5]/.test(s.text) && s.visible && /counting/.test(s.cls), s);
    const rowFit = await p.evaluate(() => [...document.querySelectorAll('#scr-done .row .btn')].filter(b => b.offsetWidth).map(b => { const r = b.getBoundingClientRect(); return [b.id, Math.round(r.top), Math.round(r.bottom), r.bottom <= innerHeight && r.top >= 0]; }));
    check(W + ' Great Job buttons on screen', rowFit.every(x => x[3]), rowFit);
    await p.screenshot({ path: SH + 'done-counting-' + W + 'x' + H + '.png' });
    if (W === 1280) {
      // arrows pause the countdown and move focus; OK on "Turn off auto-advance"
      await p.keyboard.press('ArrowDown'); await sleep(200); s = await status(p);
      check('arrow pauses countdown', /paused/.test(s.cls) && /paused/.test(s.text), s);
      for (let i = 0; i < 6; i++) { if ((await foc(p)) === 'btn-aa-toggle') break; await p.keyboard.press('ArrowDown'); await sleep(120); if ((await foc(p)) === 'btn-aa-toggle') break; await p.keyboard.press('ArrowRight'); await sleep(120); }
      check('D-pad reaches Turn off auto-advance', (await foc(p)) === 'btn-aa-toggle', await foc(p));
      await p.evaluate(() => STWOB.App.activateFocused()); await sleep(300); s = await status(p);
      check('off state text', /Auto-advance is off/.test(s.text) && await p.evaluate(() => STWOB.AutoAdv.get()) === 0, s);
      await p.screenshot({ path: SH + 'done-off-1280x720.png' });
      await p.evaluate(() => STWOB.AutoAdv.set(1));
      // countdown again: OK on Next Level now starts level 2 at once
      await toDone(p, 1);
      await p.evaluate(() => STWOB.Focus.set(document.getElementById('btn-next'))); await p.evaluate(() => STWOB.App.activateFocused()); await sleep(900);
      check('OK on Next Level now during countdown starts level 2', await p.evaluate(() => STWOB.Game.plan && STWOB.Game.plan.n) === 2 && await p.evaluate(() => !document.getElementById('scr-done').classList.contains('active')), await p.evaluate(() => STWOB.Game.plan && STWOB.Game.plan.n));
      // Back during countdown stays on Great job
      await toDone(p, 2); const b = await p.evaluate(() => STWOB.App.onBack()); s = await status(p);
      check('Back during countdown stays on Great Job', b === true && /paused/.test(s.cls) && await p.evaluate(() => document.getElementById('scr-done').classList.contains('active')), { b, s });
      // let a countdown run out -> next level
      await toDone(p, 3); await sleep(5600);
      check('countdown runs out -> next level', await p.evaluate(() => STWOB.Game.plan.n) === 4, await p.evaluate(() => STWOB.Game.plan.n));
      // final level
      const last = await p.evaluate(() => STWOB.LevelPlan.count());
      await toDone(p, last); await sleep(300); s = await status(p);
      check('final level says no next level', /last level/.test(s.text) && await p.evaluate(() => document.getElementById('btn-next').style.display) === 'none', s);
      await p.screenshot({ path: SH + 'done-last-1280x720.png' });
      // Choose Level wrap
      await p.evaluate(() => { STWOB.Game.stop(); STWOB.App.openLevels(); }); await sleep(600);
      const lv = await p.evaluate(() => { const l = [...document.querySelectorAll('#scr-levels .lvl, .lvl')].filter(x => x.offsetParent); return l.map(x => x.textContent.trim().slice(0, 3)); });
      await p.evaluate(() => { const l = [...document.querySelectorAll('.lvl')].filter(x => x.offsetParent); STWOB.Focus.set(l[l.length - 1]); });
      const f0 = await foc(p); await p.keyboard.press('ArrowRight'); await sleep(200); const f1 = await foc(p);
      const firstIs = await p.evaluate(() => { const l = [...document.querySelectorAll('.lvl')].filter(x => x.offsetParent); return document.querySelector('.focus') === l[0]; });
      check('Right on last level -> first', firstIs, { f0, f1, n: lv.length });
      await p.keyboard.press('ArrowLeft'); await sleep(200);
      const lastIs = await p.evaluate(() => { const l = [...document.querySelectorAll('.lvl')].filter(x => x.offsetParent); return document.querySelector('.focus') === l[l.length - 1]; });
      check('Left on first level -> last', lastIs, await foc(p));
      // row end continues to next level in order
      const rowEnd = await p.evaluate(() => { const l = [...document.querySelectorAll('.lvl')].filter(x => x.offsetParent); const t0 = l[0].getBoundingClientRect().top; let i = 0; while (i + 1 < l.length && Math.abs(l[i + 1].getBoundingClientRect().top - t0) < 5) i++; STWOB.Focus.set(l[i]); return i; });
      await p.keyboard.press('ArrowRight'); await sleep(200);
      check('Right at row end -> next level in order', await p.evaluate(i => { const l = [...document.querySelectorAll('.lvl')].filter(x => x.offsetParent); return document.querySelector('.focus') === l[i + 1]; }, rowEnd), rowEnd);
      await p.evaluate(() => { const l = [...document.querySelectorAll('.lvl')].filter(x => x.offsetParent); STWOB.Focus.set(l[l.length - 1]); }); await p.screenshot({ path: SH + 'levels-last-focused.png' });
    }
    R['errs' + W] = p._e;
  }
  R.fails = fails; fs.writeFileSync(__dirname + '/../results/stw_vc23.json', JSON.stringify(R, null, 1)); console.log('FAILS', fails); await br.close();
})();
