// Every mode's end / complete screen: visible buttons and text blocks must not overlap each other, be clipped, or sit off-screen.
const puppeteer = require('puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms)); const fs = require('fs');
const base = process.argv[2] || 'http://127.0.0.1:8765/', tag = process.argv[3] || 'after', OUT = __dirname + '/../shots/p3/end/'; fs.mkdirSync(OUT, { recursive: true });
const S = [
  ['uno-win', 'uno.html', async p => { await p.evaluate(() => startNewGame()); await sleep(1500); await p.evaluate(() => { document.getElementById('modal').classList.remove('show'); declareWinner(0); }); await sleep(2200); }, '#win-modal .win-card'],
  ['p10-win', 'phase10.html', async p => p.evaluate(() => { const $ = id => document.getElementById(id); $('win-title').textContent = '🎄 GINGER PUDDING WINS! 🎄'; $('win-msg').textContent = 'Ginger Pudding completed all phases with the lowest score (185 pts)!';
      $('win-tbl').innerHTML = ['Ginger Pudding', 'Reindeer Bot', 'Snowy Luna', 'Living Room'].map((n, i) => '<tr><td><b>' + n + '</b></td><td>' + (i ? 'Phase 9 (repeat)' : 'ALL DONE!') + '</td><td>+' + (i * 25) + '</td><td><b>' + (185 + i * 40) + '</b></td></tr>').join(''); $('modal-win').classList.add('open'); }), '#modal-win'],
  ['seq-win', 'sequence.html', async p => p.evaluate(() => { const $ = id => document.getElementById(id); $('win-title').textContent = '🎄 GINGER PUDDING WINS! 🎄'; $('win-msg').textContent = 'Ginger Pudding completed 2 Christmas Chains!'; $('modal-win').classList.add('open'); }), '#modal-win'],
  ['trivia-win', 'index.html?game=trouble', async p => p.evaluate(() => { const $ = id => document.getElementById(id); $('win-kicker').textContent = 'VICTORY'; $('win-title').textContent = 'GINGER PUDDING WINS!'; $('win-sub').textContent = 'All 4 pegs safely reached Finish!';
      $('win-table').innerHTML = [1, 2, 3, 4].map(i => '<div class="wt" style="--c:#4caf50;--g:rgba(76,175,80,.4)"><b>Player ' + i + ' Long Name</b><span class="pts">' + (100 - i * 10) + '</span> pts<br><small>3 of 4 home</small></div>').join(''); $('modal-win').classList.add('open'); }), '#modal-win'],
  ['stw-done', 'saytheword.html', async p => { await p.evaluate(() => STWOB.Game.start(1)); const t = Date.now(); while (Date.now() - t < 15000 && !(await p.evaluate(() => !!document.querySelector('#scr-grid.active')))) await sleep(150); await sleep(300); await p.evaluate(() => { STWOB.Game.running = false; STWOB.Game.enterDone(); }); await sleep(900); }, '#scr-done'],
  ['stw-done-last', 'saytheword.html', async p => { await p.evaluate(() => STWOB.Game.start(STWOB.LevelPlan.count())); const t = Date.now(); while (Date.now() - t < 15000 && !(await p.evaluate(() => !!document.querySelector('#scr-grid.active')))) await sleep(150); await sleep(300); await p.evaluate(() => { STWOB.Game.running = false; STWOB.Game.enterDone(); }); await sleep(900); }, '#scr-done'],
];
(async () => { const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] }); const R = {}; let bad = 0;
  for (const [name, url, open, root] of S) for (const [W, H] of [[960, 540], [1920, 1080]]) {
    const p = await br.newPage(); await p.setViewport({ width: W, height: H }); const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 120)));
    await p.goto(base + url); await sleep(2500); try { await open(p); } catch (e) { errs.push('open: ' + e.message.slice(0, 100)); } await sleep(500);
    const m = await p.evaluate(root => { const R0 = document.querySelector(root); if (!R0) return { err: 'no root' };
      const vis = e => { const c = getComputedStyle(e); if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity === 0) return false; const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2; };
      const els = [...R0.querySelectorAll('button, .btn, h1, h2, h3, p, .win-kicker, .done-sub, #done-status, table, .win-table, [id$=-title], [id$=-msg], [id$=-sub]')].filter(vis);
      const uniq = els.filter((e, i) => els.indexOf(e) === i);
      const rs = uniq.map(e => { const r = e.getBoundingClientRect(); return { e, id: e.id || (e.tagName + '.' + (typeof e.className === 'string' ? e.className.split(' ')[0] : '')), l: r.left, t: r.top, r: r.right, b: r.bottom, txt: e.textContent.trim().slice(0, 24),
        clipped: (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflowX !== 'visible') || (e.scrollHeight > e.clientHeight + 2 && /hidden|clip/.test(getComputedStyle(e).overflowY) && e.tagName !== 'TABLE') }; });
      const ov = []; for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) { const a = rs[i], b = rs[j]; if (a.e.contains(b.e) || b.e.contains(a.e)) continue;
        const x = Math.min(a.r, b.r) - Math.max(a.l, b.l), y = Math.min(a.b, b.b) - Math.max(a.t, b.t); if (x > 2 && y > 2) ov.push([a.id + ' "' + a.txt + '"', b.id + ' "' + b.txt + '"', Math.round(x), Math.round(y)]); }
      return { n: rs.length, ov, off: rs.filter(r => r.l < -1 || r.t < -1 || r.r > innerWidth + 1 || r.b > innerHeight + 1).map(r => r.id + ' "' + r.txt + '"'), clipped: rs.filter(r => r.clipped).map(r => r.id + ' "' + r.txt + '"') }; }, root);
    const ok = !m.err && !m.ov.length && !m.off.length && !m.clipped.length; if (!ok) bad++;
    console.log((ok ? 'OK   ' : 'BAD  ') + name + '@' + W + 'x' + H, JSON.stringify(m).slice(0, 700), errs.length ? errs : '');
    R[name + '@' + W] = { ok, m, errs }; await p.screenshot({ path: OUT + tag + '-' + name + '-' + W + 'x' + H + '.jpg', quality: 80 }); await p.close(); }
  fs.writeFileSync(__dirname + '/../results/end_overlap-' + tag + '.json', JSON.stringify({ bad, R }, null, 1)); console.log('BAD', bad); await br.close(); })();
