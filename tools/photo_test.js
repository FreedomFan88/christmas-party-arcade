// vc27: Players & Photos -> Upload Photo with a 12 MP phone photo (hub + Color Cards), touch, portrait. The picker itself is native on the device.
const puppeteer = require('puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms)); const base = process.argv[2] || 'http://127.0.0.1:8765/';
const UA = 'Mozilla/5.0 (Linux; Android 14; SM-X210 Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.0.0 Safari/537.36';
(async () => { const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] }); let fails = 0;
  for (const [url, open] of [['index.html', 'XmasProfiles.openModal(function(){})'], ['uno.html', 'openUnoProfiles()']]) {
    const p = await br.newPage(); await p.setUserAgent(UA); await p.setViewport({ width: 412, height: 915, isMobile: true, hasTouch: true }); await p.goto(base + url); await sleep(2500);
    await p.evaluate(open); await sleep(500);
    const sub = await p.evaluate(() => document.querySelector('#p2p-profiles-modal').textContent.match(/Name each player[^.]*\./)?.[0]);
    const btn = await p.evaluateHandle(() => [...document.querySelectorAll('#p2p-profiles-modal button')].find(b => /Upload Photo/.test(b.textContent)));
    const r = await btn.evaluate(b => { const q = b.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; });
    const [fc] = await Promise.all([p.waitForFileChooser({ timeout: 4000 }), p.touchscreen.tap(r[0], r[1])]);
    await fc.accept(['/workspace/uno-stdrules/work/big_photo.jpg']); await sleep(1500);
    const img = await p.evaluate(() => { const i = document.querySelector('#p2p-profiles-modal img'); return i ? i.src.slice(0, 23) + '… ' + i.src.length + ' chars' : 'none'; });
    await p.evaluate(() => [...document.querySelectorAll('#p2p-profiles-modal button')].find(b => /Save/.test(b.textContent)).click()); await sleep(400);
    const saved = await p.evaluate(() => { const v = localStorage.getItem('xmas_p2p_profiles_local') || localStorage.getItem('xmas_p2p_profiles') || Object.keys(localStorage).filter(k => /prof/i.test(k)).map(k => localStorage.getItem(k)).join(''); return /data:image\/jpeg/.test(v) ? 'photo saved (' + v.length + ' chars)' : 'NOT saved'; });
    const ok = /^data:image\/jpeg/.test(img) && /saved/.test(saved) && !/NOT/.test(saved); if (!ok) fails++;
    console.log((ok ? 'PASS ' : 'FAIL ') + url, '| note:', sub, '| preview:', img, '|', saved); await p.close(); }
  console.log('FAILS', fails); await br.close(); })();
