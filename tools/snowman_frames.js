// frames of the hub "Choose Your Game" penguin snowman scene at fixed scene times (rAF time is faked)
const puppeteer = require('puppeteer-core'); const fs = require('fs');
const base = process.argv[2] || 'http://127.0.0.1:8765/', out = process.argv[3] || __dirname + '/../shots/p3/snowman/after', times = (process.argv[4] || '0.3,1.0,1.8,2.5,3.4,4.4').split(',').map(Number);
fs.mkdirSync(out, { recursive: true });
(async () => {
  const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
  for (const [w, h, touch, tag] of [[1280, 720, false, 'tv'], [412, 915, true, 'phone']]) {
    const p = await br.newPage();
    await p.evaluateOnNewDocument(() => { const raf = window.requestAnimationFrame.bind(window); window.__fakeNow = null; let k = 0;
      window.requestAnimationFrame = cb => raf(ts => cb(window.__fakeNow == null ? ts : window.__fakeNow + (k++ % 2) * 45)); });
    await p.setViewport({ width: w, height: h, isMobile: touch, hasTouch: touch });
    await p.goto(base + 'index.html', { waitUntil: 'networkidle0' }); await new Promise(r => setTimeout(r, 1500));
    for (const tt of times) { await p.evaluate(v => { window.__fakeNow = (20 * 500 + v) * 1000; }, tt); await new Promise(r => setTimeout(r, 300)); await p.screenshot({ path: `${out}/${tag}-t${tt}.png` }); }
    await p.close();
  }
  await br.close(); console.log('ok');
})();
