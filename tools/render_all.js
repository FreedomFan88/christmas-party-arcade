// node render_all.js <base> <outDir> <WxH[,WxH..]> [touch] [only,names]
// Deterministic-ish: seeded Math.random, CSS/Web animations paused at t=0 by CDP before the shot, fixed load waits.
const puppeteer = require('puppeteer-core'); const fs = require('fs'); const { S, sleep } = require('./screens.js');
const [,, base, out, vps, touch, only] = process.argv; fs.mkdirSync(out, { recursive: true }); const ONLY = only ? only.split(',') : null;
const UA = 'Mozilla/5.0 (Linux; Android 14; SM-S911B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.0.0 Mobile Safari/537.36';
(async () => { const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars', '--force-color-profile=srgb'] });
  for (const vp of vps.split(',')) { const [W, H] = vp.split('x').map(Number);
    for (const [name, url, open, wait] of S) { if (ONLY && !ONLY.includes(name)) continue;
      const ctx = await br.createBrowserContext(); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 140)));
      if (touch === 'touch') await p.setUserAgent(UA);
      await p.setViewport({ width: W, height: H, isMobile: touch === 'touch', hasTouch: touch === 'touch' });
      await p.evaluateOnNewDocument(() => { let s = 12345; Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; try { localStorage.setItem('xmas_net_mode', 'online'); } catch (e) {} });
      try { await p.goto(base + url, { waitUntil: 'load' }); await sleep(2600);
        if (typeof open === 'string') await p.evaluate(open); else if (open) await open(p); await sleep(wait || 900);
      } catch (e) { errs.push('open: ' + e.message.slice(0, 120)); }
      const cdp = await p.target().createCDPSession(); await cdp.send('Animation.enable'); await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
      await p.evaluate(() => { document.getAnimations().forEach(a => { try { const t = a.effect && a.effect.getComputedTiming(); if (t && isFinite(t.endTime)) a.finish(); else { a.pause(); a.currentTime = 0; } } catch (e) {} }); }).catch(() => {});
      await sleep(250);
      await p.screenshot({ path: out + '/' + name + '-' + W + 'x' + H + '.png' }); if (errs.length) console.log('ERR', name, vp, errs.slice(0, 3));
      await ctx.close(); }
    console.log('done', vp); }
  await br.close(); })();
