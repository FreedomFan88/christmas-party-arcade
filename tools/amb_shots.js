const puppeteer = require('puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
  const R = {};
  for (const [n, u] of [['uno', 'uno.html'], ['phase10', 'phase10.html'], ['sequence', 'sequence.html'], ['trivia', 'index.html?game=trouble'], ['hub', 'index.html']]) {
    const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 }); const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 140)));
    await p.goto('http://127.0.0.1:8765/' + u); await sleep(2500);
    R[n] = await p.evaluate(() => { const l = document.querySelector('.xamb'); return { layer: l ? l.className : null, items: l ? l.children.length : 0, visible: l ? getComputedStyle(l).display : null, noAmb: document.documentElement.classList.contains('no-ambient') }; });
    R[n].errs = errs;
    await p.screenshot({ path: __dirname + '/../shots/p3/amb-' + n + '.jpg', type: 'jpeg', quality: 70 });
    if (n === 'uno') { await p.evaluate(() => XAmbient.toggle()); await sleep(200); R.unoOff = await p.evaluate(() => [document.documentElement.classList.contains('no-ambient'), getComputedStyle(document.querySelector('.xamb')).display]); await p.evaluate(() => XAmbient.toggle()); }
    await p.close();
  }
  console.log(JSON.stringify(R)); await b.close();
})();
