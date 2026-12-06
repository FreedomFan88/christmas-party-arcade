// vc29 hub Button Sounds toggle test: D-pad reachability, mute scope (title only), persistence, screenshots
const puppeteer = require('puppeteer-core');
const base = process.argv[2] || 'http://127.0.0.1:8765/', out = __dirname + '/../shots/p3/clicks';
require('fs').mkdirSync(out, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
  for (const [w, h, touch, tag] of [[1280, 720, false, 'tv-1280x720'], [412, 915, true, 'phone-412x915']]) {
    const p = await br.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.evaluateOnNewDocument(() => { window.__osc = 0; const AC = window.AudioContext; const o = AC.prototype.createOscillator; AC.prototype.createOscillator = function () { window.__osc++; return o.call(this); }; });
    await p.setViewport({ width: w, height: h, isMobile: touch, hasTouch: touch });
    await p.goto(base + 'index.html', { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.removeItem('xmas_hub_clicks_muted')); await p.reload({ waitUntil: 'networkidle0' }); await sleep(1500);
    const lbl = () => p.evaluate(() => document.getElementById('hub-clicks-btn').textContent);
    ok(/On/.test(await lbl()), tag + ' default label On: ' + await lbl());
    // reach it with the D-pad (also used in portrait to prove keyboard path)
    let reached = false;
    for (let i = 0; i < 12 && !reached; i++) { await p.keyboard.press('ArrowUp'); await sleep(340); reached = await p.evaluate(() => document.querySelector('.f-item.focused') && document.querySelector('.f-item.focused').id === 'hub-clicks-btn'); if (!reached) { await p.keyboard.press('ArrowLeft'); await sleep(340); reached = await p.evaluate(() => (document.querySelector('.f-item.focused') || {}).id === 'hub-clicks-btn'); } }
    ok(reached, tag + ' D-pad reaches the toggle');
    await p.screenshot({ path: `${out}/toggle-on-focused-${tag}.png` });
    if (touch) await p.tap('#hub-clicks-btn'); else await p.keyboard.press('Enter');
    await sleep(400);
    ok(/Off/.test(await lbl()), tag + ' toggled to Off via ' + (touch ? 'tap' : 'OK'));
    ok(await p.evaluate(() => localStorage.getItem('xmas_hub_clicks_muted')) === '1', tag + ' stored key=1');
    await p.screenshot({ path: `${out}/toggle-off-${tag}.png` });
    let o0 = await p.evaluate(() => window.__osc);
    for (const k of ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowUp']) { await p.keyboard.press(k); await sleep(340); }
    ok(await p.evaluate(() => window.__osc) === o0, tag + ' title nav silent when muted');
    // other screen (Trivia setup inside index.html) still clicks
    await p.evaluate(() => document.getElementById('btn-title-play').click()); await sleep(700);
    o0 = await p.evaluate(() => window.__osc);
    for (const k of ['ArrowDown', 'ArrowDown', 'ArrowUp']) { await p.keyboard.press(k); await sleep(340); }
    ok(await p.evaluate(() => window.__osc) > o0, tag + ' other screen (Trivia setup) still clicks: +' + (await p.evaluate(() => window.__osc) - o0));
    // persistence
    await p.goto(base + 'index.html', { waitUntil: 'networkidle0' }); await sleep(1200);
    ok(/Off/.test(await lbl()), tag + ' persisted Off after relaunch');
    await p.screenshot({ path: `${out}/choose-with-toggle-${tag}.png` });
    // Color Cards page clicks untouched by the key (uses its own audio)
    ok(errs.length === 0, tag + ' no page errors ' + errs.join('|'));
    // turn back on
    await p.evaluate(() => document.getElementById('hub-clicks-btn').click()); await sleep(300);
    o0 = await p.evaluate(() => window.__osc); await p.keyboard.press('ArrowDown'); await sleep(340);
    ok(/On/.test(await lbl()) && await p.evaluate(() => window.__osc) > o0, tag + ' back On: title nav clicks again');
    await p.close();
  }
  await br.close(); console.log('FAILS', fails);
})();
