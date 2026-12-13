// The chat and character load on idle after entry, or immediately when Amr is selected.
(function () {
  'use strict';
  if (window.__mascotLoaderStarted) return;
  window.__mascotLoaderStarted = true;

  let pending;
  const enhancements = ['sono-engine.js?v=quiet-1', 'companion-sprites.js?v=express-1'];
  const scripts = new Map();
  function loadScript(file) {
    if (scripts.has(file)) return scripts.get(file);
    const ready = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'js/mascot/' + file;
      script.onload = () => resolve();
      script.onerror = () => { scripts.delete(file); script.remove(); reject(new Error('Could not load ' + file)); };
      document.head.appendChild(script);
    });
    scripts.set(file, ready);
    return ready;
  }
  function loadMascot() {
    for (const file of enhancements) loadScript(file).catch(error => console.warn('[Amr]', error));
    if (!pending) {
      pending = (window.AmrDialogue ? Promise.resolve() : loadScript('amr-dialogue.js?v=amr-audit-2'))
        .then(() => loadScript('book-chat.js?v=amr-audit-2'))
        .then(() => loadScript('mascot-assistant.js?v=expressions-1'))
        .catch(error => { pending = null; throw error; });
    }
    return pending;
  }

  let opening=false;
  window.openAmr = async (trigger, mode) => {
    if (opening) return;
    opening=true;
    try {
      trigger?.setAttribute('aria-busy', 'true');
      await loadMascot();
      window.bookMascot.open(trigger, mode);
      window.dispatchEvent(new Event('amr-chat-loaded'));
    } catch (error) {
      console.warn('[Amr]', error);
      window.dispatchEvent(new CustomEvent('amr-chat-unavailable',{detail:{trigger,mode}}));
    } finally {
      opening=false;
      trigger?.removeAttribute('aria-busy');
    }
  };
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
