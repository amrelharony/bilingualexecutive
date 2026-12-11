// The chat and character load on idle after entry, or immediately when Amr is selected.
(function () {
  'use strict';
  if (window.__mascotLoaderStarted) return;
  window.__mascotLoaderStarted = true;

  let pending;
  const enhancements = ['sono-engine.js?v=quiet-1', 'companion-sprites.js?v=on-page-1'];
  const loaded = new Set();
  function loadScript(file) {
    if (loaded.has(file)) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'js/mascot/' + file;
      script.onload = () => { loaded.add(file); resolve(); };
      script.onerror = () => { script.remove(); reject(new Error('Could not load ' + file)); };
      document.head.appendChild(script);
    });
  }
  function loadMascot() {
    if (!pending) {
      const decorative = enhancements.map(file => loadScript(file).catch(error => console.warn('[Amr]', error)));
      pending = Promise.all([loadScript('book-chat.js?v=amr-1'), ...decorative])
        .then(() => loadScript('mascot-assistant.js?v=on-page-1'))
        .catch(error => { pending = null; throw error; });
    }
    return pending;
  }

  window.openAmr = trigger => loadMascot().then(() => window.bookMascot?.open(trigger)).catch(error => console.warn('[Amr]', error));
  window.addEventListener('amr-activity-wake', () => loadMascot().catch(error => console.warn('[Amr]', error)));
  function entered() {
    const shell = document.querySelector('.app-shell');
    if (shell?._x_dataStack) return window.Alpine.$data(shell).showLanding === false;
    return window.safeStorage?.get('app_entered') === 'true' && new URLSearchParams(location.search).get('welcome') !== '1';
  }
  function schedule() {
    const load = () => loadMascot().catch(error => console.warn('[Amr]', error));
    if ('requestIdleCallback' in window) window.requestIdleCallback(load, { timeout: 2500 });
    else setTimeout(load, 750);
  }
  if (entered()) { schedule(); return; }
  // Returning users and deep links can enter programmatically after Alpine initializes.
  const timer = setInterval(onEntry, 750);
  document.addEventListener('click', onEntry);
  function onEntry() {
    if (!entered()) return;
    clearInterval(timer);
    document.removeEventListener('click', onEntry);
    schedule();
  }
})();
