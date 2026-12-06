// Test-only signalling+data relay standing in for PeerJS cloud + WebRTC (WebRTC has no ICE candidates in this sandbox).
const { WebSocketServer } = require('ws');
const port = +(process.argv[2] || 9555), LAT = +(process.env.LAT || 15);
const wss = new WebSocketServer({ port }); const peers = new Map(); let cid = 0; const conns = new Map();
const send = (ws, m) => { if (ws && ws.readyState === 1) setTimeout(() => { try { ws.send(JSON.stringify(m)); } catch (e) {} }, LAT); };
wss.on('connection', ws => {
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    if (process.env.RLOG && (m.t === 'reg')) console.log(Date.now() % 100000, 'reg', m.id, peers.has(m.id));
    if (m.t === 'reg') { if (m.id && peers.has(m.id)) { send(ws, { t: 'err', type: 'unavailable-id', id: m.id }); return; } const id = m.id || ('anon-' + Math.random().toString(36).slice(2, 10)); ws.pid = id; peers.set(id, ws); send(ws, { t: 'open', id }); }
    else if (m.t === 'conn') { const h = peers.get(m.to); if (!h) { send(ws, { t: 'err', type: 'peer-unavailable', to: m.to }); return; } const c = ++cid; conns.set(c, [ws, h]); send(h, { t: 'inc', c, from: ws.pid, meta: m.meta }); send(ws, { t: 'conned', c, ref: m.ref }); }
    else if (m.t === 'd') { const p = conns.get(m.c); if (!p) return; const other = p[0] === ws ? p[1] : p[0]; send(other, { t: 'd', c: m.c, d: m.d }); }
    else if (m.t === 'close') { const p = conns.get(m.c); if (!p) return; conns.delete(m.c); const other = p[0] === ws ? p[1] : p[0]; send(other, { t: 'close', c: m.c }); }
    else if (m.t === 'kill') { /* test hook: drop every conn of this peer without close frames */ for (const [c, p] of conns) if (p[0] === ws || p[1] === ws) { conns.delete(c); const other = p[0] === ws ? p[1] : p[0]; send(other, { t: 'close', c }); send(ws, { t: 'close', c }); } }
  });
  ws.on('close', () => { if (process.env.RLOG) console.log(Date.now() % 100000, 'close', ws.pid); if (ws.pid && peers.get(ws.pid) === ws) peers.delete(ws.pid); for (const [c, p] of conns) if (p[0] === ws || p[1] === ws) { conns.delete(c); const other = p[0] === ws ? p[1] : p[0]; send(other, { t: 'close', c }); } });
});
console.log('relay on', port);
