// vc27: STW home Left/Right cycle (remote harness, arrow keys) + the Choose Level wrap unchanged.
const puppeteer = require('puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms)); const base = process.argv[2] || 'http://127.0.0.1:8765/';
(async () => { const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] }); let fails = 0;
  const f = p => p.evaluate(() => { const e = document.querySelector('.focus') || document.activeElement; return e.id || (e.classList.contains('lvl') ? 'lvl' + ([...document.querySelectorAll('#scr-levels .lvl')].indexOf(e) + 1) : e.tagName); });
  for (const [W, H, touch] of [[960, 540], [1920, 1080], [412, 915, 1], [360, 800, 1]]) {
    const ctx = await br.createBrowserContext(); const p = await ctx.newPage(); await p.setViewport({ width: W, height: H, hasTouch: !!touch, isMobile: !!touch }); await p.goto(base + 'saytheword.html'); await sleep(2500);
    const seq = async (keys) => { const out = [await f(p)]; for (const k of keys) { await p.keyboard.press(k); await sleep(120); out.push(await f(p)); } return out.join('>'); };
    const R = await seq(['ArrowRight', 'ArrowRight', 'ArrowRight']), L = await seq(['ArrowLeft', 'ArrowLeft', 'ArrowLeft']);
    const okR = R === 'btn-play>btn-levels>btn-home-set>btn-play', okL = L === 'btn-play>btn-home-set>btn-levels>btn-play';
    await p.keyboard.press('ArrowRight'); await sleep(100); await p.keyboard.press('Enter'); await sleep(900); const lv0 = await f(p); await p.keyboard.press('ArrowLeft'); await sleep(150); const lvL = await f(p); await p.keyboard.press('ArrowRight'); await sleep(150); const lvR = await f(p);
    const okW = lv0 === 'lvl1' && lvL === 'lvl12' && lvR === 'lvl1'; if (!(okR && okL && okW)) fails++;
    console.log((okR && okL && okW ? 'PASS ' : 'FAIL ') + W + 'x' + H, 'Right:', R, '| Left:', L, '| levels:', lv0, '<-', lvL, '->', lvR); await ctx.close(); }
  console.log('FAILS', fails); await br.close(); })();
