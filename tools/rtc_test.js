const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', ...(process.argv[2] ? process.argv[2].split(' ') : [])] });
  const p = await b.newPage(); await p.goto('http://127.0.0.1:8765/index.html');
  const r = await p.evaluate(() => new Promise(res => {
    const a = new RTCPeerConnection(), c = new RTCPeerConnection(); const cands = [];
    a.onicecandidate = e => { if (e.candidate) { cands.push(e.candidate.candidate.split(' ').slice(4, 8).join(' ')); c.addIceCandidate(e.candidate); } };
    c.onicecandidate = e => e.candidate && a.addIceCandidate(e.candidate);
    const dc = a.createDataChannel('x'); c.ondatachannel = e => e.channel.onmessage = m => res({ ok: m.data, cands });
    dc.onopen = () => dc.send('hi');
    a.createOffer().then(o => a.setLocalDescription(o)).then(() => c.setRemoteDescription(a.localDescription)).then(() => c.createAnswer()).then(an => c.setLocalDescription(an)).then(() => a.setRemoteDescription(c.localDescription));
    setTimeout(() => res({ ok: false, cands, st: a.iceConnectionState }), 8000);
  }));
  console.log(JSON.stringify(r)); await b.close();
})();
