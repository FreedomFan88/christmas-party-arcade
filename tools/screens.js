// vc27: every screen of every mode, opened the same way for the landscape diff and the portrait shots.
const sleep = ms => new Promise(r => setTimeout(r, ms));
const click = sel => `(document.querySelector(${JSON.stringify(sel)})||{click(){}}).click()`;
const clickTxt = t => `([...document.querySelectorAll('#p2p-host-prompt button')].find(b=>b.textContent.includes(${JSON.stringify(t)}))||{click(){}}).click()`;
const stwGrid = async (p, lv) => { await p.evaluate(l => STWOB.Game.start(l), lv); const t = Date.now(); while (Date.now() - t < 15000 && !(await p.evaluate(() => !!document.querySelector('#scr-grid.active')))) await sleep(150); };
const TRQ = `(function(){var $=function(i){return document.getElementById(i)};$('tr-cat').textContent='CHRISTMAS MOVIES';$('tr-diff').textContent='MEDIUM';$('tr-who').textContent='RED TEAM';
 $('tr-q').textContent='In the movie Home Alone, where are the McCallister family flying to for their Christmas vacation?';
 $('tr-answers').innerHTML=['Paris, France','London, England','Rome, Italy','New York City'].map(function(a,i){return '<button class="ans-btn f-item'+(i?'':' focused')+'"><span class="ans-k">'+'ABCD'[i]+'</span>'+a+'</button>'}).join('');$('modal-trivia').classList.add('open');})()`;
