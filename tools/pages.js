const puppeteer = require('puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms));
const base = process.argv[2] || 'http://127.0.0.1:8765/', tag = process.argv[3] || 'a';
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  for (const pg of ['index.html', 'index.html?game=trouble', 'uno.html', 'phase10.html', 'sequence.html', 'saytheword.html']) {
    const p = await b.newPage(); const log = { err: [], warn: 0, log: 0, logs: [] , failed: []};
    p.on('pageerror', e => log.err.push(String(e).slice(0, 160)));
    p.on('console', m => { const t = m.type(); if (t === 'error') log.err.push('console: ' + m.text().slice(0, 160)); else if (t === 'warning') log.warn++; else { log.log++; if (log.logs.length < 6) log.logs.push(m.text().slice(0, 100)); } });
    p.on('requestfailed', r => log.failed.push(r.url().slice(0, 90)));
    p.on('response', r => { if (r.status() >= 400) log.failed.push(r.status() + ' ' + r.url().slice(0, 90)); });
    await p.setViewport({ width: 1280, height: 720 });
    await p.goto(base + pg); await sleep(3500);
    await p.screenshot({ path: '../shots/p3/' + tag + '-' + pg.replace(/[^a-z0-9]/gi, '_') + '.png' });
    console.log('==', pg, JSON.stringify(log));
    await p.close();
  }
  await b.close();
})();
