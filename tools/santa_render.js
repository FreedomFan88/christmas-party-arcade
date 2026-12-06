// renders art/santa/*.svg -> site/santa_body.png + santa_arm.png (2x, transparent) with Chrome (local, free)
const puppeteer = require('puppeteer-core'); const fs = require('fs'); const D = __dirname + '/../art/santa/';
(async () => { const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] }); const p = await br.newPage();
  await p.setViewport({ width: 400, height: 560, deviceScaleFactor: 2 });
  for (const [n, out] of [['santa', 'santa_body.png'], ['arm', 'santa_arm.png']]) {
    await p.setContent('<html><body style="margin:0;background:transparent">' + fs.readFileSync(D + n + '.svg', 'utf8') + '</body></html>');
    await p.screenshot({ path: __dirname + '/../site/' + out, omitBackground: true, clip: { x: 0, y: 0, width: 400, height: 560 } }); }
  await br.close(); })();
