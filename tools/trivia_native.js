// Trivia Time 2-TV over the native bridge (DevNet mock of NetBridge/LanCore): host, code-only join, action, host stop.
const puppeteer = require('puppeteer-core'); const fs = require('fs'); const sleep = ms => new Promise(r => setTimeout(r, ms));
const MOCK = fs.readFileSync(__dirname + '/devnet/mock_an.js', 'utf8');
const waitFor = async (p, fn, ms) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await p.evaluate(fn)) return Date.now() - t; } catch (e) {} await sleep(50); } return -1; };
(async () => {
  await fetch('http://127.0.0.1:9600/reset');
  const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
  const mk = async dev => { const p = await (await br.createBrowserContext()).newPage(); await p.setViewport({ width: 1280, height: 720 }); p._e = []; p.on('pageerror', e => p._e.push(String(e).slice(0, 150)));
    await p.evaluateOnNewDocument((M, d) => { window.__DEV = d; window.__DEVNAME = d === 'A' ? 'Living Room TV' : 'Bedroom TV'; (0, eval)(M); }, MOCK, dev); await p.goto('http://127.0.0.1:8765/index.html?game=trouble'); await sleep(1800); return p; };
  const A = await mk('A'), B = await mk('B'); const R = {};
  R.wifiBtn = await A.evaluate(() => !!document.getElementById('btn-setup-wifi'));
  await A.evaluate(() => document.getElementById('btn-setup-wifi').click()); await sleep(300);
  R.screen = await A.evaluate(() => window.__test.state().screen);
  await A.evaluate(() => Net.hostStart()); await sleep(500);
  const code = await A.evaluate(() => Net.code); R.code = code;
  await B.evaluate(() => Net.openScreen()); const t0 = Date.now();
  await B.evaluate(c => Net.join('', c), code);
  R.joinMs = await waitFor(B, () => Net.role === 'guest' && Net.online, 20000);
  R.hostSeesGuest = await waitFor(A, () => Net.guests.length === 1, 8000);
  await B.evaluate(() => Net.leave && 0);
  const t1 = Date.now(); await B.evaluate(c => { Net.leave('test'); Net.join('', '0000'); }, code);
  await sleep(14500); R.wrongCodeMsg = await B.evaluate(() => (document.getElementById('net-msg') || {}).textContent || '');
  R.errs = [A._e, B._e]; console.log(JSON.stringify(R, null, 1)); await br.close();
})();
