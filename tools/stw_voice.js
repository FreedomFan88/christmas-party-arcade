// Fresh profile: My Christmas Lines (orig2) must be the default and the first word must play from it; then migration on an
// existing profile that had another voice saved, and that a later user choice sticks.
const puppeteer = require('puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const R = {};
  async function run(name, pre) {
    const ctx = await br.createBrowserContext(); const p = await ctx.newPage(); await p.setViewport({ width: 1280, height: 720 });
    const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 150)));
    if (pre) { await p.goto('http://127.0.0.1:8765/xnet.js'); await p.evaluate(pre); }
    await p.evaluateOnNewDocument(() => { window.__played = []; const o = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function () { try { const b = this.buffer; let k = null; const V = window.STWOB && STWOB.Sounds ? STWOB.Sounds.voice : null; if (V) for (const x in V) if (V[x] === b) { k = x; break; } if (k) window.__played.push(k); } catch (e) {} return o.apply(this, arguments); }; });
    await p.goto('http://127.0.0.1:8765/saytheword.html'); await sleep(2500);
    const r = await p.evaluate(() => ({ voice: STWOB.VoiceSet ? STWOB.VoiceSet.get() : (typeof VoiceSet !== 'undefined' ? VoiceSet.get() : '?'), label: STWOB.VoiceSet.label(), flag: localStorage.getItem('stwob.defVoiceV2'), theme: document.documentElement.getAttribute('data-theme') }));
    await p.evaluate(() => { try { STWOB.Game.start(1); } catch (e) { window.__e = String(e); } }); await sleep(7000);
    r.played = await p.evaluate(() => window.__played.slice(0, 8)); r.err = await p.evaluate(() => window.__e || null); r.errs = errs;
    r.settingsShows = await p.evaluate(() => { const v = document.querySelector('.bgsel[data-opt="vo"] .bgval'); return v ? v.textContent : null; });
    R[name] = r; return { p, ctx };
  }
  await run('fresh');
  const { p } = await run('existingTV', () => { localStorage.setItem('stwob.original.voiceSet', '"default"'); localStorage.setItem('stwob.original.bg', '"xmas_aurora"'); });
  // after migration the user picks another voice: it must stick across a reload
  await p.evaluate(() => STWOB.VoiceSet.set('chloe')); await p.reload(); await sleep(2000);
  R.userChoiceAfterReload = await p.evaluate(() => STWOB.VoiceSet.get());
  console.log(JSON.stringify(R, null, 1)); await br.close();
})();
