// vc27: flip the phone mid-game (landscape <-> portrait, same page, no reload) and check nothing resets.
const puppeteer = require('puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms)); const base = process.argv[2] || 'http://127.0.0.1:8765/';
const UA = 'Mozilla/5.0 (Linux; Android 14; SM-S911B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.0.0 Mobile Safari/537.36';
(async () => { const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] }); let fails = 0;
  const vp = (p, w, h) => p.setViewport({ width: w, height: h, isMobile: true, hasTouch: true });
  // ---- Say The Word: rotate twice during a level
  { const p = await br.newPage(); await p.setUserAgent(UA); await vp(p, 915, 412); await p.goto(base + 'saytheword.html'); await sleep(2500);
    await p.evaluate(() => { window.__noReload = 1; STWOB.Game.start(2); }); const t = Date.now(); while (Date.now() - t < 15000 && !(await p.evaluate(() => !!document.querySelector('#scr-grid.active')))) await sleep(150); await sleep(1500);
    const st = () => p.evaluate(() => { const G = STWOB.Game, A = STWOB.AudioEngine; return { nr: window.__noReload, run: G.running, lvl: G.level, scr: document.querySelector('.screen.active').id, at: +A.ctx.currentTime.toFixed(2), state: A.ctx.state, beat: +(A.beatNow ? A.beatNow() : (G.beatAt ? G.beatAt() : 0)).toFixed?.(2), cls: document.documentElement.classList.contains('portrait-mode'), lit: document.querySelectorAll('.tile.lit').length, tiles: document.querySelectorAll('.tile').length }; });
    const log = []; const lits = new Set();
    const watch = async ms => { const e = Date.now() + ms; while (Date.now() < e) { const l = await p.evaluate(() => [...document.querySelectorAll('.tile')].findIndex(x => x.classList.contains('lit'))); lits.add(l); await sleep(90); } };
    const s0 = await st(); log.push(['landscape', s0]); await watch(1500);
    await vp(p, 412, 915); await sleep(300); const s1 = await st(); log.push(['->portrait', s1]); await watch(2000);
    await vp(p, 915, 412); await sleep(300); const s2 = await st(); log.push(['->landscape', s2]); await watch(1500); const s3 = await st(); log.push(['later', s3]);
    const ok = [s1, s2, s3].every(s => s.nr === 1 && s.run && s.lvl === s0.lvl && s.state === 'running') && s1.at > s0.at && s2.at > s1.at && s3.at > s2.at && s1.cls && !s2.cls && (s1.scr === 'scr-grid' || s1.scr === 'scr-title') && lits.size >= 3;
    if (!ok) fails++; console.log((ok ? 'PASS' : 'FAIL') + ' STW rotate mid-level; tiles lit in sequence:', [...lits].join(','), '\n  ' + log.map(x => x[0] + ' ' + JSON.stringify(x[1])).join('\n  ')); await p.close(); }
  // ---- Color Cards: rotate with a hand in play
  { const p = await br.newPage(); await p.setUserAgent(UA); await vp(p, 915, 412); await p.goto(base + 'uno.html'); await sleep(2500);
    await p.evaluate(() => { window.__noReload = 1; startNewGame(); }); await sleep(1600); await p.evaluate(() => document.getElementById('modal').classList.remove('show')); await sleep(400);
    const st = () => p.evaluate(() => { const h = [...document.querySelectorAll('#hand .hand-card')]; const rs = h.map(e => e.getBoundingClientRect()); return { nr: window.__noReload, hand: hands[0].map(c => c.color + c.value).join(' '), dom: h.length, turn, top: discard[discard.length - 1].color + discard[discard.length - 1].value,
      onScreen: rs.every(r => r.left >= -2 && r.right <= innerWidth + 2 && r.bottom <= innerHeight + 2), vw: innerWidth, ext: [Math.round(Math.min(...rs.map(r => r.left))), Math.round(Math.max(...rs.map(r => r.right))), Math.round(Math.max(...rs.map(r => r.bottom)))] }; });
    const a = await st(); await vp(p, 412, 915); await sleep(700); const b = await st(); await vp(p, 360, 800); await sleep(700); const c = await st(); await vp(p, 915, 412); await sleep(700); const d = await st();
    const ok = [b, c, d].every(x => x.nr === 1 && x.hand === a.hand && x.dom === a.dom && x.onScreen);   // bots keep playing (top card may change): the game goes on, no reset if (!ok) fails++;
    console.log((ok ? 'PASS' : 'FAIL') + ' Color Cards rotate with hand:', JSON.stringify({ a, b, c, d })); await p.close(); }
  console.log('FAILS', fails); await br.close(); })();
