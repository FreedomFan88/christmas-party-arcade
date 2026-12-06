const puppeteer = require('puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
  const p = await b.newPage(); const errs=[]; p.on('pageerror', e => errs.push(String(e))); await p.setViewport({ width: 1280, height: 720 });
  await p.goto(process.argv[2] || 'http://127.0.0.1:8765/uno.html'); await sleep(2500);
  await p.evaluate(() => { document.querySelectorAll('#hand,.pod,#discard-area,#draw-btn').forEach(e => e.style.visibility = 'hidden'); });
  for (let i = 0; i < 6; i++) { await p.screenshot({ path: `../shots/p3/peng-${i}.png`, clip: { x: 300, y: 380, width: 700, height: 250 } }); await sleep(180); }
  console.log('errors', errs);
  await b.close();
})();
