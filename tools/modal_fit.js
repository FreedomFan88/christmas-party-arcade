// Do the menus/modals fit on TV viewports? For each modal: every visible control inside it must be fully on screen
// (or reachable by scrolling inside the modal). node modal_fit.js <base> [shotsTag] [onlyNames]
const puppeteer = require('puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms)); const fs = require('fs');
const base = process.argv[2] || 'http://127.0.0.1:8765/', tag = process.argv[3] || '', ONLY = process.argv[4] ? process.argv[4].split(',') : null;
const VPS = [[1280, 720, 1], [960, 540, 2], [1920, 1080, 1], [1216, 684, 1]];
const M = [
  ['uno-menu', 'uno.html', "openMenu()", '#modal'],
  ['uno-rules', 'uno.html', "openRulesModal()", '#rules-modal'],
  ['uno-guide', 'uno.html', "openGuideModal()", '#guide-modal'],
  ['uno-wifi', 'uno.html', "document.getElementById('modal').classList.remove('show');document.getElementById('wifi-modal').classList.add('show')", '#wifi-modal'],
  ['uno-profiles', 'uno.html', "openUnoProfiles()", '#p2p-profiles-modal'],
  ['uno-win', 'uno.html', "document.getElementById('modal').classList.remove('show');document.getElementById('win-modal').classList.add('show')", '#win-modal'],
  ['hub-lobby-menu', 'index.html', "XLobby.open('menu')", '#p2p-host-prompt'],
  ['hub-lobby-join', 'index.html', "XLobby.open('join')", '#p2p-host-prompt'],
  ['hub-lobby-host', 'index.html', "XLobby.open('menu');document.querySelector('#p2p-host-prompt [data-k=host]').click()", '#p2p-host-prompt'],
  ['hub-profiles', 'index.html', "XmasProfiles.openModal(function(){})", '#p2p-profiles-modal'],
  ['trivia-setup', 'index.html?game=trouble', "0", '#scr-home'],
  ['trivia-settings', 'index.html?game=trouble', "document.getElementById('btn-setup-settings').click()", 'body'],
  ['trivia-net', 'index.html?game=trouble', "Net.openScreen()", '#scr-net'],
  ['p10-setup', 'phase10.html', "0", '#scr-setup'],
  ['p10-rules', 'phase10.html', "document.getElementById('modal-rules').classList.add('open')", '#modal-rules'],
  ['p10-pause', 'phase10.html', "document.getElementById('modal-pause').classList.add('open')", '#modal-pause'],
  ['seq-setup', 'sequence.html', "0", '#scr-setup'],
  ['seq-pause', 'sequence.html', "document.getElementById('modal-pause').classList.add('open')", '#modal-pause'],
  ['stw-settings', 'saytheword.html', "[...document.querySelectorAll('button')].find(x => /^Settings$/i.test(x.textContent.trim()) && x.offsetParent).click()", 'body'],
];
(async () => {
  const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
  const out = {}; let bad = 0;
  for (const [name, url, open, root] of M) {
    if (ONLY && !ONLY.includes(name)) continue;
    for (const [w, h, dpr] of VPS) {
      const p = await br.newPage(); await p.setViewport({ width: w, height: h, deviceScaleFactor: dpr }); const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 120)));
      await p.goto(base + url); await sleep(1800);
      try { await p.evaluate(open); } catch (e) { errs.push('open: ' + String(e).slice(0, 100)); }
      await sleep(700);
      const r = await p.evaluate(async root => {
        const R = document.querySelector(root) || document.body, vw = innerWidth, vh = innerHeight;
        const vis = el => { const s = getComputedStyle(el); const b = el.getBoundingClientRect(); return b.width > 2 && b.height > 2 && s.visibility !== 'hidden' && s.display !== 'none' && el.offsetParent !== null; };
        const items = [...R.querySelectorAll('button, .f-item, [tabindex]')].filter(vis);
        const scroller = el => { for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) { const s = getComputedStyle(e); if (/(auto|scroll)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 2) return e; } return null; };
        let off = [], unreachable = [];
        for (const el of items) {
          const b = el.getBoundingClientRect();
          if (b.top < 0 || b.bottom > vh || b.left < 0 || b.right > vw) {
            off.push((el.id || el.textContent.trim().slice(0, 18)));
            const sc = scroller(el); if (!sc) unreachable.push(el.id || el.textContent.trim().slice(0, 18));
          }
        }
        let top = 1e9, bot = -1e9; items.forEach(el => { const b = el.getBoundingClientRect(); top = Math.min(top, b.top); bot = Math.max(bot, b.bottom); });
        return { vw, vh, items: items.length, top: Math.round(top), bottom: Math.round(bot), off: off.length, unreachable: unreachable.slice(0, 6), offList: off.slice(0, 6) };
      }, root);
      r.errs = errs; out[name + '@' + w + 'x' + h] = r; if (r.unreachable.length || !r.items) bad++;
      console.log((name + '@' + w + 'x' + h).padEnd(32), r.items, 'items', 'y', r.top, '-', r.bottom, '/', r.vh, r.off ? ('OFF ' + r.off + ' unreachable ' + JSON.stringify(r.unreachable)) : 'fits', errs.length ? JSON.stringify(errs) : '');
      if (tag && (name === 'uno-menu' || r.off)) await p.screenshot({ path: __dirname + '/../shots/p3/fit/' + tag + '-' + name + '-' + w + 'x' + h + '.jpg', type: 'jpeg', quality: 75 });
      await p.close();
    }
  }
  fs.writeFileSync(__dirname + '/../results/modal_fit' + (tag ? '-' + tag : '') + '.json', JSON.stringify(out, null, 1)); console.log('BAD', bad); await br.close();
})();
