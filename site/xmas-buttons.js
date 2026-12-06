/* vc24: canvas roundRect for older TV WebViews (Chrome < 99): Say The Word's home Santa and Sets and Runs threw every frame there */
if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, radii) {
    var r = Array.isArray(radii) ? radii[0] : (radii || 0); r = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
    this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath(); return this;
  };
}
/* xmas-buttons.js - shared festive buttons for every mode (Phase 3, the user 9:08/9:09).
 * One bundled rounded display font (Fredoka, OFL, local file), cream text with a gold edge + soft frost glow,
 * three frame variants (primary = velvet red + gold ribbon, secondary = frosted glass + snowy cap, danger = deep
 * cranberry + candy-cane band), holly sprigs on the corners, a bulb string that twinkles on the FOCUSED button only.
 * Decorations are background layers / one pseudo-element inside the button's own box: no layout change, no overlap.
 * Classification runs once per button (MutationObserver, batched per frame); nothing animates per frame in JS.
 * Opt out: html.no-xbtn, or class "xb-skip" on a button. */
(function () {
  'use strict';
  if (window.__XBTN) return; window.__XBTN = 1;
  var HOLLY = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Cpath d='M2 22c5 1 8-1 10-4 1 4 4 6 8 6-3 2-4 6-3 10-3-3-8-4-12-3 1-3 0-6-3-9z' fill='%2322a04c' stroke='%23063a18' stroke-width='1.8'/%3E%3Cpath d='M22 2c-1 5 1 8 4 10-4 1-6 4-6 8 2-3 6-4 10-3-3-3-4-8-3-12-3 1-6 0-5-3z' fill='%231a8a40' stroke='%23063a18' stroke-width='1.8'/%3E%3Ccircle cx='16' cy='17' r='4.6' fill='%23ff2236' stroke='%23600' stroke-width='1.3'/%3E%3Ccircle cx='23' cy='22' r='4' fill='%23e8102a' stroke='%23600' stroke-width='1.3'/%3E%3Ccircle cx='22' cy='13.5' r='3.6' fill='%23ff3d4f' stroke='%23600' stroke-width='1.3'/%3E%3Ccircle cx='14.6' cy='15.4' r='1.4' fill='%23fff' opacity='.85'/%3E%3C/svg%3E";
  var SNOW = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 14' preserveAspectRatio='none'%3E%3Cpath d='M0 0h120v5c-6 0-7 6-13 6s-6-5-12-5-7 7-14 7-6-6-12-6-8 5-14 5-6-6-12-6-7 7-14 7S22 6 16 6 8 11 0 9z' fill='%23f4fbff'/%3E%3Cpath d='M0 0h120v2.6c-5 0-8 3-14 3S96 3 90 3 79 6 72 6 62 3 56 3 45 6 38 6 28 3 22 3 9 6 0 5z' fill='%23ffffff'/%3E%3C/svg%3E";
  var BULBS = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 12'%3E%3Cpath d='M0 2q16 5 32 0t32 0' stroke='%23324' stroke-width='1.2' fill='none'/%3E%3Cellipse cx='8' cy='7' rx='3' ry='4' fill='%23ff4a4a'/%3E%3Cellipse cx='24' cy='7' rx='3' ry='4' fill='%23ffd84a'/%3E%3Cellipse cx='40' cy='7' rx='3' ry='4' fill='%2340d070'/%3E%3Cellipse cx='56' cy='7' rx='3' ry='4' fill='%2350b0ff'/%3E%3C/svg%3E";
  // icicle-hung snow cap with tiny bulbs along the top edge
  var CAP = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 22' preserveAspectRatio='none'%3E%3Cpath d='M0 0h120v8c-4 0-5 3-8 3l-1 8-2-8c-4 0-5-3-9-3s-5 4-10 4l-1 6-2-6c-5 0-6-4-11-4s-6 3-10 3l-1 9-2-9c-4 0-6-3-10-3s-6 4-11 4l-1 6-2-6c-5 0-6-4-10-4s-5 3-9 3L1 19 0 11z' fill='%23ffffff' stroke='%23a9d4f2' stroke-width='.8'/%3E%3C/svg%3E";
  var LIGHTS = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 10'%3E%3Cpath d='M0 2q12 4 24 0t24 0' stroke='%231d3b22' stroke-width='1' fill='none'/%3E%3Cellipse cx='6' cy='6' rx='2.6' ry='3.4' fill='%23ff3b3b' stroke='%23700' stroke-width='.6'/%3E%3Cellipse cx='18' cy='6' rx='2.6' ry='3.4' fill='%23ffd84a' stroke='%23860' stroke-width='.6'/%3E%3Cellipse cx='30' cy='6' rx='2.6' ry='3.4' fill='%2333dd66' stroke='%23063' stroke-width='.6'/%3E%3Cellipse cx='42' cy='6' rx='2.6' ry='3.4' fill='%2344aaff' stroke='%23036' stroke-width='.6'/%3E%3C/svg%3E";
  var H = 'html:not(.no-xbtn) ';
  var CANE = 'repeating-linear-gradient(45deg,#ffffff 0 5px,#e3172e 5px 10px)';
  var RIBBON = 'linear-gradient(180deg,#fff3b8 0%,#f0c24a 30%,#b07a16 52%,#e8b440 72%,#fff0a8 100%)';
  var CSS = "@font-face{font-family:'XmasBtn';src:url('fonts/xmas-btn.woff') format('woff');font-weight:400 900;font-display:block;}" +
  // typography: bold cream with a dark outline + warm gold glow
  H + ".xb," + H + ".xbt{font-family:'XmasBtn','Fredoka','Arial Rounded MT Bold','Trebuchet MS',sans-serif!important;font-weight:650!important;letter-spacing:.035em;}" +
  H + ".xb{color:#fff6dc!important;text-shadow:-1.5px -1.5px 0 #2a0505,1.5px -1.5px 0 #2a0505,-1.5px 1.5px 0 #2a0505,1.5px 1.5px 0 #2a0505,0 -1.5px 0 #2a0505,0 1.5px 0 #2a0505,-1.5px 0 0 #2a0505,1.5px 0 0 #2a0505,0 3px 3px rgba(0,0,0,.6),0 0 10px rgba(255,205,90,.45)!important;}" +
  H + ".xb.xb-sm{text-shadow:-1px -1px 0 #2a0505,1px -1px 0 #2a0505,-1px 1px 0 #2a0505,1px 1px 0 #2a0505,0 2px 2px rgba(0,0,0,.6)!important;letter-spacing:.02em;}" +
  H + ".xb.xb-tight," + H + ".xbt.xb-tight{letter-spacing:0;}" +
  // small value chips inside a button (e.g. Say The Word "Level Speeds  Default") keep their own dark-on-gold text
  H + ".xb :is(.set-sum,[class*=badge],[class*=chip],[class*=pill]){color:#3a1a00!important;text-shadow:none!important;position:relative;z-index:3;}" +
  H + ".xb{isolation:isolate;overflow:visible!important;}" +
  // fills: velvet red / pine green / cranberry, with a gold bevel line just inside the frame (inset shadows: no layout change)
  H + ".xb.xb-primary{background:radial-gradient(130% 90% at 50% 0%,rgba(255,190,190,.35),rgba(255,255,255,0) 55%),repeating-linear-gradient(90deg,rgba(0,0,0,.05) 0 2px,rgba(255,255,255,.03) 2px 4px),linear-gradient(180deg,#d8152f 0%,#a00c22 55%,#6a0515 100%)!important;}" +
  H + ".xb.xb-secondary{background:radial-gradient(130% 90% at 50% 0%,rgba(200,255,210,.28),rgba(255,255,255,0) 55%),linear-gradient(180deg,#249152 0%,#14673a 55%,#0a3f22 100%)!important;}" +
  H + ".xb.xb-danger{background:radial-gradient(130% 90% at 50% 0%,rgba(255,200,200,.22),rgba(255,255,255,0) 55%),linear-gradient(180deg,#7d0d1e 0%,#560814 100%)!important;}" +
  H + ".xb:not(.xb-art){border-color:#f2c75a!important;box-shadow:0 0 0 2px #6b3f05,0 5px 12px rgba(0,0,0,.55),inset 0 0 0 calc(var(--xf,5px) + 2.5px) #f6cf63,inset 0 0 0 calc(var(--xf,5px) + 3.5px) #7a4a08,inset 0 -8px 12px rgba(0,0,0,.28)!important;}" +
  // picture buttons (hub game tiles, already painted with holly/snow): no box frame (it would draw a rectangle around a
  // pill picture), a string of bulbs over the top edge and a gold glow that follows the picture's own shape when focused
  H + ".xb.xb-art{box-shadow:none!important;}" +
  H + ".xb.xb-art::before{display:none!important;}" +
  H + ".xb.xb-art.xb-pa::after{background:url(\"" + HOLLY + "\") left center/calc(var(--xbs,24px) * 1.25) calc(var(--xbs,24px) * 1.25) no-repeat,url(\"" + HOLLY + "\") right center/calc(var(--xbs,24px) * 1.25) calc(var(--xbs,24px) * 1.25) no-repeat,url(\"" + LIGHTS + "\") center 1px/calc(var(--xbc,10px) * 4.4) var(--xbc,10px) repeat-x!important;}" +
  H + ".xb.xb-art:is(.focused,.focus,:focus-visible){box-shadow:none!important;transform:none;}" +   /* the page's own picture highlight stays; a drop-shadow filter on a big picture cost ~60 ms a focus move at 4x */
  // thick frame ring (::before, masked to a ring that follows the rounded corners): candy cane or gold ribbon
  H + ".xb.xb-pb::before{content:'';position:absolute;inset:0;border-radius:inherit;padding:var(--xf,5px);pointer-events:none;z-index:1;" +
    "-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;background:" + CANE + ";box-shadow:none;}" +
  H + ".xb.xb-secondary.xb-pb::before," + H + ".xb.xb-art.xb-pb::before{background:" + RIBBON + ";}" +
  H + ".xb.xb-danger.xb-pb::before{background:repeating-linear-gradient(45deg,#ffffff 0 4px,#b3122a 4px 8px);}" +
  H + ".xb:not(.xb-pb){box-shadow:0 0 0 2px #6b3f05,0 5px 12px rgba(0,0,0,.55),inset 0 0 0 var(--xf,5px) #e9b949,inset 0 0 0 calc(var(--xf,5px) + 1.5px) #7a4a08!important;}" +
  // holly + berries on two corners, snow cap with icicles and tiny bulbs on top (::after, sticks out a little: no layout change)
  H + ".xb.xb-pa::after{content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:2;opacity:1;animation:none;" +
    "background:url(\"" + HOLLY + "\") left top/var(--xbs,24px) var(--xbs,24px) no-repeat,url(\"" + HOLLY + "\") right bottom/var(--xbs,24px) var(--xbs,24px) no-repeat," +
    "url(\"" + LIGHTS + "\") center 0/calc(var(--xbc,10px) * 3.6) calc(var(--xbc,10px) * .8) repeat-x," +
    "url(\"" + CAP + "\") center 0/calc(100% - 14px) calc(var(--xbc,10px) * .9) no-repeat;}" +
  H + ".xb.xb-pa.xb-mini::after{background:url(\"" + HOLLY + "\") left top/var(--xbs,16px) var(--xbs,16px) no-repeat,url(\"" + LIGHTS + "\") center 0/calc(var(--xbc,6px) * 3.2) calc(var(--xbc,6px) * .8) repeat-x,url(\"" + CAP + "\") center 0/calc(100% - 12px) var(--xbc,6px) no-repeat;}" +
  // focus / pressed: bright gold glow + gentle scale; the bulbs twinkle on the FOCUSED button only (steps, no per-frame JS)
  H + ".xb:is(.focused,.focus,:focus-visible){color:#fff!important;transform:scale(1.045);z-index:3;" +
    "box-shadow:0 0 0 3px #fff2a8,0 0 0 6px #e0a826,0 0 26px 6px rgba(255,214,90,.85),inset 0 0 0 calc(var(--xf,5px) + 2.5px) #fff0a0,inset 0 0 0 calc(var(--xf,5px) + 3.5px) #7a4a08!important;}" +
  H + ".xb.xb-pa:is(.focused,.focus,:focus-visible)::after{animation:xbTwinkle .9s steps(2,jump-none) infinite alternate;}" +
  "@keyframes xbTwinkle{from{filter:brightness(.85)}to{filter:brightness(1.45) saturate(1.3)}}" +
  /* vc23 press feel: the press is a Web Animation of the button's own `scale` (see PRESS below); while it runs the drop shadow is lighter */
  H + ".xb.xb-pressing:not(.xb-art){box-shadow:0 0 0 2px #6b3f05,0 2px 5px rgba(0,0,0,.4),inset 0 0 0 calc(var(--xf,5px) + 2.5px) #f6cf63,inset 0 0 0 calc(var(--xf,5px) + 3.5px) #7a4a08!important;}" +
  H + ".xb.xb-pressing:not(.xb-art):is(.focused,.focus,:focus-visible){box-shadow:0 0 0 3px #fff2a8,0 0 0 6px #e0a826,0 0 14px 3px rgba(255,214,90,.7),inset 0 0 0 calc(var(--xf,5px) + 2.5px) #fff0a0,inset 0 0 0 calc(var(--xf,5px) + 3.5px) #7a4a08!important;}" +
  "html.no-ambient .xb.xb-pa::after{animation:none!important;}";
  var st = document.createElement('style'); st.id = 'xmas-buttons-css'; st.textContent = CSS;
  (document.head || document.documentElement).appendChild(st);

  var SEL = 'button, .btn, [role=button]';
  var SKIP = '.card, .hand-card, .xb-skip, .mini-card, [data-card]';
  var FONT_ONLY = '.wild-opt, .code-dig, .p-card, .pile-btn, .r-btn, .opt-row';
  function variant(el, txt) {
    var c = (typeof el.className === 'string' ? el.className : '') + ' ' + (el.id || '');
    if (/leave|close room|quit|exit|solo|reset|give up|forfeit|delete|clear|^back to /i.test(txt) || /danger|btn-red/i.test(c)) return 'danger';
    if (/hud-btn|small-btn|btn-small|opt/i.test(c)) return 'secondary';
    if (/primary|gold|green|btn-pop|start/i.test(c) || /^(start|play|connect|host|join|next level|resume|ready|lay down|add to|uno!|jump in|discard|pop|i'm ready|play again|save)\b/i.test(txt)) return 'primary';
    return 'secondary';
  }
  function classify(el) {
    if (el.__xb || el.nodeType !== 1) return; el.__xb = 1;
    if (el.matches(SKIP) || el.closest('.card')) return;
    var txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
    var h0 = el.offsetHeight, w0 = el.offsetWidth;
    if (!txt && !el.querySelector('img,svg')) return;
    if ((!txt || /^[^\w]{1,3}$/.test(txt)) && !el.matches(FONT_ONLY) && h0 && (w0 < 28 || h0 < 24)) return;   // tiny icon dots keep their look
    if (el.matches(FONT_ONLY)) el.classList.add('xbt');
    else {
      var cs = getComputedStyle(el), art = /url\(/.test(cs.backgroundImage) || !!el.querySelector('img');
      el.classList.add('xb', art ? 'xb-art' : 'xb-' + variant(el, txt));
      var pa = getComputedStyle(el, '::after').content === 'none', pb = getComputedStyle(el, '::before').content === 'none';
      if (pa) el.classList.add('xb-pa'); if (pb) el.classList.add('xb-pb');
      if ((pa || pb) && cs.position === 'static') el.style.position = 'relative';
    }
    fit(el, h0, w0);
  }
  // never change the layout: wider letters must not wrap, grow, or overflow
  var ro = window.ResizeObserver ? new ResizeObserver(function (es) {
    es.forEach(function (e) { var el = e.target; if (!el.offsetWidth) return; ro.unobserve(el);
      var cls = ['xb', 'xbt', 'xb-art', 'xb-primary', 'xb-secondary', 'xb-danger'].filter(function (c) { return el.classList.contains(c); });
      cls.forEach(function (c) { el.classList.remove(c); }); var h = el.offsetHeight, w = el.offsetWidth;   // its size in the page's own style
      cls.forEach(function (c) { el.classList.add(c); }); fit(el, h, w); });
  }) : null;
  function deco(el, h) {
    el.style.setProperty('--xf', Math.max(3, Math.min(7, Math.round(h * 0.11))) + 'px');       // frame thickness
    el.style.setProperty('--xbs', Math.max(15, Math.min(30, Math.round(h * 0.55))) + 'px');    // holly sprig
    el.style.setProperty('--xbc', Math.max(5, Math.min(13, Math.round(h * 0.22))) + 'px');     // snow cap
    if (h < 44 || el.offsetWidth < 70) el.classList.add('xb-mini');
    if ((parseFloat(getComputedStyle(el).fontSize) || 16) < 16) el.classList.add('xb-sm');
  }
  function fit(el, h0, w0) {
    if (!h0 || !w0) { if (ro) ro.observe(el); return; }   // hidden right now: check the first time it is shown
    deco(el, h0);
    var over = function () { return el.offsetHeight > h0 + 1 || el.offsetWidth > w0 + 1 || el.scrollWidth > el.clientWidth + 1; };
    if (!over()) return;
    el.classList.add('xb-tight'); if (!over()) return;
    var fs = parseFloat(getComputedStyle(el).fontSize) || 16;
    for (var i = 0; i < 4 && over(); i++) { fs *= 0.93; el.style.setProperty('font-size', fs.toFixed(1) + 'px', 'important'); }
  }
  var pending = [], sched = false;
  function flush() { sched = false; var l = pending; pending = []; for (var i = 0; i < l.length; i++) { try { classify(l[i]); } catch (e) {} } }
  function queue(root) {
    if (!root || root.nodeType !== 1) return;
    if (root.matches && root.matches(SEL)) pending.push(root);
    var l = root.querySelectorAll ? root.querySelectorAll(SEL) : []; for (var i = 0; i < l.length; i++) if (!l[i].__xb) pending.push(l[i]);
    if (!sched && pending.length) { sched = true; requestAnimationFrame(flush); }
  }
  function start() {
    var go = function () { queue(document.body); new MutationObserver(function (ms) { for (var i = 0; i < ms.length; i++) for (var j = 0; j < ms[i].addedNodes.length; j++) queue(ms[i].addedNodes[j]); }).observe(document.body, { childList: true, subtree: true }); };
    // measure after the font is in, so the no-layout-change check sees the real widths
    if (document.fonts && document.fonts.load) document.fonts.load("650 20px XmasBtn").then(go, go); else go();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  // D-pad focus inside a scrolling modal: keep the focused control in view (pages that never call el.focus() on TV too)
  function keepInView(el) {
    try { for (var e = el && el.parentElement; e && e !== document.body; e = e.parentElement) { var o = getComputedStyle(e).overflowY; if ((o === 'auto' || o === 'scroll') && e.scrollHeight > e.clientHeight + 2) { el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); return; } } } catch (x) {}
  }
  document.addEventListener('focusin', function (e) { keepInView(e.target); }, true);
  function wrapSetFocus() { var f = window.setFocus; if (typeof f === 'function' && !f.__xv) { var w = function (el) { var r = f.apply(this, arguments); keepInView(el); return r; }; w.__xv = 1; window.setFocus = w; } }
  window.addEventListener('load', wrapSetFocus); setTimeout(wrapSetFocus, 1500);

  // ---- vc23 press feel (the user 10:47: "too hard/stiff"): light, instant, only the pressed button moves
  var PRESS = { depth: 0.97, downMs: 45, upMs: 140, ease: 'cubic-bezier(.34,1.56,.64,1)', dedupeMs: 80 };
  var HAS_SCALE = !!(document.documentElement.style && 'scale' in document.documentElement.style);
  var PSEL = 'button, .btn, .f-item, .lvl, [role=button]', _pl = null, _pt = 0;
  function focusedEl() { return document.querySelector('.f-item.focused, .btn.focus, .lvl.focus, .bgsel.focus, .focused') || document.activeElement; }
  function pressFx(el) {
    if (!el || el.nodeType !== 1 || !el.matches || !el.matches(PSEL) || el.matches(SKIP) || el.closest('.card') || el.disabled) return;
    var now = performance.now(); if (el === _pl && now - _pt < PRESS.dedupeMs) return; _pl = el; _pt = now;   // keydown + click of one press
    if (el.__xpa) { try { el.__xpa.cancel(); } catch (e) {} }
    el.classList.add('xb-pressing');
    var done = function () { if (el.__xpa === a) { el.classList.remove('xb-pressing'); el.__xpa = null; } }, a = null;
    if (HAS_SCALE && el.animate) {
      a = el.animate([{ scale: '1', easing: 'cubic-bezier(.3,0,.6,1)' }, { scale: String(PRESS.depth), offset: PRESS.downMs / (PRESS.downMs + PRESS.upMs), easing: PRESS.ease }, { scale: '1' }],
        { duration: PRESS.downMs + PRESS.upMs });
      a.id = 'xb-press'; el.__xpa = a; a.onfinish = a.oncancel = done;
    } else { a = {}; el.__xpa = a; setTimeout(done, PRESS.downMs + PRESS.upMs); }   // old WebView: lighter shadow flash only
  }
  window.XmasPress = { fx: pressFx, P: PRESS };
  document.addEventListener('keydown', function (e) { if (!e.repeat && (e.key === 'Enter' || e.keyCode === 13 || e.keyCode === 23)) pressFx(focusedEl()); }, true);
  document.addEventListener('pointerdown', function (e) { var b = e.target && e.target.closest && e.target.closest(PSEL); if (b) pressFx(b); }, true);
  // native OK on the TV arrives as App.activateFocused() (no keydown): show the press first, then run the action, same task
  function wrapApp() { var A = window.App; if (A && typeof A.activateFocused === 'function' && !A.activateFocused.__xp) {
      var o = A.activateFocused, w = function () { pressFx(focusedEl()); return o.apply(this, arguments); }; w.__xp = 1; A.activateFocused = w; } }
  window.addEventListener('load', wrapApp); setTimeout(wrapApp, 600); setTimeout(wrapApp, 2000); setTimeout(wrapApp, 5000);
  window.XBtn = { refresh: function (el) { if (el) { el.__xb = 0; queue(el); } } };
})();
