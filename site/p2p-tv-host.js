/**
 * p2p-tv-host.js — Choosing Screen P2P Lobby, Auto-Launch, and Trivia Time P2P Bridge.
 * Uses PeerJS + Google STUN servers (stun..stun4) with dual-CDN fallback.
 */
(function () {
  'use strict';

  var ROLE_KEY = 'xmas_p2p_role';
  var ROOM_KEY = 'xmas_p2p_room';
  var SEAT_KEY = 'xmas_p2p_seat';
  var COUNT_KEY = 'xmas_p2p_count';
  var NAMES_KEY = 'xmas_p2p_names';
  var LATE_KEY = 'xmas_p2p_late';
  var PEERJS_CDNS = [
    'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js',
    'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js'
  ];
  var STUN_CFG = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
      { urls: 'stun:stun3.l.google.com:19302' },
      { urls: 'stun:stun4.l.google.com:19302' }
    ]
  };

  var GAME_URLS = {
    'btn-title-sayword': 'saytheword.html',
    'btn-title-play': 'index.html?game=trouble',
    'btn-title-uno': 'uno.html',
    'btn-title-seq': 'sequence.html',
    'btn-title-phase10': 'phase10.html'
  };


  var PROFILES_LOCAL_KEY = 'xmas_player_profiles';
  var PROFILES_P2P_KEY = 'xmas_p2p_profiles';
  var AVATARS = [
    { id: 'santa',      emoji: '🎅', label: 'Santa',      bg: '#c62828' },
    { id: 'elf',        emoji: '🧝', label: 'Elf',        bg: '#2e7d32' },
    { id: 'reindeer',   emoji: '🦌', label: 'Reindeer',   bg: '#8d4e1f' },
    { id: 'snowman',    emoji: '⛄', label: 'Snowman',    bg: '#0277bd' },
    { id: 'ginger',     emoji: '🍪', label: 'Ginger',     bg: '#a15a1c' },
    { id: 'penguin',    emoji: '🐧', label: 'Penguin',    bg: '#283593' },
    { id: 'polar',      emoji: '🐻‍❄️', label: 'Polar',      bg: '#00838f' },
    { id: 'angel',      emoji: '👼', label: 'Angel',      bg: '#ad1457' },
    { id: 'nutcracker', emoji: '💂', label: 'Soldier',    bg: '#6a1b9a' },
    { id: 'tree',       emoji: '🎄', label: 'Tree',       bg: '#1b5e20' },
    { id: 'star',       emoji: '🌟', label: 'Star',       bg: '#f57f17' },
    { id: 'gift',       emoji: '🎁', label: 'Gift',       bg: '#d81b60' },
    { id: 'mrsclaus',   emoji: '🤶', label: 'Mrs Claus',  bg: '#b71c1c' },
    { id: 'candy',      emoji: '🍬', label: 'Candy',      bg: '#ad1457' },
    { id: 'bell',       emoji: '🔔', label: 'Bell',       bg: '#ef6c00' },
    { id: 'sleigh',     emoji: '🛷', label: 'Sleigh',     bg: '#5d4037' },
    { id: 'stocking',   emoji: '🧦', label: 'Stocking',   bg: '#2e7d32' },
    { id: 'monster',    emoji: '👹', label: 'Grinchy',    bg: '#1b5e20' }
  ];

  function emptyProfiles() {
    return [
      { name: '', avatar: '', photo: '' },
      { name: '', avatar: '', photo: '' },
      { name: '', avatar: '', photo: '' },
      { name: '', avatar: '', photo: '' }
    ];
  }

  function normProfiles(arr) {
    var base = emptyProfiles();
    if (!Array.isArray(arr)) return base;
    for (var i = 0; i < 4; i++) {
      var it = arr[i] || {};
      base[i] = {
        name: typeof it.name === 'string' ? it.name.slice(0, 16) : '',
        avatar: typeof it.avatar === 'string' ? it.avatar : '',
        photo: typeof it.photo === 'string' && it.photo.indexOf('data:image/') === 0 ? it.photo : ''
      };
    }
    return base;
  }

  function readLocalProfiles() {
    try {
      var raw = localStorage.getItem(PROFILES_LOCAL_KEY);
      if (raw) return normProfiles(JSON.parse(raw));
    } catch (e) {}
    return emptyProfiles();
  }

  function saveLocalProfiles(arr) {
    var clean = normProfiles(arr);
    try { localStorage.setItem(PROFILES_LOCAL_KEY, JSON.stringify(clean)); } catch (e) {}
    return clean;
  }

  function readEffectiveProfiles() {
    var local = readLocalProfiles();
    try {
      var role = sessionStorage.getItem(ROLE_KEY) || '';
      var raw = sessionStorage.getItem(PROFILES_P2P_KEY);
      if ((role === 'host' || role === 'guest') && raw) {
        var p2p = normProfiles(JSON.parse(raw));
        for (var i = 0; i < 4; i++) {
          if (p2p[i] && (p2p[i].name || p2p[i].avatar || p2p[i].photo)) local[i] = p2p[i];
        }
      }
    } catch (e) {}
    return local;
  }

  function renderAvatarHTML(prof, sizePx) {
    if (!prof) return '';
    var sz = sizePx || 40;
    if (prof.photo) {
      return '<img src="' + prof.photo + '" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:inherit;display:block;">';
    }
    if (prof.avatar) {
      var av = AVATARS.find(function (a) { return a.id === prof.avatar; });
      if (av) {
        return '<div style="width:100%;height:100%;border-radius:inherit;background:' + av.bg + ';display:flex;align-items:center;justify-content:center;font-size:' + Math.round(sz * 0.58) + 'px;line-height:1;">' + av.emoji + '</div>';
      }
    }
    return '';
  }

  function resizeImageFile(file, cb) {
    if (window.URL && URL.createObjectURL) {   /* vc27: no 10 MB data: string for a phone photo */
      var u = URL.createObjectURL(file), im = new Image();
      im.onload = function () { var size = 140, c = document.createElement('canvas'); c.width = size; c.height = size; var m = Math.min(im.width, im.height);
        c.getContext('2d').drawImage(im, (im.width - m) / 2, (im.height - m) / 2, m, m, 0, 0, size, size); URL.revokeObjectURL(u); try { cb(c.toDataURL('image/jpeg', 0.78)); } catch (e) { cb(''); } };
      im.onerror = function () { URL.revokeObjectURL(u); cb(''); };
      im.src = u; return;
    }
    var reader = new FileReader();
    reader.onload = function (ev) {
      var img = new Image();
      img.onload = function () {
        var size = 140;
        var c = document.createElement('canvas');
        c.width = size; c.height = size;
        var ctx = c.getContext('2d');
        var minSide = Math.min(img.width, img.height);
        var sx = (img.width - minSide) / 2;
        var sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        try {
          cb(c.toDataURL('image/jpeg', 0.78));
        } catch (e) { cb(''); }
      };
      img.onerror = function () { cb(''); };
      img.src = ev.target.result;
    };
    reader.onerror = function () { cb(''); };
    reader.readAsDataURL(file);
  }

  var profileListeners = [];
  function notifyProfileChange() {
    profileListeners.forEach(function (fn) { try { fn(); } catch (e) {} });
  }

  function openProfilesModal(onDone, restoreFocusEl) {
    if (document.getElementById('p2p-profiles-modal')) return;
    injectFocusCss();
    var profiles = readLocalProfiles();
    var curSeat = 0, closed = false;
    restoreFocusEl = restoreFocusEl || document.querySelector('.f-item.focused');

    var overlay = document.createElement('div');
    overlay.id = 'p2p-profiles-modal';
    overlay.className = 'open';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:100005;display:flex;align-items:center;justify-content:center;background:rgba(4,10,20,0.86);font-family:system-ui,-apple-system,sans-serif;';

    var card = document.createElement('div');
    card.style.cssText = 'width:680px;max-width:94vw;max-height:92vh;overflow-y:auto;background:linear-gradient(180deg,#163225 0%,#0d2017 100%);border:3px solid #ffe76b;border-radius:20px;padding:clamp(8px,2.4vh,20px) 22px;text-align:center;color:#f8f5e8;box-shadow:0 18px 46px rgba(0,0,0,0.7);';

    var title = document.createElement('div');
    title.textContent = 'Players & Pictures';
    title.style.cssText = 'font-size:clamp(18px,4.2vh,24px);font-weight:800;color:#ffe76b;margin-bottom:clamp(1px,.5vh,4px);';

    var sub = document.createElement('div');
    var isAndroidWv = /; wv\)/.test(navigator.userAgent || '');
    sub.textContent = isAndroidWv
      ? 'Name each player and pick a character, or upload a photo from this phone or tablet (on a TV, pick a character).'
      : 'Name each player and pick a character or upload a photo. Player 1 is used as your profile when joining another TV/phone.';
    sub.style.cssText = 'font-size:clamp(11px,2.2vh,13px);color:#cde4d6;margin-bottom:clamp(4px,1.4vh,12px);';

    var tabsRow = document.createElement('div');
    tabsRow.style.cssText = 'display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:clamp(5px,1.6vh,14px);';
    var tabBtns = [];

    var editorRow = document.createElement('div');
    editorRow.style.cssText = 'display:flex;gap:14px;align-items:center;justify-content:center;flex-wrap:wrap;background:rgba(0,0,0,0.28);border:1px solid rgba(255,255,255,0.16);border-radius:14px;padding:clamp(5px,1.4vh,12px) 12px;margin-bottom:clamp(5px,1.4vh,12px);';

    var previewBox = document.createElement('div');
    previewBox.style.cssText = 'width:clamp(48px,12vh,76px);height:clamp(48px,12vh,76px);border-radius:50%;border:3px solid #ffe76b;background:#10254a;overflow:hidden;display:flex;align-items:center;justify-content:center;flex:0 0 auto;font-size:38px;';

    var nameCol = document.createElement('div');
    nameCol.style.cssText = 'flex:1 1 220px;display:flex;flex-direction:column;gap:8px;align-items:stretch;';

    var nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.maxLength = 16;
    nameInput.placeholder = 'Enter player name...';
    nameInput.className = 'f-item';
    nameInput.style.cssText = 'padding:10px 12px;border-radius:10px;border:2px solid rgba(255,231,107,0.55);background:#091510;color:#fff;font-size:16px;font-weight:700;outline:none;';

    var photoRow = document.createElement('div');
    photoRow.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;';

    var fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/*';
    fileInput.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0;width:1px;height:1px;'; fileInput.tabIndex = -1;

    function mkBtn(txt, bg, fg) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'f-item';
      b.textContent = txt;
      b.style.cssText = 'padding:8px 12px;border-radius:10px;background:' + bg + ';color:' + fg + ';font-family:inherit;font-size:14px;font-weight:800;cursor:pointer;outline:none;border:2px solid rgba(255,255,255,0.25);';
      return b;
    }

    var btnUpload = mkBtn('📷 Upload Photo', '#1d4ed8', '#fff');
    var btnClearPhoto = mkBtn('Clear Pic', '#475569', '#fff');
    var btnClearName = mkBtn('Reset Name', '#7a1c1c', '#fff');
    photoRow.appendChild(btnUpload);
    photoRow.appendChild(btnClearPhoto);
    photoRow.appendChild(btnClearName);
    nameCol.appendChild(nameInput);
    nameCol.appendChild(photoRow);
    editorRow.appendChild(previewBox);
    editorRow.appendChild(nameCol);

    var avGrid = document.createElement('div');
    avGrid.style.cssText = 'display:grid;grid-template-columns:repeat(6,1fr);gap:clamp(4px,1vh,8px) 8px;margin-bottom:clamp(5px,1.6vh,14px);';
    var avBtns = [];

    function refreshUI() {
      var pr = profiles[curSeat];
      for (var i = 0; i < 4; i++) {
        var tb = tabBtns[i];
        var nm = (profiles[i].name || ('Player ' + (i + 1)));
        tb.textContent = 'P' + (i + 1) + ': ' + nm;
        tb.style.background = i === curSeat ? '#ffe76b' : '#1b3629';
        tb.style.color = i === curSeat ? '#171204' : '#f8f5e8';
      }
      nameInput.value = pr.name || '';
      var html = renderAvatarHTML(pr, 76);
      previewBox.innerHTML = html || ('<span>P' + (curSeat + 1) + '</span>');
      btnClearPhoto.style.display = (pr.photo || pr.avatar) ? 'inline-block' : 'none';
      avBtns.forEach(function (item) {
        var active = !pr.photo && pr.avatar === item.id;
        item.btn.style.boxShadow = active ? '0 0 0 3px #4ade80' : '';
      });
    }

    for (var sIdx = 0; sIdx < 4; sIdx++) {
      (function (idx) {
        var tb = mkBtn('Player ' + (idx + 1), '#1b3629', '#f8f5e8');
        tb.addEventListener('click', function (e) {
          e.preventDefault(); e.stopPropagation();
          curSeat = idx;
          refreshUI();
        });
        tabBtns.push(tb);
        tabsRow.appendChild(tb);
      })(sIdx);
    }

    AVATARS.forEach(function (av) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'f-item';
      b.title = av.label;
      b.style.cssText = 'padding:clamp(2px,.7vh,8px) 4px;border-radius:12px;background:' + av.bg + ';color:#fff;font-size:clamp(16px,3.6vh,22px);font-weight:800;cursor:pointer;outline:none;border:2px solid rgba(255,255,255,0.28);display:flex;flex-direction:column;align-items:center;gap:2px;';
      b.innerHTML = '<span>' + av.emoji + '</span><span style="font-size:10px;opacity:0.92;">' + av.label + '</span>';
      b.addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        profiles[curSeat].photo = '';
        profiles[curSeat].avatar = av.id;
        refreshUI();
      });
      avBtns.push({ id: av.id, btn: b });
      avGrid.appendChild(b);
    });

    nameInput.addEventListener('input', function () {
      profiles[curSeat].name = nameInput.value.slice(0, 16);
      var tb = tabBtns[curSeat];
      if (tb) tb.textContent = 'P' + (curSeat + 1) + ': ' + (profiles[curSeat].name || ('Player ' + (curSeat + 1)));
    });

    function photoMsg(t) { var m = document.getElementById('p2p-photo-msg'); if (!m) { m = document.createElement('div'); m.id = 'p2p-photo-msg'; m.style.cssText = 'flex:1 1 100%;font-size:13px;font-weight:700;color:#ffd7a0;'; photoRow.appendChild(m); } m.textContent = t; }
    window.__xmasNoPicker = function () { photoMsg('This device has no photo picker. Pick a character picture below instead.'); };
    btnUpload.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      fileInput.value = '';
      fileInput.click();
    });
    fileInput.addEventListener('change', function () {
      var f = fileInput.files && fileInput.files[0];
      if (!f) return;
      resizeImageFile(f, function (dataUrl) {
        if (dataUrl) {
          profiles[curSeat].photo = dataUrl;
          profiles[curSeat].avatar = '';
          refreshUI();
        } else { photoMsg('That picture could not be opened. Try another photo (JPG or PNG).'); }
      });
    });

    btnClearPhoto.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      profiles[curSeat].photo = '';
      profiles[curSeat].avatar = '';
      refreshUI();
    });

    btnClearName.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      profiles[curSeat].name = '';
      refreshUI();
    });

    var doneRow = document.createElement('div');
    doneRow.style.cssText = 'display:flex;gap:12px;justify-content:center;';
    var btnSave = mkBtn('Save & Done', '#246b45', '#fff');
    btnSave.style.padding = '11px 28px';
    btnSave.style.fontSize = '16px';

    function closeAndSave() {
      if (closed) return; closed = true; window.__xpOverlay = null;
      document.removeEventListener('keydown', onModalKey, true);
      saveLocalProfiles(profiles);
      try {
        var role = sessionStorage.getItem(ROLE_KEY) || '';
        if (role !== 'guest') sessionStorage.setItem(PROFILES_P2P_KEY, JSON.stringify(normProfiles(profiles)));
      } catch (e) {}
      overlay.classList.remove('open');
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      notifyProfileChange();
      if (typeof onDone === 'function') onDone(readEffectiveProfiles());
      if (restoreFocusEl && document.contains(restoreFocusEl)) { if (typeof window.setFocus === 'function') window.setFocus(restoreFocusEl); else restoreFocusEl.classList.add('focused'); }
    }

    function ownItems() { return Array.prototype.slice.call(overlay.querySelectorAll('.f-item')).filter(function (x) { return x.offsetParent !== null && !x.disabled; }); }
    function ownFocus(x) {
      if (!x) return;
      document.querySelectorAll('.f-item.focused').forEach(function (y) { if (y !== x) y.classList.remove('focused'); });
      if (typeof window.setFocus === 'function') { try { window.setFocus(x); } catch (er) {} }
      x.classList.add('focused'); if (x.tagName !== 'INPUT') { try { x.focus({ preventScroll: true }); } catch (er) {} }
      try { x.scrollIntoView({ block: 'nearest' }); } catch (er) {}
    }
    function ownCur() { var l = ownItems(), f = overlay.querySelector('.f-item.focused'); return l.indexOf(f) >= 0 ? f : (l.indexOf(document.activeElement) >= 0 ? document.activeElement : null); }
    function ownMove(dx, dy) {
      var l = ownItems(), cur = ownCur(); if (!l.length) return; if (!cur) { ownFocus(l[0]); return; }
      var cr = cur.getBoundingClientRect(), cx = cr.left + cr.width / 2, cy = cr.top + cr.height / 2, best = null, bs = 1e9;
      l.forEach(function (x) { if (x === cur) return; var r = x.getBoundingClientRect(), vx = r.left + r.width / 2 - cx, vy = r.top + r.height / 2 - cy;
        if (dx > 0 && vx <= 6 || dx < 0 && vx >= -6 || dy > 0 && vy <= 6 || dy < 0 && vy >= -6) return;
        var sc = dx ? Math.abs(vx) + Math.abs(vy) * 2.2 : Math.abs(vy) + Math.abs(vx) * 2.2; if (sc < bs) { bs = sc; best = x; } });
      if (best) ownFocus(best);
    }
    function ownActivate() { var f = ownCur(); if (!f) { ownFocus(ownItems()[0]); return; } if (f.tagName === 'INPUT') { try { f.focus(); } catch (er) {} return; } f.click(); }
    window.__xpOverlay = { close: function () { closeAndSave(); return true; }, activate: function () { ownActivate(); return true; } };
    hookOverlayTop();
    function onModalKey(e) {
      var k = e.key, c = e.keyCode || e.which;
      var arrow = (k === 'ArrowLeft' || c === 37) ? [-1, 0] : (k === 'ArrowRight' || c === 39) ? [1, 0] : (k === 'ArrowUp' || c === 38) ? [0, -1] : (k === 'ArrowDown' || c === 40) ? [0, 1] : null;
      if (document.activeElement !== nameInput || (arrow && arrow[1] < 0)) {
        if (arrow) { e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation(); if (document.activeElement === nameInput) nameInput.blur(); ownMove(arrow[0], arrow[1]); return; }
        if (k === 'Enter' || c === 13 || c === 23) { e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation(); if (!e.repeat) ownActivate(); return; }
      }
      if (document.activeElement === nameInput) {
        if (k === 'Enter' || k === 'ArrowDown' || c === 13 || c === 40) {
          e.preventDefault(); e.stopPropagation();
          nameInput.blur();
          if (typeof window.setFocus === 'function') window.setFocus(btnUpload);
        } else if (k === 'Escape' || c === 27) {
          e.preventDefault(); e.stopPropagation();
          nameInput.blur();
          closeAndSave();
        }
        return;
      }
      if (k === 'Escape' || k === 'Backspace' || k === 'GoBack' || k === 'BrowserBack' || c === 27 || c === 8 || c === 4) {
        e.preventDefault(); e.stopPropagation();
        if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        closeAndSave();
      }
    }

    btnSave.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      closeAndSave();
    });

    doneRow.appendChild(btnSave);
    card.appendChild(title);
    card.appendChild(sub);
    card.appendChild(tabsRow);
    card.appendChild(editorRow);
    card.appendChild(avGrid);
    card.appendChild(doneRow);
    card.appendChild(fileInput);
    overlay.appendChild(card);
    document.body.appendChild(overlay);
    document.addEventListener('keydown', onModalKey, true);
    refreshUI();
    ownFocus(tabBtns[0]);
  }
  // overlay stack: whichever Players & Photos overlay is open gets the native OK and Back first (outermost wrapper)
  function hookOverlayTop() {
    var A = window.App; if (!A || A.__xpTop) return; A.__xpTop = true;
    var ob = A.onBack, oa = A.activateFocused;
    A.onBack = function () { if (window.__xpOverlay) return window.__xpOverlay.close(); return typeof ob === 'function' ? ob.apply(this, arguments) : false; };
    A.activateFocused = function () { if (window.__xpOverlay) return window.__xpOverlay.activate(); return typeof oa === 'function' ? oa.apply(this, arguments) : undefined; };
  }

  window.XmasProfiles = {
    AVATARS: AVATARS,
    getAll: readEffectiveProfiles,
    getLocal: readLocalProfiles,
    getProfile: function (seat) { return readEffectiveProfiles()[seat] || { name: '', avatar: '', photo: '' }; },
    getName: function (seat, fallback) {
      var pr = readEffectiveProfiles()[seat];
      return (pr && pr.name && pr.name.trim()) ? pr.name.trim() : fallback;
    },
    renderAvatarHTML: renderAvatarHTML,
    openModal: openProfilesModal,
    onChange: function (fn) { if (typeof fn === 'function') profileListeners.push(fn); }
  };

  function injectFocusCss() {
    if (document.getElementById('p2p-badge-style')) return;
    var st = document.createElement('style');
    st.id = 'p2p-badge-style';
    st.textContent =
      '#p2p-room-badge{outline:none;transform:none !important;transition:box-shadow 0.12s ease,border-color 0.12s ease;}' +
      '#p2p-room-badge.focused,#p2p-room-badge:focus{border:3px solid #ffe76b !important;box-shadow:0 0 12px rgba(255,231,107,0.95) !important;transform:none !important;}' +
      '#p2p-host-prompt .f-item{border:3px solid rgba(255,255,255,0.22);transform:none !important;transition:box-shadow 0.12s ease,border-color 0.12s ease;}' +
      '#p2p-host-prompt .f-item.focused,#p2p-host-prompt .f-item:focus{border:3px solid #ffe76b !important;box-shadow:0 0 14px rgba(255,231,107,0.85) !important;transform:none !important;}' +
      '#p2p-profiles-modal .f-item.focused,#p2p-profiles-modal .f-item:focus{border:3px solid #ffe76b !important;box-shadow:0 0 14px rgba(255,231,107,0.9) !important;transform:none !important;}' +
      '#p2p-profiles-btn.focused,#p2p-profiles-btn:focus{border:3px solid #ffe76b !important;box-shadow:0 0 12px rgba(255,231,107,0.95) !important;transform:none !important;}';
    document.head.appendChild(st);
  }

  function loadPeerJS(cb) {
    if (window.Peer) { cb(null); return; }
    if (window.XNet) { window.Peer = window.XNet.Peer; cb(null); return; }
    var idx = 0;
    function tryNext() {
      if (idx >= PEERJS_CDNS.length) { cb(new Error('PeerJS CDN unavailable')); return; }
      var s = document.createElement('script');
      s.src = PEERJS_CDNS[idx++];
      s.async = true;
      s.onload = function () { cb(null); };
      s.onerror = tryNext;
      document.head.appendChild(s);
    }
    tryNext();
  }

  function createBadge(titleScr, onClick) {
    injectFocusCss();
    var existing = document.getElementById('p2p-room-badge');
    if (existing) existing.remove();

    var isInteractive = !!titleScr;
    var el = document.createElement(isInteractive ? 'button' : 'div');
    el.id = 'p2p-room-badge';
    if (isInteractive) {
      el.type = 'button';
      el.className = 'f-item';
    }
    el.style.cssText = [
      isInteractive ? 'position:absolute' : 'position:fixed',
      'top:14px',
      'right:16px',
      'z-index:99999',
      isInteractive ? 'pointer-events:auto;cursor:pointer' : 'pointer-events:none',
      'display:inline-flex',
      'align-items:center',
      'gap:8px',
      'padding:7px 14px',
      'border-radius:999px',
      'background:rgba(12,24,18,0.88)',
      'border:3px solid rgba(255,231,107,0.45)',
      'color:#f8f5e8',
      'font-family:system-ui,-apple-system,sans-serif',
      'font-size:14px',
      'font-weight:700',
      'letter-spacing:0.4px',
      'box-shadow:0 3px 10px rgba(0,0,0,0.45)'
    ].join(';');

    var dot = document.createElement('span');
    dot.style.cssText = 'width:9px;height:9px;border-radius:50%;background:#94a3b8;display:inline-block;flex:0 0 auto;';

    var label = document.createElement('span');
    label.textContent = 'Multiplayer: OFF';

    el.appendChild(dot);
    el.appendChild(label);

    if (isInteractive && onClick) {
      el.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        onClick();
      });
      titleScr.appendChild(el);
    } else {
      document.body.appendChild(el);
    }

    return {
      el: el,
      setState: function (color, text) {
        dot.style.background = color;
        label.textContent = text;
      }
    };
  }

  var _lastPeerErr = null;
  function describeP2PReason(conn, err, fallback) {
    var e = err || _lastPeerErr;
    try { if (typeof navigator !== "undefined" && navigator.onLine === false) return "No internet / Wi-Fi connection"; } catch (ex) {}
    if (e && e.type) {
      if (e.type === "peer-unavailable") return "Host left the room or room code expired";
      if (e.type === "network" || e.type === "server-error" || e.type === "socket-error" || e.type === "socket-closed") return "Lost connection to multiplayer server (network drop)";
      if (e.type === "webrtc") return "Direct device connection failed (Wi-Fi / firewall / NAT)";
      if (e.type === "unavailable-id") return "Room code is already in use";
      if (e.type === "browser-incompatible") return "Browser does not support WebRTC";
    }
    try {
      var pc = conn && conn.peerConnection;
      if (pc) {
        var ice = pc.iceConnectionState || pc.connectionState;
        if (ice === "failed" || ice === "disconnected") return "Wi-Fi or network timed out (" + ice + ")";
      }
    } catch (ex) {}
    if (e && e.message) return e.message;
    return fallback || "Connection closed";
  }
  function showDisconnectBanner(reason) {
    try {
      var msg = "Disconnected from Multiplayer: " + (reason || "Connection lost");
      var el = document.getElementById("p2p-dc-banner");
      if (!el && document.body) {
        el = document.createElement("div");
        el.id = "p2p-dc-banner";
        el.style.cssText = "position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:99999;background:linear-gradient(180deg,#7f1d1d,#450a0a);border:2px solid #fca5a5;color:#fff;padding:10px 18px;border-radius:14px;font-family:sans-serif;font-size:15px;font-weight:700;box-shadow:0 8px 24px rgba(0,0,0,0.75);display:flex;align-items:center;gap:12px;max-width:90vw;";
        el.innerHTML = "<span id=\"p2p-dc-txt\"></span><button id=\"p2p-dc-ok\" style=\"background:#ef4444;color:#fff;border:1.5px solid #fecaca;border-radius:999px;padding:4px 12px;font-weight:800;cursor:pointer;\">OK</button>";
        document.body.appendChild(el);
        document.getElementById("p2p-dc-ok").onclick = function () { el.style.display = "none"; };
      }
      if (el) {
        document.getElementById("p2p-dc-txt").textContent = msg;
        el.style.display = "flex";
        clearTimeout(el._t);
        el._t = setTimeout(function () { el.style.display = "none"; }, 9000);
      }
    } catch (e) {}
  }
  window.P2PDisconnect = {
    setError: function (e) { _lastPeerErr = e; },
    describe: describeP2PReason,
    show: showDisconnectBanner
  };
  try {
    window.addEventListener("offline", function () {
      var role = "";
      try { role = sessionStorage.getItem(ROLE_KEY) || ""; } catch (e) {}
      if (role === "host" || role === "guest") showDisconnectBanner("Device went offline (Wi-Fi / internet lost)");
    });
  } catch (e) {}


  function initTroubleP2P(role, code, cnt) {
    if (!window.Net || !/^[0-9]{4}$/.test(code)) return;
    var Net = window.Net;
    var hostPeer = null;
    var hostGuests = [];
    var guestPeer = null;
    var guestConn = null;
    var badge = createBadge(null, null);
    var p2pProfiles = readEffectiveProfiles();

    if (role === 'host') {
      Net.role = 'host';
      Net.code = code;
      Net.hostName = 'Host TV';
      badge.setState('#f59e0b', 'Trouble Room: ' + code);

      // Ensure seats 1..cnt-1 are marked as remote tv2 players
      try {
        var st = window.__test && window.__test.state ? window.__test.state() : null;
        if (st && st.setup && Array.isArray(st.setup.players)) {
          for (var i = 1; i < Math.min(4, cnt); i++) st.setup.players[i] = 'tv2';
        }
      } catch (e) {}

      function troubleState() { return window.__test && window.__test.state ? window.__test.state() : null; }
      function troubleInGame() { var st = troubleState(); return !!(st && st.G); }
      function troublePickSeat(want) {
        var used = hostGuests.map(function (g) { return g.seat; }), st = troubleState(), pl = st && st.setup && st.setup.players;
        var ok = function (i) { return i >= 1 && i <= 3 && used.indexOf(i) < 0 && (!pl || pl[i] === 'tv2' || pl[i] === 'bot'); };
        if (ok(want)) return want;
        for (var i = 1; i <= 3; i++) if (ok(i) && pl && pl[i] === 'tv2') return i;     // a TV-2 seat that has no one
        for (var j = 1; j <= 3; j++) if (ok(j)) return j;                               // take over a bot seat
        return 0;
      }
      window.XLobby = window.XLobby || {};
      window.XLobby.midJoin = function (meta) { var sx = troublePickSeat(parseInt(meta && meta.seat, 10)); return sx ? { seat: sx, count: 1 + hostGuests.length + 1 } : { full: true }; };
      Net.push = function () {
        Net._t = null;
        if (Net.role !== 'host') return;
        Net.hostSeq++;
        var snap = Net.snapshot();
        hostGuests.forEach(function (g) {
          if (g.conn && g.conn.open) {
            try { g.conn.send({ type: 'trouble_state', seq: Net.hostSeq, snap: snap }); } catch (e) {}
          }
        });
      };

      loadPeerJS(function (err) {
        if (err || !window.Peer) { badge.setState('#ef4444', 'P2P Offline'); return; }
        hostPeer = new window.Peer('trouble-room-' + code, { config: STUN_CFG, debug: 1 });
        hostPeer.on('open', function () {
          badge.setState('#ffe76b', 'Trouble Room: ' + code);
        });
        hostPeer.on('connection', function (conn) {
          var seat = troublePickSeat(parseInt((conn.metadata || {}).seat, 10));
          if (!seat) { conn.on('open', function () { conn.send({ type: 'trouble_full' }); setTimeout(function () { conn.close(); }, 300); }); return; }
          var gid = 'p2p-' + seat + '-' + Math.random().toString(36).slice(2, 6);
          var entry = { seat: seat, gid: gid, conn: conn };
          hostGuests.push(entry);
          Net.guests.push({ gid: gid, mode: 'player', age: 0 });
          try {
            var st = window.__test && window.__test.state ? window.__test.state() : null;
            if (st && st.setup && Array.isArray(st.setup.players) && seat < 4) {
              st.setup.players[seat] = 'tv2';
            }
          } catch (e) {}

          conn.on('open', function () {
            badge.setState('#4ade80', 'Trouble: ' + code + ' (' + (1 + hostGuests.length) + ')');
            var nm = ((conn.metadata || {}).name || ('Player ' + (seat + 1)));
            lobbyToast(nm + ' joined' + (troubleInGame() ? ' — plays from the next turn' : ''));
            try { if (window.renderSetup && !troubleInGame()) window.renderSetup(); } catch (e) {}
            Net.hostSeq++;
            conn.send({ type: 'trouble_state', seq: Net.hostSeq, snap: Net.snapshot() });
          });
          conn.on('data', function (msg) {
            if (msg && msg.type === 'trouble_act' && msg.a) {
              Net.onAction(gid, msg.a);
            }
          });
          function onDrop() {
            hostGuests = hostGuests.filter(function (g) { return g !== entry; });
            Net.guests = Net.guests.filter(function (g) { return g.gid !== gid; });
            badge.setState(hostGuests.length ? '#4ade80' : '#ffe76b', 'Trouble: ' + code + ' (' + (1 + hostGuests.length) + ')');
          }
          conn.on('data', function (msg) {
            if (msg && msg.type === 'lobby_profile' && msg.profile) {
              p2pProfiles[seat] = normProfiles([msg.profile])[0];
              try { sessionStorage.setItem(PROFILES_P2P_KEY, JSON.stringify(p2pProfiles)); } catch (e) {}
              hostGuests.forEach(function (g) {
                if (g.conn && g.conn.open) g.conn.send({ type: 'lobby_profiles', profiles: p2pProfiles });
              });
            }
          });
          conn.on('close', onDrop);
          conn.on('error', onDrop);
        });
      });
    } else if (role === 'guest') {
      Net.role = 'guest';
      Net.mirror = false;
      Net.code = code;
      Net.online = false;
      document.body.classList.add('guest');
      badge.setState('#f59e0b', 'Joining ' + code + '...');

      Net.sendAction = function (a) {
        if (guestConn && guestConn.open) {
          guestConn.send({ type: 'trouble_act', a: a });
        }
      };

      var tries = 0;
      var connected = false;
      function tryJoin() {
        if (connected) return;
        tries++;
        loadPeerJS(function (err) {
          if (err || !window.Peer) { badge.setState('#ef4444', 'P2P Offline'); return; }
          if (guestPeer) { try { guestPeer.destroy(); } catch (e) {} }
          guestPeer = new window.Peer({ config: STUN_CFG, debug: 1 });
          guestPeer.on('open', function () {
            guestConn = guestPeer.connect('trouble-room-' + code, { reliable: true });
            guestConn.on('open', function () {
              connected = true;
              Net.online = true;
              badge.setState('#4ade80', 'Joined ' + code);
            });
            guestConn.on('data', function (msg) {
              if (msg && msg.type === 'trouble_state' && msg.snap) {
                if (msg.seq > Net.seq) {
                  Net.seq = msg.seq;
                  try { Net.apply(msg.snap); } catch (e) {}
                }
              }
            });
          });
          guestPeer.on('error', function () {
            if (!connected && tries < 12) setTimeout(tryJoin, 900);
          });
        });
      }
      setTimeout(tryJoin, 450);
    }

    window.addEventListener('pagehide', function () {
      if (hostPeer) { try { hostPeer.destroy(); } catch (e) {} }
      if (guestPeer) { try { guestPeer.destroy(); } catch (e) {} }
    });
  }

  /* ===== P3 hub lobby: Host / Join -> code -> number pad -> Connected + names -> host picks the game, joiners follow =====
     Transport: window.Peer = xnet (Local Wi-Fi via the TV app + Online via PeerJS, chosen automatically or in Settings).
     The lobby survives page changes: role/room/seat live in sessionStorage, the host re-opens the same room code on the
     hub, joiners re-join it automatically, and the host's game pages keep a 'lobby-room-CODE' beacon for mid-game joins. */
  function lobbyNames() { try { return JSON.parse(sessionStorage.getItem(NAMES_KEY) || '[]') || []; } catch (e) { return []; } }
  function saveNames(list) { try { sessionStorage.setItem(NAMES_KEY, JSON.stringify(list || [])); } catch (e) {} }
  function myLobbyName() {
    var p = readLocalProfiles()[0]; if (p && p.name && p.name.trim()) return p.name.trim();
    try { if (window.AndroidNet && AndroidNet.deviceName) return String(AndroidNet.deviceName()).slice(0, 24); } catch (e) {}
    return 'Player';
  }
  function setLobbySession(role, code, seat, count) {
    try {
      if (role) sessionStorage.setItem(ROLE_KEY, role); if (code) sessionStorage.setItem(ROOM_KEY, code);
      if (seat != null) sessionStorage.setItem(SEAT_KEY, String(seat)); if (seat != null && role === 'guest') try { localStorage.setItem('xmas_p2p_last', JSON.stringify({ room: code, seat: seat, t: Date.now() })); } catch (e) {} if (count != null) sessionStorage.setItem(COUNT_KEY, String(count));
    } catch (e) {}
  }
  function lobbyToast(msg, ms) {
    var el = document.getElementById('p2p-toast');
    if (!el) { el = document.createElement('div'); el.id = 'p2p-toast'; el.style.cssText = 'position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:100006;background:rgba(10,24,16,0.94);border:2px solid #ffe76b;color:#fff;padding:10px 20px;border-radius:999px;font:700 16px system-ui,sans-serif;pointer-events:none;transition:opacity .2s;opacity:0;'; (document.body || document.documentElement).appendChild(el); }
    el.textContent = msg; el.style.opacity = '1'; clearTimeout(el._t); el._t = setTimeout(function () { el.style.opacity = '0'; }, ms || 2600);
  }
  window.XLobby = window.XLobby || {}; window.XLobby.toast = lobbyToast;
  function errText(e, code) {
    var t = e && e.type;
    if (t === 'wrong-code') return 'Wrong code: no room ' + code + ' here. Check the code on the host TV.';
    if (t === 'peer-unavailable') return 'Host not found for room ' + code + '. Make sure the host TV is still on the Multiplayer screen' + (window.XNet && XNet.lanOk() ? ' and on the same Wi-Fi.' : '.');
    if (t === 'unavailable-id') return 'That room code is busy. Press Host again for a new code.';
    if (t === 'network') return (e && e.message) || 'No network. Check Wi-Fi.';
    return (e && e.message) || 'Connection failed.';
  }

  function isHub() { return !!document.getElementById('btn-title-uno'); }
  function initTitleLobby() {
    var titleScr = document.getElementById('scr-title');
    if (!titleScr || !isHub()) return;                    // Say The Word also has a #scr-title: only the arcade menu is the hub
    if (window.location.search.indexOf('game=trouble') >= 0) {
      var r = '', c = '', n = 1;
      try { r = sessionStorage.getItem(ROLE_KEY) || ''; c = sessionStorage.getItem(ROOM_KEY) || ''; n = parseInt(sessionStorage.getItem(COUNT_KEY) || '1', 10) || 1; } catch (e) {}
      setTimeout(function () {
        var playBtn = document.getElementById('btn-title-play');
        if (playBtn) playBtn.click();
        if (r === 'host' || r === 'guest') initTroubleP2P(r, c, n);
      }, 140);
      return;
    }

    var S = { role: 'off', code: '', peer: null, guests: [], conn: null, seat: 0, hostName: '', busy: false, launching: false, err: '', players: [] };
    var badge = createBadge(titleScr, function () { openLobbyModal(); });
    var p2pProfiles = readLocalProfiles();
    var ui = null;                         // the open lobby modal (or null)

    var profBtn = document.createElement('button');
    profBtn.type = 'button'; profBtn.id = 'p2p-profiles-btn'; profBtn.className = 'f-item'; profBtn.textContent = '👤 Players & Photos';
    profBtn.style.cssText = 'position:absolute;top:14px;left:16px;z-index:99999;pointer-events:auto;cursor:pointer;display:inline-flex;align-items:center;gap:8px;padding:7px 14px;border-radius:999px;background:rgba(12,24,18,0.88);border:3px solid rgba(255,231,107,0.45);color:#f8f5e8;font-family:system-ui,-apple-system,sans-serif;font-size:14px;font-weight:700;letter-spacing:0.4px;box-shadow:0 3px 10px rgba(0,0,0,0.45);outline:none;';
    profBtn.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      openProfilesModal(function () {
        if (S.role === 'host') { var loc = readLocalProfiles(); p2pProfiles[0] = loc[0]; sendAll({ type: 'lobby_profiles', profiles: p2pProfiles }); refreshPlayers(); }
        else if (S.role === 'guest' && S.conn && S.conn.open) S.conn.send({ type: 'lobby_profile', profile: readLocalProfiles()[0], name: myLobbyName() });
      }, profBtn);
    });
    titleScr.appendChild(profBtn);

    function sendAll(m) { S.guests.forEach(function (g) { if (g.conn && g.conn.open) try { g.conn.send(m); } catch (e) {} }); }
    function playersList() {
      if (S.role === 'host') {
        var l = [{ seat: 0, name: myLobbyName() + ' (Host)' }];
        S.guests.slice().sort(function (a, b) { return a.seat - b.seat; }).forEach(function (g) { l.push({ seat: g.seat, name: g.name || ('Player ' + (g.seat + 1)) }); });
        return l;
      }
      return S.players || [];
    }
    function refreshPlayers() {
      var l = playersList(), total = l.length;
      if (S.role === 'host') {
        setLobbySession('host', S.code, 0, total); saveNames(l);
        sendAll({ type: 'lobby_players', players: l, count: total });
        badge.setState(total > 1 ? '#4ade80' : '#ffe76b', 'Room ' + S.code + ' · ' + total + '/4');
      } else if (S.role === 'guest' && S.conn && S.conn.open) {
        badge.setState('#4ade80', 'Connected · P' + (S.seat + 1) + ' · Room ' + S.code);
      }
      render();
    }

    function teardown() {
      S.guests.forEach(function (g) { try { g.conn.close(); } catch (e) {} }); S.guests = [];
      if (S.peer) { try { S.peer.destroy('closed'); } catch (e) {} S.peer = null; }
      S.conn = null;
    }
    function goSolo() {
      teardown(); S.role = 'off'; S.code = ''; S.err = ''; S.players = [];
      try { [ROLE_KEY, ROOM_KEY, SEAT_KEY, COUNT_KEY, NAMES_KEY].forEach(function (k) { sessionStorage.removeItem(k); }); } catch (e) {}
      badge.setState('#94a3b8', 'Multiplayer'); render();
    }

    /* ---- host ---- */
    function startHosting(reuseCode) {
      if (S.role === 'host' && S.peer && !S.peer.destroyed && (!reuseCode || reuseCode === S.code)) { render(); return; }   // already hosting: no double rooms
      teardown();
      S.role = 'host'; S.err = ''; S.code = reuseCode || String(1000 + Math.floor(Math.random() * 9000)); S.status = 'Opening room…';
      setLobbySession('host', S.code, 0, 1);
      badge.setState('#f59e0b', 'Opening room ' + S.code + '…'); render();
      var peer = S.peer = new window.Peer('lobby-room-' + S.code);
      peer.on('open', function () { if (S.peer !== peer) return; S.status = 'open'; refreshPlayers(); });
      peer.on('error', function (err) {
        if (S.peer !== peer) return;
        if (err && err.type === 'unavailable-id' && !reuseCode) { S.peer = null; try { peer.destroy(); } catch (e) {} startHosting(); return; }   // code clash online: new code
        S.err = errText(err, S.code); badge.setState('#ef4444', 'Room error'); render();
      });
      peer.on('connection', function (conn) {
        var md = conn.metadata || {}, want = parseInt(md.seat, 10);
        var used = S.guests.map(function (g) { return g.seat; });
        var seat = (want >= 1 && want <= 3 && used.indexOf(want) < 0) ? want : [1, 2, 3].filter(function (x) { return used.indexOf(x) < 0; })[0];
        conn.on('open', function () {
          if (!seat) { try { conn.send({ type: 'lobby_full' }); } catch (e) {} setTimeout(function () { try { conn.close(); } catch (e) {} }, 400); return; }
          var g = { seat: seat, conn: conn, name: (md.name || 'Player ' + (seat + 1)).slice(0, 24) };
          S.guests = S.guests.filter(function (x) { return x.seat !== seat; }); S.guests.push(g);
          p2pProfiles = normProfiles(p2pProfiles);
          conn.send({ type: 'lobby_welcome', seat: seat, roomCode: S.code, profiles: p2pProfiles, host: myLobbyName(), players: playersList() });
          lobbyToast(g.name + ' joined'); refreshPlayers();
          conn.on('data', function (msg) {
            if (!msg) return;
            if (msg.type === 'lobby_profile' && msg.profile) {
              p2pProfiles[seat] = normProfiles([msg.profile])[0]; if (msg.name) g.name = String(msg.name).slice(0, 24);
              try { sessionStorage.setItem(PROFILES_P2P_KEY, JSON.stringify(p2pProfiles)); } catch (e) {}
              sendAll({ type: 'lobby_profiles', profiles: p2pProfiles }); refreshPlayers();
            }
          });
          conn.on('xnet-lost', function () { g.lost = true; render(); });
          conn.on('xnet-resumed', function () { g.lost = false; render(); });
          conn.on('close', function () {
            if (S.guests.indexOf(g) < 0) return;
            S.guests = S.guests.filter(function (x) { return x !== g; });
            if (!S.launching) lobbyToast(g.name + ' left'); refreshPlayers();
          });
        });
      });
    }

    /* ---- join ---- */
    function startJoining(code, silent) {
      if (!/^[0-9]{4}$/.test(code)) { S.err = 'Enter all 4 digits of the room code.'; render(); return; }
      if (S.busy && S.code === code) return;                                // Connect pressed twice
      teardown();
      S.role = 'joining'; S.code = code; S.err = ''; S.busy = true; S.players = []; render();
      badge.setState('#f59e0b', 'Joining ' + code + '…');
      var seatWant = -1; try { if (sessionStorage.getItem(ROOM_KEY) === code) seatWant = parseInt(sessionStorage.getItem(SEAT_KEY) || '-1', 10); } catch (e) {}
      if (seatWant < 0) try { var last = JSON.parse(localStorage.getItem('xmas_p2p_last') || 'null'); if (last && last.room === code && Date.now() - last.t < 3 * 3600e3) seatWant = last.seat; } catch (e) {}   // re-join the seat you dropped from
      var peer = S.peer = new window.Peer();
      peer.on('error', function (err) { if (S.peer !== peer || S.conn && S.conn.open) return; fail(err); });
      function fail(err) {
        S.busy = false; S.role = 'off'; S.err = errText(err, code); badge.setState('#ef4444', 'Not connected');
        if (silent) { S.err = 'Could not re-join room ' + code + '. ' + S.err; }
        render();
      }
      peer.on('open', function () {
        var conn = S.conn = peer.connect('lobby-room-' + code, { reliable: true, metadata: { seat: seatWant, name: myLobbyName(), room: code } });
        conn.on('error', function (err) { if (S.conn === conn && !conn.open) fail(err); });
        conn.on('data', function (msg) {
          if (!msg || S.conn !== conn) return;
          if (msg.type === 'lobby_full') { S.busy = false; S.role = 'off'; S.err = msg.reason === 'nomid' ? 'The host is in the middle of a game that can\'t take new players. You will be able to join when the host goes back to the menu.' : 'Room ' + code + ' is full (4 players). Ask the host to free a seat.'; badge.setState('#ef4444', 'Room full'); teardown(); render(); return; }
          if (msg.type === 'lobby_welcome') {
            S.busy = false; S.role = 'guest'; S.seat = msg.seat; S.hostName = msg.host || 'Host'; S.players = msg.players || [];
            setLobbySession('guest', msg.roomCode || code, msg.seat, (msg.players || []).length || 2); saveNames(S.players);
            if (msg.profiles) try { sessionStorage.setItem(PROFILES_P2P_KEY, JSON.stringify(normProfiles(msg.profiles))); } catch (e) {}
            try { conn.send({ type: 'lobby_profile', profile: readLocalProfiles()[0], name: myLobbyName() }); } catch (e) {}
            if (msg.inGame) { followTo(msg.inGame, msg); return; }            // mid-game join: straight into the running game
            refreshPlayers();
          } else if (msg.type === 'lobby_players') { S.players = msg.players || []; saveNames(S.players); setLobbySession(null, null, null, msg.count); render(); }
          else if (msg.type === 'lobby_profiles' && msg.profiles) { try { sessionStorage.setItem(PROFILES_P2P_KEY, JSON.stringify(normProfiles(msg.profiles))); } catch (e) {} }
          else if (msg.type === 'launch_game' && msg.url) followTo(msg.url, msg);
        });
        conn.on('xnet-lost', function () { if (S.role === 'guest') { S.err = 'Connection lost. Reconnecting…'; badge.setState('#f59e0b', 'Reconnecting…'); render(); } });
        conn.on('xnet-resumed', function () { S.err = ''; refreshPlayers(); });
        conn.on('close', function () {
          if (S.conn !== conn) return;
          var why = conn.closeReason;
          S.conn = null; S.role = 'off'; S.busy = false;
          if (why === 'nav') return;                                            // host went into a game: launch_game handles it
          S.err = why === 'closed' ? 'The host closed the room.' : 'Lost the connection to the host.';
          badge.setState('#94a3b8', 'Disconnected'); render();
          if (why === 'lost') setTimeout(function () { if (S.role === 'off' && !ui) startJoining(code, true); }, 1500);   // keep trying in the background
        });
      });
    }
    function followTo(url, msg) {
      setLobbySession('guest', msg.roomCode || S.code, msg.seat != null ? msg.seat : S.seat, msg.count || 2);
      if (msg.profiles) try { sessionStorage.setItem(PROFILES_P2P_KEY, JSON.stringify(normProfiles(msg.profiles))); } catch (e) {}
      if (msg.players) saveNames(msg.players);
      try { if (msg.late) sessionStorage.setItem(LATE_KEY, '1'); else sessionStorage.removeItem(LATE_KEY); } catch (e) {}
      S.launching = true; if (window.XNet) XNet.leaving('nav');
      lobbyToast('Joining the game…', 1200);
      window.location.href = url;
    }

    /* ---- host picks a game: everyone goes ---- */
    Object.keys(GAME_URLS).forEach(function (btnId) {
      var btn = document.getElementById(btnId);
      if (!btn) return;
      btn.addEventListener('click', function (e) {
        if (S.role !== 'host') return;
        if (S.launching) { e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation(); return; }
        var url = GAME_URLS[btnId], l = playersList(), total = l.length;
        setLobbySession('host', S.code, 0, total); saveNames(l);
        try { sessionStorage.removeItem(LATE_KEY); } catch (err) {}
        if (!S.guests.length) return;                                         // nobody joined yet: the page opens normally, room stays open there
        e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        S.launching = true;
        S.guests.forEach(function (g) { if (g.conn && g.conn.open) g.conn.send({ type: 'launch_game', url: url, roomCode: S.code, seat: g.seat, count: total, profiles: p2pProfiles, players: l }); });
        if (window.XNet) XNet.leaving('nav');
        setTimeout(function () { window.location.href = url; }, 120);
      }, true);
    });

    /* ---- UI ---- */
    var PAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'];
    var view = 'menu', digits = '';
    function el(tag, css, txt) { var x = document.createElement(tag); if (css) x.style.cssText = css; if (txt != null) x.textContent = txt; return x; }
    function btn(txt, bg, fg, css) { var b = el('button', 'padding:13px 16px;border-radius:12px;background:' + bg + ';color:' + fg + ';font:800 17px system-ui,sans-serif;cursor:pointer;outline:none;' + (css || ''), txt); b.type = 'button'; b.className = 'f-item'; return b; }
    function on(b, f) { b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); f(); }); return b; }
    function focusSoon(x) { if (x && typeof window.setFocus === 'function') window.setFocus(x); }

    function openLobbyModal(startView) {
      if (ui) { render(); return; }
      injectFocusCss(); injectLobbyCss();
      var overlay = el('div', 'position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;background:rgba(4,10,20,0.84);font-family:system-ui,-apple-system,sans-serif;');
      overlay.id = 'p2p-host-prompt'; overlay.className = 'open';
      var card = el('div', 'width:720px;max-width:94vw;background:linear-gradient(180deg,#163225 0%,#0d2017 100%);border:3px solid #ffe76b;border-radius:22px;padding:22px 26px;text-align:center;color:#f8f5e8;box-shadow:0 18px 46px rgba(0,0,0,0.65);');
      overlay.appendChild(card); document.body.appendChild(overlay);
      ui = { overlay: overlay, card: card };
      view = startView || (S.role === 'host' ? 'host' : (S.role === 'guest' || S.role === 'joining') ? 'join' : 'menu');
      document.addEventListener('keydown', onPadKey, true);
      render(true);
    }
    function closeLobby() {
      if (!ui) return;
      document.removeEventListener('keydown', onPadKey, true);
      if (ui.overlay.parentNode) ui.overlay.parentNode.removeChild(ui.overlay);
      ui = null; focusSoon(badge.el);
    }
    function lobbyBack() {                                                      // Back / Esc inside the lobby
      if (!ui) return false;
      if (view === 'join' && S.role !== 'guest' && digits.length) { digits = digits.slice(0, -1); render(); return true; }
      if (view !== 'menu' && S.role === 'off') { view = 'menu'; S.err = ''; render(true); return true; }
      closeLobby(); return true;
    }
    function onPadKey(e) {
      if (!ui || view !== 'join' || S.role === 'guest' || window.__xpOverlay) return;
      var k = e.key;
      if (/^[0-9]$/.test(k)) { e.preventDefault(); e.stopPropagation(); typeDigit(k); }
    }
    function typeDigit(d) {
      if (S.role === 'joining') return;
      if (d === 'del') { digits = digits.slice(0, -1); S.err = ''; render(); return; }
      if (d === 'ok') { startJoining(digits); return; }
      if (digits.length >= 4) return;
      digits += d; S.err = ''; render();
      if (digits.length === 4 && ui && ui.okBtn) focusSoon(ui.okBtn);         // jump to Connect: one more OK press joins
    }

    function render(refocus) {
      if (!ui) return;
      var card = ui.card, keepId = !refocus && document.querySelector('#p2p-host-prompt .f-item.focused');
      keepId = keepId && keepId.getAttribute('data-k');
      card.innerHTML = '';
      card.appendChild(el('div', 'font-size:28px;font-weight:900;color:#ffe76b;margin-bottom:6px;', '🎄 Multiplayer'));
      var first = null, rows = [];
      if (view === 'menu') {
        card.appendChild(el('div', 'font-size:16px;color:#d6e6dc;margin-bottom:18px;', 'Play together on two or more TVs, phones or tablets.'));
        var r = el('div', 'display:flex;gap:14px;justify-content:center;margin-bottom:14px;');
        var bh = on(btn('📺  Host a Room', '#246b45', '#fff', 'flex:1;font-size:21px;padding:20px;'), function () { view = 'host'; startHosting(); render(true); });
        var bj = on(btn('🔢  Join with Code', '#1d4ed8', '#fff', 'flex:1;font-size:21px;padding:20px;'), function () { view = 'join'; digits = ''; S.err = ''; render(true); });
        bh.setAttribute('data-k', 'host'); bj.setAttribute('data-k', 'join'); r.appendChild(bh); r.appendChild(bj); card.appendChild(r); first = bh;
      } else if (view === 'host') {
        card.appendChild(el('div', 'font-size:16px;color:#d6e6dc;', S.err ? '' : (S.status === 'open' ? 'Room code — enter it on the other screens:' : 'Opening room…')));
        card.appendChild(el('div', 'font:900 84px/1.1 system-ui,sans-serif;letter-spacing:18px;color:#fff;text-shadow:0 0 18px rgba(255,231,107,.55);margin:6px 0 4px;', S.code || '····'));
        card.appendChild(el('div', 'font-size:13px;color:#9fc3ae;margin-bottom:10px;', window.XNet ? ('Works over ' + (XNet.lanOk() && XNet.onlineOk() ? 'Local Wi-Fi and Online' : XNet.lanOk() ? 'Local Wi-Fi' : 'Online')) : ''));
        card.appendChild(playersBox());
        card.appendChild(el('div', 'font-size:16px;color:#ffe76b;margin:8px 0 12px;font-weight:700;', S.guests.length ? 'Connected! Pick any game on the menu to start everyone.' : 'Waiting for players… You can also pick a game now; friends can join mid-game.'));
      } else if (view === 'join') {
        if (S.role === 'guest') {
          card.appendChild(el('div', 'font:900 30px system-ui,sans-serif;color:#4ade80;margin:4px 0;', '✓ Connected'));
          card.appendChild(el('div', 'font-size:16px;color:#d6e6dc;margin-bottom:8px;', 'Room ' + S.code + ' · You are Player ' + (S.seat + 1) + (window.XNet && S.conn ? ' · ' + XNet.via(S.conn) : '')));
          card.appendChild(playersBox());
          card.appendChild(el('div', 'font-size:20px;color:#ffe76b;margin:12px 0;font-weight:800;', 'Waiting for host to pick a game…'));
        } else {
          card.appendChild(el('div', 'font-size:16px;color:#d6e6dc;margin-bottom:8px;', S.role === 'joining' ? 'Connecting to room ' + S.code + '…' : 'Enter the 4-digit code shown on the host screen'));
          var dr = el('div', 'display:flex;gap:12px;justify-content:center;margin:4px 0 12px;');
          for (var i = 0; i < 4; i++) dr.appendChild(el('div', 'width:70px;height:84px;border-radius:14px;background:#08140e;border:3px solid ' + (i === digits.length ? '#ffe76b' : 'rgba(255,255,255,.25)') + ';font:900 52px/84px system-ui,sans-serif;color:#fff;', digits[i] || ''));
          card.appendChild(dr);
          var pad = el('div', 'display:grid;grid-template-columns:repeat(3,120px);gap:10px;justify-content:center;margin-bottom:10px;');
          PAD.forEach(function (d) {
            var b = btn(d === 'del' ? '⌫' : d === 'ok' ? 'Connect' : d, d === 'ok' ? (digits.length === 4 ? '#ffe76b' : '#6b6430') : d === 'del' ? '#475569' : '#10261b', d === 'ok' ? '#1b1605' : '#fff', 'font-size:' + (d === 'ok' ? '19' : '30') + 'px;padding:12px 0;');
            b.setAttribute('data-k', 'pad' + d); if (d === 'ok') ui.okBtn = b;
            if (S.role === 'joining') b.disabled = true;
            on(b, function () { typeDigit(d); }); pad.appendChild(b); if (!first && d === '1') first = b;
          });
          card.appendChild(pad);
          if (digits.length === 4 && refocus) first = ui.okBtn;
        }
      }
      if (S.err) card.appendChild(el('div', 'background:#5b1111;border:2px solid #fca5a5;border-radius:12px;padding:10px 14px;margin:6px 0 10px;font-size:15px;font-weight:700;color:#fff;', S.err));
      var foot = el('div', 'display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:6px;');
      if (window.XNet) {
        var bm = on(btn('Connection: ' + XNet.label(), '#0f3d5c', '#fff', 'font-size:14px;padding:10px 14px;'), function () {
          var order = XNet.lan ? ['auto', 'lan', 'online'] : ['auto', 'online'], m = XNet.mode(), nx = order[(order.indexOf(m) + 1) % order.length];
          XNet.setMode(nx); lobbyToast('Connection: ' + XNet.label(nx)); if (S.role === 'host') { var c = S.code; teardown(); S.peer = null; startHosting(c); } render();
        });
        bm.setAttribute('data-k', 'mode'); foot.appendChild(bm);
      }
      if (window.XAmbient) { var bx = on(btn(XAmbient.label(), '#4a2a6a', '#fff', 'font-size:14px;padding:10px 14px;'), function () { XAmbient.toggle(); lobbyToast(XAmbient.label() + ' (snow, sleigh, lights on every page)'); render(); }); bx.setAttribute('data-k', 'fx'); foot.appendChild(bx); }
      var bp = on(btn('👤 Players & Photos', '#0f766e', '#fff', 'font-size:14px;padding:10px 14px;'), function () { openProfilesModal(function () {}, bp); }); bp.setAttribute('data-k', 'prof'); foot.appendChild(bp);
      if (S.role !== 'off') { var bs = on(btn(S.role === 'host' ? 'Close Room' : 'Leave Room', '#7a1c1c', '#fff', 'font-size:14px;padding:10px 14px;'), function () { goSolo(); view = 'menu'; render(true); }); bs.setAttribute('data-k', 'solo'); foot.appendChild(bs); }
      var bb = on(btn('Back', '#334155', '#fff', 'font-size:14px;padding:10px 14px;'), function () { lobbyBack(); }); bb.id = 'p2p-lobby-close'; bb.setAttribute('data-k', 'back'); foot.appendChild(bb);
      card.appendChild(foot);
      var target = keepId && card.querySelector('[data-k="' + keepId + '"]');
      if (target && !target.disabled) focusSoon(target); else focusSoon(first || bb);
    }
    function playersBox() {
      var box = el('div', 'display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin:6px 0;');
      var l = playersList();
      for (var s = 0; s < 4; s++) {
        var p = l.filter(function (x) { return x.seat === s; })[0], g = S.guests.filter(function (x) { return x.seat === s; })[0];
        box.appendChild(el('div', 'min-width:140px;padding:9px 12px;border-radius:12px;font-weight:800;font-size:15px;' + (p ? 'background:#1f5133;border:2px solid #4ade80;color:#fff;' : 'background:rgba(255,255,255,.05);border:2px dashed rgba(255,255,255,.22);color:#8aa79a;'),
          'P' + (s + 1) + ': ' + (p ? p.name + (g && g.lost ? ' (reconnecting…)' : '') + (S.role === 'guest' && s === S.seat ? ' (You)' : '') : 'open seat')));
      }
      return box;
    }
    function injectLobbyCss() {
      if (document.getElementById('p2p-lobby-css')) return;
      var st = document.createElement('style'); st.id = 'p2p-lobby-css';
      st.textContent = '#p2p-host-prompt button[disabled]{opacity:.45}#p2p-host-prompt .f-item{transition:box-shadow .08s,border-color .08s}' + '/* vc28 */@media (orientation: portrait){#p2p-host-prompt{background:linear-gradient(180deg,rgba(3,10,22,.30),rgba(3,10,22,.62) 60%,rgba(3,10,22,.82)),url(\'title_portrait.jpg\') center/cover no-repeat !important;align-items:stretch !important;justify-content:center !important;}#p2p-host-prompt>div{width:auto !important;max-width:none !important;max-height:none !important;margin:max(44px,6vh) 12px max(18px,3vh) !important;box-sizing:border-box !important;display:flex !important;flex-direction:column !important;justify-content:space-evenly !important;overflow-y:auto !important;padding:20px 16px !important;background:linear-gradient(180deg,rgba(22,50,37,.82),rgba(10,26,18,.90)) !important;}#p2p-host-prompt>div>div:first-child{font-size:34px !important;}#p2p-host-prompt>div>div{flex:none !important;}#p2p-host-prompt>div>div:not(:first-child):not(:has(button)){font-size:17px !important;line-height:1.35 !important;}#p2p-host-prompt>div>div:has(>button):not([style*=grid]){display:flex !important;flex-direction:column !important;align-items:stretch !important;gap:12px !important;}#p2p-host-prompt>div>div:has(>button):not([style*=grid])>button{width:100% !important;min-height:62px !important;font-size:19px !important;margin:0 !important;}#p2p-host-prompt>div>div:nth-child(3):has(>button):not([style*=grid])>button{min-height:104px !important;font-size:26px !important;}#p2p-host-prompt>div>div[style*=grid]{grid-template-columns:repeat(3,1fr) !important;width:100% !important;gap:10px !important;}#p2p-host-prompt>div>div[style*=grid]>button{width:auto !important;min-height:72px !important;font-size:26px !important;}}' + ''          ;
      document.head.appendChild(st);
    }

    (function hookLobbyBack() {
      function install() {
        if (!window.App || window.App.__p2pBackHooked) return;
        var origBack = window.App.onBack; window.App.__p2pBackHooked = true;
        window.App.onBack = function () {
          if (window.__xpOverlay) return window.__xpOverlay.close();          // Players & Photos on top of the lobby: close only that
          if (document.getElementById('p2p-profiles-modal')) return true;
          if (ui) return lobbyBack();
          var b = document.getElementById('p2p-room-badge');
          if (b && (b.classList.contains('focused') || document.activeElement === b)) {
            var firstBtn = document.getElementById('btn-title-sayword') || document.querySelector('#scr-title .exact-btn');
            if (firstBtn && typeof window.setFocus === 'function') { window.setFocus(firstBtn); return true; }
          }
          return typeof origBack === 'function' ? origBack() : false;
        };
      }
      install(); setTimeout(install, 400);
    })();

    /* ---- resume the lobby after coming back from a game ---- */
    var r0 = '', c0 = '';
    try { r0 = sessionStorage.getItem(ROLE_KEY) || ''; c0 = sessionStorage.getItem(ROOM_KEY) || ''; } catch (e) {}
    if (r0 === 'host' && /^[0-9]{4}$/.test(c0)) startHosting(c0);
    else if (r0 === 'guest' && /^[0-9]{4}$/.test(c0)) { startJoining(c0, true); setTimeout(function () { if (S.role === 'guest' || S.role === 'joining') openLobbyModal('join'); }, 60); }
    else badge.setState('#94a3b8', 'Multiplayer');
    window.XLobby.state = function () { return { role: S.role, code: S.code, seat: S.seat, guests: S.guests.map(function (g) { return { seat: g.seat, name: g.name }; }), players: playersList(), err: S.err, view: view, digits: digits, open: !!ui }; };
    window.XLobby.open = openLobbyModal;
  }

  /* ===== P3 game pages: follow the host, connection banners, mid-game join beacon ===== */
  function initGamePageLobby() {
    if (isHub() && window.location.search.indexOf('game=trouble') < 0) return;   // the hub has its own lobby
    var role = '', code = '';
    try { role = sessionStorage.getItem(ROLE_KEY) || ''; code = sessionStorage.getItem(ROOM_KEY) || ''; } catch (e) {}
    if ((role !== 'host' && role !== 'guest') || !/^[0-9]{4}$/.test(code)) return;
    var hubUrl = 'index.html';
    // joiners follow the host: host went back to the menu (or to another game) -> go to the hub, which re-joins the room
    document.addEventListener('xnet:closed', function (ev) {
      var d = ev.detail || {};
      if (!d.guest || role !== 'guest' || /^lobby-room-/.test(d.peer || '')) return;
      if (d.reason === 'nav' || d.reason === 'closed') { lobbyToast('Host left the game — back to the menu…', 1500); if (window.XNet) XNet.leaving('nav'); setTimeout(function () { window.location.href = hubUrl; }, 350); }
      else if (d.reason === 'lost') { showDisconnectBanner('Lost the host for 30 s. Back to the menu to re-join…'); setTimeout(function () { window.location.href = hubUrl; }, 2500); }
    });
    var lostT = null;
    document.addEventListener('xnet:link', function (ev) {
      var d = ev.detail || {};
      if (d.state === 'lost') { clearTimeout(lostT); lostT = setTimeout(function () { lobbyToast(role === 'guest' ? 'Connection lost — reconnecting…' : 'A player lost connection — waiting for them…', 4000); }, 1200); }
      else if (d.state === 'resumed') { if (lostT) { clearTimeout(lostT); lostT = null; } lobbyToast('Reconnected ✓', 1500); }
    });
    if (role !== 'host') return;
    // host: keep the lobby code alive inside the game so friends can join mid-game from the hub
    var page = (location.pathname.split('/').pop() || 'index.html') + location.search;
    var beacon = null;
    function startBeacon(tries) {
      beacon = new window.Peer('lobby-room-' + code);
      beacon.on('error', function (e) { if (e && e.type === 'unavailable-id' && tries < 10) { try { beacon.destroy(); } catch (x) {} setTimeout(function () { startBeacon(tries + 1); }, 1500); } });
      beacon.on('connection', function (conn) {
        conn.on('open', function () {
          var info = (window.XLobby.midJoin && window.XLobby.midJoin(conn.metadata || {})) || null;
          if (!info) { conn.send({ type: 'lobby_full', reason: 'nomid' }); setTimeout(function () { try { conn.close(); } catch (x) {} }, 400); return; }
          if (info.full) { conn.send({ type: 'lobby_full' }); setTimeout(function () { try { conn.close(); } catch (x) {} }, 400); return; }
          conn.send({ type: 'lobby_welcome', seat: info.seat, roomCode: code, inGame: page, late: true, count: info.count, host: 'Host', players: lobbyNames(), profiles: readEffectiveProfiles() });
          setTimeout(function () { try { conn.close(); } catch (x) {} }, 1500);
        });
      });
    }
    setTimeout(function () { startBeacon(0); }, 300);
  }


  function initSayTheWordP2P() {
    var GameObj = window.Game || (window.STWOB && window.STWOB.Game);
    if (!document.getElementById('btn-play') || !GameObj || !GameObj.start) return;
    var role = '', code = '';
    try {
      role = sessionStorage.getItem('xmas_p2p_role') || '';
      code = sessionStorage.getItem('xmas_p2p_room') || '';
    } catch (e) {}

    if (role !== 'host' && role !== 'guest') return;   // solo: no multiplayer badge on the Say The Word screen
    var badge = createBadge(null, null);
    badge.el.style.pointerEvents = 'auto';
    badge.el.style.cursor = 'pointer';
    badge.setState('#94a3b8', role === 'host' ? ('Beat Room: ' + code) : (role === 'guest' ? ('Joining ' + code) : 'Beat MP: OFF'));

    function showToast(msg) {
      var el = document.getElementById('stw-mp-toast');
      if (!el) {
        el = document.createElement('div');
        el.id = 'stw-mp-toast';
        el.style.cssText = 'position:fixed;bottom:22px;left:50%;transform:translateX(-50%);z-index:100002;background:rgba(12,24,18,0.92);border:2px solid #ffe76b;color:#fff;padding:10px 18px;border-radius:999px;font:700 14px system-ui,sans-serif;pointer-events:none;transition:opacity 0.2s;';
        document.body.appendChild(el);
      }
      el.textContent = msg;
      el.style.opacity = '1';
      clearTimeout(el._t);
      el._t = setTimeout(function () { el.style.opacity = '0'; }, 2600);
    }

    if (role !== 'host' && role !== 'guest') return;
    if (!/^[0-9]{4}$/.test(code)) return;

    var origStart = GameObj.start.bind(window.Game);
    var clockOffsetMs = 0;

    if (role === 'host') {
      var guests = []; // [{ id, conn, lastSeen }]
      var hbT = null;
      loadPeerJS(function (err) {
        if (err || !window.Peer) { badge.setState('#ef4444', 'Beat MP: Offline'); return; }
        var hp = new window.Peer('stw-room-' + code, { config: STUN_CFG, debug: 1 });
        hp.on('open', function () {
          badge.setState('#ffe76b', 'Beat Room: ' + code + ' (1)');
          hbT = setInterval(function () {
            var now = Date.now();
            guests = guests.filter(function (g) {
              if (now - g.lastSeen > 6000) {
                try { g.conn.close(); } catch (e) {}
                showToast('Player left');
                return false;
              }
              return true;
            });
            badge.setState(guests.length ? '#4ade80' : '#ffe76b', 'Beat Room: ' + code + ' (' + (1 + guests.length) + ')');
            guests.forEach(function (g) {
              if (g.conn && g.conn.open) {
                try { g.conn.send({ type: 'heartbeat', playerId: 'host', data: { hostTime: now }, timestamp: now }); } catch (e) {}
              }
            });
          }, 2000);
        });
        hp.on('connection', function (conn) {
          if (guests.length >= 3) { conn.close(); return; }
          var entry = { id: conn.peer, conn: conn, lastSeen: Date.now() };
          guests.push(entry);
          conn.on('open', function () {
            conn.send({ type: 'welcome', playerId: conn.peer, data: { roomCode: code }, timestamp: Date.now() });
            showToast('Player joined (' + (1 + guests.length) + ')');
          });
          conn.on('data', function (msg) {
            entry.lastSeen = Date.now();
            if (!msg) return;
            if (msg.type === 'ping') {
              conn.send({ type: 'pong', playerId: conn.peer, data: { t0: msg.data && msg.data.t0, hostTime: Date.now() }, timestamp: Date.now() });
            }
          });
          function onDrop() {
            var before = guests.length;
            guests = guests.filter(function (g) { return g !== entry; });
            if (guests.length < before) showToast('Player left');
            badge.setState(guests.length ? '#4ade80' : '#ffe76b', 'Beat Room: ' + code + ' (' + (1 + guests.length) + ')');
          }
          conn.on('close', onDrop);
          conn.on('error', onDrop);
        });
      });

      GameObj.start = function (n) {
        if (!guests.length) return origStart(n);
        var startAt = Date.now() + 1200;
        guests.forEach(function (g) {
          if (g.conn && g.conn.open) {
            try {
              g.conn.send({ type: 'beat_start', playerId: 'host', data: { level: n, startAtHostTime: startAt }, timestamp: Date.now() });
            } catch (e) {}
          }
        });
        showToast('Syncing beat start...');
        setTimeout(function () { origStart(n); }, Math.max(0, startAt - Date.now()));
      };
    } else if (role === 'guest') {
      var gp = null, gConn = null, joined = false, tries = 0, pingT = null;
      function tryJ() {
        if (joined) return;
        tries++;
        loadPeerJS(function (err) {
          if (err || !window.Peer) { badge.setState('#ef4444', 'Beat MP: Offline'); return; }
          if (gp) { try { gp.destroy(); } catch (e) {} }
          gp = new window.Peer({ config: STUN_CFG, debug: 1 });
          gp.on('open', function () {
            gConn = gp.connect('stw-room-' + code, { reliable: true });
            gConn.on('open', function () {
              joined = true;
              badge.setState('#4ade80', 'Beat Synced: ' + code);
              pingT = setInterval(function () {
                if (gConn && gConn.open) {
                  gConn.send({ type: 'ping', playerId: gp.id, data: { t0: Date.now() }, timestamp: Date.now() });
                }
              }, 1500);
            });
            gConn.on('data', function (msg) {
              if (!msg) return;
              if (msg.type === 'pong' && msg.data) {
                var rtt = Date.now() - (msg.data.t0 || Date.now());
                clockOffsetMs = (msg.data.hostTime + rtt / 2) - Date.now();
              } else if (msg.type === 'beat_start' && msg.data) {
                var hostStart = msg.data.startAtHostTime || Date.now();
                var delay = Math.max(0, hostStart - (Date.now() + clockOffsetMs));
                showToast('Starting on beat...');
                setTimeout(function () { origStart(msg.data.level); }, delay);
              }
            });
            gConn.on('close', function () {
              clearInterval(pingT);
              var why = describeP2PReason(gConn, null, 'Host closed the room or lost connection');
              showDisconnectBanner(why);
              badge.setState('#94a3b8', 'Beat MP: OFF');
            });
          });
          gp.on('error', function () {
            if (!joined && tries < 12) setTimeout(tryJ, 900);
          });
        });
      }
      setTimeout(tryJ, 450);
    }
  }

  function bootAll() {
    initTitleLobby();
    initSayTheWordP2P();
    initGamePageLobby();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootAll);
  } else {
    bootAll();
  }
})();
