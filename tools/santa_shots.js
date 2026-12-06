// screenshots of the hub Choose Your Game screen with the waving Santa + a wave frame strip
const puppeteer = require('puppeteer-core'); const fs = require('fs');
const base = process.argv[2] || 'http://127.0.0.1:8765/', out = process.argv[3] || __dirname + '/../shots/p3/santa';
fs.mkdirSync(out, { recursive: true });
(async () => {
  const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const errs = [];
  for (const [w, h, touch, tag] of [[1280, 720, false, 'tv-1280x720'], [1920, 1080, false, 'tv-1920x1080'], [412, 915, true, 'phone-412x915']]) {
    const p = await br.newPage(); p.on('pageerror', e => errs.push(tag + ': ' + e.message));
    await p.setViewport({ width: w, height: h, isMobile: touch, hasTouch: touch, deviceScaleFactor: 1 });
    await p.goto(base + 'index.html', { waitUntil: 'networkidle0' }); await new Promise(r => setTimeout(r, 2500));
    await p.screenshot({ path: `${out}/choose-${tag}.png` });
    if (tag !== 'tv-1920x1080') for (let f = 0; f < (+process.env.NF || 8); f++) {
      await p.evaluate(tt => { window.__santaT = tt; }, (+process.env.T0 || 0.1) + f * (+process.env.DT || 0.0735)); // 8 frames across one 0.59 s wave cycle
      await new Promise(r => setTimeout(r, 160));
      await p.screenshot({ path: `${out}/frame-${tag}-${f}.png` });
    }
    await p.close();
  }
  await br.close(); console.log(errs.length ? 'ERRORS\n' + errs.join('\n') : 'no page errors');
})();
