(function (win, doc) {
  var TRACK_COUNT = 38;
  var TRACKS = [];
  for (var i = 1; i <= TRACK_COUNT; i++) {
    TRACKS.push('music/song_' + (i < 10 ? '0' + i : '' + i) + '.m4a');
  }

  function getLS(k, d) {
    try {
      var v = win.localStorage.getItem(k);
      return v === null ? d : v;
    } catch (e) {
      return d;
    }
  }
  function setLS(k, v) {
    try { win.localStorage.setItem(k, String(v)); } catch (e) {}
  }

  function buildShuffledQueue(excludeIdx) {
    var arr = [];
    for (var i = 0; i < TRACK_COUNT; i++) arr.push(i);
    for (var j = arr.length - 1; j > 0; j--) {
      var k = Math.floor(Math.random() * (j + 1));
      var tmp = arr[j];
      arr[j] = arr[k];
      arr[k] = tmp;
    }
    if (typeof excludeIdx === 'number' && arr.length > 1 && arr[0] === excludeIdx) {
      var swapWith = 1 + Math.floor(Math.random() * (arr.length - 1));
      var t = arr[0];
      arr[0] = arr[swapWith];
      arr[swapWith] = t;
    }
    return arr;
  }

  var musicOn = getLS('xmas_music_on', '1') !== '0';
  var musicVol = parseFloat(getLS('xmas_music_vol', '0.8'));
  if (isNaN(musicVol)) musicVol = 0.8;
  musicVol = Math.max(0.1, Math.min(1.0, Math.round(musicVol * 10) / 10));

  var queue = buildShuffledQueue();
  var queuePos = 0;
  var trackIdx = queue[queuePos];
  var history = [trackIdx];

  var audio = null;
  var started = false;
  var errStreak = 0;
  var uiBindings = [];

  function ensureAudio() {
    if (audio) return audio;
    audio = doc.createElement('audio');
    audio.preload = 'auto';
    audio.volume = musicVol;
    audio.src = TRACKS[trackIdx];
    audio.addEventListener('ended', function () {
      errStreak = 0;
      next(true);
    });
    audio.addEventListener('error', function () {
      errStreak++;
      if (errStreak < TRACK_COUNT) {
        next(musicOn);
      }
    });
    return audio;
  }

  function playCurrent() {
    var a = ensureAudio();
    a.volume = musicVol;
    var targetSrc = TRACKS[trackIdx];
    if (!a.getAttribute('src') || a.getAttribute('src') !== targetSrc) {
      a.src = targetSrc;
      a.load();
    }
    try {
      var p = a.play();
      if (p && typeof p.catch === 'function') {
        p.catch(function () {});
      }
      started = true;
    } catch (e) {}
  }

  function ensureStarted() {
    if (!musicOn) return;
    if (audio && !audio.paused && started) return;
    playCurrent();
  }

  function updateUI() {
    var pct = Math.round(musicVol * 100);
    var lbl = musicOn ? ('Music: ' + pct + '%') : 'Music: Off';
    var songLbl = 'Song ' + (trackIdx + 1) + '/' + TRACK_COUNT;
    for (var i = 0; i < uiBindings.length; i++) {
      var b = uiBindings[i];
      if (b.musicBtnId) {
        var el = doc.getElementById(b.musicBtnId);
        if (el) el.textContent = lbl;
      }
      if (b.songBtnId) {
        var sel = doc.getElementById(b.songBtnId);
        if (sel) sel.textContent = b.songPrefix ? (b.songPrefix + (trackIdx + 1) + '/' + TRACK_COUNT) : ('Next (' + (trackIdx + 1) + '/' + TRACK_COUNT + ')');
      }
      if (b.onUpdate) {
        try { b.onUpdate(musicOn, musicVol, trackIdx + 1, TRACK_COUNT, lbl, songLbl); } catch (e) {}
      }
    }
  }

  function toggle() {
    musicOn = !musicOn;
    setLS('xmas_music_on', musicOn ? '1' : '0');
    var a = ensureAudio();
    if (musicOn) {
      playCurrent();
    } else {
      try { a.pause(); } catch (e) {}
    }
    updateUI();
  }

  function changeVol(delta) {
    var nextVol = Math.max(0, Math.min(1, Math.round((musicVol + delta) * 10) / 10));
    if (nextVol <= 0.01) {
      musicOn = false;
      musicVol = 0.2;
      setLS('xmas_music_on', '0');
      if (audio) {
        try { audio.pause(); } catch (e) {}
      }
    } else {
      musicVol = nextVol;
      musicOn = true;
      setLS('xmas_music_vol', musicVol);
      setLS('xmas_music_on', '1');
      playCurrent();
    }
    updateUI();
  }

  function next(autoPlay) {
    queuePos++;
    if (queuePos >= queue.length) {
      queue = buildShuffledQueue(trackIdx);
      queuePos = 0;
    }
    trackIdx = queue[queuePos];
    history.push(trackIdx);
    if (history.length > 50) history.shift();

    var a = ensureAudio();
    a.src = TRACKS[trackIdx];
    a.load();
    if (autoPlay !== false && (musicOn || autoPlay === true)) {
      if (!musicOn) {
        musicOn = true;
        setLS('xmas_music_on', '1');
      }
      playCurrent();
    }
    updateUI();
  }

  function prev() {
    if (history.length > 1) {
      history.pop();
      trackIdx = history[history.length - 1];
    } else {
      queuePos = (queuePos - 1 + queue.length) % queue.length;
      trackIdx = queue[queuePos];
    }
    var a = ensureAudio();
    a.src = TRACKS[trackIdx];
    a.load();
    if (musicOn) playCurrent();
    updateUI();
  }

  function bindUI(opts) {
    if (opts) uiBindings.push(opts);
    updateUI();
  }

  function onFirstGesture() {
    var titleScr = doc.getElementById('scr-title');
    if (titleScr && titleScr.classList.contains('active')) return;
    ensureStarted();
  }

  doc.addEventListener('pointerdown', onFirstGesture, { passive: true });
  doc.addEventListener('click', onFirstGesture, { passive: true });
  doc.addEventListener('keydown', onFirstGesture, { passive: true });
  win.addEventListener('pagehide', function () {
    if (audio) { try { audio.pause(); } catch (e) {} }
  });

  win.XmasMusic = {
    init: ensureStarted,
    ensureStarted: ensureStarted,
    toggle: toggle,
    changeVol: changeVol,
    next: next,
    prev: prev,
    bindUI: bindUI,
    updateUI: updateUI,
    isOn: function () { return musicOn; },
    getVol: function () { return musicVol; },
    getTrackNum: function () { return trackIdx + 1; },
    getTrackCount: function () { return TRACK_COUNT; }
  };
})(window, document);
