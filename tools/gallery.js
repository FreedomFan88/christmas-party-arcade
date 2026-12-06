const puppeteer = require('puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
  const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 });
  await p.goto('http://127.0.0.1:8765/uno.html'); await sleep(2000);
  await p.evaluate(() => {
    const o = document.createElement('div'); o.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#1b3a5c;display:flex;flex-wrap:wrap;gap:10px;padding:14px;align-content:flex-start';
    const add = (card, w) => { const cv = drawSteamFace(card); const im = new Image(); im.src = cv.toDataURL(); im.style.width = w + 'px'; o.appendChild(im); };
    const big = [['red','rev'],['green','rev'],['blue','rev'],['yellow','rev'],['red','skip'],['blue','+2'],['wild','wild'],['wild','+4']];
    big.forEach(([c,v]) => add(makeCard(c,v), window.__BIG||140));
    const sm = [['red','7'],['green','3'],['blue','5'],['yellow','8'],['red','rev'],['green','skip'],['yellow','+2'],['blue','rev'],['wild','wild'],['green','rev']];
    sm.forEach(([c,v]) => add(makeCard(c,v), 92));
    // stripe variant for comparison
    const mk = (opt, col) => { const cv = document.createElement('canvas'); cv.width = 240; cv.height = 346; const c = cv.getContext('2d'); _rr(0,0,240,346,22,c); c.fillStyle='#fff'; c.fill(); _rr(12,12,216,322,15,c); c.fillStyle=col; c.fill();
      c.save(); c.translate(120,173); c.rotate(0.52); c.beginPath(); c.ellipse(0,0,79,145,0,0,7); c.fillStyle='#fff'; c.fill(); c.beginPath(); c.ellipse(0,0,70,136,0,0,7); c.fillStyle=col; c.fill(); c.fillStyle='rgba(0,0,0,0.22)'; c.fill(); c.restore();
      _revArrows(c,120,173,60,opt); const im = new Image(); im.src = cv.toDataURL(); im.style.width='92px'; im.title = JSON.stringify(opt); o.appendChild(im); };
    mk({ stripe: true }, '#e3222b'); mk({ stripe: true }, '#0b6bc8'); mk({ holly: true }, '#e3222b'); mk({ holly: true }, '#0b6bc8');
    document.body.appendChild(o);
  });
  await sleep(800); await p.screenshot({ path: '../shots/p3/cards-gallery.png' });
  await b.close();
})();
