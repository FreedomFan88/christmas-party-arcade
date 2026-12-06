/* xmas-ambient.js - one cheap ambient layer per page (Phase 3), behind the UI, pointer-events:none, transform/opacity
 * only, a handful of elements, no per-frame JS. Off switch shared by every page: localStorage xmas_ambient = '0'
 * -> html.no-ambient (also stops the hub snow/sleigh and the Say The Word snow). XAmbient.toggle() flips it.
 *   Color Cards: twinkling string lights along the top   Sets and Runs: swaying ornaments   Chain: twinkling stars
 *   Trivia Time: candy canes + gingerbread    hub / Say The Word: their own (snow + sleigh / glowing snow + sparkle) */
(function () {
  'use strict';
  if (window.XAmbient) return;
  var KEY = 'xmas_ambient';
  function on() { try { return localStorage.getItem(KEY) !== '0'; } catch (e) { return true; } }
  function apply() { document.documentElement.classList.toggle('no-ambient', !on()); }
  apply();
  window.XAmbient = {
    on: on,
    toggle: function () { try { localStorage.setItem(KEY, on() ? '0' : '1'); } catch (e) {} apply(); return on(); },
    label: function () { return '\u2728 Effects: ' + (on() ? 'On' : 'Off'); }
  };
  var CSS = '.xamb{position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:0;contain:strict;}' +
    'html.no-ambient .xamb{display:none!important;}' +
    '.xamb i{position:absolute;display:block;will-change:transform,opacity;}' +
    // Color Cards string lights: two bulb sets that swap brightness in steps (2 animated layers in total)
    '.xamb-lights{left:0;right:0;top:44px;height:34px;bottom:auto;}' +
    '.xamb-lights i{left:0;right:0;top:0;height:34px;background-repeat:repeat-x;background-size:120px 34px;}' +
    '.xamb-lights i.a{animation:xaTw 1.6s steps(2,jump-none) infinite alternate;}' +
    '.xamb-lights i.b{background-position:60px 0;animation:xaTw 1.6s steps(2,jump-none) infinite alternate-reverse;}' +
    '@keyframes xaTw{from{opacity:.35}to{opacity:1}}' +
    // Sets and Runs ornaments: hang from the top edge, sway with rotate()
    '.xamb-orn i{top:-4px;width:34px;height:96px;transform-origin:50% 0;animation:xaSway 4.2s ease-in-out infinite alternate;}' +
    '@keyframes xaSway{from{transform:rotate(-7deg)}to{transform:rotate(7deg)}}' +
    // Chain stars: twinkle by scale + opacity
    '.xamb-stars i{width:30px;height:30px;filter:drop-shadow(0 0 6px rgba(255,240,170,.9));animation:xaStar 3s ease-in-out infinite alternate;}' +
    '@keyframes xaStar{from{transform:scale(.55);opacity:.35}to{transform:scale(1);opacity:.95}}' +
    // Trivia: candy canes + gingerbread bob gently in the bottom corners
    '.xamb-cane i{bottom:8px;width:58px;height:88px;animation:xaBob 3.4s ease-in-out infinite alternate;}' +
    '@keyframes xaBob{from{transform:translateY(0) rotate(-3deg)}to{transform:translateY(-7px) rotate(3deg)}}' +
    '@media (prefers-reduced-motion:reduce){.xamb i{animation:none!important}}';
  function svg(s) { return 'url("data:image/svg+xml,' + encodeURIComponent(s) + '")'; }
  var BULBS = function (cols) {
    var g = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 34"><path d="M0 6 Q30 18 60 6 T120 6" stroke="#1d3b22" stroke-width="2" fill="none"/>';
    [[15, cols[0]], [45, cols[1]], [75, cols[2]], [105, cols[3]]].forEach(function (b) {
      g += '<rect x="' + (b[0] - 3) + '" y="9" width="6" height="5" fill="#556"/><ellipse cx="' + b[0] + '" cy="20" rx="5.5" ry="8" fill="' + b[1] + '"/><ellipse cx="' + (b[0] - 1.6) + '" cy="17" rx="1.6" ry="2.6" fill="#fff" opacity=".6"/>';
    });
    return svg(g + '</svg>');
  };
  function orn(c) { return svg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 34 96"><path d="M17 0v58" stroke="#d9b45a" stroke-width="1.5"/><rect x="12" y="56" width="10" height="7" rx="1.5" fill="#d9b45a"/><circle cx="17" cy="77" r="15" fill="' + c + '"/><path d="M4 74q13 6 26 0" stroke="#fff" stroke-opacity=".55" stroke-width="2" fill="none"/><circle cx="11" cy="71" r="3.5" fill="#fff" opacity=".55"/></svg>'); }
  var STAR = svg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><path d="M10 0l2.2 7.8L20 10l-7.8 2.2L10 20l-2.2-7.8L0 10l7.8-2.2z" fill="#fff6c8"/></svg>');
  var CANE = svg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 46 70"><defs><pattern id="p" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="10" height="10" fill="#fff"/><rect width="5" height="10" fill="#e3172e"/></pattern></defs><path d="M30 68V20a10 10 0 0 0-20 0" stroke="#7a0a14" stroke-width="10" fill="none" stroke-linecap="round"/><path d="M30 68V20a10 10 0 0 0-20 0" stroke="url(#p)" stroke-width="7" fill="none" stroke-linecap="round"/></svg>');
  var GINGER = svg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 46 70"><g fill="#b8692e" stroke="#6b3412" stroke-width="1.5"><circle cx="23" cy="14" r="10"/><path d="M12 26h22l9 10-5 4-6-5v12l7 15-6 3-8-13-8 13-6-3 7-15V35l-6 5-5-4z"/></g><g fill="#fff"><circle cx="19" cy="12" r="1.6"/><circle cx="27" cy="12" r="1.6"/><circle cx="23" cy="32" r="1.6"/><circle cx="23" cy="39" r="1.6"/></g><path d="M18 17q5 4 10 0" stroke="#fff" stroke-width="1.5" fill="none"/></svg>');
  function layer(host, cls, before) {
    if (!host || host.querySelector(':scope > .xamb')) return null;
    var d = document.createElement('div'); d.className = 'xamb ' + cls; d.setAttribute('aria-hidden', 'true');
    host.insertBefore(d, before || host.firstChild); return d;
  }
  function item(d, css) { var i = document.createElement('i'); i.style.cssText = css; d.appendChild(i); return i; }
  function build() {
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    var page = (location.pathname.split('/').pop() || 'index.html').toLowerCase(), q = location.search, d;
    if (page === 'uno.html') {
      var ri = document.getElementById('ring-inner');   // above the table art + ice rings, below every card / pod / HUD
      d = layer(document.getElementById('table'), 'xamb-lights', ri ? ri.nextSibling : null);
      if (d) { item(d, 'background-image:' + BULBS(['#ff3b3b', '#ffd84a', '#33dd66', '#44aaff'])).className = 'a'; item(d, 'background-image:' + BULBS(['#ff8a3d', '#ff4fd8', '#a0f', '#fff'])).className = 'b'; }
    } else if (page === 'phase10.html' || page === 'sequence.html') {
      var stage = document.getElementById('stage'), cv = document.getElementById('snow');
      d = layer(stage, page === 'phase10.html' ? 'xamb-orn' : 'xamb-stars', cv ? cv.nextSibling : null);
      if (!d) return;
      if (page === 'phase10.html') ['#e3172e', '#f0c24a', '#1fa25a', '#3a8bff', '#c03cff', '#e3172e'].forEach(function (c, k) {
        item(d, 'left:' + [4, 13, 22, 76, 85, 94][k] + '%;height:' + [96, 80, 104, 88, 100, 78][k] + 'px;background:' + orn(c) + ' center bottom/34px 96px no-repeat;animation-delay:-' + (k * 0.7).toFixed(1) + 's;animation-duration:' + (3.6 + k * 0.35).toFixed(2) + 's');
      });
      else [[6, 8], [16, 22], [30, 6], [70, 9], [84, 20], [94, 7], [10, 40], [90, 44]].forEach(function (p, k) {
        item(d, 'left:' + p[0] + '%;top:' + p[1] + '%;background:' + STAR + ' center/contain no-repeat;animation-delay:-' + (k * 0.45).toFixed(2) + 's;animation-duration:' + (2.4 + (k % 3) * 0.6).toFixed(1) + 's');
      });
    } else if (page === 'index.html' && /game=trouble/.test(q)) {
      var t = document.getElementById('scr-title') || document.querySelector('.screen');
      d = layer(t ? t.parentNode : document.body, 'xamb-cane', t); if (!d) return;
      [['left:1.5%', CANE, 0], ['left:5.5%', GINGER, 1], ['right:5.5%', GINGER, 2], ['right:1.5%', CANE, 3]].forEach(function (x) {
        item(d, x[0] + ';background:' + x[1] + ' center/contain no-repeat;animation-delay:-' + (x[2] * 0.8) + 's');
      });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();
