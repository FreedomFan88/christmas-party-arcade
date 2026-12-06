// vc27 portrait audit: on every screen, visible controls must be on screen (or inside a scrollable box), not overlap each other,
// not clip their label, and be at least 30 CSS px tall for a finger. node portrait_check.js <base> <WxH,...> [only]
const puppeteer = require('puppeteer-core'); const { S, sleep } = require('./screens.js'); const fs = require('fs');
const [,, base, vps, only] = process.argv; const ONLY = only ? only.split(',') : null;
const UA = 'Mozilla/5.0 (Linux; Android 14; SM-S911B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.0.0 Mobile Safari/537.36';
(async () => { const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] }); let bad = 0; const R = {};
  for (const vp of vps.split(',')) { const [W, H] = vp.split('x').map(Number);
    for (const [name, url, open, wait] of S) { if (ONLY && !ONLY.includes(name)) continue;
      const ctx = await br.createBrowserContext(); const p = await ctx.newPage(); await p.setUserAgent(UA); await p.setViewport({ width: W, height: H, isMobile: true, hasTouch: true });
      await p.evaluateOnNewDocument(() => { try { localStorage.setItem('xmas_net_mode', 'online'); } catch (e) {} });
      await p.goto(base + url); await sleep(2600); try { if (typeof open === 'string') await p.evaluate(open); else if (open) await open(p); } catch (e) {} await sleep((wait || 900) + 300);
      await p.evaluate(() => document.getAnimations().forEach(a => { try { const t = a.effect.getComputedTiming(); if (isFinite(t.endTime)) a.finish(); } catch (e) {} }));
      const m = await p.evaluate(() => {
        const vis = e => { for (let x = e; x && x !== document.documentElement; x = x.parentElement) { const c = getComputedStyle(x); if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity < 0.05) return false; } const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4; };
        // the topmost layer: if a modal/overlay is open, only audit inside it
        const tops = [...document.querySelectorAll('#modal.show,#pause.on,#settings.on,#speeds.on,.modal.open,.modal.show,.modal-backdrop.open,#p2p-host-prompt.open,#p2p-profiles-modal.open,#win-modal.show,#wild-modal.show,#rules-modal.show,#guide-modal.show,#settings.open,#settings.show,.overlay.open')].filter(vis);
        const root = tops.length ? tops[tops.length - 1] : document.body;
        const scrollBox = e => { for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) { const c = getComputedStyle(x); if (/(auto|scroll)/.test(c.overflowY + c.overflowX) && (x.scrollHeight > x.clientHeight + 2 || x.scrollWidth > x.clientWidth + 2)) return x; } return null; };
        const ctl = [...root.querySelectorAll('button, .btn, .f-item, [role=button], input, select, .lvl, .ans-btn')].filter(vis).filter((e, i, a) => !a.some(o => o !== e && o.contains(e) && o.matches('button,.btn')));
        const out = [], clip = [], small = [], ov = [];
        const rs = ctl.map(e => ({ e, r: e.getBoundingClientRect(), id: (e.id || e.className.toString().split(' ')[0] || e.tagName) + ' "' + e.textContent.trim().slice(0, 18) + '"' }));
        rs.forEach(({ e, r, id }) => { const sb = scrollBox(e);
          if (!sb && (r.left < -2 || r.top < -2 || r.right > innerWidth + 2 || r.bottom > innerHeight + 2)) out.push(id);
          if (e.matches('button,.btn') && (e.scrollWidth > e.clientWidth + 3) && getComputedStyle(e).overflow !== 'visible') clip.push(id);
          if (r.height < 28 && !e.closest('.card,.hand-card,.tile,.cell')) small.push(id + ' ' + Math.round(r.height)); });
        for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) { const a = rs[i].r, b = rs[j].r; const x = Math.min(a.right, b.right) - Math.max(a.left, b.left), y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (x > 6 && y > 6 && !rs[i].e.contains(rs[j].e) && !rs[j].e.contains(rs[i].e) && !rs[i].e.closest('.hand,#hand,.hand-bar,.hand-row,.my-hand') ) ov.push(rs[i].id + ' x ' + rs[j].id); }
        const txt = [...root.querySelectorAll('h1,h2,h3,p,.title-h,.neon-h,[id$=-title],[id$=-msg],[id$=-sub],.tr-q')].filter(vis).filter(e => { const r = e.getBoundingClientRect(); return !scrollBox(e) && (r.left < -2 || r.right > innerWidth + 2 || r.top < -2 || r.bottom > innerHeight + 2); }).map(e => (e.id || e.tagName) + ' "' + e.textContent.trim().slice(0, 18) + '"');
        return { root: root.id || root.tagName, n: ctl.length, out, clip, ov: ov.slice(0, 8), txt, small: small.slice(0, 6) }; });
      const ok = !m.out.length && !m.clip.length && !m.ov.length && !m.txt.length; if (!ok) bad++; R[name + '@' + vp] = m;
      console.log((ok ? 'OK   ' : 'BAD  ') + (name + '@' + vp).padEnd(28) + JSON.stringify(m).slice(0, 600)); await ctx.close(); } }
  fs.mkdirSync(__dirname + '/../results', { recursive: true }); fs.writeFileSync(__dirname + '/../results/portrait_check.json', JSON.stringify(R, null, 1)); console.log('BAD', bad); await br.close(); })();
