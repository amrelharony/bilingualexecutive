// mascot-loader.js — boots the floating 3D Book Companion mascot.
// • Appears only AFTER the user enters the app (not on the landing page).
// • Lazy-loads the dependency chain on idle: ai3d-core → book-chat → mascot-assistant.
// • Mirrors the app's <html data-theme="light"> onto a `light-mode` class so the
//   mascot's ported stylesheet (which keys off `.light-mode`) adapts to the theme.
(function () {
  'use strict';
  if (window.__mascotLoaderStarted) return;
  window.__mascotLoaderStarted = true;

  var BASE = 'js/mascot/';
  // sono-engine defines window._sono / window._spatialAudio, which the assistant's
  // audio layer needs; it must load before mascot-assistant.js.
  var CHAIN = ['ai3d-core.js', 'book-chat.js', 'sono-engine.js?v=quiet-1', 'mascot-assistant.js?v=launcher-2'];

  // ── Theme adapter: data-theme="light" → .light-mode on <html> ──
  function syncTheme() {
    var light = document.documentElement.getAttribute('data-theme') === 'light';
    document.documentElement.classList.toggle('light-mode', light);
  }
  try {
    syncTheme();
    new MutationObserver(syncTheme).observe(document.documentElement, {
      attributes: true, attributeFilter: ['data-theme']
    });
  } catch (_) {}

  // ── Sequential script loader ──
  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = function () { reject(new Error('Failed to load ' + src)); };
      document.head.appendChild(s);
    });
  }

  function loadMascot() {
    if (window.__mascotLoaded) return;
    window.__mascotLoaded = true;
    CHAIN.reduce(function (p, file) {
      return p.then(function () { return loadScript(BASE + file); });
    }, Promise.resolve()).catch(function (err) {
      window.__mascotLoaded = false;
      console.warn('[MascotLoader]', err);
    });
  }

  function scheduleIdle(cb) {
    if ('requestIdleCallback' in window) requestIdleCallback(cb, { timeout: 6000 });
    else setTimeout(cb, 2500);
  }

  // ── Gate on app entry, then load on idle ──
  function start() { scheduleIdle(loadMascot); }

  if (localStorage.getItem('app_entered')) {
    start();
  } else {
    var fired = false;
    var done = function () {
      if (fired) return;
      if (!localStorage.getItem('app_entered')) return;
      fired = true;
      clearInterval(iv);
      document.removeEventListener('click', done);
      start();
    };
    // enterApp() sets app_entered synchronously; the bubbling click reaches us
    // after its handler runs, and the interval is a belt-and-braces fallback.
    var iv = setInterval(done, 1000);
    document.addEventListener('click', done);
  }
})();
