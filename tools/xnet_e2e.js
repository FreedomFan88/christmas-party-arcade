// xnet reliability E2E: host + guest pages, 300 msgs each way, link killed twice mid-stream; host leaves (nav); wrong code.
const puppeteer = require('puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms));
const NET = process.argv[2] || 'online', B = 'http://127.0.0.1:8767/tools/t/xnet_t.html?net=' + NET;
(async () => {
  if (NET === 'lan') await fetch('http://127.0.0.1:9600/reset');
  const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
  const ctxA = await br.createBrowserContext(), ctxB = await br.createBrowserContext();
  const h = await ctxA.newPage(), g = await ctxB.newPage(); const errs = [];
  for (const p of [h, g]) p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await h.goto(B + '&dev=A'); await g.goto(B + '&dev=B');
  await h.evaluate(() => host('test-room-4321')); await sleep(800);
  const t0 = Date.now();
  await g.evaluate(() => guest('test-room-4321'));
  for (let i = 0; i < 200; i++) { await sleep(25); if ((await g.evaluate(() => window.C && C.open))) break; }
  const connectMs = Date.now() - t0;
  const kill = async () => NET === 'lan'
    ? g.evaluate(() => { const l = C._link; if (!l) return; l.dead = true; l.up = false; C._down(); P._redial(C); })   // silent Wi-Fi drop on the guest
    : g.evaluate(() => P._real.__kill());
  for (let i = 0; i < 300; i++) {
    await h.evaluate(i => C.send({ i, from: 'h' }), i); await g.evaluate(i => C.send({ i, from: 'g' }), i);
    if (i === 100 || i === 200) { await kill(); await sleep(300); }
  }
  for (let i = 0; i < 80; i++) { await sleep(250); const a = await h.evaluate(() => got.length), b = await g.evaluate(() => got.length); if (a >= 300 && b >= 300) break; }
  const chk = arr => arr.length === 300 && arr.every((m, k) => m.i === k);
  const ha = await h.evaluate(() => got), ga = await g.evaluate(() => got);
  const r = { NET, connectMs, hostGot: ha.length, hostInOrder: chk(ha), guestGot: ga.length, guestInOrder: chk(ga), hostEv: await h.evaluate(() => ev), guestEv: await g.evaluate(() => ev) };
  const tl = Date.now(); await h.goto('about:blank');
  for (let i = 0; i < 100; i++) { await sleep(200); if ((await g.evaluate(() => ev.join(','))).includes('close:')) break; }
  r.guestAfterHostLeft = await g.evaluate(() => ev.slice(-2)); r.followMs = Date.now() - tl;
  const g2 = await ctxB.newPage(); await g2.goto(B + '&dev=C'); const t1 = Date.now();
  await g2.evaluate(() => guest('test-room-9999'));
  for (let i = 0; i < 80; i++) { await sleep(250); const e = await g2.evaluate(() => ev.join(',')); if (/err/.test(e)) break; }
  r.wrongCode = await g2.evaluate(() => ev.slice(0, 2)); r.wrongCodeMs = Date.now() - t1; r.errs = errs;
  console.log(JSON.stringify(r));
  await br.close();
})();
