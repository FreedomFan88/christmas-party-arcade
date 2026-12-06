/* xnet.js - Christmas Party Arcade transport (Phase 3).
 * Defines window.Peer with the PeerJS API the pages already use, backed by:
 *   - Local Wi-Fi: the native AndroidNet bridge (HTTP + NSD on the TV, no internet needed)
 *   - Online: PeerJS (bundled peerjs.min.js, MIT) over the public PeerJS cloud + STUN
 * Mode (Settings / lobby): 'auto' (both; first that connects wins), 'lan', 'online'.
 * On top of either link it adds a reliable session: sequence numbers + acks + resend, heartbeats,
 * transparent reconnect (same logical connection object for the page) and a 30 s grace before 'close'.
 */
(function () {
  'use strict';
  if (window.XNet) return;
  var MODE_KEY = 'xmas_net_mode', GRACE = 30000, HB = 2000, DEAD = 7000;
  var AN = window.AndroidNet || null;
  var RealPeer = null, realLoading = null;
  function mode() { var m = 'auto'; try { m = localStorage.getItem(MODE_KEY) || 'auto'; } catch (e) {} return (m === 'lan' && !AN) ? 'auto' : m; }
  function lanOk() { return !!AN && mode() !== 'online'; }
  function onlineOk() { return mode() !== 'lan'; }
  function log() { if (window.__XNET_DEBUG) try { console.log.apply(console, ['[xnet]'].concat([].slice.call(arguments))); } catch (e) {} }
  function rid() { return Math.random().toString(36).slice(2, 10); }
  function Em() { this._h = {}; }
  Em.prototype.on = function (e, f) { (this._h[e] = this._h[e] || []).push(f); return this; };
  Em.prototype.once = function (e, f) { var s = this; function g() { s.off(e, g); f.apply(s, arguments); } return this.on(e, g); };
  Em.prototype.off = function (e, f) { this._h[e] = (this._h[e] || []).filter(function (x) { return x !== f; }); return this; };
  Em.prototype.emit = function (e) { var a = [].slice.call(arguments, 1), s = this; (this._h[e] || []).slice().forEach(function (f) { try { f.apply(s, a); } catch (x) { setTimeout(function () { throw x; }); } }); };
  function perr(type, msg) { var e = new Error(msg); e.type = type; return e; }

  /* ---------- online transport: real PeerJS, loaded from the APK (no CDN needed) ---------- */
  function loadReal(cb) {
    if (window.__FakePeer) { RealPeer = window.__FakePeer; cb(null); return; }   // test harness only
    if (RealPeer) { cb(null); return; }
    if (realLoading) { realLoading.push(cb); return; }
    realLoading = [cb];
    var mine = window.Peer, s = document.createElement('script');
    s.src = 'peerjs.min.js'; s.async = true;
    s.onload = function () { RealPeer = (window.peerjs && window.peerjs.Peer) || (window.Peer !== mine ? window.Peer : null); window.Peer = mine; var q = realLoading; realLoading = null; q.forEach(function (f) { f(RealPeer ? null : perr('network', 'Online module missing')); }); };
    s.onerror = function () { window.Peer = mine; var q = realLoading; realLoading = null; q.forEach(function (f) { f(perr('network', 'Online module failed to load')); }); };
    document.head.appendChild(s);
  }
  var STUN = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }, { urls: 'stun:stun2.l.google.com:19302' }] };

  /* ---------- native callbacks (AndroidNet -> page) ---------- */
  // several host ids can share this TV's one LAN server (e.g. 'uno-room-1234' + the 'lobby-room-1234' beacon):
  // the server checks the 4-digit code, the hello says which id it wants.
  var lanHosts = {}, lanCode = '', lanInfo = null, gidOwner = {};
  function lanHostAny() { for (var k in lanHosts) return lanHosts[k]; return null; }
  var lanReq = {}, lanReqId = 1000000;
  window.__anMsg = function (gid, txt) {
    var h = gidOwner[gid];
    if (!h) { var to = null; try { var a = JSON.parse(txt); a = Array.isArray(a) ? a : [a]; for (var i = 0; i < a.length; i++) if (a[i] && a[i]._x === 'hi') { to = a[i].to; break; } } catch (e) {}
      h = (to && lanHosts[to]) || (!to && lanHostAny());
      if (!h) { try { AN.chSend(gid, JSON.stringify({ _x: 'nf' })); setTimeout(function () { try { AN.chKick(gid); } catch (e) {} }, 1500); } catch (e) {} return; }
      gidOwner[gid] = h; }
    h._lanIn(gid, txt);
  };
  window.__anClose = function (gid) { var h = gidOwner[gid]; delete gidOwner[gid]; if (h) h._lanGone(gid); };
  var prevResp = window.__anResp;
  window.__anResp = function (id, st, txt) {
    if (lanReq[id]) { var f = lanReq[id]; delete lanReq[id]; f(st, txt); return; }
    if (prevResp) prevResp(id, st, txt); else if (window.Net && window.Net._resp) window.Net._resp(id, st, txt);
  };
  function http(method, url, body, cb) {
    if (!AN) { cb(0, ''); return; }
    var id = ++lanReqId; lanReq[id] = cb;
    try { (AN.requestCb ? AN.requestCb(id, method, url, body || '') : AN.request(id, method, url, body || '')); } catch (e) { delete lanReq[id]; cb(0, ''); }
  }

  /* ---------- links: a raw ordered pipe, LAN or online ---------- */
  function LanGuestLink(addr, hostId, hello, onMsg, onDown) {
    var self = this; this.kind = 'lan'; this.up = false; this.dead = false; this.addr = addr; this.q = []; this.busy = false; this.since = 0;
    var base = 'http://' + addr, qs = 'code=' + encodeURIComponent(codeOf(hostId) || hostId);
    http('GET', base + '/hello?ch=1&' + qs + '&name=' + encodeURIComponent(hello.name || 'TV') + '&sid=' + encodeURIComponent(hello.sid), '', function (st, txt) {
      var r = null; try { r = JSON.parse(txt); } catch (e) {}
      if (st !== 200 || !r || !r.ok) { self.dead = true; onDown(st === 403 ? 'code' : st === 0 ? 'unreachable' : 'refused'); return; }
      self.gid = r.gid; self.up = true; self.qs = qs + '&gid=' + r.gid; poll(); flush(); self._ready && self._ready();
    });
    function poll() {
      if (self.dead) return;
      http('GET', base + '/recv?' + self.qs + '&since=' + self.since, '', function (st, txt) {
        if (self.dead) return;
        if (st !== 200) { self.close(); onDown(st === 403 ? 'gone' : st === 410 ? 'session' : 'lost'); return; }
        var r = null; try { r = JSON.parse(txt); } catch (e) {}
        if (r && r.msgs) { self.since = r.last; r.msgs.forEach(function (m) { try { onMsg(JSON.parse(m)); } catch (e) {} }); }
        poll();
      });
    }
    function flush() {
      if (self.dead || !self.up || self.busy || !self.q.length) return;
      var batch = self.q.splice(0, 40); self.busy = true;
      http('POST', base + '/send?' + self.qs, JSON.stringify(batch), function (st) {
        self.busy = false;
        if (st !== 200) { self.q = batch.concat(self.q); self.close(); onDown(st === 410 ? 'session' : 'lost'); return; }
        flush();
      });
    }
    this.write = function (m) { self.q.push(m); flush(); };
    this.close = function () { if (self.dead) return; self.dead = true; self.up = false; if (self.gid) http('GET', base + '/bye?' + self.qs, '', function () {}); };
  }
  function RtcLink(dc, onMsg, onDown) {
    var self = this; this.kind = 'online'; this.dc = dc; this.up = !!dc.open; this.dead = false;
    dc.on('open', function () { self.up = true; self._ready && self._ready(); });
    dc.on('data', function (m) { if (!self.dead) onMsg(m); });
    var down = function () { if (self.dead) return; self.dead = true; self.up = false; onDown('lost'); };
    dc.on('close', down); dc.on('error', down);
    this.write = function (m) { if (self.up && !self.dead) try { dc.send(m); } catch (e) { down(); } };
    this.close = function () { if (self.dead) return; self.dead = true; self.up = false; try { dc.close(); } catch (e) {} };
  }

  /* ---------- logical reliable connection (what the page sees) ---------- */
  function XConn(peer, remoteId, meta, sid) {
    Em.call(this); this.peer = remoteId; this.metadata = meta || {}; this.open = false; this.sid = sid; this.via = null;
    this._p = peer; this._link = null; this._out = []; this._seq = 0; this._in = 0; this._lastRx = Date.now(); this._lostAt = 0; this._closed = false; this.label = 'xnet'; this.reliable = true;
  }
  XConn.prototype = Object.create(Em.prototype);
  XConn.prototype.send = function (d) {
    if (this._closed) return;
    var m = { _x: 'm', s: ++this._seq, a: this._in, d: d }; this._out.push(m);
    if (this._out.length > 400) this._out.splice(0, this._out.length - 400);
    if (this._link && this._link.up) this._link.write(m);
  };
  XConn.prototype._attach = function (link, peerAck) {
    var old = this._link; this._link = link; this.via = link.kind; this._lostAt = 0; this._lastRx = Date.now();
    if (old && old !== link) old.close();
    if (typeof peerAck === 'number') this._ack(peerAck);
    for (var i = 0; i < this._out.length; i++) { this._out[i].a = this._in; link.write(this._out[i]); }
    if (!this.open) { this.open = true; var s = this; setTimeout(function () { s.emit('open'); }, 0); }
    else { this.emit('xnet-resumed', link.kind); linkEv(this, 'resumed'); }
  };
  XConn.prototype._ack = function (a) { while (this._out.length && this._out[0].s <= a) this._out.shift(); };
  XConn.prototype._rx = function (m) {
    this._lastRx = Date.now();
    if (typeof m.a === 'number') this._ack(m.a);
    if (m._x === 'm') {
      if (m.s === this._in + 1) { this._in = m.s; this._needAck = true; this.emit('data', m.d); }
      else if (m.s > this._in + 1) { var n = Date.now(); if (!this._nakAt || n - this._nakAt > 800) { this._nakAt = n; if (this._link && this._link.up) this._link.write({ _x: 'nak', a: this._in }); } }
    } else if (m._x === 'nak') { if (this._link && this._link.up) for (var i = 0; i < this._out.length; i++) { this._out[i].a = this._in; this._link.write(this._out[i]); } }
    else if (m._x === 'bye') { this._finish(m.why || 'closed'); }
  };
  function linkEv(c, st) { try { document.dispatchEvent(new CustomEvent('xnet:link', { detail: { state: st, guest: !c._p.isHost, peer: c.peer } })); } catch (e) {} }
  XConn.prototype._down = function () { if (!this._lostAt) { this._lostAt = Date.now(); this.emit('xnet-lost'); linkEv(this, 'lost'); } this._link = null; };
  XConn.prototype._finish = function (why) {
    if (this._closed) return; this._closed = true; this.open = false; this.closeReason = why;
    if (this._link) this._link.close(); this._link = null; this._p._forget(this); this.emit('close');
    try { document.dispatchEvent(new CustomEvent('xnet:closed', { detail: { reason: why, guest: !this._p.isHost, peer: this.peer } })); } catch (e) {}
  };
  XConn.prototype.close = function () { if (this._link && this._link.up) this._link.write({ _x: 'bye', why: 'closed' }); var s = this; setTimeout(function () { s._finish('closed'); }, 30); };
  XConn.prototype._tick = function (now) {
    if (this._closed) return;
    if (this._link && this._link.up) {
      if (now - this._lastRx > DEAD) { var l = this._link; this._down(); l.close(); if (this._p._redial) this._p._redial(this); }
      else if (this._needAck || now - (this._lastTx || 0) > HB) { this._needAck = false; this._lastTx = now; this._link.write({ _x: 'p', a: this._in }); }
    } else if (this._lostAt && now - this._lostAt > GRACE) this._finish('lost');
  };

  /* ---------- XPeer ---------- */
  var allPeers = [];
  setInterval(function () { var n = Date.now(); allPeers.forEach(function (p) { p._conns.forEach(function (c) { c._tick(n); }); }); }, 500);
  function myName() { try { return (AN && AN.deviceName && AN.deviceName()) || 'Player'; } catch (e) { return 'Player'; } }
  function lobbyMeta() { var m = {}; try { m.seat = parseInt(sessionStorage.getItem('xmas_p2p_seat') || '-1', 10); m.room = sessionStorage.getItem('xmas_p2p_room') || ''; } catch (e) {} m.name = myName(); return m; }

  function XPeer(id, opts) {
    if (!(this instanceof XPeer)) return new XPeer(id, opts);
    if (id && typeof id === 'object') { opts = id; id = null; }
    Em.call(this); allPeers.push(this);
    this.id = id || ('g-' + rid()); this.isHost = !!id; this.open = false; this.destroyed = false; this.disconnected = false;
    this._conns = []; this._bySid = {}; this._lanGids = {}; this._real = null; this._opts = opts || {};
    var self = this;
    if (this.isHost) this._startHost(); else setTimeout(function () { if (!self.destroyed) { self.open = true; self.emit('open', self.id); } }, 0);
  }
  XPeer.prototype = Object.create(Em.prototype);
  XPeer.prototype._opened = function (via) { this.via = this.via ? 'both' : via; if (!this.open) { this.open = true; this.emit('open', this.id); } XNet._status('host', via); };
  XPeer.prototype._startHost = function () {
    var self = this, pending = 0, failed = [];
    function fail(e) { failed.push(e); if (failed.length >= pending && !self.open) self.emit('error', failed.filter(function (x) { return x.type === 'unavailable-id'; })[0] || failed[0]); }
    if (lanOk()) {
      pending++;
      var r = null, cd = codeOf(this.id) || this.id;
      try {
        if (lanInfo && lanCode === cd) r = lanInfo;                      // server already up for this room code
        else { for (var k in lanHosts) lanHosts[k]._stopLan(true); r = JSON.parse(AN.hostStart(cd, myName())); if (r && r.ok) { lanInfo = r; lanCode = cd; } }
      } catch (e) {}
      if (r && r.ok) { lanHosts[this.id] = this; this.lanIp = r.ip; this.lanPort = r.port; try { sessionStorage.setItem('xnet_lan_self', r.ip + ':' + r.port); } catch (e) {} setTimeout(function () { self._opened('lan'); }, 0); }
      else fail(perr('network', 'Local Wi-Fi hosting failed' + (r && r.err ? ' (' + r.err + ')' : '')));
    }
    if (onlineOk()) {
      pending++;
      var tries = 0;
      (function goOnline() {
        loadReal(function (err) {
          if (self.destroyed) return;
          if (err) { fail(err); return; }
          var rp; try { rp = new RealPeer(self.id, { config: STUN, debug: 0 }); } catch (e) { fail(perr('network', 'Online unavailable')); return; }
          self._real = rp;
          rp.on('open', function () { self._opened('online'); });
          rp.on('connection', function (dc) { self._acceptRtc(dc); });
          rp.on('error', function (e) {
            if (self.destroyed) return;
            // stale id from the previous page is still registered for a few seconds: retry quietly
            if (e && e.type === 'unavailable-id' && tries++ < 8) { try { rp.destroy(); } catch (x) {} setTimeout(goOnline, 1200); return; }
            if (!self.open || self.via === 'online') fail(e && e.type ? e : perr('network', 'Online connection error'));
          });
          rp.on('disconnected', function () { if (!self.destroyed) try { rp.reconnect(); } catch (x) {} });
        });
      })();
    }
    if (!pending) setTimeout(function () { self.emit('error', perr('network', 'No connection type available')); }, 0);
  };
  XPeer.prototype._stopLan = function (force) {
    if (lanHosts[this.id] !== this) return; delete lanHosts[this.id];
    for (var g in gidOwner) if (gidOwner[g] === this) delete gidOwner[g];
    if (force || !lanHostAny()) { try { AN.hostStop(); } catch (e) {} lanInfo = null; lanCode = ''; }
  };
  XPeer.prototype._forget = function (c) { this._conns = this._conns.filter(function (x) { return x !== c; }); if (this._bySid[c.sid] === c) delete this._bySid[c.sid]; };
  // host side: a new link said hello -> attach to existing logical conn (reconnect) or create one
  XPeer.prototype._hello = function (link, hi) {
    var c = this._bySid[hi.sid];
    if (c && !c._closed) { link.write({ _x: 'ok', a: c._in, resumed: true }); c._attach(link, hi.a); return c; }
    c = new XConn(this, hi.from || hi.sid, hi.meta, hi.sid); this._bySid[hi.sid] = c; this._conns.push(c);
    link.write({ _x: 'ok', a: 0 });
    this.emit('connection', c);
    c._attach(link, 0);
    return c;
  };
  XPeer.prototype._lanIn = function (gid, txt) {
    var arr; try { arr = JSON.parse(txt); } catch (e) { return; } if (!Array.isArray(arr)) arr = [arr];
    var ent = this._lanGids[gid], self = this;
    arr.forEach(function (m) {
      if (!m) return;
      if (m._x === 'hi') {
        var link = { kind: 'lan', up: true, dead: false, write: function (x) { if (!this.dead) try { AN.chSend(gid, JSON.stringify(x)); } catch (e) {} }, close: function () { this.dead = true; this.up = false; try { AN.chKick && AN.chKick(gid); } catch (e) {} } };
        ent = self._lanGids[gid] = { link: link }; ent.conn = self._hello(link, m);
      } else if (ent && ent.conn) ent.conn._rx(m);
    });
  };
  XPeer.prototype._lanGone = function (gid) { var ent = this._lanGids[gid]; if (!ent) return; delete this._lanGids[gid]; ent.link.dead = true; ent.link.up = false; if (ent.conn && ent.conn._link === ent.link) ent.conn._down(); };
  XPeer.prototype._acceptRtc = function (dc) {
    var self = this, conn = null, link = new RtcLink(dc, function (m) { if (m && m._x === 'hi') conn = self._hello(link, m); else if (conn) conn._rx(m); }, function () { if (conn && conn._link === link) conn._down(); });
  };

  /* guest side: find + dial the host over LAN and/or online, racing them in 'auto' */
  XPeer.prototype.connect = function (hostId, o) {
    var self = this, meta = (o && o.metadata) || lobbyMeta(), skey = 'xnet_sid_' + hostId, sid = null;
    try { sid = sessionStorage.getItem(skey); } catch (e) {}
    if (!sid) { sid = rid() + rid(); try { sessionStorage.setItem(skey, sid); } catch (e) {} }
    var c = new XConn(this, hostId, meta, sid); this._conns.push(c);
    c._hostId = hostId; c._t0 = Date.now(); this._dial(c, true);
    return c;
  };
  // the lobby told us this room exists (we were in it): the host's page may simply not be up yet
  function expectHost(hostId) { try { return sessionStorage.getItem('xmas_p2p_role') === 'guest' && sessionStorage.getItem('xmas_p2p_room') === codeOf(hostId); } catch (e) { return false; } }
  XPeer.prototype._redial = function (c) { var self = this; if (c._redialT) return; c._redialT = setTimeout(function () { c._redialT = null; if (!c._closed && !(c._link && c._link.up)) self._dial(c, !c.open); }, 600); };
  XPeer.prototype._dial = function (c, first) {
    var self = this, hostId = c._hostId, done = false, attempts = 0, fails = [];
    c._dialSeq = (c._dialSeq || 0) + 1; var mySeq = c._dialSeq;
    // only one link at a time says hello (otherwise the host would flip between the LAN and online links)
    var hiLink = null, spare = [];
    function sayHi(link) { hiLink = link; link.write({ _x: 'hi', to: hostId, sid: c.sid, from: self.id, meta: c.metadata, a: c._in }); }
    function hi(link) { if (done || c._closed || mySeq !== c._dialSeq) { link.close(); return; } if (!hiLink) sayHi(link); else spare.push(link); }
    function lost(link) { if (hiLink === link) { hiLink = null; spare = spare.filter(function (l) { return !l.dead; }); if (spare.length) sayHi(spare.shift()); } else spare = spare.filter(function (l) { return l !== link; }); }
    function onMsg(link) { return function (m) { if (!m) return; if (m._x === 'nf') { if (c._link !== link) { link.close(); lost(link); if (!done) { fails.push('notfound'); check(); } } return; } if (m._x === 'ok') { if (done && c._link !== link) { link.close(); return; } done = true; c._gone = 0; spare.forEach(function (l) { l.close(); }); spare = []; c._attach(link, m.a); XNet._status('guest', link.kind); } else if (c._link === link) c._rx(m); }; }
    function onDown(link) { return function (why) { lost(link); if (c._link === link) { c._down(); self._redial(c); } else if (!done) { fails.push(why); check(); } }; }
    function check() { if (!done && fails.length >= attempts && mySeq === c._dialSeq) {
        var code = fails.indexOf('code') >= 0 ? 'wrong-code' : 'peer-unavailable';
        if (first && !c.open && expectHost(hostId) && Date.now() - c._t0 < 12000) { self._redial(c); return; }   // host is still loading the same page
        if (first && !c.open) { var e = perr(code, code === 'wrong-code' ? 'That room code is not right on this Wi-Fi. Check the code on the host TV.' : (lanOk() && onlineOk() ? 'Host not found on this Wi-Fi or online. Check the room code and that the host is still hosting.' : lanOk() ? 'Host not found on this Wi-Fi. Both TVs must be on the same Wi-Fi network (not a guest network).' : 'Host not found online. Check the room code and the internet connection.')); c.emit('error', e); self.emit('error', e); }
        else if (fails.some(function (f) { return f === 'notfound' || f === 'code' || f === 'gone'; })) {
          // host TV is reachable but this room is gone (host changed page): confirm once, then follow
          c._gone = (c._gone || 0) + 1; if (c._gone >= 2) c._finish('nav'); else self._redial(c);
        } else self._redial(c);
      } }
    // LAN: cached address from the lobby, NSD discovery, then a /24 scan fallback
    if (lanOk()) {
      attempts++;
      findLan(hostId, function (addr) {
        if (done || c._closed) return;
        if (!addr) { fails.push('notfound'); check(); return; }
        var link = new LanGuestLink(addr, hostId, { sid: c.sid, name: c.metadata.name }, function (m) { onMsg(link)(m); }, function (why) { if (why === 'code') { lost(link); fails.push('code'); check(); return; } onDown(link)(why); });
        link._ready = function () { hi(link); setTimeout(function () { if (!done && !link.dead && c._link !== link && mySeq === c._dialSeq) { link.close(); lost(link); fails.push('timeout'); check(); } }, 6000); };
      });
    }
    if (onlineOk()) {
      attempts++;
      loadReal(function (err) {
        if (err || done || c._closed) { if (err && !done) { fails.push('online'); check(); } return; }
        self._realErr = function (t) { if (!done && mySeq === c._dialSeq) { fails.push(t); check(); } };
        var gp = self._real;
        var go = function () {
          var dc; try { dc = gp.connect(hostId, { reliable: true, serialization: 'json' }); } catch (e) { fails.push('online'); check(); return; }
          var link = new RtcLink(dc, function (m) { onMsg(link)(m); }, function () { onDown(link)('lost'); });
          link._ready = function () { hi(link); };
          var to = setTimeout(function () { if (!link.up && !link.dead) { link.close(); lost(link); fails.push('timeout'); check(); } }, 12000);
          self._realErr = function (t) { if (!link.up && !done && mySeq === c._dialSeq) { clearTimeout(to); link.dead = true; lost(link); fails.push(t); check(); } };
          dc.on('open', function () { clearTimeout(to); });
          dc.on('error', function () { clearTimeout(to); });
        };
        if (!gp || gp.destroyed) {
          gp = self._real = new RealPeer({ config: STUN, debug: 0 });
          gp.on('error', function (e) { if (e && (e.type === 'peer-unavailable' || e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error') && self._realErr) self._realErr(e.type === 'peer-unavailable' ? 'notfound' : 'online'); });
          gp.on('disconnected', function () { try { gp.reconnect(); } catch (x) {} });
          gp.on('open', go);
        } else if (gp.open) go(); else gp.on('open', go);
      });
    }
    if (!attempts) setTimeout(function () { var e = perr('network', 'No connection type available'); c.emit('error', e); self.emit('error', e); }, 0);
  };
  XPeer.prototype.destroy = function (why, now) {
    if (this.destroyed) return; this.destroyed = true; this.open = false;
    var reason = why || XNet._leaving || 'closed';
    this._conns.slice().forEach(function (c) { if (c._link && c._link.up) c._link.write({ _x: 'bye', why: reason }); });
    var self = this;
    setTimeout(function () { self._conns.slice().forEach(function (c) { c._finish(reason); }); }, 40);
    // page unload: timers never fire, so close the online socket right away (the goodbye is already queued ahead of it)
    this._stopLan(); if (this._real) { var r = this._real; if (now) { try { r.destroy(); } catch (e) {} } else setTimeout(function () { try { r.destroy(); } catch (e) {} }, 60); }
    allPeers = allPeers.filter(function (p) { return p !== self; });
    this.emit('close');
  };
  XPeer.prototype.disconnect = function () { this.disconnected = true; };
  XPeer.prototype.reconnect = function () { this.disconnected = false; };

  /* ---------- LAN host lookup ---------- */
  function codeOf(hostId) { var m = String(hostId).match(/(\d{4})$/); return m ? m[1] : ''; }
  function probe(addr, hostId, cb) { http('GET', 'http://' + addr + '/hello?probe=1&code=' + encodeURIComponent(codeOf(hostId) || hostId), '', function (st) { cb(st === 200); }); }
  function findLan(hostId, cb) {
    var finished = false, code = codeOf(hostId), cached = null;
    function fin(a) { if (finished) return; finished = true; clearInterval(iv); clearTimeout(to); if (a) try { sessionStorage.setItem('xnet_lan_' + code, a.split(':')[0]); } catch (e) {} cb(a); }
    try { cached = sessionStorage.getItem('xnet_lan_' + code); } catch (e) {}
    if (cached) [0, 1, 2, 3].forEach(function (k) { var a = cached + ':' + (47820 + k); probe(a, hostId, function (ok) { if (ok) fin(a); }); });
    try { AN.discoverStart(); } catch (e) {}
    var started = Date.now(), scanned = false;
    var iv = setInterval(function () {
      var list = []; try { list = JSON.parse(AN.discovered() || '[]'); } catch (e) {}
      for (var i = 0; i < list.length; i++) if (list[i].code === code || list[i].code === hostId) { fin(list[i].host + ':' + list[i].port); return; }
      if (!scanned && Date.now() - started > 1800 && AN.scanStart) { scanned = true; try { AN.scanStart(code || hostId); } catch (e) {} }
    }, 250);
    var to = setTimeout(function () { fin(null); }, 9000);
  }

  /* ---------- public helper ---------- */
  var XNet = window.XNet = {
    mode: mode, lan: !!AN, lanOk: lanOk, onlineOk: onlineOk,
    setMode: function (m) { try { localStorage.setItem(MODE_KEY, m); } catch (e) {} },
    label: function (m) { m = m || mode(); return m === 'lan' ? 'Local Wi-Fi only' : m === 'online' ? 'Online only' : (AN ? 'Auto (Wi-Fi + Online)' : 'Online'); },
    via: function (c) { return c && c.via === 'lan' ? 'Local Wi-Fi' : c && c.via === 'online' ? 'Online' : ''; },
    lastVia: '', _status: function (role, via) { XNet.lastVia = via; try { document.dispatchEvent(new CustomEvent('xnet:via', { detail: { role: role, via: via } })); } catch (e) {} },
    _leaving: null,
    leaving: function (why) { XNet._leaving = why; },
    Peer: XPeer, loadOnline: loadReal,
    conns: function () { var r = []; allPeers.forEach(function (p) { p._conns.forEach(function (c) { r.push({ me: p.id, host: p.isHost, peer: c.peer, open: c.open, via: c.via }); }); }); return r; }
  };
  window.Peer = XPeer;
  window.addEventListener('pagehide', function () { var w = XNet._leaving || 'nav'; allPeers.slice().forEach(function (p) { try { p.destroy(w, true); } catch (e) {} }); });
  // back/forward cache would bring the page back with dead connections: start it fresh instead
  window.addEventListener('pageshow', function (e) { if (e.persisted) location.reload(); });
})();
