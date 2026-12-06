// vc26: STW home #btn-play = big START + gold pill LEVEL N. Fit/readability at 960x540 and 1920x1080, first-paint markup == renderer markup.
const puppeteer = require('puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms)); const fs = require('fs');
const base = process.argv[2] || 'http://127.0.0.1:8765/', OUT = __dirname + '/../shots/p3/stw-vc26/'; fs.mkdirSync(OUT, { recursive: true });
(async () => { const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] }); let fails = 0;
  for (const [W, H] of [[960, 540], [1920, 1080]]) for (const L of [0, 3, 12]) {
    const ctx = await br.createBrowserContext(); const p = await ctx.newPage(); await p.setViewport({ width: W, height: H });
    await p.goto(base + 'xnet.js'); await p.evaluate(L => { if (L) localStorage.setItem('stwob.lastLevel', String(L)); }, L);
    let first = null; p.on('domcontentloaded', async () => {});
    await p.goto(base + 'saytheword.html', { waitUntil: 'domcontentloaded' }); first = await p.evaluate(() => document.getElementById('btn-play').textContent.replace(/\s+/g, ' ').trim()); await sleep(2500);
    const m = await p.evaluate(() => { const b = document.getElementById('btn-play'), r = b.getBoundingClientRect(), cs = getComputedStyle(b), sc = r.width / b.offsetWidth;
      const k = [...b.children].map(c => { const q = c.getBoundingClientRect(); return { t: c.textContent, fs: getComputedStyle(c).fontSize, inL: Math.round(q.left - r.left), inR: Math.round(r.right - q.right), inT: Math.round(q.top - r.top), inB: Math.round(r.bottom - q.bottom), clip: c.scrollWidth > c.clientWidth + 1 }; });
      const pl = parseFloat(cs.paddingLeft) * sc * 0.6, pr = parseFloat(cs.paddingRight) * sc * 0.6;
      return { size: [Math.round(r.width), Math.round(r.height), b.offsetWidth, b.offsetHeight], text: b.textContent.replace(/\s+/g, ' ').trim(), k, ok: k.every(x => x.inL >= pl && x.inR >= pr && x.inT >= 0 && x.inB >= 0 && !x.clip), focus: b.classList.contains('focus') || document.activeElement === b }; });
    const exp = 'STARTLEVEL ' + (L || 1); const ok = m.ok && m.text === exp && first === exp && m.size[2] === 378 && m.size[3] === 172; if (!ok) fails++;
    console.log((ok ? 'PASS ' : 'FAIL ') + W + 'x' + H + ' L' + L, 'firstPaint="' + first + '"', JSON.stringify(m));
    const r = await p.evaluate(() => { const q = document.getElementById('btn-play').getBoundingClientRect(); return [q.left, q.top, q.width, q.height]; }); const pad = Math.round(r[2] * 0.06);
    await p.screenshot({ path: OUT + 'btn-L' + (L || 1) + '-' + W + 'x' + H + '.png', clip: { x: Math.max(0, r[0] - pad), y: Math.max(0, r[1] - pad), width: r[2] + 2 * pad, height: r[3] + 2 * pad } });
    if (L === 3) await p.screenshot({ path: OUT + 'home-L3-' + W + 'x' + H + '.png' });
    await ctx.close(); }
  console.log('FAILS', fails); await br.close(); })();
