// Apply the reader's preference before first paint, including standalone chapters.
(() => {
  const root = document.documentElement;
  const system = matchMedia('(prefers-color-scheme: dark)');
  const reader = location.pathname.includes('/human-ai/');
  let mode = 'auto';
  try {
    const shared = document.cookie.match(/(?:^|;\s*)amr_theme=(dark|light|auto)(?:;|$)/)?.[1];
    const saved = shared || localStorage.getItem('bilingual_theme');
    if (saved === 'light' || saved === 'dark') mode = saved;
    else if (!saved && reader && localStorage.getItem('human-ai:night') === 'true') mode = 'dark';
  } catch {}
  let printing = false;
  function apply() {
    const theme = printing ? 'light' : mode === 'auto' ? (system.matches ? 'dark' : 'light') : mode;
    root.dataset.theme = root.dataset.amrTheme = theme;
    if (reader) root.classList.toggle('night-reading',theme === 'dark');
    document.getElementById('night')?.setAttribute('aria-pressed', String(theme === 'dark'));
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#102329' : '#faf9f5');
    window.dispatchEvent(new CustomEvent('series:color',{detail:{mode,theme}}));
  }
  function choose(value, share = true) {
    if (!['auto','dark','light'].includes(value)) return;
    mode = value;
    try { localStorage.setItem('bilingual_theme',mode); } catch {}
    if (share) window.AmrNetwork?.remember(mode);
    apply();
  }
  window.SeriesTheme = {get mode(){return mode;},choose};
  window.addEventListener('amr:theme', event=>choose(event.detail.theme, !event.detail.shared));
  system.addEventListener?.('change',()=>{ if(mode==='auto') apply(); });
  // Paper is white, and browsers leave the dark backgrounds out. Print in the light colors.
  for (const [event, on] of [['beforeprint',true],['afterprint',false]]) addEventListener(event,()=>{ printing = on; apply(); });
  apply();
  window.__initialTheme = root.dataset.theme;
})();
