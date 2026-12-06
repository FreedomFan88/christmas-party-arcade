// Test-only PeerJS stand-in (same API surface the pages use). Injected by the harness only; never shipped.
(function () {
  var URL = window.__RELAY || 'ws://127.0.0.1:9555';
  function Em() { this._h = {}; }
  Em.prototype.on = function (e, f) { (this._h[e] = this._h[e] || []).push(f); return this; };
  Em.prototype.off = function (e, f) { this._h[e] = (this._h[e] || []).filter(function (x) { return x !== f; }); };
  Em.prototype.emit = function (e) { var a = [].slice.call(arguments, 1), self = this; (this._h[e] || []).slice().forEach(function (f) { try { f.apply(self, a); } catch (x) { setTimeout(function () { throw x; }); } }); };
  function FakePeer(id, opts) { if (typeof id === 'object') { opts = id; id = null; } Em.call(this); var self = this; this.open = false; this.destroyed = false; this.disconnected = false; this._c = {}; this._pend = {};
    this.ws = new WebSocket(URL);
    this.ws.onopen = function () { self.ws.send(JSON.stringify({ t: 'reg', id: id })); };
    this.ws.onmessage = function (ev) { var m = JSON.parse(ev.data);
      if (m.t === 'open') { self.id = m.id; self.open = true; self.emit('open', m.id); }
      else if (m.t === 'err') { var er = new Error(m.type); er.type = m.type; if (m.to && self._pend) Object.keys(self._pend).forEach(function (r) { var dc = self._pend[r]; if (dc.peer === m.to) { delete self._pend[r]; dc.emit('error', er); } }); self.emit('error', er); }
      else if (m.t === 'inc') { var dc = new FakeConn(self, m.from, m.meta); dc._cid = m.c; self._c[m.c] = dc; self.emit('connection', dc); setTimeout(function () { dc.open = true; dc.emit('open'); }, 5); }
      else if (m.t === 'conned') { var dc2 = self._pend[m.ref]; if (!dc2) return; delete self._pend[m.ref]; dc2._cid = m.c; self._c[m.c] = dc2; dc2.open = true; dc2.emit('open'); }
      else if (m.t === 'd') { var dc3 = self._c[m.c]; if (dc3) dc3.emit('data', m.d); }
      else if (m.t === 'close') { var dc4 = self._c[m.c]; if (dc4) { delete self._c[m.c]; dc4.open = false; dc4.emit('close'); } }
    };
    this.ws.onclose = function () { self.open = false; self.disconnected = true; Object.keys(self._c).forEach(function (k) { var d = self._c[k]; d.open = false; d.emit('close'); }); self._c = {}; self.emit('disconnected'); };
  }
  FakePeer.prototype = Object.create(Em.prototype);
  FakePeer.prototype.connect = function (to, o) { var dc = new FakeConn(this, to, o && o.metadata), ref = Math.random().toString(36).slice(2); this._pend[ref] = dc; var self = this;
    var go = function () { self.ws.send(JSON.stringify({ t: 'conn', to: to, ref: ref, meta: o && o.metadata })); };
    if (this.ws.readyState === 1 && this.open) go(); else this.on('open', go); return dc; };
  FakePeer.prototype.destroy = function () { this.destroyed = true; try { this.ws.close(); } catch (e) {} };
  FakePeer.prototype.disconnect = function () { this.destroy(); };
  FakePeer.prototype.reconnect = function () {};
  FakePeer.prototype.__kill = function () { this.ws.send(JSON.stringify({ t: 'kill' })); };
  function FakeConn(p, peer, meta) { Em.call(this); this._p = p; this.peer = peer; this.metadata = meta; this.open = false; }
  FakeConn.prototype = Object.create(Em.prototype);
  FakeConn.prototype.send = function (d) { if (!this.open) return; this._p.ws.send(JSON.stringify({ t: 'd', c: this._cid, d: JSON.parse(JSON.stringify(d)) })); };
  FakeConn.prototype.close = function () { if (this._cid && this.open) this._p.ws.send(JSON.stringify({ t: 'close', c: this._cid })); this.open = false; var s = this; setTimeout(function () { s.emit('close'); }, 0); };
  window.__FakePeer = FakePeer;
})();
