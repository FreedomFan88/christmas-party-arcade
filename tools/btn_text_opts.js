// Visual mock only: 5 text treatments for the STW home Play/Continue button (#btn-play), same button size + artwork.
const puppeteer = require('puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms)); const fs = require('fs');
const OUT = __dirname + '/../shots/p3/btn-text-opts/', N = 3;
const B = '#scr-home #btn-play';
const O = [
  ['A', 'Baseline (vc24): "Continue" + LEVEL 3', null, ''],
  ['B', 'One line "Play Level 3", big and bold', '<span class="o-b">Play Level ' + N + '</span>',
    B + '{flex-direction:row!important;}' + B + ' .o-b{font-size:34px;font-weight:900;letter-spacing:.01em;-webkit-text-stroke:1.6px rgba(60,0,0,.9);paint-order:stroke fill;white-space:nowrap;}'],
  ['C', 'Big "START" + small gold "LEVEL 3" badge', '<span class="o-c1">START</span><span class="o-c2">LEVEL ' + N + '</span>',
    B + '{gap:6px!important;}' + B + ' .o-c1{font-size:50px;font-weight:900;letter-spacing:.06em;line-height:.95;-webkit-text-stroke:2px rgba(60,0,0,.9);paint-order:stroke fill;}' +
    B + ' .o-c2{font-size:17px;font-weight:900;letter-spacing:.12em;color:#5a1a00;text-shadow:none!important;-webkit-text-stroke:0;background:linear-gradient(#ffe98a,#e0a826);border:2px solid #fff4c2;border-radius:999px;padding:2px 12px 1px;box-shadow:0 2px 4px rgba(0,0,0,.5);}'],
  ['D', 'Festive: gold-outlined "Continue" + candy-cane striped level pill', '<span class="o-d1">Continue</span><span class="o-d2">Level ' + N + '</span>',
    B + '{gap:5px!important;}' + B + ' .o-d1{font-size:36px;font-weight:900;color:#fff6d8;-webkit-text-stroke:3px #c8901a;paint-order:stroke fill;text-shadow:0 0 10px rgba(255,214,90,.8),0 3px 4px rgba(0,0,0,.9)!important;font-style:italic;}' +
    B + ' .o-d2{font-size:22px;font-weight:900;color:#fff;-webkit-text-stroke:1.2px #7a0010;paint-order:stroke fill;background:repeating-linear-gradient(45deg,#e3172e 0 7px,#fff 7px 14px);border:2px solid #f6cf63;border-radius:999px;padding:1px 14px;}'],
  ['E', 'Huge level number "3" with small "CONTINUE · LEVEL" above', '<span class="o-e1">CONTINUE · LEVEL</span><span class="o-e2">' + N + '</span>',
    B + '{gap:0!important;}' + B + ' .o-e1{font-size:19px;font-weight:900;letter-spacing:.1em;color:#ffe9a8;}' + B + ' .o-e2{font-size:76px;font-weight:900;line-height:.86;color:#fff3b0;-webkit-text-stroke:2.2px rgba(70,0,0,.95);paint-order:stroke fill;text-shadow:0 4px 6px rgba(0,0,0,.9),0 0 16px rgba(255,214,90,.6)!important;}'],
];
(async () => { const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] }); const res = [];
  for (const [k, desc, html, css] of O) {
    const p = await br.newPage(); await p.setViewport({ width: 1920, height: 1080 });
    await p.goto('http://127.0.0.1:18792/xnet.js'); await p.evaluate(n => { localStorage.setItem('stwob.lastLevel', String(n)); }, N);
    await p.goto('http://127.0.0.1:18792/saytheword.html'); await sleep(3000);
    const m = await p.evaluate((html, css) => { const b = document.getElementById('btn-play'); if (html) b.innerHTML = html; if (css) { const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s); }
      const r = b.getBoundingClientRect(); return new Promise(res => requestAnimationFrame(() => requestAnimationFrame(() => {
        const kids = [...b.querySelectorAll('span')].filter(x => !x.querySelector('span') || x.children.length === 0); const rr = b.getBoundingClientRect(), cs = getComputedStyle(b);
        const sc = rr.width / b.offsetWidth, pl = parseFloat(cs.paddingLeft) * sc, pr = parseFloat(cs.paddingRight) * sc;
        res({ btn: [Math.round(rr.left), Math.round(rr.top), Math.round(rr.width), Math.round(rr.height)], fits: kids.every(x => { const q = x.getBoundingClientRect(); return q.left >= rr.left + pl * 0.6 && q.right <= rr.right - pr * 0.6 && q.top >= rr.top && q.bottom <= rr.bottom; }),
          spans: kids.map(x => { const q = x.getBoundingClientRect(); return [x.textContent, Math.round(q.left - rr.left), Math.round(rr.right - q.right), Math.round(q.top - rr.top), Math.round(rr.bottom - q.bottom)]; }) }); }))); }, html, css);
    await p.evaluate(() => { const c = document.getElementById('stw-home-fx'); }); await sleep(300);
    const full = OUT + 'opt-' + k + '-full.png', crop = OUT + 'opt-' + k + '-button.png';
    await p.screenshot({ path: full }); const [x, y, w, h] = m.btn, pad = 30;
    await p.screenshot({ path: crop, clip: { x: Math.max(0, x - pad), y: Math.max(0, y - pad), width: w + 2 * pad, height: h + 2 * pad } });
    console.log(k, desc, JSON.stringify(m)); res.push({ k, desc, full, crop, m }); await p.close(); }
  fs.writeFileSync(OUT + 'options.json', JSON.stringify(res, null, 1)); await br.close(); })();
