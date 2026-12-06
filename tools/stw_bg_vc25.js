// vc25: Say The Word default background = Evergreen Garland (xmas_evergreen); migration; user choice respected; screenshots.
const puppeteer = require('puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms)); const fs = require('fs');
const base = process.argv[2] || 'http://127.0.0.1:8765/', OUT = __dirname + '/../shots/p3/stw-vc25/'; fs.mkdirSync(OUT, { recursive: true });
(async () => { const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] }); let fails = 0;
  const check = (n, c, i) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + n, JSON.stringify(i === undefined ? '' : i)); };
  const mk = async pre => { const ctx = await br.createBrowserContext(); const p = await ctx.newPage(); await p.setViewport({ width: 1920, height: 1080 });
    if (pre) { await p.goto(base + 'xnet.js'); await p.evaluate(pre); } await p.goto(base + 'saytheword.html'); await sleep(2500); return p; };
  const th = p => p.evaluate(() => [document.documentElement.getAttribute('data-theme'), STWOB.Theme.choice(), (document.querySelector('[data-opt=bg]') || {}).textContent]);
  let p = await mk(); let t = await th(p); check('fresh install -> Evergreen Garland', t[0] === 'xmas_evergreen' && t[1] === 'xmas_evergreen', t);
  await p.screenshot({ path: OUT + 'stw-home-evergreen-1920x1080.png' });
  await p.evaluate(() => STWOB.Game.start(1)); const t0 = Date.now(); while (Date.now() - t0 < 15000 && !(await p.evaluate(() => !!document.querySelector('#scr-grid.active')))) await sleep(150); await sleep(1500);
  check('play grid uses Evergreen Garland', (await p.evaluate(() => document.documentElement.getAttribute('data-theme'))) === 'xmas_evergreen');
  await p.screenshot({ path: OUT + 'stw-play-grid-evergreen-1920x1080.png' });
  p = await mk(() => localStorage.setItem('stwob.original.bg', '"xmas_ornaments"')); t = await th(p); check('saved old default (Golden Ornaments) migrated once', t[1] === 'xmas_evergreen', t);
  await p.evaluate(() => STWOB.Theme.set('xmas_ornaments')); await p.reload(); await sleep(2500); t = await th(p); check('picking Golden Ornaments afterwards is kept', t[1] === 'xmas_ornaments' && t[0] === 'xmas_ornaments', t);
  p = await mk(() => localStorage.setItem('stwob.original.bg', '"xmas_snowman"')); t = await th(p); check('other saved pick (Snowman Meadow) kept', t[1] === 'xmas_snowman', t);
  const h = await (await br.createBrowserContext()).newPage(); await h.setViewport({ width: 1920, height: 1080 }); await h.goto(base + 'index.html'); await sleep(2500); await h.screenshot({ path: OUT + 'hub-unchanged-1920x1080.png' });
  console.log('FAILS', fails); await br.close(); })();
