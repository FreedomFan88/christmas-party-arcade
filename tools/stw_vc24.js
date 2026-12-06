// vc24: Great Job has only Next Level / Play Again / Levels; no overlaps; D-pad moves between them; any key quietly stops the countdown.
const puppeteer = require('puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms)); const fs = require('fs');
const base = process.argv[2] || 'http://127.0.0.1:8765/', tag = process.argv[3] || 'after', OUT = __dirname + '/../shots/p3/stw-vc24/'; fs.mkdirSync(OUT, { recursive: true });
(async () => { const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] }); let fails = 0; const R = [];
  const check = (n, c, i) => { if (!c) fails++; R.push({ n, pass: !!c, i }); console.log((c ? 'PASS ' : 'FAIL ') + n, JSON.stringify(i === undefined ? '' : i).slice(0, 400)); };
  for (const [W, H] of [[960, 540], [1920, 1080], [1280, 720]]) {
    const p = await br.newPage(); await p.setUserAgent('Mozilla/5.0 (Linux; Android 11; BRAVIA 4K) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36 wv');
    await p.setViewport({ width: W, height: H }); await p.goto(base + 'saytheword.html'); await sleep(2500);
    await p.evaluate(() => STWOB.Game.start(1)); const t0 = Date.now(); while (Date.now() - t0 < 15000 && !(await p.evaluate(() => !!document.querySelector('#scr-grid.active')))) await sleep(150);
    await sleep(300); await p.evaluate(() => { STWOB.Game.running = false; STWOB.Game.enterDone(); }); await sleep(900);
    const lay = await p.evaluate(() => { const vis = [...document.querySelectorAll('#scr-done .btn, #scr-done #done-status, #scr-done .done-sub')].filter(e => e.offsetWidth && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden');
      const rs = vis.map(e => { const r = e.getBoundingClientRect(); return { id: e.id || e.className, l: r.left, t: r.top, r: r.right, b: r.bottom, clipped: e.scrollWidth > e.clientWidth + 2, txt: e.textContent.trim().slice(0, 30) }; });
      const ov = []; for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) { const a = rs[i], b = rs[j]; const x = Math.min(a.r, b.r) - Math.max(a.l, b.l), y = Math.min(a.b, b.b) - Math.max(a.t, b.t); if (x > 1 && y > 1) ov.push([a.id, b.id, Math.round(x), Math.round(y)]); }
      const off = rs.filter(r => r.l < 0 || r.t < 0 || r.r > innerWidth || r.b > innerHeight).map(r => r.id);
      return { btns: rs.filter(r => /btn/.test(r.id)).map(r => r.id + ':' + r.txt), ov, off, clipped: rs.filter(r => r.clipped).map(r => r.id), status: (document.getElementById('done-status') || {}).className }; });
    check(W + ' only Next/Again/Levels', lay.btns.length === 3 && lay.btns.every(b => /btn-next|btn-again|btn-done-levels/.test(b)), lay.btns);
    check(W + ' no overlap / off-screen / clipped', !lay.ov.length && !lay.off.length && !lay.clipped.length, lay);
    check(W + ' countdown banner', /counting/.test(lay.status), lay.status);
    await p.screenshot({ path: OUT + tag + '-done-' + W + 'x' + H + '.png' });
    const f = () => p.evaluate(() => (document.querySelector('#scr-done .btn.focus') || document.activeElement || {}).id);
    const seq = [await f()]; for (const k of ['ArrowRight', 'ArrowRight', 'ArrowLeft', 'ArrowLeft']) { await p.keyboard.press(k); await sleep(160); seq.push(await f()); }
    const st = await p.evaluate(() => ({ active: !!STWOB.AutoAdv.active, cls: document.getElementById('done-status').className, onDone: document.getElementById('scr-done').classList.contains('active') }));
    check(W + ' D-pad between buttons', seq.join() === 'btn-next,btn-again,btn-done-levels,btn-again,btn-next', seq);
    check(W + ' a key quietly stops the countdown (stays on Great Job)', !st.active && /quiet/.test(st.cls) && st.onDone, st);
    await p.screenshot({ path: OUT + tag + '-done-stopped-' + W + 'x' + H + '.png' });
    await p.close(); }
  fs.writeFileSync(__dirname + '/../results/stw_vc24-' + tag + '.json', JSON.stringify({ fails, R }, null, 1)); console.log('FAILS', fails); await br.close(); })();
