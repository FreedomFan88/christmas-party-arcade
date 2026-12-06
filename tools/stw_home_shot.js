const puppeteer = require('puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms));
const [, , tag, lvl] = process.argv; const OUT = __dirname + '/../shots/p3/stw-home/'; require('fs').mkdirSync(OUT, { recursive: true });
(async () => { const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
  for (const [W, H] of [[960, 540], [1280, 720]]) for (const L of (lvl || '0,12').split(',')) {
    const ctx = await br.createBrowserContext(); const p = await ctx.newPage(); await p.setViewport({ width: W, height: H });
    await p.goto('http://127.0.0.1:8765/xnet.js'); await p.evaluate(L => { if (+L) localStorage.setItem('stwob.lastLevel', L); }, L);
    await p.goto('http://127.0.0.1:8765/saytheword.html'); await sleep(2500);
    const m = await p.evaluate(() => { const b = document.getElementById('btn-play'), r = b.getBoundingClientRect(); const sp = [...b.children].map(c => { const q = c.getBoundingClientRect(); return { t: c.textContent, l: q.left - r.left, rr: r.right - q.right, top: q.top - r.top, bot: r.bottom - q.bottom, fs: getComputedStyle(c).fontSize }; }); return { w: r.width, h: r.height, sp, focus: b.classList.contains('focus') || document.activeElement === b }; });
    console.log(tag, W, L, JSON.stringify(m));
    await p.screenshot({ path: OUT + tag + '-L' + L + '-' + W + 'x' + H + '.png' }); await ctx.close(); }
  await br.close(); })();
