// Per-page perf at 4x CPU throttle: FPS (avg, worst 1s window) over 6s of ambient animation, long tasks, D-pad input->paint.
const puppeteer = require('puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms));
const base = process.argv[2], pages = (process.argv[3] || 'index.html,uno.html,phase10.html,sequence.html,saytheword.html,index.html?game=trouble').split(',');
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--enable-gpu-rasterization'] });
  const out = {};
  for (const pg of pages) {
    const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 });
    await p.evaluateOnNewDocument(() => {
      window.__lt = []; try { new PerformanceObserver(l => l.getEntries().forEach(e => window.__lt.push(e.duration))).observe({ entryTypes: ['longtask'] }); } catch (e) {}
    });
    await p.goto(base + pg); await sleep(3000);
    const cdp = await p.target().createCDPSession(); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await sleep(800);
    await p.tracing.start({ path: '/tmp/pp-trace.json', categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline.frame', 'toplevel'] });
    const r = await p.evaluate(async () => {
      window.__lt = [];
      const fr = []; let last = performance.now(); const t0 = last;
      await new Promise(res => { function f(n) { fr.push(n - last); last = n; if (n - t0 < 6000) requestAnimationFrame(f); else res(); } requestAnimationFrame(f); });
      const total = fr.reduce((a, b) => a + b, 0), avg = fr.length / (total / 1000);
      let worst = 1e9; for (let i = 0, acc = 0, n = 0, s = 0; i < fr.length; i++) { acc += fr[i]; n++; if (acc >= 1000) { worst = Math.min(worst, n / (acc / 1000)); acc = 0; n = 0; } }
      const lt = window.__lt.slice();
      // input -> paint for 6 D-pad presses
      const keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'], lat = [];
      for (const k of keys) {
        await new Promise(r => setTimeout(r, 250));
        const s = performance.now();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
        const fe = document.activeElement; (fe && fe !== document.body ? fe : document).dispatchEvent(new KeyboardEvent('keyup', { key: k, bubbles: true }));
        await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
        lat.push(performance.now() - s);
      }
      return { fpsAvg: +avg.toFixed(1), fpsMin: +worst.toFixed(1), longTasks: lt.length, longMax: Math.round(Math.max(0, ...lt)), inputMs: +(lat.reduce((a, b) => a + b, 0) / lat.length).toFixed(1), inputMax: +Math.max(...lat).toFixed(1) };
    });
    await p.tracing.stop();
    try { const tr = JSON.parse(require('fs').readFileSync('/tmp/pp-trace.json', 'utf8')); const ev = tr.traceEvents || tr;
      const main = new Set(ev.filter(e => e.name === 'thread_name' && e.args && e.args.name === 'CrRendererMain').map(e => e.pid + ':' + e.tid));
      const tasks = ev.filter(e => e.ph === 'X' && (e.name === 'RunTask' || e.name === 'ThreadControllerImpl::RunTask') && main.has(e.pid + ':' + e.tid));
      const ts = tasks.map(e => e.ts); const span = (Math.max(...ts) - Math.min(...ts)) / 1e6 || 1;
      r.mainBusyPct = +(tasks.reduce((a, e) => a + e.dur, 0) / 1e4 / span).toFixed(1);
      const frames = ev.filter(e => e.name === 'DrawFrame' || e.name === 'Graphics.Pipeline' && e.ph === 'b');
      r.drawFrames = ev.filter(e => e.name === 'DrawFrame').length;
    } catch (e) { r.traceErr = String(e).slice(0, 80); }
    out[pg] = r; console.log(pg.padEnd(26), JSON.stringify(r));
    await p.close();
  }
  require('fs').writeFileSync(process.argv[4] || '/tmp/perf_pages.json', JSON.stringify(out, null, 1));
  await b.close();
})();
