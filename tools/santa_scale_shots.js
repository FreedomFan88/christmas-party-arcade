// door-scale screenshots of the photoreal Santa at a fixed wave frame (t=0) for a given build
const puppeteer = require('puppeteer-core'); const fs = require('fs');
const base = process.argv[2], out = process.argv[3], tag = process.argv[4]; fs.mkdirSync(out, { recursive: true });
(async () => {
  const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
  for (const [w, h, touch, dpr, name] of [[1920, 1080, false, 1, 'tv-1920x1080'], [1280, 720, false, 1, 'tv-1280x720'], [412, 915, true, 2.625, 'phone-412x915']]) {
    const p = await br.newPage(); await p.setViewport({ width: w, height: h, isMobile: touch, hasTouch: touch, deviceScaleFactor: dpr });
    await p.goto(base + 'index.html', { waitUntil: 'networkidle0' }); await p.evaluate(() => { window.__santaT = 0; }); await new Promise(r => setTimeout(r, 1800));
    await p.screenshot({ path: `${out}/${tag}-${name}.png` }); await p.close();
  }
  await br.close(); console.log('ok', tag);
})();