const S = [
  ['hub-title', 'index.html', null],
  ['hub-lobby', 'index.html', click('#p2p-room-badge')],
  ['hub-lobby-host', 'index.html', async p => { await p.evaluate(click('#p2p-room-badge')); await sleep(500); await p.evaluate(clickTxt('Host a Room')); }, 2500],
  ['hub-lobby-join', 'index.html', async p => { await p.evaluate(click('#p2p-room-badge')); await sleep(500); await p.evaluate(clickTxt('Join with Code')); }],
  ['hub-lobby-profiles', 'index.html', async p => { await p.evaluate(click('#p2p-room-badge')); await sleep(500); await p.evaluate(click('#p2p-profiles-btn')); }],
  ['hub-profiles', 'index.html', `XmasProfiles.openModal(function(){})`],
  ['trivia-setup', 'index.html', click('#btn-title-play')],
  ['trivia-settings', 'index.html', async p => { await p.evaluate(click('#btn-title-play')); await sleep(600); await p.evaluate(click('#btn-setup-settings')); }],
  ['trivia-net', 'index.html', async p => { await p.evaluate(click('#btn-title-play')); await sleep(600); await p.evaluate(click('#btn-setup-wifi')); }],
  ['trivia-cat', 'index.html', async p => { await p.evaluate(click('#btn-title-play')); await sleep(600); await p.evaluate(click('[data-fid="o-cat"]')); await sleep(700); }, 1200],
  ['trivia-game', 'index.html', async p => { await p.evaluate(click('#btn-title-play')); await sleep(600); await p.evaluate(click('#btn-start')); await sleep(1500); }],
  ['trivia-question', 'index.html', async p => { await p.evaluate(click('#btn-title-play')); await sleep(600); await p.evaluate(click('#btn-start')); await sleep(1200); await p.evaluate(TRQ); }],
  ['trivia-pause', 'index.html', async p => { await p.evaluate(click('#btn-title-play')); await sleep(600); await p.evaluate(click('#btn-start')); await sleep(1200); await p.evaluate(`document.getElementById('modal-pause').classList.add('open')`); }],
  ['trivia-win', 'index.html', async p => { await p.evaluate(click('#btn-title-play')); await sleep(600); await p.evaluate(click('#btn-start')); await sleep(1200); await p.evaluate(() => { const $ = id => document.getElementById(id); $('win-kicker').textContent = 'VICTORY'; $('win-title').textContent = 'GINGER PUDDING WINS!'; $('win-sub').textContent = 'All 4 pegs safely reached Finish!';
      $('win-table').innerHTML = [1, 2, 3, 4].map(i => '<div class="wt" style="--c:#4caf50;--g:rgba(76,175,80,.4)"><b>Player ' + i + ' Long Name</b><span class="pts">' + (100 - i * 10) + '</span> pts<br><small>3 of 4 home</small></div>').join(''); $('modal-win').classList.add('open'); }); }],
  ['uno-menu', 'uno.html', `openMenu()`],
  ['uno-game', 'uno.html', async p => { await p.evaluate(() => { startNewGame(); }); await sleep(1600); await p.evaluate(() => document.getElementById('modal').classList.remove('show')); }],
  ['uno-rules', 'uno.html', `openRulesModal()`],
  ['uno-guide', 'uno.html', `openGuideModal()`],
  ['uno-profiles', 'uno.html', `openUnoProfiles()`],
  ['uno-color', 'uno.html', async p => { await p.evaluate(() => { startNewGame(); }); await sleep(1600); await p.evaluate(() => { document.getElementById('modal').classList.remove('show'); const m = document.getElementById('color-modal') || document.getElementById('wild-modal'); if (m) m.classList.add('show'); }); }],
  ['uno-win', 'uno.html', async p => { await p.evaluate(() => startNewGame()); await sleep(1500); await p.evaluate(() => { document.getElementById('modal').classList.remove('show'); declareWinner(0); }); await sleep(2200); }],
  ['p10-setup', 'phase10.html', null],
  ['p10-game', 'phase10.html', click('#btn-start-p10'), 1500],
  ['p10-rules', 'phase10.html', `document.getElementById('modal-rules').classList.add('open')`],
  ['p10-pause', 'phase10.html', async p => { await p.evaluate(click('#btn-start-p10')); await sleep(1200); await p.evaluate(`document.getElementById('modal-pause').classList.add('open')`); }],
  ['p10-win', 'phase10.html', async p => p.evaluate(() => { const $ = id => document.getElementById(id); $('win-title').textContent = '🎄 GINGER PUDDING WINS! 🎄'; $('win-msg').textContent = 'Ginger Pudding completed all phases with the lowest score (185 pts)!';
      $('win-tbl').innerHTML = ['Ginger Pudding', 'Reindeer Bot', 'Snowy Luna', 'Living Room'].map((n, i) => '<tr><td><b>' + n + '</b></td><td>' + (i ? 'Phase 9 (repeat)' : 'ALL DONE!') + '</td><td>+' + (i * 25) + '</td><td><b>' + (185 + i * 40) + '</b></td></tr>').join(''); $('modal-win').classList.add('open'); })],
  ['seq-setup', 'sequence.html', null],
  ['seq-game', 'sequence.html', click('#btn-start-seq'), 1500],
  ['seq-pause', 'sequence.html', async p => { await p.evaluate(click('#btn-start-seq')); await sleep(1200); await p.evaluate(`document.getElementById('modal-pause').classList.add('open')`); }],
  ['seq-win', 'sequence.html', async p => { await p.evaluate(click('#btn-start-seq')); await sleep(1200); await p.evaluate(() => { const $ = id => document.getElementById(id); $('win-title').textContent = '🎄 GINGER PUDDING WINS! 🎄'; $('win-msg').textContent = 'Ginger Pudding completed 2 Christmas Chains!'; $('modal-win').classList.add('open'); }); }],
  ['stw-home', 'saytheword.html', null],
  ['stw-levels', 'saytheword.html', click('#btn-levels')],
  ['stw-settings', 'saytheword.html', click('#btn-home-set')],
  ['stw-speeds', 'saytheword.html', async p => { await p.evaluate(click('#btn-home-set')); await sleep(500); await p.evaluate(click('#btn-set-speeds')); }],
  ['stw-record', 'saytheword.html', async p => { await p.evaluate(click('#btn-home-set')); await sleep(500); await p.evaluate(click('#btn-set-rec')); }, 1500],
  ['stw-pause', 'saytheword.html', async p => { await stwGrid(p, 2); await sleep(400); await p.evaluate(click('#btn-pause')); }],
  ['stw-grid', 'saytheword.html', async p => { await stwGrid(p, 3); await sleep(1200); }],
  ['stw-done', 'saytheword.html', async p => { await stwGrid(p, 1); await sleep(300); await p.evaluate(() => { STWOB.Game.running = false; STWOB.Game.enterDone(); }); await sleep(900); }],
];
module.exports = { S, sleep };
