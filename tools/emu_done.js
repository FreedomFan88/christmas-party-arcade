// Render the Great Job screen inside the real app (Android WebView on the 1920x1080 TV emulator) through raw CDP,
// and grab the device frame with adb screencap. node emu_done.js <port> <out.png> [state]
const WebSocket = require('ws'); const { execSync } = require('child_process'); const sleep = ms => new Promise(r => setTimeout(r, ms));
const port = process.argv[2], out = process.argv[3];
(async () => {
  const list = JSON.parse(execSync('curl -s http://127.0.0.1:' + port + '/json').toString()); const ws = new WebSocket(list.find(x => x.type === 'page').webSocketDebuggerUrl);
  await new Promise(r => ws.on('open', r)); let id = 0; const pend = {};
  ws.on('message', m => { const d = JSON.parse(m); if (d.id && pend[d.id]) { pend[d.id](d); delete pend[d.id]; } });
  const cmd = (method, params) => new Promise(r => { const i = ++id; pend[i] = d => r(d.result); ws.send(JSON.stringify({ id: i, method, params: params || {} })); });
  const ev = expr => new Promise(r => { const i = ++id; pend[i] = d => r(d.result && d.result.result ? d.result.result.value : d); ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true } })); });
  const href = await ev('location.href'); if (!/saytheword/.test(href)) { await ev("location.href='file:///android_asset/saytheword.html'"); await sleep(12000); }
  { const t = Date.now(); while (Date.now() - t < 60000 && (await ev('typeof STWOB')) !== 'object') await sleep(1000); }
  console.log(await ev('JSON.stringify([location.href, innerWidth, innerHeight, typeof STWOB, navigator.userAgent.slice(-40)])'));
  await ev('STWOB.Game.start(1)'); const t0 = Date.now(); while (Date.now() - t0 < 60000 && !(await ev("!!document.querySelector('#scr-grid.active')"))) await sleep(500);
  await sleep(800); await ev('STWOB.Game.running=false; STWOB.Game.enterDone(); 1'); await sleep(1200);
  console.log(await ev("JSON.stringify([...document.querySelectorAll('#scr-done .btn')].filter(e=>e.offsetWidth).map(e=>{var r=e.getBoundingClientRect();return [e.id,Math.round(r.left),Math.round(r.right),e.textContent.trim()]}))"));
  console.log(await ev("JSON.stringify([document.getElementById('done-status').className, document.getElementById('done-status').textContent])"));
  console.log(await ev("(function(){var o=[];var b=[].slice.call(document.querySelectorAll('#scr-done .btn')).filter(function(e){return e.offsetWidth}).map(function(e){return e.getBoundingClientRect()});for(var i=0;i<b.length;i++)for(var j=i+1;j<b.length;j++){var x=Math.min(b[i].right,b[j].right)-Math.max(b[i].left,b[j].left),y=Math.min(b[i].bottom,b[j].bottom)-Math.max(b[i].top,b[j].top);if(x>1&&y>1)o.push([i,j,Math.round(x)])}return 'overlaps:'+JSON.stringify(o)})()"));
  await ev("document.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));1"); await sleep(800);
  console.log(await ev("JSON.stringify([STWOB.AutoAdv.active?'counting':'stopped', document.getElementById('done-status').className, (document.querySelector('#scr-done .btn.focus')||{}).id])"));
  ws.close(); process.exit(0);
})();
