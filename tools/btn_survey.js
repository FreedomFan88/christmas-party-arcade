const puppeteer = require('puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
  for (const pg of ['index.html', 'index.html?game=trouble', 'uno.html', 'phase10.html', 'sequence.html', 'saytheword.html']) {
    const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 });
    await p.goto('http://127.0.0.1:8766/' + pg); await sleep(2500);
    const r = await p.evaluate(() => { const out = {}; document.querySelectorAll('button, .btn, [role=button]').forEach(el => { const cs = getComputedStyle(el); const k = el.tagName + '.' + (typeof el.className === 'string' ? el.className.split(' ').filter(c => !/focused|active|on$/.test(c)).slice(0, 2).join('.') : '') + ' bgimg:' + (cs.backgroundImage !== 'none' ? 'Y' : 'n') + ' img:' + (el.querySelector('img,svg,canvas') ? 'Y' : 'n'); out[k] = out[k] || { n: 0, ex: [] }; out[k].n++; if (out[k].ex.length < 3) out[k].ex.push((el.textContent || '').trim().slice(0, 24) + '|' + cs.fontFamily.slice(0, 20) + '|' + cs.backgroundColor); }); return out; });
    console.log('==', pg); for (const k in r) console.log(' ', r[k].n, k, JSON.stringify(r[k].ex));
    await p.close();
  }
  await b.close();
})();
