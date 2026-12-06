const puppeteer = require('puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
  const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720, deviceScaleFactor: 3 });
  await p.goto('http://127.0.0.1:8765/uno.html'); await sleep(2500);
  for (let i = 0; i < 8; i++) {
    const r = await p.evaluate(() => { const e = document.querySelectorAll('.penguin-sprite')[1].getBoundingClientRect(); return { x: e.x - 10, y: e.y - 10, width: e.width + 20, height: e.height + 20 }; });
    await p.screenshot({ path: `../shots/p3/pz-${i}.png`, clip: r }); await sleep(110);
  }
  await b.close();
})();
