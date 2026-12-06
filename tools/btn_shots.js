// Button before/after screenshots per mode. node btn_shots.js <base> <tag>
const puppeteer = require('puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms));
const base = process.argv[2], tag = process.argv[3], dir = __dirname + '/../shots/p3/' + (process.env.OUT || 'btn') + '/';
require('fs').mkdirSync(dir, { recursive: true });
const SHOTS = [
  ['hub', 'index.html', null],
  ['hub-lobby', 'index.html', async p => { await p.evaluate(() => document.getElementById('p2p-room-badge').click()); await sleep(400); await p.evaluate(() => { const b = document.querySelector('#p2p-host-prompt [data-k="join"]') || [...document.querySelectorAll('#p2p-host-prompt button')].find(x => /Join/.test(x.textContent)); b && b.click(); }); await sleep(400); }],
  ['hub-settings', 'index.html', async p => { await p.evaluate(() => { const b = [...document.querySelectorAll('#scr-title button')].find(x => /Settings/i.test(x.textContent)); b && b.click(); }); await sleep(500); }],
  ['trivia', 'index.html?game=trouble', async p => { await sleep(600); }],
  ['uno', 'uno.html', null],
  ['uno-game', 'uno.html', async p => { await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /^Start Game$/i.test(x.textContent.trim()) && x.offsetParent); b && b.click(); }); await sleep(2500); }],
  ['phase10', 'phase10.html', null],
  ['sequence', 'sequence.html', null],
  ['stw', 'saytheword.html', null],
  ['uno-menu', 'uno.html', async p => { await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /^Start Game$/i.test(x.textContent.trim()) && x.offsetParent); b && b.click(); }); await sleep(2200); await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /menu/i.test(x.textContent) && x.offsetParent); b && b.click(); }); await sleep(600); }],
  ['stw-settings', 'saytheword.html', async p => { await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /^Settings$/i.test(x.textContent.trim()) && x.offsetParent); b && b.click(); }); await sleep(600); }],
];
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
  const report = {};
  for (const [name, url, act] of SHOTS.filter(x => !process.env.ONLY || process.env.ONLY.split(',').includes(x[0]))) {
    const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 });
    const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 120)));
    await p.goto(base + url); await sleep(2600);
    if (act) await act(p);
    await sleep(300);
    report[name] = await p.evaluate(() => { let over = 0, n = 0, xb = 0; document.querySelectorAll('button').forEach(el => { if (!el.offsetParent) return; n++; if (el.classList.contains('xb') || el.classList.contains('xbt')) xb++; if (el.scrollWidth > el.clientWidth + 1) over++; }); return { visible: n, styled: xb, overflow: over }; });
    report[name].errs = errs;
    await p.screenshot({ path: dir + name + '-' + tag + '.jpg', type: 'jpeg', quality: 72 });
    await p.close();
  }
  console.log(JSON.stringify(report));
  await b.close();
})();
